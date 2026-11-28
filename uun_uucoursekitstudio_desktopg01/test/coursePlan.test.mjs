import { test } from "node:test";
import assert from "node:assert/strict";
import { extractPlan, isPlanAnswer, countPlan, updateNode, addChild, removeNode, moveNode, answerMessage, approvalMessage } from "../src/renderer/src/coursePlan.js";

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
  assert.deepEqual(countPlan(r.plan), { blocks: 1, topics: 1, lessons: 1, cards: 1, questions: 1 });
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
