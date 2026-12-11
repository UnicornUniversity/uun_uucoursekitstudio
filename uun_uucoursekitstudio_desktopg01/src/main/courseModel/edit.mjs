// Changes of the local course model that keep its references consistent:
//   course.blockOidList → block.topicOidList → topic.lessonOidList → lesson.itemList
//   knowledgeCard.lessonOidList and question.usageList point back to the lessons (and tests) that use them.
// Every function mutates `model` in place and returns what it created / changed. New entities get a local id (local:…)
// that publishing replaces with the oid from uuCourseKit.
import { randomBytes } from "node:crypto";
import { QUESTION_TYPES } from "./schemas.mjs";
import { applyLayout } from "./layout.mjs";
import { TEST_PRESETS, HIDDEN_SHARE, testKindOf } from "./testKinds.mjs";
import { lessonOrder, poolOf } from "./testCheck.mjs";

export const newLocalId = () => `local:${randomBytes(6).toString("hex")}`;

const need = (model, kind, oid) => {
  const e = model[kind]?.[oid];
  if (!e) throw new Error(`${kind} ${oid} does not exist.`);
  return e;
};
const lsi = (lang, text) => ({ [lang]: text });
const without = (list = [], oid) => list.filter((x) => (typeof x === "string" ? x : x.oid) !== oid);

export function addBlock(model, { name = "Nový blok", lang = "cs" } = {}) {
  const oid = newLocalId();
  model.block[oid] = { oid, name: lsi(lang, name), state: "underConstruction", topicOidList: [] };
  model.course.blockOidList = [...(model.course.blockOidList ?? []), oid];
  return oid;
}

export function addTopic(model, blockOid, { name = "Nové téma", lang = "cs" } = {}) {
  const block = need(model, "block", blockOid);
  const oid = newLocalId();
  model.topic[oid] = { oid, name: lsi(lang, name), state: "underConstruction", blockOid, lessonOidList: [] };
  block.topicOidList = [...(block.topicOidList ?? []), oid];
  return oid;
}

export function addLesson(model, topicOid, { name = "Nová lekce", lang = "cs" } = {}) {
  const topic = need(model, "topic", topicOid);
  const oid = newLocalId();
  model.lesson[oid] = { oid, name: lsi(lang, name), state: "underConstruction", topicOid, itemList: [], minScoreToPass: 60, minScoreToFullStar: 90 };
  topic.lessonOidList = [...(topic.lessonOidList ?? []), oid];
  return oid;
}

export function addCard(model, lessonOid, { lang = "cs", name = lang === "cs" || lang === "sk" ? "Nová kartička" : "New card", task = "<uu5string/>", solution = "<uu5string/>", index } = {}) {
  const lesson = need(model, "lesson", lessonOid);
  const oid = newLocalId();
  model.knowledgeCard[oid] = applyLayout("knowledgeCard", { oid, name: lsi(lang, name), state: "underConstruction", task: lsi(lang, task), solution: lsi(lang, solution), taskLayout: null, solutionLayout: null, lessonOidList: [lessonOid] });
  insertItem(lesson, { oid, type: "knowledgeCard" }, index);
  return oid;
}

/** Placeholder texts of new content in Czech, else in English (the author or the agent replaces them). */
const TEXTS = {
  cs: { question: "Nová otázka", pick: "Vyberte správnou odpověď.", task: "Znění otázky", gap: "Doplňte chybějící část.", gapTask: "Text s mezerou $1", right: "správně", wrong: "špatně", ok: "Správná odpověď", ko: "Špatná odpověď", many: "Vyberte všechny správné odpovědi.", img: "Obrázek", manyImg: "Vyberte všechny správné obrázky.", pairs: "Spojte, co k sobě patří.", order: "Seřaďte ve správném pořadí.", first: "První", second: "Druhý", third: "Třetí", tf: "Je uvedené tvrzení pravdivé?", claim: "Tvrzení", gaps: "Doplňte chybějící části.", gapsTask: "První $1 a druhá $2 mezera", yes: "ano", no: "ne" },
  en: { question: "New question", pick: "Choose the correct answer.", task: "The question", gap: "Fill in the missing part.", gapTask: "Text with a gap $1", right: "right", wrong: "wrong", ok: "Correct answer", ko: "Wrong answer", many: "Choose all correct answers.", img: "Picture", manyImg: "Choose all correct pictures.", pairs: "Match what belongs together.", order: "Put in the correct order.", first: "First", second: "Second", third: "Third", tf: "Is the statement true?", claim: "Statement", gaps: "Fill in the missing parts.", gapsTask: "The first $1 and the second $2 gap", yes: "yes", no: "no" },
};

/** A new question of a type with valid placeholder content (it passes the schema, so the author starts from something that works). */
export function questionTemplate(type, lang = "cs") {
  const x = TEXTS[lang === "cs" || lang === "sk" ? "cs" : "en"];
  const t = (s) => lsi(lang, s);
  const u = (s) => t(`<uu5string/>${s}`);
  const base = { name: t(x.question), state: "underConstruction", type, instruction: u(x.pick), task: u(x.task), timeLimit: 60, hiddenQuestion: false };
  switch (type) {
    case "T01": return { ...base, instruction: u(x.gap), task: t(x.gapTask), answerList: [t(x.right), t(x.wrong)], answersInOneColumn: false };
    case "T02": return { ...base, answerList: [u(x.ok), u(x.ko), u(x.ko)], answersInOneColumn: false };
    case "T03": return { ...base, instruction: u(x.many), answerList: [u(x.ok), u(x.ko), u(x.ok)], correctAnswerIndexList: [0, 2], answersInOneColumn: false, answerIsMandatory: true };
    case "T04": return { ...base, answerList: [{ imageOid: null, desc: u(`${x.img} 1`) }, { imageOid: null, desc: u(`${x.img} 2`) }], fillImages: false };
    case "T05": return { ...base, instruction: u(x.manyImg), answerList: [{ imageOid: null, desc: u(`${x.img} 1`) }, { imageOid: null, desc: u(`${x.img} 2`) }], correctAnswerIndexList: [0], fillImages: false };
    case "T06": return { ...base, instruction: u(x.pairs), answerList: [[u("A"), u("1")], [u("B"), u("2")]], groupAnswers: false };
    case "T07": return { ...base, instruction: u(x.order), answerList: [u(x.first), u(x.second), u(x.third)], horizontal: false, labelAnswers: "numbers" };
    case "T08": return { ...base, instruction: u(x.tf), task: u(x.claim), correctAnswer: true, answerType: "text" };
    case "T09": return { ...base, instruction: u(x.gaps), task: t(x.gapsTask), answerList: [[t(x.yes), t(x.no)], [t(x.yes), t(x.no)]], answersInOneColumn: false };
    default: throw new Error(`Unknown question type: ${type}`);
  }
}

export function addQuestion(model, lessonOid, type, { lang = "cs", index } = {}) {
  if (!QUESTION_TYPES[type]) throw new Error(`Unknown question type: ${type}`);
  const lesson = need(model, "lesson", lessonOid);
  const oid = newLocalId();
  model.question[oid] = applyLayout("question", { oid, ...questionTemplate(type, lang), usageList: [{ oid: lessonOid, type: "lesson" }] });
  insertItem(lesson, { oid, type: "question" }, index);
  return oid;
}

function insertItem(lesson, item, index) {
  const list = [...(lesson.itemList ?? [])];
  list.splice(index == null ? list.length : Math.max(0, Math.min(index, list.length)), 0, item);
  lesson.itemList = list;
}

/** Puts an existing card or question also into another lesson (shared items are normal in uuCourseKit). */
export function linkItem(model, lessonOid, itemKind, itemOid, { index } = {}) {
  const lesson = need(model, "lesson", lessonOid);
  const item = need(model, itemKind, itemOid);
  if ((lesson.itemList ?? []).some((i) => i.oid === itemOid)) return false;
  insertItem(lesson, { oid: itemOid, type: itemKind }, index);
  if (itemKind === "knowledgeCard") item.lessonOidList = [...new Set([...(item.lessonOidList ?? []), lessonOid])];
  else item.usageList = [...(item.usageList ?? []), { oid: lessonOid, type: "lesson" }];
  return true;
}

/** Takes a card or question out of a lesson; an item no lesson or test uses any more is deleted. Returns { deleted }. */
export function unlinkItem(model, lessonOid, itemOid) {
  const lesson = need(model, "lesson", lessonOid);
  const entry = (lesson.itemList ?? []).find((i) => i.oid === itemOid);
  if (!entry) return { deleted: false };
  lesson.itemList = without(lesson.itemList, itemOid);
  const kind = entry.type;
  const item = model[kind]?.[itemOid];
  if (!item) return { deleted: false };
  if (kind === "knowledgeCard") item.lessonOidList = (item.lessonOidList ?? []).filter((o) => o !== lessonOid);
  else item.usageList = (item.usageList ?? []).filter((u) => !(u.type === "lesson" && u.oid === lessonOid));
  const used = kind === "knowledgeCard" ? item.lessonOidList.length : item.usageList.length;
  if (!used) { delete model[kind][itemOid]; removeFromTests(model, itemOid); return { deleted: true }; }
  return { deleted: false };
}

function removeFromTests(model, questionOid) {
  for (const t of Object.values(model.test)) for (const r of t.priorityRanges ?? []) {
    r.questionList = (r.questionList ?? []).filter((o) => o !== questionOid);
    r.mandatoryQuestionList = (r.mandatoryQuestionList ?? []).filter((o) => o !== questionOid);
  }
}

/** The list that orders an entity, as [owner, field] (course.blockOidList, block.topicOidList, topic.lessonOidList, lesson.itemList). */
function orderingOf(model, kind, oid, lessonOid) {
  if (kind === "block") return [model.course, "blockOidList"];
  if (kind === "topic") return [need(model, "block", need(model, "topic", oid).blockOid), "topicOidList"];
  if (kind === "lesson") return [need(model, "topic", need(model, "lesson", oid).topicOid), "lessonOidList"];
  if (kind === "knowledgeCard" || kind === "question") return [need(model, "lesson", lessonOid), "itemList"];
  throw new Error(`${kind} has no order.`);
}

/** Moves an entity by `delta` places within its parent (cards and questions within `lessonOid`). Returns the new index. */
export function move(model, kind, oid, delta, { lessonOid } = {}) {
  const [owner, field] = orderingOf(model, kind, oid, lessonOid);
  const list = [...(owner[field] ?? [])];
  const i = list.findIndex((x) => (typeof x === "string" ? x : x.oid) === oid);
  if (i < 0) throw new Error(`${kind} ${oid} is not in its parent.`);
  const j = Math.max(0, Math.min(list.length - 1, i + delta));
  const [x] = list.splice(i, 1);
  list.splice(j, 0, x);
  owner[field] = list;
  return j;
}

/** Moves a topic to another block or a lesson to another topic (appended at the end). */
export function reparent(model, kind, oid, newParentOid) {
  if (kind === "topic") {
    const t = need(model, "topic", oid), from = need(model, "block", t.blockOid), to = need(model, "block", newParentOid);
    from.topicOidList = without(from.topicOidList, oid); to.topicOidList = [...(to.topicOidList ?? []), oid]; t.blockOid = newParentOid;
  } else if (kind === "lesson") {
    const l = need(model, "lesson", oid), from = need(model, "topic", l.topicOid), to = need(model, "topic", newParentOid);
    from.lessonOidList = without(from.lessonOidList, oid); to.lessonOidList = [...(to.lessonOidList ?? []), oid]; l.topicOid = newParentOid;
  } else throw new Error(`${kind} cannot be moved to another parent.`);
}

/** Deletes a block, topic or lesson with everything under it; cards and questions only used there go too. Returns the deleted keys. */
export function removeStructure(model, kind, oid) {
  const deleted = [];
  const dropLesson = (lo) => {
    const l = model.lesson[lo];
    if (!l) return;
    for (const it of [...(l.itemList ?? [])]) { const r = unlinkItem(model, lo, it.oid); if (r.deleted) deleted.push(`${it.type}/${it.oid}`); }
    for (const t of Object.values(model.test)) for (const r of t.priorityRanges ?? []) { if (r.startPoint === lo) r.startPoint = null; if (r.endPoint === lo) r.endPoint = null; }
    delete model.lesson[lo]; deleted.push(`lesson/${lo}`);
  };
  const dropTopic = (to) => { const t = model.topic[to]; if (!t) return; for (const lo of t.lessonOidList ?? []) dropLesson(lo); delete model.topic[to]; deleted.push(`topic/${to}`); };
  if (kind === "lesson") { const l = need(model, "lesson", oid); const p = model.topic[l.topicOid]; if (p) p.lessonOidList = without(p.lessonOidList, oid); dropLesson(oid); }
  else if (kind === "topic") { const t = need(model, "topic", oid); const p = model.block[t.blockOid]; if (p) p.topicOidList = without(p.topicOidList, oid); dropTopic(oid); }
  else if (kind === "block") {
    const b = need(model, "block", oid);
    model.course.blockOidList = without(model.course.blockOidList, oid);
    for (const to of b.topicOidList ?? []) dropTopic(to);
    delete model.block[oid]; deleted.push(`block/${oid}`);
  } else throw new Error(`${kind} is not a part of the structure.`);
  return deleted;
}

/** Replaces the business data of an entity (its oid and the references owned by the structure stay). */
export function updateEntity(model, key, data) {
  if (key === "course") {
    const c = { ...data, blockOidList: model.course.blockOidList, trialTestOidList: data.trialTestOidList ?? model.course.trialTestOidList };
    // published and primary languages must be languages of the course (a language taken out leaves them)
    if (Array.isArray(c.languages) && c.languages.length) {
      if (Array.isArray(c.publishedLanguages)) c.publishedLanguages = c.publishedLanguages.filter((l) => c.languages.includes(l));
      if (c.primaryLanguage && !c.languages.includes(c.primaryLanguage)) c.primaryLanguage = c.languages[0];
    }
    model.course = c; return;
  }
  const [kind, oid] = key.split("/");
  const cur = need(model, kind, oid);
  const keep = { oid, ...(kind === "block" ? { topicOidList: cur.topicOidList } : {}), ...(kind === "topic" ? { lessonOidList: cur.lessonOidList, blockOid: cur.blockOid } : {}), ...(kind === "lesson" ? { topicOid: cur.topicOid, itemList: cur.itemList } : {}), ...(kind === "knowledgeCard" ? { lessonOidList: cur.lessonOidList } : {}), ...(kind === "question" ? { usageList: cur.usageList } : {}) };
  model[kind][oid] = applyLayout(kind, { ...data, ...keep });
}

/**
 * Ranges of tests whose start is after their end in the order of the course (lessons moved after the ranges were made) get their points
 * swapped: uuCourseKit takes the lessons from the start to the end, so such a range would have none. Returns how many were fixed.
 */
export function orderRanges(model) {
  const pos = new Map(lessonOrder(model).map((l, i) => [l.oid, i]));
  let n = 0;
  for (const t of Object.values(model.test ?? {})) {
    if (!(t.priorityRanges ?? []).some((r) => pos.get(r.startPoint) > pos.get(r.endPoint))) continue;
    t.priorityRanges = t.priorityRanges.map((r) => (pos.get(r.startPoint) > pos.get(r.endPoint) ? (n++, { ...r, startPoint: r.endPoint, endPoint: r.startPoint }) : r));
  }
  return n;
}

// Checkpoints are named by the order of their blocks, as in the courses made in uuCourseKit: "1. kontrolní bod", "1st Checkpoint".
const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
export const checkpointName = (n, lang) => (lang === "cs" || lang === "sk" ? `${n}. kontrolní bod` : `${ordinal(n)} Checkpoint`);
const DEFAULT_CHECKPOINT = /^\s*(checkpoint(\s*\d+)?|kontrolní bod|\d+\.\s*kontrolní bod|\d+(st|nd|rd|th)\s+checkpoint)\s*$/i;

/**
 * Names the checkpoints 1., 2. … by the order of their blocks in the course. Only a name the author did not write is changed (empty,
 * "Checkpoint", or a numbered one): a checkpoint renamed by hand keeps its name. Returns how many were renamed.
 */
export function numberCheckpoints(model) {
  const langs = languagesOf(model);
  let n = 0, renamed = 0;
  for (const bo of model.course?.blockOidList ?? []) {
    const t = model.test?.[model.block?.[bo]?.testOid];
    if (!t) continue;
    n++;
    const names = t.name ?? {};
    if (!Object.values(names).every((v) => !v || DEFAULT_CHECKPOINT.test(String(v)))) continue;
    const next = Object.fromEntries(langs.map((l) => [l, checkpointName(n, l)]));
    if (JSON.stringify(next) !== JSON.stringify(Object.fromEntries(langs.map((l) => [l, names[l]])))) { model.test[t.oid] = { ...t, name: { ...names, ...next } }; renamed++; }
  }
  return renamed;
}

/**
 * The cards and questions whose texts are not in the layout of courseModel/layout.mjs yet: what applyLayoutAll would change.
 * { knowledgeCard: n, question: n, items: [{ key, name, type, lessonOid }] } (lessonOid: the first lesson the item is in, to open it there).
 */
export function layoutPending(model) {
  const out = { knowledgeCard: 0, question: 0, items: [] };
  for (const kind of ["knowledgeCard", "question"]) for (const e of Object.values(model[kind] ?? {})) {
    if (JSON.stringify(applyLayout(kind, e)) === JSON.stringify(e)) continue;
    out[kind]++;
    const lessonOid = kind === "knowledgeCard" ? (e.lessonOidList ?? [])[0] ?? null : (e.usageList ?? []).find((u) => u.type === "lesson")?.oid ?? null;
    out.items.push({ key: `${kind}/${e.oid}`, name: e.name ?? null, type: kind === "question" ? e.type ?? null : null, lessonOid });
  }
  return out;
}

/** Every card and question of the course in the layout of courseModel/layout.mjs (texts downloaded from uuCourseKit included). */
export function applyLayoutAll(model) {
  let n = 0;
  for (const kind of ["knowledgeCard", "question"]) for (const [oid, e] of Object.entries(model[kind] ?? {})) {
    const next = applyLayout(kind, e);
    if (JSON.stringify(next) !== JSON.stringify(e)) { model[kind][oid] = next; n++; }
  }
  return n;
}

/** Adds a language to texts: copies nothing, the author fills it in (or the agent translates, phase 2 of the product). */
export const languagesOf = (model) => model.course?.languages?.length ? model.course.languages : ["cs"];

// ---- states ---------------------------------------------------------------------------------------------------
/** The states an author sets (uuCourseKit: initial is only the start, closed comes with deleting). */
export const SETTABLE_STATES = ["underConstruction", "onReview", "published", "passive"];
const STATE_KINDS = ["block", "topic", "lesson", "knowledgeCard", "question", "test"];

/** The entity and everything under it in the structure: block → topics → lessons → cards and questions. 'course' = all of it. */
export function subtreeKeys(model, key) {
  const out = [];
  const lesson = (oid) => { const l = model.lesson?.[oid]; if (!l) return; out.push(`lesson/${oid}`); for (const it of l.itemList ?? []) if (model[it.type]?.[it.oid]) out.push(`${it.type}/${it.oid}`); };
  const topic = (oid) => { const t = model.topic?.[oid]; if (!t) return; out.push(`topic/${oid}`); (t.lessonOidList ?? []).forEach(lesson); };
  const block = (oid) => { const b = model.block?.[oid]; if (!b) return; out.push(`block/${oid}`); (b.topicOidList ?? []).forEach(topic); };
  if (key === "course") { (model.course?.blockOidList ?? Object.keys(model.block ?? {})).forEach(block); for (const oid of Object.keys(model.test ?? {})) out.push(`test/${oid}`); return [...new Set(out)]; }
  const [kind, oid] = String(key).split("/");
  if (kind === "block") block(oid); else if (kind === "topic") topic(oid); else if (kind === "lesson") lesson(oid); else if (model[kind]?.[oid]) out.push(key);
  return [...new Set(out)];
}

/**
 * Sets the state of entities at once. `keys`: 'course' or '<kind>/<oid>'; `withContent` adds what is under each of them;
 * `kinds` keeps only these kinds (e.g. only lessons of a block); `from` changes only entities now in one of these states.
 * Returns the keys whose state changed.
 */
export function setStates(model, keys, state, { withContent = false, kinds = null, from = null } = {}) {
  if (!SETTABLE_STATES.includes(state)) throw new Error(`State ${state} cannot be set; use one of ${SETTABLE_STATES.join(", ")}.`);
  const all = new Set();
  for (const k of [].concat(keys ?? [])) {
    if (k === "course" && !withContent) throw new Error("The course itself has no state to set here (it is the state of the branch); use withContent to set what is in it.");
    for (const x of withContent ? subtreeKeys(model, k) : [k]) all.add(x);
  }
  const changed = [];
  for (const k of all) {
    const [kind, oid] = k.split("/");
    if (!STATE_KINDS.includes(kind)) continue;
    if (kinds?.length && !kinds.includes(kind)) continue;
    const e = need(model, kind, oid);
    const cur = e.state ?? "initial";
    if (from?.length && !from.includes(cur)) continue;
    if (cur === state) continue;
    model[kind][oid] = { ...e, state };
    changed.push(k);
  }
  return changed;
}

/** Counts of states: { [kind]: { [state]: n } } over the structure, the cards, questions and tests. */
export function stateSummary(model) {
  const out = {};
  for (const kind of STATE_KINDS) for (const e of Object.values(model[kind] ?? {})) { const s = e.state ?? "initial"; ((out[kind] ??= {})[s] = (out[kind][s] ?? 0) + 1); }
  return out;
}

// ---- tests -----------------------------------------------------------------------------------------------------

const TEST_NAMES = {
  cs: { checkpoint: "Checkpoint", finalTest: "Závěrečný test", trialTest: "Zkušební test", exam: "Zkouška", custom: "Test" },
  en: { checkpoint: "Checkpoint", finalTest: "Final test", trialTest: "Trial test", exam: "Exam", custom: "Test" },
};

/** The lessons a new test of a kind covers: the lessons of its block for a checkpoint, else the whole course. */
function scopeLessons(model, kind, blockOid) {
  const order = lessonOrder(model);
  return kind === "checkpoint" ? order.filter((l) => l.blockOid === blockOid) : order;
}

/**
 * Splits the lessons of a test into ranges by topics (at most 10; neighbouring topics are joined when there are more) and gives each
 * range a share by the number of its questions. Keeps the share of hidden questions of the first range. Returns the ranges.
 */
export function autoRanges(model, testOid, { lessons } = {}) {
  const t = need(model, "test", testOid);
  const kind = testKindOf(model, testOid);
  const blockOid = kind === "checkpoint" ? Object.values(model.block).find((b) => b.testOid === testOid)?.oid ?? t.blockOid : null;
  const scope = lessons ? lessonOrder(model).filter((l) => lessons.includes(l.oid)) : scopeLessons(model, kind, blockOid);
  if (!scope.length) throw new Error("The test has no lessons to cover.");
  let groups = [];
  for (const l of scope) { const g = groups[groups.length - 1]; if (g && g.topicOid === l.topicOid) g.lessons.push(l.oid); else groups.push({ topicOid: l.topicOid, lessons: [l.oid] }); }
  while (groups.length > 10) { // join the smallest neighbouring pair
    let best = 0;
    for (let i = 1; i < groups.length - 1; i++) if (groups[i].lessons.length + groups[i + 1].lessons.length < groups[best].lessons.length + groups[best + 1].lessons.length) best = i;
    groups.splice(best, 2, { topicOid: groups[best].topicOid, lessons: [...groups[best].lessons, ...groups[best + 1].lessons] });
  }
  const sizes = groups.map((g) => { const p = poolOf(model, g.lessons); return p.visible.length + p.hidden.length; });
  const total = sizes.reduce((a, b) => a + b, 0);
  const raw = sizes.map((s) => (total ? (s * 100) / total : 100 / groups.length));
  const shares = raw.map(Math.floor);
  let rest = 100 - shares.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rest > 0) { shares[i]++; rest--; } });
  const hiddenShare = t.priorityRanges?.[0]?.hiddenQuestionsShare ?? 0;
  const langs = languagesOf(model);
  t.priorityRanges = groups.map((g, i) => ({
    label: groups.length > 1 ? Object.fromEntries(langs.map((l) => [l, model.topic[g.topicOid]?.name?.[l] ?? Object.values(model.topic[g.topicOid]?.name ?? {}).find(Boolean) ?? null]).filter(([, v]) => v)) : null,
    startPoint: g.lessons[0], endPoint: g.lessons[g.lessons.length - 1], priority: shares[i],
    minScoreToPass: null, minScoreToFullStar: null, mandatoryQuestionList: [], questionList: [], shuffleQuestions: true,
    hiddenQuestionsShare: hiddenShare || null,
  }));
  return t.priorityRanges;
}

/**
 * A new test of a kind (checkpoint | finalTest | trialTest | exam) with the settings of its preset, linked where it belongs:
 * a checkpoint to its block (replacing the block's checkpoint), a final test to the course, a trial test to the trial tests.
 */
/** The custom combinations of a test (Add test › Custom test…): where it shows, its category in uuCourseKit, how it is limited. */
export const CUSTOM_PLACES = ["trial", "hidden", "visible"];
export const CUSTOM_CATEGORIES = [null, "prerequisiteTest", "scanTest", "finalExam"];
/**
 * A test of an own combination: `place` trial (among the trial tests) | hidden (hideTest, by its link only) | visible (on its own),
 * `category` one of CUSTOM_CATEGORIES, `limitType` questionLimit | testLimit, `hiddenShare` % of hidden questions in its ranges.
 */
function addCustomTest(model, { name, lang = "cs", place = "visible", category = null, limitType = "testLimit", hiddenShare = 0 } = {}) {
  if (!CUSTOM_PLACES.includes(place)) throw new Error(`Unknown place of a test: ${place} (${CUSTOM_PLACES.join(", ")}).`);
  if (!CUSTOM_CATEGORIES.includes(category ?? null)) throw new Error(`Unknown category of a test: ${category} (${CUSTOM_CATEGORIES.filter(Boolean).join(", ")}).`);
  if (!["questionLimit", "testLimit"].includes(limitType)) throw new Error(`Unknown limit type: ${limitType} (questionLimit, testLimit).`);
  const share = Math.max(0, Math.min(100, Math.round(Number(hiddenShare) || 0)));
  const oid = newLocalId();
  const words = TEST_NAMES[lang === "cs" || lang === "sk" ? "cs" : "en"];
  const { category: _c, ...base } = TEST_PRESETS[place === "hidden" ? "exam" : "trialTest"];
  model.test[oid] = { oid, name: lsi(lang, name || words.custom), desc: null, state: "underConstruction", ...base, ...(category ? { category } : {}), hideTest: place === "hidden", limitType, ...(limitType === "testLimit" ? { maxDuration: base.maxDuration || 900 } : {}), priorityRanges: [{ priority: 100, hiddenQuestionsShare: share || null }] };
  if (place === "trial") model.course = { ...model.course, trialTestOidList: [...(model.course.trialTestOidList ?? []), oid] };
  if (lessonOrder(model).length) autoRanges(model, oid);
  else model.test[oid].priorityRanges = [{ label: null, startPoint: null, endPoint: null, priority: 100, mandatoryQuestionList: [], questionList: [], shuffleQuestions: true, hiddenQuestionsShare: share || null }];
  return oid;
}

export function addTest(model, { kind = "checkpoint", blockOid = null, name, lang = "cs", settings = {}, custom = null } = {}) {
  if (kind === "custom") return addCustomTest(model, { name, lang, ...(custom ?? {}) });
  if (!TEST_PRESETS[kind]) throw new Error(`Unknown kind of test: ${kind} (checkpoint, finalTest, trialTest, exam, custom).`);
  if (kind === "checkpoint") need(model, "block", blockOid);
  const oid = newLocalId();
  const words = TEST_NAMES[lang === "cs" || lang === "sk" ? "cs" : "en"];
  const { category, ...preset } = TEST_PRESETS[kind];
  model.test[oid] = { oid, name: lsi(lang, name ?? words[kind]), desc: null, state: "underConstruction", ...(category ? { category } : {}), ...(kind === "checkpoint" ? { blockOid } : {}), ...preset, ...settings, priorityRanges: [] };
  if (kind === "checkpoint") model.block[blockOid] = { ...model.block[blockOid], testOid: oid };
  if (kind === "finalTest") model.course = { ...model.course, finalTestOid: oid };
  if (kind === "trialTest") model.course = { ...model.course, trialTestOidList: [...(model.course.trialTestOidList ?? []), oid] };
  model.test[oid].priorityRanges = [{ priority: 100, hiddenQuestionsShare: HIDDEN_SHARE[kind] || null }];
  if (scopeLessons(model, kind, blockOid).length) autoRanges(model, oid);
  else model.test[oid].priorityRanges = [{ label: null, startPoint: null, endPoint: null, priority: 100, mandatoryQuestionList: [], questionList: [], shuffleQuestions: true, hiddenQuestionsShare: HIDDEN_SHARE[kind] || null }];
  return oid;
}

/** Deletes a test and every link to it (block checkpoint, final test, trial tests, test usages of questions). */
export function removeTest(model, oid) {
  need(model, "test", oid);
  for (const b of Object.values(model.block)) if (b.testOid === oid) model.block[b.oid] = { ...b, testOid: null };
  if (model.course.finalTestOid === oid) model.course = { ...model.course, finalTestOid: null };
  if ((model.course.trialTestOidList ?? []).includes(oid)) model.course = { ...model.course, trialTestOidList: model.course.trialTestOidList.filter((o) => o !== oid) };
  for (const q of Object.values(model.question)) if ((q.usageList ?? []).some((u) => u.type === "test" && u.oid === oid)) model.question[q.oid] = { ...q, usageList: q.usageList.filter((u) => !(u.type === "test" && u.oid === oid)) };
  delete model.test[oid];
  return `test/${oid}`;
}

/** Links an existing test as a block checkpoint, the final test or a trial test (or unlinks it: kind "exam" / "other"). */
export function setTestKind(model, oid, kind, { blockOid } = {}) {
  const t = need(model, "test", oid);
  for (const b of Object.values(model.block)) if (b.testOid === oid) model.block[b.oid] = { ...b, testOid: null };
  if (model.course.finalTestOid === oid) model.course = { ...model.course, finalTestOid: null };
  model.course = { ...model.course, trialTestOidList: (model.course.trialTestOidList ?? []).filter((o) => o !== oid) };
  const next = { ...t };
  if (kind === "checkpoint") { need(model, "block", blockOid); model.block[blockOid] = { ...model.block[blockOid], testOid: oid }; next.blockOid = blockOid; next.category = "checkpoint"; next.hideTest = true; }
  else if (kind === "finalTest") { model.course = { ...model.course, finalTestOid: oid }; next.category = "finalTest"; next.hideTest = true; }
  else if (kind === "trialTest") { model.course = { ...model.course, trialTestOidList: [...model.course.trialTestOidList, oid] }; if (next.category === "checkpoint" || next.category === "finalTest") next.category = null; next.hideTest = false; }
  else if (kind === "exam") { if (next.category === "checkpoint" || next.category === "finalTest") next.category = null; next.hideTest = true; if (next.limitType !== "testLimit") { next.limitType = "testLimit"; next.maxDuration ||= TEST_PRESETS.exam.maxDuration; } }
  else throw new Error(`Unknown kind of test: ${kind}`);
  model.test[oid] = next;
  return kind;
}

/** The order of the trial tests (oids of tests). */
export function setTrialTests(model, oids) {
  for (const o of oids) need(model, "test", o);
  model.course = { ...model.course, trialTestOidList: [...new Set(oids)] };
}

/** Changes a range of a test: { label, startPoint, endPoint, priority, hiddenQuestionsShare, mandatoryQuestionList, questionList, shuffleQuestions, minScoreToPass, minScoreToFullStar }. */
export function setTestRange(model, oid, index, data) {
  const t = need(model, "test", oid);
  const list = [...(t.priorityRanges ?? [])];
  if (index === list.length) { if (list.length >= 10) throw new Error("A test has at most 10 ranges."); list.push({ label: null, startPoint: null, endPoint: null, priority: 0, mandatoryQuestionList: [], questionList: [], shuffleQuestions: true, hiddenQuestionsShare: null }); }
  if (!list[index]) throw new Error(`The test has no range ${index + 1}.`);
  for (const k of ["startPoint", "endPoint"]) if (data[k]) need(model, "lesson", data[k]);
  for (const k of ["mandatoryQuestionList", "questionList"]) if (data[k]) { if (data[k].length > 10) throw new Error(`${k}: at most 10 questions.`); for (const q of data[k]) need(model, "question", q); }
  list[index] = { ...list[index], ...data };
  model.test[oid] = { ...t, priorityRanges: list };
  return list[index];
}

export function removeTestRange(model, oid, index) {
  const t = need(model, "test", oid);
  if ((t.priorityRanges ?? []).length <= 1) throw new Error("A test needs at least one range.");
  model.test[oid] = { ...t, priorityRanges: t.priorityRanges.filter((_, i) => i !== index) };
}

/** Makes questions hidden (only in tests, never shown in lessons) or visible again. A hidden question cannot be for a competition. */
export function setHidden(model, oids, hidden = true) {
  const changed = [];
  for (const oid of [].concat(oids)) {
    const q = need(model, "question", oid);
    if (Boolean(q.hiddenQuestion) === Boolean(hidden)) continue;
    model.question[oid] = { ...q, hiddenQuestion: Boolean(hidden), ...(hidden ? { isForCompetition: false } : {}) };
    changed.push(`question/${oid}`);
  }
  return changed;
}
