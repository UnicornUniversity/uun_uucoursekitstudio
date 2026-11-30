import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizePlan, extractPlan, isPlanAnswer, countPlan, updateNode, addChild, removeNode, moveNode, answerMessage, approvalMessage } from "../src/renderer/src/coursePlan.js";

const ANSWER = `# Kurz Linux pro VŠ

Navrhuji 2 bloky.

\`\`\`course-plan
{ "blocks": [ { "name": "Základy", "topics": [ { "name": "Shell", "lessons": [ { "name": "Příkazová řádka", "goal": "Orientace v shellu", "items": [ { "type": "card", "name": "Co je shell" }, { "type": "T02", "name": "Prompt" } ] } ] } ] } ] }
\`\`\`

\`\`\`course-questions
{ "questions": [ { "id": "q1", "header": "Úroveň", "question": "Jak pokročilí jsou studenti?", "options": [ { "label": "Začátečníci (Doporučeno)" }, "Pokročilí" ] } ] }
\`\`\`

Mám plán provést?`;

test("the plan and the questions are cut out of the answer", () => {
  const r = extractPlan(ANSWER);
  assert.equal(r.title, "Kurz Linux pro VŠ");
  assert.equal(r.text, "Navrhuji 2 bloky.\n\nMám plán provést?");
  assert.deepEqual(countPlan(r.plan), { blocks: 1, topics: 1, lessons: 1, cards: 1, questions: 1, hidden: 0, tests: 0 });
  assert.deepEqual(r.questions[0].options.map((o) => o.label), ["Začátečníci (Doporučeno)", "Pokročilí"]);
  assert.ok(isPlanAnswer(ANSWER) && !isPlanAnswer("Jen otázka?"));
});

test("editing the structure by paths", () => {
  let p = extractPlan(ANSWER).plan;
  p = updateNode(p, [0, 0, 0], { name: "Shell v praxi" });
  p = addChild(p, [0, 0, 0]);
  p = moveNode(p, [0, 0, 0, 2], -1);
  assert.deepEqual(p.blocks[0].topics[0].lessons[0].items.map((i) => i.type), ["card", "T02", "T02"]);
  assert.equal(p.blocks[0].topics[0].lessons[0].items[1].name, "Nová otázka");
  p = removeNode(p, [0, 0, 0, 0]);
  assert.equal(p.blocks[0].topics[0].lessons[0].items.length, 2);
  p = addChild(p, []);
  assert.equal(p.blocks[1].name, "Nový blok");
});

test("answers and approval go back to the agent with the edits", () => {
  const r = extractPlan(ANSWER);
  const entry = { ...r, original: { text: r.text, plan: r.plan }, answers: { q1: { choices: ["Začátečníci (Doporučeno)"] } } };
  assert.match(answerMessage(entry), /- Úroveň: Jak pokročilí jsou studenti\? → Začátečníci \(Doporučeno\)/);
  assert.match(approvalMessage(entry), /^Plán schválen: proveď ho přesně/);
  const edited = { ...entry, plan: updateNode(r.plan, [0], { name: "Úvod" }) };
  const m = approvalMessage(edited);
  assert.match(m, /Autor plán upravil/);
  assert.match(m, /"name": "Úvod"/);
});

test("a plan written as a Markdown outline becomes a structure", async () => {
  const { parseOutline } = await import("../src/renderer/src/coursePlan.js");
  const md = `**Block 5 – Advanced LoRaWAN [src 08]**\n\n**Topic 5.1 – Frames and Radio Resources**\n\n**L18 Data frame structure and replay protection**\n\n*Cíl: rozebrat datový rámec a vysvětlit roli čítačů.*\n\n- K: Frame fields → MHDR, FHDR, MIC.\n- Q T02: Watchdog for 1800 s → 3600 s\n- Q T07: ui-base → ui-page → widget.`;
  const p = parseOutline(md);
  assert.equal(p.blocks[0].name, "Advanced LoRaWAN");
  assert.equal(p.blocks[0].topics[0].name, "Frames and Radio Resources");
  const l = p.blocks[0].topics[0].lessons[0];
  assert.equal(l.name, "Data frame structure and replay protection");
  assert.equal(l.goal, "rozebrat datový rámec a vysvětlit roli čítačů.");
  assert.deepEqual(l.items.map((i) => [i.type, i.name]), [["card", "Frame fields"], ["T02", "Watchdog for 1800 s"], ["T07", "ui-base"]]);
  assert.equal(parseOutline("Jen text bez lekcí"), null);
});

test("drag and drop: move within a list, to another parent, into an empty one", async () => {
  const { moveTo } = await import("../src/renderer/src/coursePlan.js");
  const P = { blocks: [{ name: "B1", topics: [{ name: "T1", lessons: [{ name: "L1", items: [] }, { name: "L2", items: [] }, { name: "L3", items: [] }] }, { name: "T2", lessons: [] }] }] };
  const names = (p, t) => p.blocks[0].topics[t].lessons.map((l) => l.name);
  assert.deepEqual(names(moveTo(P, [0, 0, 0], [0, 0, 2], "after"), 0), ["L2", "L3", "L1"]);
  assert.deepEqual(names(moveTo(P, [0, 0, 2], [0, 0, 0], "before"), 0), ["L3", "L1", "L2"]);
  const into = moveTo(P, [0, 0, 1], [0, 1], "into");
  assert.deepEqual([names(into, 0), names(into, 1)], [["L1", "L3"], ["L2"]]);
  assert.equal(moveTo(P, [0, 0, 0], [0], "before"), P, "levels must match");
});

test("revision collects the comments and leaves them out of the structure", async () => {
  const { revisionMessage, planComments, approvalMessage } = await import("../src/renderer/src/coursePlan.js");
  const plan = { blocks: [{ name: "B", topics: [{ name: "T", lessons: [{ name: "Shell", goal: "", items: [{ type: "T02", name: "ls", comment: "Spíš T03" }], comment: "Příliš dlouhá" }] }] }] };
  assert.equal(planComments(plan).length, 2);
  const m = revisionMessage({ plan }, "Méně teorie");
  assert.match(m, /- Lekce „Shell“: Příliš dlouhá/);
  assert.match(m, /- Položka „ls“ \(lekce Shell\): Spíš T03/);
  assert.match(m, /Obecně: Méně teorie/);
  assert.doesNotMatch(m.split("Aktuální struktura")[1], /comment/);
  const orig = JSON.parse(JSON.stringify(plan, (k, v) => (k === "comment" ? undefined : v)));
  assert.match(approvalMessage({ plan, original: { plan: orig, text: "" }, text: "", questions: [] }), /^Plán schválen: proveď/, "comments alone are not an edit");
});

test("a revision sent only as a table of renames keeps the structure and renames it", async () => {
  const { inheritStructure } = await import("../src/renderer/src/coursePlan.js");
  const prev = { blocks: [{ name: "B", topics: [{ name: "T", lessons: [{ name: "LPWAN, LoRa and LoRaWAN", goal: "", items: [] }, { name: "Device classes A, B and C", goal: "", items: [] }] }] }] };
  const md = "| # | Současný název | Nový název |\n|---|---|---|\n| L1 | LPWAN, LoRa and LoRaWAN | **What LoRaWAN Is and When to Use It** |";
  const p = inheritStructure(md, prev);
  assert.equal(p.blocks[0].topics[0].lessons[0].name, "What LoRaWAN Is and When to Use It");
  assert.equal(p.blocks[0].topics[0].lessons[0].change, "modify");
  assert.equal(p.blocks[0].topics[0].lessons[1].name, "Device classes A, B and C");
});

test("a proposed plan carried out by a message in Agent mode is approved", async () => {
  const { plansFromHistory } = await import("../src/renderer/src/coursePlan.js");
  const plan = { kind: "plan", title: "P", text: "", plan: null, questions: [], state: "proposed" };
  const waiting = [{ kind: "user", plan: true, text: "navrhni" }, plan, { kind: "user", plan: true, text: "uprav" }];
  assert.equal(plansFromHistory(waiting), waiting, "nothing carried out: unchanged");
  const done = plansFromHistory([...waiting.slice(0, 2), { kind: "user", plan: false, text: "Carry out the plan." }, { kind: "steps", steps: [] }]);
  assert.equal(done[1].state, "approved");
});

test("a plan keeps hidden questions and the planned tests", () => {
  const p = normalizePlan({ blocks: [{ name: "B", topics: [{ name: "T", lessons: [{ name: "L", items: [{ type: "T02", name: "Q", hidden: true }] }] }] }], tests: [{ kind: "exam", name: "Zkouška", questions: 30, minutes: 15, limit: "time", hiddenShare: 30 }, { kind: "nonsense", name: "X" }] });
  assert.equal(p.blocks[0].topics[0].lessons[0].items[0].hidden, true);
  assert.deepEqual(p.tests[0], { kind: "exam", name: "Zkouška", questions: 30, minutes: 15, limit: "time", hiddenShare: 30 });
  assert.equal(p.tests[1].kind, "checkpoint");
  assert.deepEqual(countPlan(p), { blocks: 1, topics: 1, lessons: 1, cards: 0, questions: 1, hidden: 1, tests: 2 });
});
