// Translation of a course: the texts of each entity by path, what is missing in a language, writing one language without touching the others.
import { test } from "node:test";
import assert from "node:assert/strict";
import { textSlots, missingIn, setTranslation, missingTranslations, lessonPairs } from "../src/main/courseModel/translation.mjs";

const q = {
  oid: "q1", type: "T06", name: { cs: "Páry" }, task: { cs: "<uu5string/>Spojte", en: "<uu5string/>Match" },
  instruction: { cs: "Vyberte", en: "Choose", uk: "Оберіть" }, successFeedback: { cs: null },
  answerList: [[{ cs: "a" }, { cs: "b" }], [{ cs: "c", en: "c" }, { cs: "d" }]], usageList: [{ type: "lesson", oid: "l1" }],
};
const t4 = { oid: "q2", type: "T04", name: { cs: "Obrázky" }, answerList: [{ desc: { cs: "Libuše" }, imageOid: { cs: "6b1ffb3d70f408bb040b1003" } }] };

test("the texts of an entity by path: LSI maps, also inside the answers; ids of pictures are not texts", () => {
  assert.deepEqual(textSlots("question", q).map((s) => s.path), ["name", "task", "instruction", "successFeedback", "answerList.0.0", "answerList.0.1", "answerList.1.0", "answerList.1.1"]);
  assert.deepEqual(textSlots("question", t4).map((s) => s.path), ["name", "answerList.0.desc"]);
});

test("missing in a language: a text the source has and the target has not", () => {
  assert.deepEqual(missingIn("question", q, "cs", "en"), ["name", "answerList.0.0", "answerList.0.1", "answerList.1.1"]);
  assert.deepEqual(missingIn("question", t4, "cs", "en"), ["name", "answerList.0.desc"]);
});

test("writing a translation changes only the target language and refuses unknown paths", () => {
  const { entity, unknown } = setTranslation("question", q, "en", { name: "Pairs", "answerList.0.0": "a", "answerList.1.1": "d", nope: "x" });
  assert.deepEqual(unknown, ["nope"]);
  assert.deepEqual(entity.name, { cs: "Páry", en: "Pairs" });
  assert.deepEqual(entity.answerList[0][0], { cs: "a", en: "a" });
  assert.deepEqual(entity.answerList[1][1], { cs: "d", en: "d" });
  assert.deepEqual(entity.task, q.task);
  assert.deepEqual(q.name, { cs: "Páry" }, "the original stays");
  const p = setTranslation("question", t4, "en", { "answerList.0.desc": "Libuše" }).entity;
  assert.deepEqual(p.answerList[0], { desc: { cs: "Libuše", en: "Libuše" }, imageOid: { cs: "6b1ffb3d70f408bb040b1003" } });
});

test("missing translations of a course by lesson, and the pairs of a lesson for the review", () => {
  const model = {
    course: { oid: "c", name: { cs: "Kurz" }, languages: ["cs", "en"], primaryLanguage: "cs", blockOidList: ["b1"] },
    block: { b1: { oid: "b1", name: { cs: "Blok", en: "Block" }, topicOidList: ["t1"] } },
    topic: { t1: { oid: "t1", name: { cs: "Téma" }, blockOid: "b1", lessonOidList: ["l1"] } },
    lesson: { l1: { oid: "l1", name: { cs: "Lekce" }, topicOid: "t1", itemList: [{ type: "question", oid: "q1" }] } },
    knowledgeCard: {}, question: { q1: q }, test: {},
  };
  const r = missingTranslations(model, { from: "cs", to: "en" });
  assert.equal(r.total, 1 + 1 + 1 + 4);
  assert.deepEqual(r.structure.map((x) => x.key), ["course", "topic/t1"]);
  assert.deepEqual(r.lessons, [{ lessonOid: "l1", name: "Lekce", missing: 5 }]);
  const pairs = lessonPairs(model, "l1", { from: "cs", to: "en" });
  assert.deepEqual(pairs.map((p) => p.key), ["lesson/l1", "question/q1"]);
  assert.deepEqual(pairs[1].texts.find((x) => x.path === "task"), { path: "task", from: "<uu5string/>Spojte", to: "<uu5string/>Match" });
  assert.equal(pairs[1].texts.find((x) => x.path === "name").to, null);
});
