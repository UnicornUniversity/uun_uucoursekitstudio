// A text search across the whole course: names, descriptions, the texts of cards and questions, answers and feedback, tests.
// Words are matched without case and diacritics ("prijem" finds "Příjem"); an entity matches when it contains all the words
// (in any of its texts and languages). Results go in the order of the course: blocks, topics, lessons with their items, tests.
import { lessonOrder } from "./testCheck.mjs";

/** Lowercase without diacritics. */
export const fold = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Plain text of a uu5string / HTML value: no tags, no `<uu5string/>`, entities and whitespace tidied. */
export function plain(s) {
  return String(s ?? "")
    .replace(/<uu5string\s*\/>/g, "")
    .replace(/<uu5json\s*\/>[\s\S]*$/, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").trim();
}

/** The searchable fields of an entity per kind: [field label, value] (a value is a string, an LSI object or a nested array). */
const FIELDS = {
  block: ["name", "desc"],
  topic: ["name", "desc"],
  lesson: ["name", "desc", "startDesc", "endDesc"],
  knowledgeCard: ["name", "task", "solution"],
  question: ["name", "instruction", "task", "answerList", "successFeedback", "errorFeedback", "resultFeedback"],
  test: ["name", "desc"],
  course: ["name", "title", "desc", "intro", "sources"],
};

/** All the texts of a value: an LSI object gives one text per language, arrays are walked (answers, rows of answers). */
function texts(v, out = []) {
  if (v == null) return out;
  if (typeof v === "string") { const p = plain(v); if (p) out.push(p); return out; }
  if (Array.isArray(v)) { for (const x of v) texts(x, out); return out; }
  if (typeof v === "object") { for (const x of Object.values(v)) if (typeof x === "string" || Array.isArray(x) || (x && typeof x === "object")) texts(x, out); }
  return out;
}

const lsiName = (v, lang) => (v && typeof v === "object" ? v[lang] || Object.values(v).find((x) => typeof x === "string" && x) || "" : String(v ?? ""));

/** A short piece of `text` around the first match of `word` (… at the cut ends). */
function snippet(text, word, size = 90) {
  const i = fold(text).indexOf(word);
  if (i < 0 || text.length <= size) return text.slice(0, size) + (text.length > size ? "…" : "");
  const from = Math.max(0, i - Math.floor(size / 3)), to = Math.min(text.length, from + size);
  return `${from ? "…" : ""}${text.slice(from, to).trim()}${to < text.length ? "…" : ""}`;
}

/**
 * Searches the course model. Returns up to `limit` hits { key, kind, type?, hidden?, name, lessonOid?, field, snippet, inName }
 * plus `total` (all matches). `key` is the entity key of the app (`lesson/<oid>`, `question/<oid>`, `course`).
 */
export function searchCourse(model, query, { lang = "cs", limit = 200 } = {}) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return { hits: [], total: 0 };
  const seen = new Set(), hits = [];
  let total = 0;
  const visit = (kind, oid, e, lessonOid = null) => {
    const key = kind === "course" ? "course" : `${kind}/${oid}`;
    if (!e || seen.has(key)) return;
    seen.add(key);
    const fields = (FIELDS[kind] ?? ["name"]).map((f) => [f, texts(e[f])]).filter(([, ts]) => ts.length);
    const all = fold(fields.flatMap(([, ts]) => ts).join(" \n "));
    if (!words.every((w) => all.includes(w))) return;
    total++;
    if (hits.length >= limit) return;
    const nameText = fold(texts(e.name).join(" "));
    const inName = words.every((w) => nameText.includes(w));
    // the field shown: the first one with a word in it (the name only when nothing else matched)
    const [field, ts] = fields.find(([f, xs]) => f !== "name" && xs.some((x) => words.some((w) => fold(x).includes(w)))) ?? fields.find(([, xs]) => xs.some((x) => words.some((w) => fold(x).includes(w)))) ?? fields[0];
    const text = ts.find((x) => words.some((w) => fold(x).includes(w))) ?? ts[0];
    hits.push({
      key, kind, oid: oid ?? null, lessonOid,
      ...(kind === "question" ? { type: e.type, hidden: Boolean(e.hiddenQuestion) } : {}),
      name: plain(lsiName(e.name, lang)), field, snippet: field === "name" ? "" : snippet(text, words.find((w) => fold(text).includes(w)) ?? words[0]), inName,
    });
  };
  visit("course", null, model.course);
  const lessons = lessonOrder(model);
  const doneBlocks = new Set(), doneTopics = new Set();
  for (const l of lessons) {
    if (!doneBlocks.has(l.blockOid)) { doneBlocks.add(l.blockOid); visit("block", l.blockOid, model.block?.[l.blockOid]); }
    if (!doneTopics.has(l.topicOid)) { doneTopics.add(l.topicOid); visit("topic", l.topicOid, model.topic?.[l.topicOid]); }
    const lesson = model.lesson[l.oid];
    visit("lesson", l.oid, lesson);
    for (const it of lesson.itemList ?? []) visit(it.type, it.oid, model[it.type]?.[it.oid], l.oid);
  }
  for (const kind of ["block", "topic", "test"]) for (const [oid, e] of Object.entries(model[kind] ?? {})) visit(kind, oid, e);
  return { hits, total };
}
