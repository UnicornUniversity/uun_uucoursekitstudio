// Local course model of uuCourseKit g02 (see docs/coursekit-model.md).
// Schemas describe the business attributes the app keeps on disk; limits follow the uuCmd dtoIn validations.
// Entities are loose objects: attributes the app does not know yet are kept, not dropped.
import { z } from "zod";

const LANG = /^[a-z]{2}(-[a-z]{2})?$/;
const OID = /^[0-9a-f]{24}$/;
const LOCAL_ID = /^local:[\w-]{1,64}$/; // entity created in the app and not published yet

export const lang = z.string().regex(LANG, "language code like cs or en-gb");
export const remoteOid = z.string().regex(OID, "24 hex chars");
/** Reference to another entity: published oid or a local id until publication. */
export const ref = z.union([remoteOid, z.string().regex(LOCAL_ID, "local:<id>")]);
export const uuIdentity = z.string().regex(/^\d+(-\d+){1,3}$/, "uuIdentity like 1-2345-1");

/** LSI map language → text. `min` = minimal number of languages. */
export const lsi = (maxLen = 512000, { min = 0 } = {}) =>
  z.record(lang, z.string().max(maxLen).nullable()).refine((m) => Object.keys(m).length >= min, { message: `at least ${min} language(s)` });
const lsiShort = lsi(4000);
const lsiShortRequired = lsi(4000, { min: 1 }).refine((m) => Object.values(m).some((v) => v && v.trim()), { message: "text in at least one language" });
const lsiLong = lsi(64000);
const lsiExtraLong = lsi(512000);
const lsiUri = z.union([z.string().url(), lsi(4000)]);
const pct = z.number().int().min(0).max(100);
const nullish = (s) => s.nullish();

export const STATES = ["initial", "underConstruction", "onReview", "published", "passive", "closed"];
const state = z.enum(STATES);

const entity = {
  oid: ref, // remote oid, or local:<id> before publication
  state: nullish(state),
  responsiblePerson: nullish(uuIdentity),
};

// ---- branchConfig ---------------------------------------------------------
const author = z.looseObject({ name: z.string().max(4000), role: nullish(lsiShort), desc: nullish(lsiShort), uuIdentity: nullish(uuIdentity) });
const colorConfig = z.looseObject({
  mainColor: z.string(),
  textTone: z.enum(["light", "dark"]),
  gradient: nullish(z.looseObject({ firstColor: z.string(), secondColor: z.string(), direction: z.enum(["bottomRight", "topRight"]) })),
});
export const courseSchema = z.looseObject({
  oid: nullish(ref),
  name: nullish(lsiShort),
  title: nullish(lsiShort),
  desc: nullish(lsiLong),
  intro: nullish(lsiLong),
  sources: nullish(z.string()), // Zdroje: one uu5string for all languages (courseSources.mjs)
  state: nullish(z.string()),
  structureType: nullish(z.enum(["shortcut", "open", "closed"])),
  blockOidList: z.array(ref).max(10).default([]),
  activityQuestionNumber: nullish(z.number().int().min(0).max(100)),
  activityMaxDuration: nullish(z.number().int().min(10).max(3600)),
  activityMinScoreToPass: nullish(pct),
  activityMinScoreToFullStar: nullish(pct),
  activityMaxStars: nullish(z.number().int().min(3).max(5)),
  lessonStartDescription: nullish(lsiLong),
  testLimitStartDescription: nullish(lsiLong),
  testQuestionLimitStartDescription: nullish(lsiLong),
  languages: z.array(lang).min(1).max(10),
  publishedLanguages: nullish(z.array(lang).max(10)),
  primaryLanguage: nullish(lang),
  uuFlsBaseUri: nullish(z.string().url()),
  uuFlsProductKey: nullish(z.string()),
  leadingAuthorList: z.array(author).default([]),
  otherAuthorList: z.array(author).default([]),
  technologyAuthorList: z.array(author).default([]),
  logoList: z.array(z.string()).max(10).default([]),
  trialTestOidList: z.array(ref).max(100).default([]),
  finalTestOid: nullish(ref),
  fullBackgroundColorConfig: nullish(colorConfig),
  dimmedBackgroundColorConfig: nullish(colorConfig),
  certificate: z.any().optional(),
  copyright: z.any().optional(),
}).superRefine((c, ctx) => {
  if (c.primaryLanguage && !c.languages.includes(c.primaryLanguage)) ctx.addIssue({ code: "custom", path: ["primaryLanguage"], message: "primary language must be one of languages" });
  for (const l of c.publishedLanguages || []) if (!c.languages.includes(l)) ctx.addIssue({ code: "custom", path: ["publishedLanguages"], message: `published language ${l} is not among languages` });
});

// ---- structure -------------------------------------------------------------
export const blockSchema = z.looseObject({
  ...entity,
  name: lsiShortRequired,
  desc: nullish(lsiLong),
  testOid: nullish(ref),
  topicOidList: z.array(ref).max(10).default([]),
});

export const topicSchema = z.looseObject({
  ...entity,
  name: lsiShortRequired,
  desc: nullish(lsiLong),
  blockOid: nullish(ref),
  lessonOidList: z.array(ref).default([]),
  imageOid: nullish(z.string()), // remote uuEbc file of the topic image (topic/ebc/file/getDataByBidAndOid)
  image: nullish(z.string()), // local asset path of a new image, uploaded as topic image on publish
});

export const lessonItem = z.object({ oid: ref, type: z.enum(["question", "knowledgeCard"]) });
export const lessonSchema = z.looseObject({
  ...entity,
  name: lsiShortRequired,
  desc: nullish(lsiLong),
  topicOid: nullish(ref),
  itemList: z.array(lessonItem).max(500).default([]),
  minScoreToPass: nullish(pct),
  minScoreToFullStar: nullish(pct),
  startDesc: nullish(lsiLong),
  studyMaterial: nullish(lsiUri),
});

// ---- knowledge card ----------------------------------------------------------
const LAYOUTS = ["text", "imageLeft", "imageRight"];
export const knowledgeCardSchema = z.looseObject({
  ...entity,
  name: lsiShortRequired,
  desc: z.any().optional(),
  task: nullish(lsiExtraLong),
  solution: nullish(lsiExtraLong),
  taskLayout: z.any().optional(), // documented values: text | image left | image right (remote format not confirmed yet)
  solutionLayout: z.any().optional(),
  lessonOidList: z.array(ref).max(128).default([]),
  studyMaterial: nullish(lsiUri),
});
export const CARD_LAYOUTS = LAYOUTS;

// ---- question ------------------------------------------------------------------
const answer = lsi(4000);
const usage = z.object({ oid: ref, type: z.enum(["lesson", "test"]) });
const questionBase = {
  ...entity,
  name: lsiShortRequired,
  instruction: nullish(lsiLong),
  task: nullish(lsiExtraLong),
  usageList: z.array(usage).max(128).default([]),
  timeLimit: nullish(z.number().int().min(1).max(2000)),
  successFeedback: nullish(lsiShort),
  errorFeedback: nullish(lsiShort),
  resultFeedback: nullish(lsiShort),
  hiddenQuestion: nullish(z.boolean()),
  layout: z.any().optional(),
  studyMaterial: nullish(lsiUri),
  isForCompetition: nullish(z.boolean()),
};
const imageAnswer = z.looseObject({ imageOid: nullish(z.record(lang, z.string())), desc: nullish(lsi(16000)) });
const idx = z.number().int().min(0).max(4);

export const QUESTION_TYPES = {
  T01: "choice (gap $1)",
  T02: "radiobutton",
  T03: "checkbox",
  T04: "radiobutton with images",
  T05: "checkbox with images",
  T06: "pairs / triplets",
  T07: "order",
  T08: "true / false",
  T09: "multiple cloze ($1..$n)",
};

/** The most items uuCourseKit takes in a T07 order shown under each other (horizontal: up to 10). */
export const T07_MAX_VERTICAL = 5;

export const questionSchema = z.discriminatedUnion("type", [
  z.looseObject({ ...questionBase, type: z.literal("T01"), answerList: z.array(answer).min(2).max(5), answersInOneColumn: nullish(z.boolean()) }),
  z.looseObject({ ...questionBase, type: z.literal("T02"), answerList: z.array(answer).min(2).max(5), answersInOneColumn: nullish(z.boolean()) }),
  z.looseObject({ ...questionBase, type: z.literal("T03"), answerList: z.array(answer).min(2).max(5), correctAnswerIndexList: z.array(idx).max(5).default([]), answersInOneColumn: nullish(z.boolean()), answerIsMandatory: nullish(z.boolean()) }),
  z.looseObject({ ...questionBase, type: z.literal("T04"), answerList: z.array(imageAnswer).min(2).max(5), fillImages: nullish(z.boolean()) }),
  z.looseObject({ ...questionBase, type: z.literal("T05"), answerList: z.array(imageAnswer).min(2).max(5), correctAnswerIndexList: z.array(idx).min(1).max(5), fillImages: nullish(z.boolean()) }),
  z.looseObject({ ...questionBase, type: z.literal("T06"), answerList: z.array(z.array(answer).min(2).max(3)).min(2).max(5), groupAnswers: nullish(z.boolean()) }),
  z.looseObject({ ...questionBase, type: z.literal("T07"), answerList: z.array(answer).min(2).max(10), horizontal: nullish(z.boolean()), labelAnswers: nullish(z.enum(["noLabels", "numbers", "letters"])) }),
  z.looseObject({ ...questionBase, type: z.literal("T08"), correctAnswer: z.boolean(), answerType: nullish(z.enum(["text", "icon", "emoticon"])) }),
  z.looseObject({ ...questionBase, type: z.literal("T09"), answerList: z.array(z.array(answer).min(2).max(5)).min(2).max(5), answersInOneColumn: nullish(z.boolean()) }),
]).superRefine((q, ctx) => {
  if (q.isForCompetition && q.hiddenQuestion) ctx.addIssue({ code: "custom", path: ["isForCompetition"], message: "a competition question cannot be hidden" });
  if (q.type === "T03" || q.type === "T05") {
    for (const i of q.correctAnswerIndexList || []) if (i >= q.answerList.length) ctx.addIssue({ code: "custom", path: ["correctAnswerIndexList"], message: `index ${i} is outside answerList` });
  }
  // uuCourseKit refuses a vertical order with more than 5 items (question/create*: answerListOverflow, maxVerticalAnswersCount)
  if (q.type === "T07" && !q.horizontal && q.answerList.length > T07_MAX_VERTICAL) ctx.addIssue({ code: "custom", path: ["answerList"], message: `a vertical order has at most ${T07_MAX_VERTICAL} items (uuCourseKit refuses more): remove some or set horizontal` });
  if (q.type === "T06") {
    const len = q.answerList[0]?.length;
    if (q.answerList.some((row) => row.length !== len)) ctx.addIssue({ code: "custom", path: ["answerList"], message: "all rows must be pairs or all triplets" });
  }
  if (q.type === "T01" || q.type === "T09") {
    const expected = q.type === "T01" ? 1 : q.answerList.length;
    for (const [l, text] of Object.entries(q.task || {})) {
      const gaps = gapNumbers(text);
      const want = Array.from({ length: expected }, (_, i) => i + 1);
      if (gaps.join() !== want.join()) ctx.addIssue({ code: "custom", path: ["task", l], message: `task must contain gaps ${want.map((n) => "$" + n).join(", ")} (found ${gaps.map((n) => "$" + n).join(", ") || "none"})` });
    }
  }
});

/** Distinct gap numbers ($1, $2 …) used in a task text, sorted. */
export function gapNumbers(text) {
  return [...new Set([...String(text || "").replace(/&(?:#36|#x24|dollar);(?=\d)/gi, "$").matchAll(/\$(\d+)/g)].map((m) => Number(m[1])))].sort((a, b) => a - b);
}

// ---- test ------------------------------------------------------------------------
const range = z.looseObject({
  label: nullish(lsiShort),
  startPoint: nullish(ref),
  endPoint: nullish(ref),
  priority: nullish(z.number().int().min(0).max(100)),
  minScoreToPass: nullish(z.number().int().min(1).max(100)),
  minScoreToFullStar: nullish(z.number().int().min(1).max(100)),
  mandatoryQuestionList: z.array(ref).max(10).default([]),
  questionList: z.array(ref).max(10).default([]),
  shuffleQuestions: nullish(z.boolean()),
  hiddenQuestionsShare: nullish(z.number().int().min(0).max(100)),
});
export const testSchema = z.looseObject({
  ...entity,
  name: lsiShortRequired,
  desc: nullish(lsiLong),
  blockOid: nullish(ref),
  category: nullish(z.enum(["checkpoint", "finalTest", "finalExam", "prerequisiteTest", "scanTest"])),
  limitType: nullish(z.enum(["testLimit", "questionLimit"])),
  displayActivityLog: nullish(z.boolean()),
  hideTest: nullish(z.boolean()),
  maxDuration: nullish(z.number().int().min(60).max(18000)),
  wrongAnswersShare: nullish(pct),
  minScoreToPass: nullish(z.number().int().min(1).max(100)),
  minScoreToFullStar: nullish(z.number().int().min(1).max(100)),
  shuffleRanges: nullish(z.boolean()),
  maxQuestionNumber: nullish(z.number().int().min(1).max(100)),
  evaluateRanges: nullish(z.boolean()),
  priorityRanges: z.array(range).min(1).max(10),
});

export const SCHEMAS = {
  course: courseSchema,
  block: blockSchema,
  topic: topicSchema,
  lesson: lessonSchema,
  knowledgeCard: knowledgeCardSchema,
  question: questionSchema,
  test: testSchema,
};

/** Validates an entity of a kind. Returns { ok, data } or { ok: false, issues: [{ path, message }] } — readable for the agent. */
export function validateEntity(kind, value) {
  const schema = SCHEMAS[kind];
  if (!schema) throw new Error(`Unknown entity kind: ${kind}`);
  const r = schema.safeParse(value);
  if (r.success) return { ok: true, data: r.data };
  return { ok: false, issues: r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) };
}
