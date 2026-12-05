// Tests in the course: kinds, presets, linking, ranges, hidden questions and the checks of a test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeCourse, entityMap } from "../src/main/courseModel/normalize.mjs";
import { validateEntity } from "../src/main/courseModel/schemas.mjs";
import * as E from "../src/main/courseModel/edit.mjs";
import { testKindOf } from "../src/main/courseModel/testKinds.mjs";
import { checkTest, checkTests, testRanges, rangeNeeds, hiddenShortfall, lessonOrder } from "../src/main/courseModel/testCheck.mjs";
import { remoteCourse, OID } from "./fixtures/remoteCourse.mjs";

const fresh = () => { const r = remoteCourse(); return normalizeCourse({ branch: r.branch, structure: r.structure, lessonContents: Object.values(r.lessonContents), tests: r.tests }).model; };
const allValid = (m) => { for (const [k, e] of Object.entries(entityMap(m))) { const r = validateEntity(k.split("/")[0], e); assert.ok(r.ok, `${k}: ${JSON.stringify(r.issues)}`); } };
const codes = (issues) => issues.map((i) => i.code);

/** The certification exam of IoT Essentials as uuCourseKit returns it (business fields). */
const BIOT = { name: { cs: "UUN Certifikační zkouška BIOT" }, desc: { cs: "" }, limitType: "testLimit", displayActivityLog: true, hideTest: true, maxDuration: 900, wrongAnswersShare: 30, minScoreToPass: 1, minScoreToFullStar: 90, shuffleRanges: true, maxQuestionNumber: 30, evaluateRanges: false, category: null, state: "published", testMenuOrder: null,
  priorityRanges: [{ priority: 100, hiddenQuestionsShare: 30, startPoint: OID.lesson1, endPoint: OID.lesson3, label: null, minScoreToPass: null, minScoreToFullStar: null, mandatoryQuestionList: [], questionList: [], shuffleQuestions: true }] };

test("the kind of a test comes from its links, category and hiding", () => {
  const m = fresh();
  assert.equal(testKindOf(m, OID.test1), "finalTest");
  m.test.exam1 = { oid: "local:exam1", ...BIOT };
  m.test["local:exam1"] = m.test.exam1; delete m.test.exam1;
  assert.equal(testKindOf(m, "local:exam1"), "exam");
  assert.ok(validateEntity("test", m.test["local:exam1"]).ok);
});

test("an exam is a test with a limit for the whole test, hidden or not; with a limit per question it is another test", () => {
  const m = fresh();
  m.test["local:e"] = { oid: "local:e", ...BIOT, hideTest: false };
  assert.equal(testKindOf(m, "local:e"), "exam", "visible, Limit na test: an exam");
  m.test["local:e"] = { ...m.test["local:e"], limitType: "questionLimit", hideTest: true };
  assert.equal(testKindOf(m, "local:e"), "other", "hidden, Limit na otázku: another test");
  E.setTestKind(m, "local:e", "exam");
  assert.equal(m.test["local:e"].limitType, "testLimit", "made an exam: gets the limit for the whole test");
  assert.equal(testKindOf(m, "local:e"), "exam");
});

test("addTest links a checkpoint to its block, splits ranges by topics and passes the schema", () => {
  const m = fresh();
  const oid = E.addTest(m, { kind: "checkpoint", blockOid: OID.block });
  assert.equal(m.block[OID.block].testOid, oid);
  const t = m.test[oid];
  assert.equal(t.category, "checkpoint");
  assert.equal(t.limitType, "testLimit"); // Limit na test by default
  assert.equal(t.priorityRanges.length, 2); // two topics
  assert.equal(t.priorityRanges.reduce((s, r) => s + r.priority, 0), 100);
  assert.deepEqual([t.priorityRanges[0].startPoint, t.priorityRanges[0].endPoint], [OID.lesson1, OID.lesson2]);
  assert.equal(testKindOf(m, oid), "checkpoint");
  allValid(m);
});

test("an exam is hidden, time limited and takes 30 % hidden questions; a trial test joins the trial tests", () => {
  const m = fresh();
  const exam = E.addTest(m, { kind: "exam", lang: "cs" });
  assert.equal(m.test[exam].hideTest, true);
  assert.equal(m.test[exam].limitType, "testLimit");
  assert.equal(m.test[exam].category, undefined);
  assert.ok(m.test[exam].priorityRanges.every((r) => r.hiddenQuestionsShare === 30));
  const trial = E.addTest(m, { kind: "trialTest" });
  assert.deepEqual(m.course.trialTestOidList, [trial]);
  allValid(m);
});

test("removeTest unlinks the test everywhere", () => {
  const m = fresh();
  const cp = E.addTest(m, { kind: "checkpoint", blockOid: OID.block });
  E.removeTest(m, cp);
  E.removeTest(m, OID.test1);
  assert.equal(m.block[OID.block].testOid, null);
  assert.equal(m.course.finalTestOid, null);
  assert.deepEqual(Object.keys(m.test), []);
});

test("setTestKind moves a test between kinds", () => {
  const m = fresh();
  E.setTestKind(m, OID.test1, "exam");
  assert.equal(m.course.finalTestOid, null);
  assert.equal(m.test[OID.test1].hideTest, true);
  assert.equal(testKindOf(m, OID.test1), "exam");
  E.setTestKind(m, OID.test1, "checkpoint", { blockOid: OID.block });
  assert.equal(m.block[OID.block].testOid, OID.test1);
  assert.equal(m.test[OID.test1].hideTest, true, "uuCourseKit: a checkpoint is not among the trial tests");
  assert.equal(testKindOf(m, OID.test1), "checkpoint");
  E.setTestKind(m, OID.test1, "trialTest");
  assert.equal(m.test[OID.test1].hideTest, false);
});

test("ranges: set, add, remove; at most 10 questions picked", () => {
  const m = fresh();
  E.setTestRange(m, OID.test1, 0, { priority: 60, endPoint: OID.lesson2 });
  E.setTestRange(m, OID.test1, 1, { priority: 40, startPoint: OID.lesson3, endPoint: OID.lesson3, mandatoryQuestionList: [OID.q3] });
  assert.equal(m.test[OID.test1].priorityRanges.length, 2);
  assert.throws(() => E.setTestRange(m, OID.test1, 1, { questionList: Array(11).fill(OID.q1) }), /at most 10/);
  E.removeTestRange(m, OID.test1, 1);
  assert.throws(() => E.removeTestRange(m, OID.test1, 0), /at least one/);
});

test("setHidden hides questions and leaves the competition", () => {
  const m = fresh();
  m.question[OID.q1].isForCompetition = true;
  assert.deepEqual(E.setHidden(m, [OID.q1, OID.q3]), [`question/${OID.q1}`, `question/${OID.q3}`]);
  assert.equal(m.question[OID.q1].hiddenQuestion, true);
  assert.equal(m.question[OID.q1].isForCompetition, false);
  assert.deepEqual(E.setHidden(m, OID.q1, true), []);
  allValid(m);
});

test("rangeNeeds: 30 questions with 30 % hidden take 9 hidden and 21 visible", () => {
  assert.deepEqual(rangeNeeds({ maxQuestionNumber: 30 }, { priority: 100, hiddenQuestionsShare: 30 }), { total: 30, hidden: 9, visible: 21 });
  assert.deepEqual(rangeNeeds({ maxQuestionNumber: 20 }, { priority: 50 }), { total: 10, hidden: 0, visible: 10 });
});

test("checkTest reports a wrong sum, a missing pool of visible and hidden questions and an exam without hidden ones", () => {
  const m = fresh();
  // the fixture final test: 10 questions with 30 % hidden from 3 visible questions
  const r = testRanges(m, OID.test1)[0];
  assert.deepEqual(r.pool, { visible: 3, hidden: 0 });
  assert.deepEqual(r.need, { total: 10, hidden: 3, visible: 7 });
  assert.deepEqual(codes(checkTest(m, OID.test1)).sort(), ["fewHidden", "fewVisible"]);
  E.setTestRange(m, OID.test1, 0, { priority: 90, hiddenQuestionsShare: null });
  m.test[OID.test1].hideTest = true; // uuCourseKit's "not among the trial tests": a final test with it is no exam
  assert.ok(codes(checkTest(m, OID.test1)).includes("prioritySum"));
  assert.ok(!codes(checkTest(m, OID.test1)).includes("examWithoutHidden"));
  E.setTestKind(m, OID.test1, "exam");
  assert.ok(codes(checkTest(m, OID.test1)).includes("examWithoutHidden"));
});

test("hiddenShortfall spreads the missing hidden questions over the lessons of a range", () => {
  const m = fresh();
  const s = hiddenShortfall(m, OID.test1);
  assert.equal(s.reduce((a, x) => a + x.missing, 0), 3);
  assert.deepEqual(s.map((x) => x.lessonOid), [OID.lesson1, OID.lesson2, OID.lesson3]);
});

test("checkTests: blocks without checkpoint and hidden questions no test shows", () => {
  const m = fresh();
  E.setTestRange(m, OID.test1, 0, { hiddenQuestionsShare: null });
  E.setHidden(m, [OID.q3]);
  const c = checkTests(m);
  assert.deepEqual(codes(c.course).sort(), ["blockWithoutCheckpoint", "unusedHidden"]);
  E.addTest(m, { kind: "checkpoint", blockOid: OID.block });
  assert.ok(!codes(checkTests(m).course).includes("blockWithoutCheckpoint"));
  assert.equal(lessonOrder(m).length, 3);
});

import { courseStats, testShares } from "../src/main/courseModel/stats.mjs";

test("courseStats: totals, topics, shares of lessons in a test summing to 100 %, materials of a test", () => {
  const m = fresh();
  E.setHidden(m, [OID.q3]);
  const s = courseStats(m, { sources: [{ id: "s1", title: "Učebnice", lessonOids: [OID.lesson1] }], review: { [`question/${OID.q1}`]: "ok" } });
  assert.equal(s.totals.lessons, 3);
  assert.equal(s.totals.hidden, 1);
  assert.equal(s.totals.reviewed, 1);
  assert.equal(s.topics.length, 2);
  assert.deepEqual(s.unsourced, [OID.lesson2, OID.lesson3]);
  const ft = s.tests.find((t) => t.oid === OID.test1);
  // the final test: 70 % visible over lesson1 (2) and lesson2 (1), 30 % hidden from lesson3 (the only hidden one)
  const total = Object.values(ft.shares).reduce((a, x) => a + x.total, 0) + ft.lost;
  assert.ok(Math.abs(total - 100) < 1e-9);
  assert.ok(Math.abs(ft.shares[OID.lesson3].hidden - 30) < 1e-9);
  assert.ok(Math.abs(ft.shares[OID.lesson1].visible - 70 * 2 / 3) < 1e-9);
  assert.equal(ft.sources[0].id, "s1");
  assert.ok(Math.abs(ft.unsourced - (100 - ft.shares[OID.lesson1].total)) < 1e-9);
  assert.ok(Math.abs(Object.values(ft.perTopic).reduce((a, b) => a + b, 0) - 10) < 1e-9);
  assert.deepEqual(s.untested, []);
});

test("testShares: a range without a pool is lost", () => {
  const m = fresh();
  const { lost } = testShares(m, OID.test1); // 30 % hidden, no hidden questions in the course
  assert.ok(Math.abs(lost - 30) < 1e-9);
});

test("a range whose start is after its end (lessons reordered) is an error, and the next change swaps its points", () => {
  const m = fresh();
  const oid = E.addTest(m, { kind: "checkpoint", blockOid: OID.block });
  const r = m.test[oid].priorityRanges[0];
  m.test[oid].priorityRanges[0] = { ...r, startPoint: r.endPoint, endPoint: r.startPoint };
  if (r.startPoint !== r.endPoint) {
    assert.ok(checkTest(m, oid).some((i) => i.code === "rangeOrder" && i.severity === "error"));
    assert.equal(E.orderRanges(m), 1);
    assert.equal(m.test[oid].priorityRanges[0].startPoint, r.startPoint);
    assert.ok(!checkTest(m, oid).some((i) => i.code === "rangeOrder"));
  }
});

test("checkpoints are named by the order of their blocks, as in uuCourseKit; a name written by hand stays", () => {
  assert.equal(E.checkpointName(1, "cs"), "1. kontrolní bod");
  assert.equal(E.checkpointName(1, "en"), "1st Checkpoint");
  assert.equal(E.checkpointName(2, "en"), "2nd Checkpoint");
  assert.equal(E.checkpointName(3, "en"), "3rd Checkpoint");
  assert.equal(E.checkpointName(11, "en"), "11th Checkpoint");
  const m = fresh();
  const oid = E.addTest(m, { kind: "checkpoint", blockOid: OID.block });
  E.numberCheckpoints(m);
  const n = m.course.blockOidList.filter((b) => m.block[b]?.testOid).indexOf(OID.block) + 1;
  assert.equal(m.test[oid].name.cs, `${n}. kontrolní bod`);
  m.test[oid].name = { cs: "Opakování základů" };
  assert.equal(E.numberCheckpoints(m), 0);
  assert.equal(m.test[oid].name.cs, "Opakování základů");
});

test("tests are ordered as the course goes: final test, checkpoints by their blocks, trial tests, exams, others", async () => {
  const { compareTests } = await import("../src/main/courseModel/testKinds.mjs");
  const model = { course: { blockOidList: ["b1", "b2", "b3", "b4"], trialTestOidList: [] },
    block: { b1: { oid: "b1", testOid: "c1" }, b2: { oid: "b2", testOid: "c2" }, b3: { oid: "b3", testOid: "c3" }, b4: { oid: "b4", testOid: "c4" } },
    test: { f: { oid: "f", category: "finalTest", name: { cs: "Závěrečný test" } }, c4: { oid: "c4", category: "checkpoint", name: { cs: "4. kontrolní bod" } },
      c3: { oid: "c3", category: "checkpoint", name: { cs: "3. kontrolní bod" } }, c1: { oid: "c1", category: "checkpoint", name: { cs: "1. kontrolní bod" } },
      c2: { oid: "c2", category: "checkpoint", name: { cs: "2. kontrolní bod" } } } };
  const order = Object.values(model.test).sort((a, b) => compareTests(model, a, b)).map((t) => t.oid);
  assert.deepEqual(order, ["f", "c1", "c2", "c3", "c4"]);
});
