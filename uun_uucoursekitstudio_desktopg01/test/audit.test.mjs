// The check of a course: blind questions and their scoring, plain texts, checks without a model, findings going stale, and the runner
// with a fake agent (fact review with a proposal accepted through the API; a persona answering blind; the test simulated).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { blindQuestion, scoreAnswer, correctLetters, plainText, makeFinding, withStatus, personaFindings, readAudit, retireOldGuessable } from "../src/main/audit.mjs";
import { heuristicFindings } from "../src/main/auditHeuristics.mjs";
import { createAuditRunner, lessonsOfScope } from "../src/main/auditRunner.mjs";
import { createApi } from "../src/main/api.mjs";
import { createProject } from "../src/main/projects.mjs";
import { questionTemplate } from "../src/main/courseModel/edit.mjs";
import { simulateTest } from "../src/main/courseModel/stats.mjs";
import { normalizeCourse } from "../src/main/courseModel/normalize.mjs";
import { remoteCourse, fakeClient, OID, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";

const fresh = () => { const r = remoteCourse(); return normalizeCourse({ branch: r.branch, structure: r.structure, lessonContents: Object.values(r.lessonContents), tests: r.tests }).model; };

test("every question type: the key as letters scores correct, a wrong answer does not", () => {
  for (const type of ["T01", "T02", "T03", "T04", "T05", "T06", "T07", "T08", "T09"]) {
    const q = { oid: `x${type}`, ...questionTemplate(type, "cs") };
    if (type === "T06") q.answerList = [[{ cs: "A" }, { cs: "1" }], [{ cs: "B" }, { cs: "2" }], [{ cs: "C" }, { cs: "3" }]];
    const b = blindQuestion(q, "cs", "q1");
    assert.ok(b.text.length > 0, type);
    assert.equal(scoreAnswer(b.key, correctLetters(b.key)), true, `${type}: ${correctLetters(b.key)}`);
    const wrong = type === "T08" ? String(!q.correctAnswer) : type === "T06" ? "1-A, 2-A, 3-A" : type === "T03" || type === "T05" ? "A,B,C,D,E" : type === "T07" ? "A,A,A" : type === "T09" ? "Z,Z" : correctLetters(b.key) === "A" ? "B" : "A";
    assert.equal(scoreAnswer(b.key, wrong), false, `${type} wrong`);
  }
  // the student never sees which answer is first (= correct) in the stored order: the same question is shuffled the same way
  const q = { oid: "abc", ...questionTemplate("T02", "cs") };
  assert.deepEqual(blindQuestion(q, "cs", "q1").key, blindQuestion(q, "cs", "q9").key);
});

test("plainText reads nested rich texts of bricks", () => {
  const s = `<uu5string/><Uu5Bricks.Section style='<uu5json/>{"a":1}'><Uu5RichTextBricks.Block uu5String="<uu5string/>LoRaWAN <strong>třída A</strong> &amp; B"/></Uu5Bricks.Section>`;
  assert.equal(plainText(s), "LoRaWAN třída A & B");
});

test("checks without a model: duplicate task, longest correct answer, all of the above, empty back of a card", () => {
  const m = fresh();
  m.question[OID.q3] = { ...m.question[OID.q1], oid: OID.q3, usageList: [{ oid: OID.lesson3, type: "lesson" }] }; // same task as q1
  m.question[OID.q1] = { ...m.question[OID.q1], answerList: [{ cs: "<uu5string/>Jednotka, protože dvě poloviny dávají jeden celek" }, { cs: "2" }, { cs: "Všechny uvedené" }] };
  m.knowledgeCard[OID.card1].solution = { cs: "<uu5string/>" };
  const codes = heuristicFindings(m, "cs").map((f) => f.id.split(":")[1]);
  for (const c of ["duplicate", "longestCorrect", "allOf", "emptyBack"]) assert.ok(codes.includes(c), c);
  // signs are answers too: "+", "#", "*" and "−127 dB" / "127 dB" differ
  m.question[OID.q1] = { ...m.question[OID.q1], answerList: [{ cs: "+" }, { cs: "#" }, { cs: "*" }] };
  m.question[OID.q2] = { ...m.question[OID.q2], type: "T02", answerList: [{ cs: "<uu5string/>−127 dB" }, { cs: "<uu5string/>127 dB" }, { cs: "<uu5string/>-137 dB" }] };
  assert.ok(!heuristicFindings(m, "cs").some((f) => f.code === "sameAnswers"), "different signs are different answers");
  m.question[OID.q2].answerList[2] = { cs: "<uu5string/>-127 dB." };
  assert.ok(heuristicFindings(m, "cs").some((f) => f.code === "sameAnswers" && f.key === `question/${OID.q2}`), "the same answer written with another minus sign and a full stop");
});

test("a finding goes stale once its entity changes", () => {
  const m = fresh();
  const f = makeFinding(m.question[OID.q1], { runId: "r", key: `question/${OID.q1}`, category: "factual", claim: "x" });
  assert.equal(withStatus([f], { [`question/${OID.q1}`]: m.question[OID.q1] })[0].status, "open");
  assert.equal(withStatus([f], { [`question/${OID.q1}`]: { ...m.question[OID.q1], name: { cs: "jiné" } } })[0].status, "stale");
  assert.equal(withStatus([f], { [`question/${OID.q1}`]: { ...m.question[OID.q1], state: "onReview" } })[0].status, "open", "a change of state is not a change of content");
});

test("persona findings: too easy before, ambiguous after, Bloom off target, time over the limit", () => {
  const m = fresh();
  const persona = { id: "p", targetBloom: ["apply"] };
  const f = personaFindings({ [OID.q1]: { before: { correct: true, confidence: 0.9 }, after: { correct: false, confidence: 0.8, answer: "B", seconds: 120 }, bloom: "remember" } }, m, persona);
  assert.deepEqual(f.map((x) => x.category).sort(), ["ambiguous", "bloom", "time", "tooEasy"]);
});

test("persona findings: guessable only from a clue in the wording (info), not from reasoning or a lucky guess", () => {
  const m = fresh();
  const persona = { id: "p" };
  const sure = personaFindings({ [OID.q1]: { naive: { correct: true, confidence: 0.8, clue: "outlier", reasoning: "ostatní možnosti jsou kamera a router" }, before: { correct: true, confidence: 0.9 } } }, m, persona);
  assert.deepEqual(sure.map((x) => [x.category, x.severity]), [["guessable", "info"]]);
  assert.equal(sure[0].data.clue, "outlier");
  assert.match(sure[0].claim, /liší/);
  const reasoned = personaFindings({ [OID.q1]: { naive: { correct: true, confidence: 0.9, clue: "reasoning", reasoning: "energie je příkon krát čas" }, before: { correct: true, confidence: 0.9 } } }, m, persona);
  assert.deepEqual(reasoned.map((x) => x.category), ["tooEasy"], "worked out by reasoning is no flaw of the wording");
  const lucky = personaFindings({ [OID.q1]: { naive: { correct: true, confidence: 0.25, clue: "none" }, before: { correct: true, confidence: 0.9 } } }, m, persona);
  assert.deepEqual(lucky.map((x) => x.category), ["tooEasy"]);
});

test("guessable findings of the first control run (no kind of clue) are retired; new ones and decided ones stay", () => {
  const list = [
    { id: "a", category: "guessable", status: "open", data: {} },
    { id: "b", category: "guessable", status: "open", data: { clue: "grammar" } },
    { id: "c", category: "guessable", status: "rejected", data: {} },
    { id: "d", category: "tooEasy", status: "open", data: {} },
  ];
  assert.equal(retireOldGuessable(list), true);
  assert.deepEqual(list.map((f) => f.status), ["retired", "open", "rejected", "open"]);
  assert.equal(retireOldGuessable(list), false);
});

async function setup() {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckaudit-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const events = [];
  let script = null; // (prompt, tools) => calls of tools: the fake agent
  const tools = { list: [] };
  const fakeAgent = (o) => ({ onEvent: o.onEvent, turn: o.turn, async send(prompt) { await this.turn({}); await script(prompt, tools.list, this); }, stop() {} });
  const audits = createAuditRunner({ emit: (e, p2) => events.push([e, p2]), findClaude: async () => null, makeCodex: fakeAgent, makeClaude: fakeAgent, startHttp: async (t) => { tools.list = t; return { url: "http://x", close: async () => {} }; } });
  const agentState = { list: [{ provider: "codex", models: [] }] };
  const api = createApi({ root, auth: { status: async () => ({ signedIn: true, name: "Autor A", uuIdentity: "1-1" }) }, clientFor: () => fakeClient(remoteCourse()), audits, agentList: async () => agentState.list, emit: (e, p2) => events.push([e, p2]) });
  await api["course:pull"](p.dir);
  const call = (name, args) => tools.list.find((t) => t.name === name).handler(args, {});
  const until = async () => { for (let i = 0; i < 200 && !events.some(([e, x]) => e === "audit:progress" && x.end); i++) await new Promise((r) => setTimeout(r, 5)); };
  return { api, dir: p.dir, events, agentState, setScript: (fn) => { script = fn; events.length = 0; }, call, until };
}

test("fact review with a fake agent: a proposal that breaks the model is refused, a good one is recorded and accepted with undo", async () => {
  const { api, dir, setScript, call, until } = await setup();
  setScript(async (prompt) => {
    if (!prompt.includes(OID.lesson1)) return call("audit_lesson_done", { summary: "ok" });
    const bad = await call("audit_finding_add", { key: `question/${OID.q1}`, category: "wrongAnswer", severity: "error", claim: "x", explanation: "y", proposal: { answerList: [{ cs: "1" }] } });
    assert.equal(bad.isError, true);
    const foreign = await call("audit_finding_add", { key: `question/${OID.q1}`, category: "notCovered", severity: "warning", claim: "x", explanation: "y", proposal: { solution: { cs: "<uu5string/>karta" } } });
    assert.equal(foreign.isError, true, "a field of a card cannot be proposed for a question");
    assert.match(foreign.content[0].text, /separate finding/);
    await call("audit_finding_add", { key: `question/${OID.q1}`, category: "wrongAnswer", severity: "error", claim: "1/2 + 1/2 = 1", explanation: "Distraktor 1/4 je v pořádku.", sources: [{ url: "https://example.org" }], proposal: { name: { cs: "Sčítání polovin" } } });
    await call("audit_lesson_done", { summary: "1 nález" });
  });
  const r = await api["audit:run"](dir, { kind: "fact", scope: `topic/${OID.topic1}`, model: "codex:x" });
  assert.equal(r.total, 2);
  await until();
  const a = await api["audit:get"](dir);
  const f = a.findings.find((x) => x.origin === "fact");
  assert.equal(f.status, "open");
  assert.equal(a.runs.at(-1).status, "done");
  await api["audit:accept"](dir, f.id);
  assert.equal((await api["course:entity"](dir, `question/${OID.q1}`)).data.name.cs, "Sčítání polovin");
  assert.equal((await api["audit:get"](dir)).findings.find((x) => x.id === f.id).status, "accepted");
  await api["course:undo"](dir);
  assert.equal((await api["course:entity"](dir, `question/${OID.q1}`)).data.name.cs, "Otázka");
  const auto = (await api["audit:get"](dir)).findings.find((x) => x.origin === "auto");
  await api["audit:setStatus"](dir, auto.id, "rejected");
  assert.equal((await api["audit:get"](dir)).findings.find((x) => x.id === auto.id).status, "rejected");
});

test("persona with a fake agent: blind answers scored by the key, success per lesson, the final test simulated", async () => {
  const { api, dir, setScript, call, until } = await setup();
  const prompts = [];
  setScript(async (prompt, tools) => {
    prompts.push(prompt);
    const ids = [...prompt.matchAll(/^\[(q\d+)\]/gm)].map((m) => m[1]);
    if (tools.some((t) => t.name === "difficulty_rate")) { for (const id of ids) await call("difficulty_rate", { id, bloom: "understand", difficulty: 3, note: "ok" }); return; }
    if (/ZERO KNOWLEDGE/.test(prompt)) {
      assert.equal((await call("persona_answer", { id: ids[0], answer: "true", confidence: 0.8, seconds: 5, reasoning: "bez druhu vodítka" })).isError, true, "the control run must name the kind of clue");
      for (const id of ids) await call("persona_answer", { id, answer: "true", confidence: 0.8, seconds: 5, reasoning: "jediná možnost sedí", clue: "grammar" });
      return;
    }
    const after = /STUDIED/.test(prompt);
    if (after) assert.equal((await call("persona_answer", { id: ids[0], answer: "true", confidence: 0.5, seconds: 30, reasoning: "tipuji" })).isError, true, "after studying the persona must give the likelihood");
    if (!after) assert.equal((await call("persona_answer", { id: ids[0], answer: "A", confidence: 0.5, seconds: 30, reasoning: "tipuji" })).isError, true, "before studying the persona must say whether the student knows it");
    for (const id of ids) {
      // after studying the persona answers from the key it reads in the prompt? no: it answers "A" before, "true"/the right letter is unknown, so answer A always
      await call("persona_answer", { id, answer: after ? "true" : "A", confidence: 0.5, seconds: 30, reasoning: "tipuji", ...(after ? { likelihood: 1 } : { knows: "yes" }) });
    }
  });
  await api["audit:run"](dir, { kind: "persona", scope: "course", model: "codex:x" });
  await until();
  const a = await api["audit:get"](dir);
  assert.equal(a.runs.at(-1).status, "done");
  const pid = a.personas[0].id;
  const ans = a.answers[pid];
  assert.equal(Object.keys(ans).length, 3);
  assert.equal(ans[OID.q3].after.correct, true, "T08 'true' is the key of q3");
  assert.equal(ans[OID.q1].after.correct, false);
  assert.equal(ans[OID.q1].bloom, "understand");
  assert.equal(a.success[pid][OID.lesson3].after, 1);
  // the control run without knowledge: its own answers and share, and a finding for what the wording gives away
  assert.equal(ans[OID.q3].naive.correct, true);
  assert.equal(ans[OID.q3].before.correct, false, "the persona's own answers stay apart");
  assert.equal(a.success[pid][OID.lesson3].naive, 1);
  assert.ok(a.findings.some((f) => f.key === `question/${OID.q3}` && f.category === "guessable"));
  // before studying the persona does not see the lesson's name
  const before = prompts.filter((p) => /BEFORE STUDYING/.test(p));
  assert.ok(before.length && before.every((p) => /BEFORE STUDYING the lesson:/.test(p) && !/“/.test(p.split("\n")[0])));
  const stats = await api["course:stats"](dir);
  assert.equal(stats.persona, pid);
  assert.ok(stats.tests[0].sim && stats.tests[0].sim.answered === 3);
  assert.ok(stats.lessons.find((l) => l.oid === OID.lesson3).success === 1);
});

test("lessonsOfScope and simulateTest without answers", () => {
  const m = fresh();
  assert.deepEqual(lessonsOfScope(m, `block/${OID.block}`), [OID.lesson1, OID.lesson2, OID.lesson3]);
  assert.deepEqual(lessonsOfScope(m, `lesson/${OID.lesson2}`), [OID.lesson2]);
  assert.equal(simulateTest(m, OID.test1, {}), null);
  void readAudit;
});

test("a run can be stopped; a run left 'running' by a closed app shows as interrupted", async () => {
  const { api, dir, setScript, until } = await setup();
  let release;
  setScript(async () => { await new Promise((r) => { release = r; }); });
  await api["audit:run"](dir, { kind: "fact", scope: "course", model: "codex:x" });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal((await api["audit:get"](dir)).progress.total, 3, "the window that opens later sees where the run is");
  assert.equal(await api["audit:stop"](dir), true);
  release();
  await until();
  const a = await api["audit:get"](dir);
  assert.equal(a.runs.at(-1).status, "stopped");
  assert.equal(a.running, null);
  // a run the runner does not know is over
  const { updateAudit } = await import("../src/main/audit.mjs");
  await updateAudit(dir, (x) => { x.runs.push({ id: "ghost", kind: "fact", status: "running", total: 3, done: [] }); });
  assert.equal((await api["audit:get"](dir)).runs.find((r) => r.id === "ghost").status, "interrupted");
});

test("propose a fix from a finding: one proposal per item replaces the finding; nothing found leaves a note", async () => {
  const { api, dir, setScript, call, until } = await setup();
  const { updateAudit } = await import("../src/main/audit.mjs");
  await updateAudit(dir, (x) => { x.findings.push({ id: "src1", key: `question/${OID.q1}`, origin: "fact", category: "notCovered", severity: "warning", claim: "x", status: "open", fp: "zz", proposal: null }); });
  const twice = async () => {
    await call("audit_finding_add", { key: `question/${OID.q1}`, category: "notCovered", severity: "warning", claim: "a", explanation: "b", proposal: { name: { cs: "První" } } });
    await call("audit_finding_add", { key: `question/${OID.q1}`, category: "notCovered", severity: "warning", claim: "a2", explanation: "b2", proposal: { name: { cs: "Druhý" } } });
    await call("audit_lesson_done", { summary: "ok" });
  };
  setScript(twice);
  await api["audit:run"](dir, { kind: "fact", scope: `item/question/${OID.q1}`, model: "codex:x", fromFinding: "src1" });
  await until();
  let a = await api["audit:get"](dir);
  const made = a.findings.filter((f) => f.origin === "fact" && f.runId === a.runs.at(-1).id);
  assert.equal(made.length, 1, "a second finding for the same item replaces the first");
  assert.equal(made[0].proposal.name.cs, "Druhý");
  const src = a.findings.find((f) => f.id === "src1");
  assert.equal(src.status, "replaced");
  assert.deepEqual(src.replacedBy, [made[0].id]);
  // asked again: the older proposal for the same item gives way to the new one, so the list never doubles
  await updateAudit(dir, (x) => { x.findings.push({ id: "src3", key: `question/${OID.q1}`, origin: "fact", category: "notCovered", severity: "warning", claim: "again", status: "open", fp: "zz", proposal: null }); });
  setScript(twice);
  await api["audit:run"](dir, { kind: "fact", scope: `item/question/${OID.q1}`, model: "codex:x", fromFinding: "src3" });
  await until();
  a = await api["audit:get"](dir);
  assert.equal(a.findings.filter((f) => f.key === `question/${OID.q1}` && f.origin === "fact" && f.status === "open").length, 1);
  await updateAudit(dir, (x) => { x.findings.push({ id: "src2", key: `question/${OID.q2}`, origin: "fact", category: "ambiguous", severity: "info", claim: "y", status: "open", fp: "zz", proposal: null }); });
  setScript(async () => { await call("audit_lesson_done", { summary: "Kartička to už vysvětluje." }); });
  await api["audit:run"](dir, { kind: "fact", scope: `item/question/${OID.q2}`, model: "codex:x", fromFinding: "src2" });
  await until();
  a = await api["audit:get"](dir);
  assert.equal(a.findings.find((f) => f.id === "src2").agentNote, "noFix");
  assert.equal(a.findings.find((f) => f.id === "src2").agentReason, "Kartička to už vysvětluje.");
});

test("supersede: the newest proposal per item and problem stays open, older ones and the finding without a fix give way", async () => {
  const { supersede } = await import("../src/main/audit.mjs");
  const f = (id, at, proposal, category = "notCovered", key = "question/q") => ({ id, at, key, category, origin: "fact", status: "open", proposal });
  const list = [f("a", "2026-01-01", null), f("b", "2026-01-02", { name: { cs: "1" } }), f("c", "2026-01-03", { name: { cs: "2" } }), f("d", "2026-01-01", null, "language"), f("e", "2026-01-04", null)];
  assert.equal(supersede(list), true);
  assert.deepEqual(list.filter((x) => x.status === "open").map((x) => x.id), ["c", "d", "e"], "a finding newer than the fix (e) and another problem (d) stay");
  assert.equal(supersede(list), false);
});

test("clearUnrepeated: after a new lesson review, a stale finding not reported again closes; unchanged, repeated or reopened ones stay", async () => {
  const { clearUnrepeated, makeFinding } = await import("../src/main/audit.mjs");
  const before = { name: { cs: "staré" } }, after = { name: { cs: "nové" } }, other = { name: { cs: "jiná" } };
  const old = (key, category, e, extra = {}) => ({ ...makeFinding(e, { runId: "r1", key, category }), ...extra });
  const list = [
    old("question/a", "ambiguous", before), // changed, not repeated → cleared
    old("question/b", "ambiguous", before), // changed, repeated by the new run → stays (supersede decides)
    old("question/c", "ambiguous", other), // unchanged → stays
    old("question/d", "ambiguous", before, { keepOpen: true }), // reopened by the author → stays
    old("question/x", "ambiguous", before), // another lesson → stays
    makeFinding(after, { runId: "r2", key: "question/b", category: "ambiguous" }),
  ];
  const entities = { "question/a": after, "question/b": after, "question/c": other, "question/d": after, "question/x": after };
  assert.equal(clearUnrepeated(list, { runId: "r2", keys: ["question/a", "question/b", "question/c", "question/d"], entities }), true);
  assert.deepEqual(list.filter((f) => f.status === "cleared").map((f) => f.key), ["question/a"]);
  assert.equal(list[0].clearedBy, "r2");
  assert.equal(clearUnrepeated(list, { runId: "r2", keys: ["question/a"], entities }), false);
});

test("a proposal with a new card: accepting adds the card right before the question; the finding records what was done", async () => {
  const { api, dir, setScript, call, until } = await setup();
  setScript(async (prompt) => {
    if (!prompt.includes(OID.lesson1)) return call("audit_lesson_done", { summary: "ok" });
    await call("audit_finding_add", { key: `question/${OID.q2}`, category: "notCovered", severity: "warning", claim: "Lekce neučí desetinná čísla", explanation: "Přidat kartičku.", newCard: { name: "Polovina jako desetinné číslo", task: "Kolik je 1/2 desetinně?", solution: "<uu5string/>0,5" } });
    await call("audit_lesson_done", { summary: "1" });
  });
  await api["audit:run"](dir, { kind: "fact", scope: `lesson/${OID.lesson1}`, model: "codex:x" });
  await until();
  const f = (await api["audit:get"](dir)).findings.find((x) => x.newCard);
  assert.equal(f.newCard.lessonOid, OID.lesson1);
  assert.match(f.newCard.task, /^<uu5string\/>/);
  const r = await api["audit:accept"](dir, f.id);
  assert.match(r.createdCard, /^knowledgeCard\/local:/);
  const lesson = await api["course:lesson"](dir, OID.lesson1);
  const order = lesson.items.map((i) => i.data?.name?.cs ?? i.type);
  const ci = lesson.items.findIndex((i) => `knowledgeCard/${i.data.oid}` === r.createdCard), qi = lesson.items.findIndex((i) => i.data.oid === OID.q2);
  assert.equal(ci, qi - 1, `the card stands right before the question: ${order.join(" | ")}`);
  const after = (await api["audit:get"](dir)).findings.find((x) => x.id === f.id);
  assert.equal(after.status, "accepted");
  assert.equal(after.result.createdCard, r.createdCard);
});

test("a finding whose item was removed from the course is no longer open", () => {
  const m = fresh();
  const f = makeFinding(m.question[OID.q1], { runId: "r", key: `question/${OID.q1}`, category: "factual", claim: "x" });
  assert.equal(withStatus([f], {})[0].status, "gone");
  assert.equal(withStatus([{ ...f, status: "accepted" }], {})[0].status, "accepted", "a settled finding keeps its status");
});

test("without an agent a check does not start (and records no run); with one it does", async () => {
  const { api, dir, agentState } = await setup();
  agentState.list = [];
  assert.deepEqual(await api["agent:available"](), { any: false, claude: false, codex: false });
  await assert.rejects(api["audit:run"](dir, { kind: "fact", scope: "course", model: "codex:x" }), (e) => e.code === "noAgent");
  await assert.rejects(api["agent:send"](dir, { prompt: "x" }), (e) => e.code === "noAgent");
  assert.equal((await readAudit(dir)).runs.length, 0);
  // what needs no agent still works: the checks without a model, the report
  assert.ok(Array.isArray((await api["audit:get"](dir)).findings));
  assert.equal((await api["audit:report"](dir)).totals.checked, 0);
});

test("review report: a lesson reviewed by the agent is checked, an edit of its item makes it changed; comments, edits and who decided", async () => {
  const { api, dir, setScript, call, until } = await setup();
  setScript(async (prompt) => {
    if (prompt.includes(OID.lesson1)) await call("audit_finding_add", { key: `question/${OID.q1}`, category: "factual", severity: "warning", claim: "c", explanation: "e", proposal: { name: { cs: "Nový název" } } });
    await call("audit_lesson_done", { summary: "ok" });
  });
  await api["audit:run"](dir, { kind: "fact", scope: `lesson/${OID.lesson1}`, model: "codex:x" });
  await until();
  let r = await api["audit:report"](dir);
  const lesson = r.blocks.flatMap((b) => b.topics.flatMap((t) => t.lessons)).find((l) => l.oid === OID.lesson1);
  assert.equal(lesson.agent, "checked");
  assert.equal(r.findings.filter((x) => x.origin === "fact" && x.lessonOids.includes(OID.lesson1)).length, 1);
  assert.ok(lesson.findings.open >= 1, "with the checks without a model");
  assert.equal(r.totals.checked, 1);
  const f = r.findings.find((x) => x.origin === "fact");
  // a comment, an edited proposal (checked against the model), then accepted: who and when are kept
  const c = await api["audit:comment"](dir, f.id, "Souhlasím, jen jinak formulovat.");
  assert.equal(c.by.name, "Autor A");
  await api["audit:comment"](dir, "auto:x:y", "i u automatické kontroly");
  await assert.rejects(api["audit:editProposal"](dir, f.id, { proposal: { name: 42 } }));
  const ed = await api["audit:editProposal"](dir, f.id, { proposal: { name: { cs: "Upravený název" } } });
  assert.deepEqual(ed.originalProposal, { name: { cs: "Nový název" } });
  r = await api["audit:report"](dir);
  assert.equal(r.findings.find((x) => x.id === f.id).comments.length, 1);
  await api["audit:accept"](dir, f.id);
  assert.equal((await api["course:entity"](dir, `question/${OID.q1}`)).data.name.cs, "Upravený název");
  const g = (await api["audit:get"](dir)).findings.find((x) => x.id === f.id);
  assert.equal(g.statusBy.name, "Autor A");
  // the accepted fix changed an item of the lesson: the lesson is "changed since the check"
  r = await api["audit:report"](dir);
  assert.equal(r.blocks.flatMap((b) => b.topics.flatMap((t) => t.lessons)).find((l) => l.oid === OID.lesson1).agent, "changed");
  assert.equal(r.totals.accepted, 1);
  await api["audit:commentDelete"](dir, f.id, c.id);
  assert.equal((await api["audit:report"](dir)).findings.find((x) => x.id === f.id).comments, undefined);
});

test("comments on the course: kept in the project, in the report by lesson, cleared when sent", async () => {
  const { api, dir } = await setup();
  await api["notes:set"](dir, `question/${OID.q1}`, "Přeformulovat zadání", { label: "Otázka", where: "Zlomky" });
  await api["notes:set"](dir, `topic/${OID.topic1}`, "Chybí úvod");
  const notes = await api["notes:get"](dir);
  assert.equal(notes[`question/${OID.q1}`].by.name, "Autor A");
  const r = await api["audit:report"](dir);
  const l1 = r.blocks.flatMap((b) => b.topics.flatMap((t) => t.lessons)).find((l) => l.oid === OID.lesson1);
  assert.deepEqual(l1.notes.map((n) => n.note), ["Přeformulovat zadání"]);
  assert.equal(r.otherNotes[0].note, "Chybí úvod");
  assert.equal(r.totals.notes, 2);
  await api["notes:clear"](dir, [`question/${OID.q1}`]);
  assert.deepEqual(Object.keys(await api["notes:get"](dir)), [`topic/${OID.topic1}`]);
});

test("persona before studying: what the student does not know counts as a blind guess, not the model's knowledge", async () => {
  const { beforeAnswer, beforeCredit, guessChance } = await import("../src/main/audit.mjs");
  const own = { answer: "B", correct: true, confidence: 0.9, seconds: 20, reasoning: "AppSKey šifruje data." };
  // the control run is the same model: right, but not from the wording – it must not make the persona right
  const naiveKnows = { answer: "B", correct: true, clue: "reasoning", confidence: 0.9 };
  const naiveWording = { answer: "B", correct: true, clue: "repeatedWords", confidence: 0.8 };
  const no = beforeAnswer({ ...own, knows: "no" }, naiveKnows);
  assert.equal(no.correct, false);
  assert.equal(no.own, "B");
  assert.ok(no.confidence <= 0.25);
  assert.equal(beforeAnswer({ ...own, knows: "no" }, naiveWording).correct, true);
  assert.equal(beforeCredit({ before: no, naive: naiveKnows }, 0.25), 0.25, "a blind guess of one of four");
  assert.equal(beforeCredit({ before: beforeAnswer({ ...own, knows: "no" }, naiveWording), naive: naiveWording }, 0.25), 1, "given away by the wording");
  assert.equal(beforeCredit({ before: beforeAnswer({ ...own, knows: "partly" }, naiveKnows), naive: naiveKnows }, 0.25), 0.5);
  assert.equal(beforeCredit({ before: { ...own, knows: "yes" }, naive: naiveKnows }, 0.25), 1);
  assert.equal(beforeCredit({ before: { ...own } }, 0.25), 1, "older answers without knows count as answered");
  // older stored answers of the first fix (knows "no", correct taken from the control run) count by the new rule too
  assert.equal(beforeCredit({ before: { answer: "B", correct: true, knows: "no", guessed: true }, naive: naiveKnows }, 0.25), 0.25);
  assert.equal(guessChance({ type: "T02", answerList: [1, 2, 3, 4] }), 0.25);
  assert.equal(guessChance({ type: "T08" }), 0.5);
  assert.equal(guessChance({ type: "T07", answerList: [1, 2, 3] }), 1 / 6);
});

test("persona after studying counts by the likelihood the student gets it right, never below before studying", async () => {
  const { afterCredit } = await import("../src/main/audit.mjs");
  const naive = { answer: "B", correct: true, clue: "reasoning", confidence: 0.9 };
  const knowsNot = { answer: "", correct: false, knows: "no", guessed: true };
  assert.equal(afterCredit({ naive, before: knowsNot, after: { answer: "B", correct: true, likelihood: 0.7 } }, 0.25), 0.7);
  assert.equal(afterCredit({ naive, before: knowsNot, after: { answer: "C", correct: false, likelihood: 0.7 } }, 0.25), 0.25, "the cards do not carry it: as before studying");
  assert.equal(afterCredit({ naive, before: { answer: "B", correct: true, knows: "yes" }, after: { answer: "B", correct: true, likelihood: 0.6 } }, 0.25), 1, "never below before studying");
  assert.equal(afterCredit({ after: { answer: "B", correct: true } }, 0.25), 1, "older answers without likelihood count as answered");
});

test("translation review with a fake agent: the pairs of the lesson go to the agent, a fix by path changes only the translation and is accepted", async () => {
  const { api, dir, setScript, call, until } = await setup();
  await assert.rejects(api["audit:run"](dir, { kind: "translation", scope: `lesson/${OID.lesson1}`, model: "codex:x", lang: "cs" }), /language of the translation/);
  const prompts = [];
  setScript(async (prompt) => {
    prompts.push(prompt);
    const unknown = await call("translation_finding_add", { key: `question/${OID.q1}`, category: "translation", severity: "warning", claim: "x", explanation: "y", texts: { nope: "x" } });
    assert.equal(unknown.isError, true);
    const outside = await call("translation_finding_add", { key: "question/000000000000000000000000", category: "translation", severity: "warning", claim: "x", explanation: "y" });
    assert.equal(outside.isError, true, "only the entities of the lesson");
    await call("translation_finding_add", { key: `question/${OID.q1}`, category: "translation", severity: "warning", claim: "Chybí překlad názvu.", explanation: "Název není přeložený.", texts: { name: "Adding halves" } });
    await call("audit_lesson_done", { summary: "1 nález" });
  });
  await api["audit:run"](dir, { kind: "translation", scope: `lesson/${OID.lesson1}`, model: "codex:x", lang: "en" });
  await until();
  assert.match(prompts[0], /source cs → translation en/);
  assert.match(prompts[0], new RegExp(`question/${OID.q1}`));
  assert.match(prompts[0], /\(MISSING\)/);
  const a = await api["audit:get"](dir);
  const f = a.findings.find((x) => x.origin === "translation");
  assert.equal(f.category, "translation");
  assert.deepEqual(f.data, { lessonOid: OID.lesson1, from: "cs", to: "en" });
  assert.deepEqual(Object.keys(f.proposal), ["name"]);
  assert.equal(a.runs.at(-1).sourceLang, "cs");
  const csName = (await api["course:entity"](dir, `question/${OID.q1}`)).data.name.cs;
  await api["audit:accept"](dir, f.id);
  const q = (await api["course:entity"](dir, `question/${OID.q1}`)).data;
  assert.deepEqual(q.name, { cs: csName, en: "Adding halves" });
});

test("automatic check: a text missing in another language of the course; a warning only when students see that language", () => {
  const m = { course: { languages: ["cs", "en"], publishedLanguages: ["cs"] }, question: {}, knowledgeCard: {
    c1: { oid: "c1", name: { cs: "Karta", en: "Card" }, task: { cs: "<uu5string/>Líc", en: "<uu5string/>Front" }, solution: { cs: "<uu5string/>Dost dlouhý rub kartičky s vysvětlením." } },
  } };
  const f = heuristicFindings(m, "cs").filter((x) => x.category === "translation");
  assert.equal(f.length, 1);
  assert.equal(f[0].id, "auto:missingTranslation-en:knowledgeCard/c1");
  assert.equal(f[0].severity, "info");
  assert.deepEqual(f[0].data.paths, ["solution"]);
  m.course.publishedLanguages = ["cs", "en"];
  assert.equal(heuristicFindings(m, "cs").find((x) => x.category === "translation").severity, "warning");
});
