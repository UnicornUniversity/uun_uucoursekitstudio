import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { changedEntities, turnFindings, rulesReviewPrompt, findingsPrompt, findingsNote } from "../src/main/turnCheck.mjs";
import { normalizeCourse } from "../src/main/courseModel/normalize.mjs";
import { remoteCourse, OID, fakeClient, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";
import { createAgentSessions } from "../src/main/agentSession.mjs";
import { createProject } from "../src/main/projects.mjs";
import { pull } from "../src/main/sync/pull.mjs";
import { readModel, writeModel } from "../src/main/courseStore.mjs";

const fresh = () => { const r = remoteCourse(); return normalizeCourse({ branch: r.branch, structure: r.structure, lessonContents: Object.values(r.lessonContents), tests: r.tests }).model; };
const clone = (x) => JSON.parse(JSON.stringify(x));

test("check after a request: only what it changed, only what it newly broke, not what the author dismissed", () => {
  const before = fresh();
  before.question[OID.q2] = { ...before.question[OID.q2], answerList: [{ cs: "a" }, { cs: "Všechny uvedené" }] }; // broken before, not touched
  const after = clone(before);
  after.knowledgeCard[OID.card1].solution = { cs: "<uu5string/>" }; // the request empties the back of a card
  const changed = changedEntities(before, after, "cs");
  assert.deepEqual(changed.map((e) => e.key), [`knowledgeCard/${OID.card1}`]);
  const found = turnFindings({ before, after, lang: "cs" });
  assert.deepEqual(found.map((f) => f.id), [`auto:emptyBack:knowledgeCard/${OID.card1}`]);
  assert.match(findingsPrompt(found), new RegExp(`card ${OID.card1}.*rub`));
  assert.match(findingsNote(found, { fixing: true }), /1 nález|1 finding/);
  assert.equal(turnFindings({ before, after, lang: "cs", dismissed: { [`auto:emptyBack:knowledgeCard/${OID.card1}`]: true } }).length, 0);
  assert.equal(turnFindings({ before, after: clone(before), lang: "cs" }).length, 0);
  const review = rulesReviewPrompt(changed);
  assert.match(review, /rules of the course/);
  assert.match(review, new RegExp(`- card ${OID.card1}`));
  assert.equal(rulesReviewPrompt([]), "");
});

async function project(rules) {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckturn-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  await pull({ dir: p.dir, client: fakeClient() });
  await writeFile(path.join(p.dir, "rules.md"), rules);
  return p.dir;
}

test("agent session: a request that changed the course is followed by one round of the check; the chat gets the note and one result at the end", async () => {
  const run = async ({ rules = "# Pravidla kurzu\n\n## Obecné\n\n- R-001 Zpětná vazba vysvětluje, proč je odpověď správná.\n", economy = false, change = (m) => { m.knowledgeCard[OID.card1].solution = { cs: "<uu5string/>Rub kartičky, který vysvětluje pojem celou větou." }; } } = {}) => {
    const dir = await project(rules);
    const prompts = [], events = [], efforts = [];
    let round = 0;
    const makeClaude = ({ onEvent }) => ({
      async send(text, model, o) {
        prompts.push(text); efforts.push(o.effort);
        if (++round === 1) { const m = await readModel(dir); change(m); await writeModel(dir, m); }
        await onEvent({ type: "text_delta", text: `kolo ${round}` });
        await onEvent({ type: "result", isError: false, text: "", usage: null });
      },
      stop() {},
    });
    const sessions = createAgentSessions({ emit: (ch, p) => ch === "agent:event" && events.push(p.ev), makeClaude });
    await sessions.send(dir, { prompt: "Uprav kartičku", economy, effort: "high" });
    return { prompts, events, efforts };
  };
  // rules and a change: the review of the rules
  const a = await run();
  assert.equal(a.prompts.length, 2);
  assert.deepEqual(a.efforts, ["high", "high"]); // the round of the check thinks as hard as the request
  assert.match(a.prompts[0], /APPLYING THE RULES/);
  assert.match(a.prompts[1], /rules of the course/);
  assert.match(a.prompts[1], new RegExp(`card ${OID.card1}`));
  assert.deepEqual(a.events.map((e) => e.type), ["text_delta", "note", "text_delta", "result"]);
  assert.match(a.events[1].text, /Kontrola pravidel|Rules check/);
  // Economy: no review, unless the checks without a model find something
  assert.equal((await run({ economy: true })).prompts.length, 1);
  const broken = await run({ economy: true, change: (m) => { m.knowledgeCard[OID.card1].solution = { cs: "<uu5string/>" }; } });
  assert.equal(broken.prompts.length, 2);
  assert.match(broken.prompts[1], /automatic checks/);
  assert.match(broken.prompts[1], /rules of the course\. Before/); // the check found something: the review goes in the same round
  assert.deepEqual(broken.events.map((e) => e.type), ["text_delta", "note", "text_delta", "note", "result"]); // the empty back stays: a note
  // no rules, nothing found: one round
  assert.equal((await run({ rules: "# Pravidla kurzu\n" })).prompts.length, 1);
  // Plan mode: no check
  const dir = await project("- R-001 x\n");
  let n = 0;
  await createAgentSessions({ makeClaude: ({ onEvent }) => ({ async send() { n++; await onEvent({ type: "result", isError: false, text: "" }); }, stop() {} }) }).send(dir, { prompt: "Plán", plan: true });
  assert.equal(n, 1);
});
