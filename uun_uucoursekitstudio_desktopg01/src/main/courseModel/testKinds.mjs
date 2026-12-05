// Kinds of tests the Studio works with. uuCourseKit itself knows a test by its category, its hiding and where the course points to it;
// the Studio names the usual combinations so the author (and the agent) picks a kind and gets sensible settings:
//   checkpoint — the test of a block (block.testOid), category checkpoint
//   finalTest  — the final test of the course (course.finalTestOid), category finalTest
//   trialTest  — a practice test listed among the trial tests (course.trialTestOidList)
//   exam       — an exam: a test outside the course menu and the trial tests with one time limit for the whole test (limitType
//                testLimit, "Limit na test"), whether it is hidden or not; a new one starts hidden, with a share of hidden questions
// hideTest is uuCourseKit's "do not show the test among the trial tests" (its form: "Zobrazit test mezi zkušebními testy" = !hideTest).
// uuCourseKit sets it for every checkpoint and final test; they are in the course menu all the same, so it hides nothing there.
//   other      — any other test (a test with a limit per question, prerequisite, scan…); kept as it is

export const TEST_KINDS = ["checkpoint", "finalTest", "trialTest", "exam"];

/** Settings a new test of a kind starts with (as the IoT Essentials course and its certification exam have them, hideTest as uuCourseKit
 *  sets it). Durations in seconds. */
export const TEST_PRESETS = {
  checkpoint: { category: "checkpoint", hideTest: true, limitType: "testLimit", maxQuestionNumber: 20, maxDuration: 2400, wrongAnswersShare: 30, minScoreToPass: 60, minScoreToFullStar: 90, displayActivityLog: true, shuffleRanges: false, evaluateRanges: false },
  finalTest: { category: "finalTest", hideTest: true, limitType: "testLimit", maxQuestionNumber: 30, maxDuration: 3600, wrongAnswersShare: 30, minScoreToPass: 60, minScoreToFullStar: 90, displayActivityLog: true, shuffleRanges: false, evaluateRanges: false },
  trialTest: { category: null, hideTest: false, limitType: "testLimit", maxQuestionNumber: 20, maxDuration: 2400, wrongAnswersShare: 30, minScoreToPass: 60, minScoreToFullStar: 90, displayActivityLog: true, shuffleRanges: false, evaluateRanges: false },
  exam: { category: null, hideTest: true, limitType: "testLimit", maxQuestionNumber: 30, maxDuration: 900, wrongAnswersShare: 30, minScoreToPass: 1, minScoreToFullStar: 90, displayActivityLog: true, shuffleRanges: true, evaluateRanges: false },
};
/** The share of hidden questions in the ranges of a new test of a kind. */
export const HIDDEN_SHARE = { checkpoint: 0, finalTest: 0, trialTest: 0, exam: 30 };

/** The kind of a test from where the course points to it, its category and its time limit. */
export function testKindOf(model, oid) {
  const t = model.test?.[oid];
  if (!t) return null;
  if (Object.values(model.block ?? {}).some((b) => b.testOid === oid) || t.category === "checkpoint") return "checkpoint";
  if (model.course?.finalTestOid === oid || t.category === "finalTest") return "finalTest";
  if ((model.course?.trialTestOidList ?? []).includes(oid)) return "trialTest";
  if (t.limitType === "testLimit") return "exam"; // "Limit na test": one time limit for the whole test, as an exam has it
  return "other";
}

/** The block a checkpoint belongs to (block.testOid, else test.blockOid). */
export function blockOfTest(model, oid) {
  const b = Object.values(model.block ?? {}).find((x) => x.testOid === oid);
  return b?.oid ?? model.test?.[oid]?.blockOid ?? null;
}

export const KIND_LABELS = {
  checkpoint: ["Checkpoint", "Checkpoint"],
  finalTest: ["Závěrečný test", "Final test"],
  trialTest: ["Zkušební test", "Trial test"],
  exam: ["Zkouška", "Exam"],
  other: ["Test", "Test"],
};

/**
 * The order of the tests everywhere (tree, Tests, statistics): the final test, the checkpoints as their blocks go, the trial tests in
 * the order of the course, the exams, the others; within one kind by name (numbers as numbers: "2." before "10.").
 */
export function compareTests(model, a, b) {
  const ORDER = ["finalTest", "checkpoint", "trialTest", "exam", "other"];
  const blocks = model.course?.blockOidList ?? [], trial = model.course?.trialTestOidList ?? [];
  const at = (list, x) => { const i = list.indexOf(x); return i < 0 ? 1e6 : i; };
  const name = (t) => String(Object.values(t?.name ?? {}).find(Boolean) ?? "");
  return at(ORDER, testKindOf(model, a.oid)) - at(ORDER, testKindOf(model, b.oid))
    || at(blocks, blockOfTest(model, a.oid)) - at(blocks, blockOfTest(model, b.oid))
    || at(trial, a.oid) - at(trial, b.oid)
    || name(model.test?.[a.oid] ?? a).localeCompare(name(model.test?.[b.oid] ?? b), "cs", { numeric: true });
}
