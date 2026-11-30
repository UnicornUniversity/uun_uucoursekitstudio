import { test } from "node:test";
import assert from "node:assert/strict";
import { drawTest } from "../src/main/courseModel/stats.mjs";

// a course of one block, one topic and two lessons; lesson A has 4 visible + 2 hidden questions, lesson B 3 visible
function model() {
  const q = (oid, hidden = false) => ({ oid, type: "T02", state: "active", hiddenQuestion: hidden });
  const question = Object.fromEntries(["a1", "a2", "a3", "a4", "b1", "b2", "b3"].map((o) => [o, q(o)]).concat([["ah1", q("ah1", true)], ["ah2", q("ah2", true)]]));
  return {
    course: { blockOidList: ["B"] }, block: { B: { oid: "B", topicOidList: ["T"] } }, topic: { T: { oid: "T", lessonOidList: ["LA", "LB"] } },
    lesson: { LA: { oid: "LA", itemList: ["a1", "a2", "a3", "a4", "ah1", "ah2"].map((oid) => ({ type: "question", oid })) }, LB: { oid: "LB", itemList: ["b1", "b2", "b3"].map((oid) => ({ type: "question", oid })) } },
    question,
    test: { X: { oid: "X", maxQuestionNumber: 5, shuffleQuestions: false, mandatoryQuestionList: ["b3"], priorityRanges: [{ startPoint: "LA", endPoint: "LB", priority: 100, hiddenQuestionsShare: 40, mandatoryQuestionList: [] }] } },
  };
}

test("a test run draws by the rules: the mandatory question, the share of hidden ones, no question twice", () => {
  for (let seed = 1; seed < 30; seed++) {
    let s = seed; const random = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
    const { questions, short } = drawTest(model(), "X", { random });
    const oids = questions.map((q) => q.oid);
    assert.equal(oids.length, 5);
    assert.ok(oids.includes("b3"), "the mandatory question is in");
    assert.equal(new Set(oids).size, 5);
    assert.equal(oids.filter((o) => o.startsWith("ah")).length, 2, "40 % of 5 hidden");
    assert.equal(short, 0);
    assert.equal(questions.find((q) => q.oid === "a1")?.lessonOid ?? "LA", "LA");
  }
});

test("a range with too few questions gives what it has and says how many are missing", () => {
  const m = model(); m.test.X.maxQuestionNumber = 20; m.test.X.mandatoryQuestionList = [];
  const { questions, short } = drawTest(m, "X", { random: () => 0.5 });
  assert.equal(questions.length, 9);
  assert.equal(short, 11);
});
