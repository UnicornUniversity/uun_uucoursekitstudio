import { test } from "node:test";
import assert from "node:assert/strict";
import { validateEntity, gapNumbers, QUESTION_TYPES } from "../src/main/courseModel/schemas.mjs";

const OID = "686778a7c65b6bb585b79e16";
const OID2 = "686778b3c65b6bb585b79eed";
const base = { oid: OID, name: { cs: "Otázka" }, task: { cs: "<uu5string/>Úkol" }, usageList: [{ oid: OID2, type: "lesson" }] };
const ok = (kind, v) => {
  const r = validateEntity(kind, v);
  assert.ok(r.ok, JSON.stringify(r.issues));
  return r.data;
};
const bad = (kind, v, pathPart) => {
  const r = validateEntity(kind, v);
  assert.equal(r.ok, false, "expected invalid");
  if (pathPart) assert.ok(r.issues.some((i) => i.path.includes(pathPart)), JSON.stringify(r.issues));
  return r.issues;
};

const valid = {
  T01: { ...base, type: "T01", task: { cs: "Du$1 (strom)" }, answerList: [{ cs: "b" }, { cs: "p" }, { cs: "t" }] },
  T02: { ...base, type: "T02", answerList: [{ cs: "ano" }, { cs: "ne" }] },
  T03: { ...base, type: "T03", answerList: [{ cs: "a" }, { cs: "b" }, { cs: "c" }], correctAnswerIndexList: [0, 2], answerIsMandatory: true },
  T04: { ...base, type: "T04", answerList: [{ imageOid: { cs: OID }, desc: { cs: "pes" } }, { imageOid: { cs: OID2 }, desc: { cs: "kočka" } }] },
  T05: { ...base, type: "T05", answerList: [{ desc: { cs: "a" } }, { desc: { cs: "b" } }], correctAnswerIndexList: [1] },
  T06: { ...base, type: "T06", answerList: [[{ cs: "dlouhý" }, { cs: "široký" }], [{ cs: "Bobík" }, { cs: "Mišpulín" }]], groupAnswers: false },
  T07: { ...base, type: "T07", answerList: [{ cs: "1" }, { cs: "2" }, { cs: "3" }], horizontal: true, labelAnswers: "numbers" },
  T08: { ...base, type: "T08", correctAnswer: true, answerType: "emoticon" },
  T09: { ...base, type: "T09", task: { cs: "S$1R$2M" }, answerList: [[{ cs: "T" }, { cs: "S" }], [{ cs: "A" }, { cs: "U" }]] },
};

test("every question type has a valid example", () => {
  assert.deepEqual(Object.keys(valid), Object.keys(QUESTION_TYPES));
  for (const q of Object.values(valid)) ok("question", q);
});

test("unknown attributes are kept", () => {
  assert.equal(ok("question", { ...valid.T02, futureAttr: 1 }).futureAttr, 1);
});

test("question limits", () => {
  bad("question", { ...valid.T02, answerList: [{ cs: "jen jedna" }] }, "answerList");
  bad("question", { ...valid.T07, answerList: Array.from({ length: 11 }, (_, i) => ({ cs: String(i) })) }, "answerList");
  // uuCourseKit takes at most 5 items under each other (answerListOverflow), up to 10 side by side
  const items = (n) => Array.from({ length: n }, (_, i) => ({ cs: String(i) }));
  bad("question", { ...valid.T07, horizontal: false, answerList: items(6) }, "answerList");
  bad("question", { ...valid.T07, horizontal: undefined, answerList: items(6) }, "answerList");
  assert.equal(validateEntity("question", { ...valid.T07, horizontal: false, answerList: items(5) }).ok, true);
  assert.equal(validateEntity("question", { ...valid.T07, horizontal: true, answerList: items(10) }).ok, true);
  bad("question", { ...valid.T03, correctAnswerIndexList: [3] }, "correctAnswerIndexList");
  bad("question", { ...valid.T05, correctAnswerIndexList: [] }, "correctAnswerIndexList");
  bad("question", { ...valid.T06, answerList: [[{ cs: "a" }, { cs: "b" }], [{ cs: "c" }, { cs: "d" }, { cs: "e" }]] }, "answerList");
  bad("question", { ...valid.T08, correctAnswer: "true" }, "correctAnswer");
  bad("question", { ...valid.T02, type: "T10" }, "type");
  bad("question", { ...valid.T02, name: { cs: "  " } }, "name");
  bad("question", { ...valid.T02, hiddenQuestion: true, isForCompetition: true }, "isForCompetition");
  bad("question", { ...valid.T02, name: { czech: "x" } }, "name");
});

test("gaps in T01 / T09 match the answers per language", () => {
  bad("question", { ...valid.T01, task: { cs: "Bez mezery" } }, "task.cs");
  bad("question", { ...valid.T09, task: { cs: "S$1RM" } }, "task.cs");
  bad("question", { ...valid.T09, task: { cs: "S$1R$2M", en: "S$1RM" } }, "task.en");
  assert.deepEqual(gapNumbers("a$2 b$1 c$1"), [1, 2]);
});

test("references accept local ids before publication", () => {
  ok("lesson", { oid: "local:l1", name: { cs: "Lekce" }, itemList: [{ oid: "local:q1", type: "question" }, { oid: OID, type: "knowledgeCard" }] });
  bad("lesson", { oid: "nope", name: { cs: "Lekce" } }, "oid");
  bad("lesson", { oid: OID, name: { cs: "Lekce" }, itemList: [{ oid: OID, type: "card" }] }, "itemList");
});

test("documentation examples validate", () => {
  ok("block", { oid: "686778a4c65b6bb585b79dbd", name: { cs: "First block" }, desc: null, responsiblePerson: null, state: "published", testOid: "686779b3c65b6bb585b7b0e4", topicOidList: ["686778a6c65b6bb585b79df7", "686778aec65b6bb585b79e77"] });
  ok("topic", { oid: "686778b2c65b6bb585b79ed0", name: { cs: "Migration testing" }, desc: null, state: "published", blockOid: "686778a5c65b6bb585b79dda", lessonOidList: [OID2] });
  ok("knowledgeCard", { oid: OID, name: { cs: "vyjmenovaná slova - definice", en: "definition" }, desc: "description", state: "published", lessonOidList: [OID, OID2], taskLayout: null, solutionLayout: null, task: { cs: "<uu5string/>Co jsou vyjmenovaná slova?" }, solution: { cs: "<uu5string/>…" }, studyMaterial: { cs: null } });
  ok("test", { oid: OID, name: { cs: "Test testing" }, desc: { cs: null }, state: "published", responsiblePerson: "23-3597-1", limitType: "questionLimit", displayActivityLog: true, hideTest: false, maxDuration: 120, wrongAnswersShare: 30, minScoreToPass: 60, minScoreToFullStar: 90, shuffleRanges: true, maxQuestionNumber: 3, evaluateRanges: false, priorityRanges: [{ startPoint: OID, endPoint: OID, priority: 100, hiddenQuestionsShare: 30, label: null, minScoreToPass: null, minScoreToFullStar: null, shuffleQuestions: true, mandatoryQuestionList: [], questionList: [] }], category: null });
  ok("course", { name: { cs: "Testovací kurz" }, languages: ["en", "cs", "uk"], publishedLanguages: ["en", "cs"], primaryLanguage: "cs", structureType: "closed", blockOidList: [OID], activityQuestionNumber: 15, activityMaxDuration: 900, activityMinScoreToPass: 60, activityMinScoreToFullStar: 90, activityMaxStars: 3, leadingAuthorList: [{ name: "Autor", uuIdentity: "15-4130-1", role: { cs: "Autor otázek" } }], uuFlsBaseUri: null });
});

test("course language rules and limits", () => {
  bad("course", { languages: ["cs"], primaryLanguage: "en" }, "primaryLanguage");
  bad("course", { languages: ["cs"], publishedLanguages: ["en"] }, "publishedLanguages");
  bad("course", { languages: [] }, "languages");
  bad("block", { oid: OID, name: { cs: "B" }, topicOidList: Array(11).fill(OID) }, "topicOidList");
  bad("test", { oid: OID, name: { cs: "T" }, priorityRanges: [] }, "priorityRanges");
});

test("gapNumbers counts a gap written as &#36;n", () => {
  assert.deepEqual(gapNumbers("<uu5string />Období se nazývá &#36;1."), [1]);
});
