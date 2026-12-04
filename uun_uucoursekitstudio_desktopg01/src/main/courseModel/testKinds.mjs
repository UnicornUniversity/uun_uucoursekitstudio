// Kinds of tests the Studio works with. uuCourseKit itself knows a test by its category, its hiding and where the course points to it;
// the Studio names the usual combinations so the author (and the agent) picks a kind and gets sensible settings:
//   checkpoint — the test of a block (block.testOid), category checkpoint
//   finalTest  — the final test of the course (course.finalTestOid), category finalTest
//   trialTest  — a practice test listed among the trial tests (course.trialTestOidList)
//   exam       — an exam outside the course menu and the trial tests (hideTest, no category), usually time limited and with a share of
//                hidden questions; reached by its link only
// hideTest is uuCourseKit's "do not show the test among the trial tests" (its form: "Zobrazit test mezi zkušebními testy" = !hideTest).
// uuCourseKit sets it for every checkpoint and final test; they are in the course menu all the same, so it hides nothing there.
//   other      — any other test (prerequisite, scan, an unlinked visible test); kept as it is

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

/** The kind of a test from where the course points to it, its category and hideTest. */
export function testKindOf(model, oid) {
  const t = model.test?.[oid];
  if (!t) return null;
  if (Object.values(model.block ?? {}).some((b) => b.testOid === oid) || t.category === "checkpoint") return "checkpoint";
  if (model.course?.finalTestOid === oid || t.category === "finalTest") return "finalTest";
  if ((model.course?.trialTestOidList ?? []).includes(oid)) return "trialTest";
  if (t.hideTest) return "exam";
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
