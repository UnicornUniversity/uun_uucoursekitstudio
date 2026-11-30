import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeCourse, entityMap, courseTree } from "../src/main/courseModel/normalize.mjs";
import { validateEntity, QUESTION_TYPES } from "../src/main/courseModel/schemas.mjs";
import * as E from "../src/main/courseModel/edit.mjs";
import { remoteCourse, OID } from "./fixtures/remoteCourse.mjs";

const fresh = () => { const r = remoteCourse(); return normalizeCourse({ branch: r.branch, structure: r.structure, lessonContents: Object.values(r.lessonContents), tests: r.tests }).model; };
const allValid = (m) => { for (const [k, e] of Object.entries(entityMap(m))) { const r = validateEntity(k.split("/")[0], e); assert.ok(r.ok, `${k}: ${JSON.stringify(r.issues)}`); } };

test("adding structure keeps the order lists and parent references", () => {
  const m = fresh();
  const b = E.addBlock(m, { name: "Geometrie" });
  const t = E.addTopic(m, b, { name: "Úhly" });
  const l = E.addLesson(m, t, { name: "Pravý úhel" });
  assert.match(b, /^local:/);
  assert.deepEqual(m.course.blockOidList.at(-1), b);
  assert.deepEqual(m.block[b].topicOidList, [t]);
  assert.equal(m.topic[t].blockOid, b);
  assert.deepEqual(m.topic[t].lessonOidList, [l]);
  assert.equal(m.lesson[l].topicOid, t);
  assert.equal(courseTree(m).blocks.at(-1).topics[0].lessons[0].name.cs, "Pravý úhel");
  allValid(m);
});

test("every question type starts from a template that passes the schema", () => {
  const m = fresh();
  for (const type of Object.keys(QUESTION_TYPES)) {
    const q = E.addQuestion(m, OID.lesson3, type);
    assert.deepEqual(m.question[q].usageList, [{ oid: OID.lesson3, type: "lesson" }]);
    assert.ok(validateEntity("question", m.question[q]).ok, type);
  }
  assert.equal(m.lesson[OID.lesson3].itemList.length, 1 + Object.keys(QUESTION_TYPES).length);
  assert.throws(() => E.addQuestion(m, OID.lesson3, "T99"), /Unknown/);
});

test("cards: add at an index, link to another lesson, unlink deletes an orphan only", () => {
  const m = fresh();
  const c = E.addCard(m, OID.lesson2, { index: 0, name: "Desetinná čárka" });
  assert.deepEqual(m.lesson[OID.lesson2].itemList[0], { oid: c, type: "knowledgeCard" });
  assert.equal(E.linkItem(m, OID.lesson3, "knowledgeCard", c), true);
  assert.equal(E.linkItem(m, OID.lesson3, "knowledgeCard", c), false, "no duplicate");
  assert.deepEqual(m.knowledgeCard[c].lessonOidList, [OID.lesson2, OID.lesson3]);
  assert.deepEqual(E.unlinkItem(m, OID.lesson2, c), { deleted: false });
  assert.deepEqual(m.knowledgeCard[c].lessonOidList, [OID.lesson3]);
  assert.deepEqual(E.unlinkItem(m, OID.lesson3, c), { deleted: true });
  assert.equal(m.knowledgeCard[c], undefined);
  allValid(m);
});

test("a shared question survives unlinking from one lesson and leaves tests when deleted", () => {
  const m = fresh();
  m.test[OID.test1].priorityRanges[0].questionList = [OID.q2];
  assert.deepEqual(E.unlinkItem(m, OID.lesson2, OID.q2), { deleted: false });
  assert.deepEqual(m.question[OID.q2].usageList, [{ oid: OID.lesson1, type: "lesson" }]);
  assert.deepEqual(E.unlinkItem(m, OID.lesson1, OID.q2), { deleted: true });
  assert.deepEqual(m.test[OID.test1].priorityRanges[0].questionList, []);
});

test("move reorders within the parent and clamps at the ends", () => {
  const m = fresh();
  assert.equal(E.move(m, "topic", OID.topic2, -1), 0);
  assert.deepEqual(m.block[OID.block].topicOidList, [OID.topic2, OID.topic1]);
  assert.equal(E.move(m, "topic", OID.topic2, -5), 0);
  assert.equal(E.move(m, "question", OID.q1, 1, { lessonOid: OID.lesson1 }), 2);
  assert.deepEqual(m.lesson[OID.lesson1].itemList.map((i) => i.oid), [OID.card1, OID.q2, OID.q1]);
  E.reparent(m, "lesson", OID.lesson2, OID.topic2);
  assert.deepEqual(m.topic[OID.topic2].lessonOidList, [OID.lesson3, OID.lesson2]);
  assert.equal(m.lesson[OID.lesson2].topicOid, OID.topic2);
});

test("removing a topic removes its lessons and the items only they used; test ranges are cleared", () => {
  const m = fresh();
  const deleted = E.removeStructure(m, "topic", OID.topic2);
  assert.deepEqual(deleted.sort(), [`lesson/${OID.lesson3}`, `question/${OID.q3}`, `topic/${OID.topic2}`].sort());
  assert.deepEqual(m.block[OID.block].topicOidList, [OID.topic1]);
  assert.equal(m.test[OID.test1].priorityRanges[0].endPoint, null);
  const all = E.removeStructure(m, "block", OID.block);
  assert.ok(all.includes(`question/${OID.q2}`) && all.includes(`knowledgeCard/${OID.card1}`));
  assert.deepEqual(m.course.blockOidList, []);
  assert.deepEqual(Object.keys(m.question), []);
});

test("update keeps the oid and the references owned by the structure", () => {
  const m = fresh();
  E.updateEntity(m, `lesson/${OID.lesson1}`, { name: { cs: "Zlomky II" }, itemList: [], topicOid: "x", oid: "y" });
  assert.equal(m.lesson[OID.lesson1].oid, OID.lesson1);
  assert.equal(m.lesson[OID.lesson1].topicOid, OID.topic1);
  assert.equal(m.lesson[OID.lesson1].itemList.length, 3, "items change only through add / move / unlink");
  E.updateEntity(m, `question/${OID.q1}`, { ...m.question[OID.q1], usageList: [] });
  assert.equal(m.question[OID.q1].usageList.length, 1);
  E.updateEntity(m, "course", { ...m.course, name: { cs: "Nový název" }, blockOidList: [] });
  assert.deepEqual(m.course.blockOidList, [OID.block]);
  assert.throws(() => E.updateEntity(m, "lesson/nope", {}), /does not exist/);
});

test("placeholders of new questions follow the language", () => {
  assert.equal(E.questionTemplate("T02", "en").instruction.en, "<uu5string/>Choose the correct answer.");
  assert.equal(E.questionTemplate("T02", "cs").instruction.cs, "<uu5string/>Vyberte správnou odpověď.");
  for (const t of Object.keys(QUESTION_TYPES)) assert.ok(validateEntity("question", { oid: "local:x", ...E.questionTemplate(t, "en") }).ok, t);
});

test("addTest custom: place, category, limit and hidden share as chosen", async () => {
  const { addTest } = await import("../src/main/courseModel/edit.mjs");
  const model = { course: { trialTestOidList: [], blockOidList: [] }, block: {}, topic: {}, lesson: {}, knowledgeCard: {}, question: {}, test: {} };
  const a = addTest(model, { kind: "custom", lang: "cs", custom: { place: "hidden", category: "scanTest", limitType: "testLimit", hiddenShare: 40 } });
  assert.equal(model.test[a].hideTest, true);
  assert.equal(model.test[a].category, "scanTest");
  assert.equal(model.test[a].limitType, "testLimit");
  assert.equal(model.test[a].priorityRanges[0].hiddenQuestionsShare, 40);
  assert.deepEqual(model.course.trialTestOidList, []);
  const b = addTest(model, { kind: "custom", name: "Vstupní test", lang: "cs", custom: { place: "trial" } });
  assert.deepEqual(model.course.trialTestOidList, [b]);
  assert.equal(model.test[b].hideTest, false);
  assert.equal(model.test[b].category, undefined);
  assert.equal(model.test[b].name.cs, "Vstupní test");
  assert.throws(() => addTest(model, { kind: "custom", custom: { category: "checkpoint" } }));
});
