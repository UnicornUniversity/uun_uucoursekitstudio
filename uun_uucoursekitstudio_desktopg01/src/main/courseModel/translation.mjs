// Translation of a course: the texts of an entity by path ("task", "answerList.1.0", "answerList.0.desc"), what a language lacks that
// the source language has, and writing one language of the texts without touching the others (the agent translates by paths, so it
// never resends a whole LSI map and cannot drop a language by mistake).

/** Attributes that hold texts (LSI maps), in the order the author reads them. */
const TEXT_FIELDS = ["name", "desc", "title", "intro", "task", "solution", "instruction", "successFeedback", "errorFeedback", "resultFeedback", "studyMaterial", "answerList", "copyright"];
const LANG = /^[a-z]{2,3}(?:-[a-z0-9]+)?$/i;
const STRUCTURE = ["block", "topic", "test"];

export const isLsi = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length > 0 && Object.entries(v).every(([k, x]) => LANG.test(k) && (x == null || typeof x === "string"));
/** A text with content: not empty, not only the uu5string prefix. */
export const hasText = (s) => typeof s === "string" && s.replace(/^\s*<uu5string\s*\/>/, "").trim().length > 0;

/** [{ path, map }] — every LSI text of the entity (inside the answers too; the ids of pictures are not texts). */
export function textSlots(kind, entity) {
  const out = [];
  const walk = (v, path) => {
    if (isLsi(v)) { out.push({ path, map: v }); return; }
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}.${i}`));
    else if (v && typeof v === "object" && isLsi(v.desc)) out.push({ path: `${path}.desc`, map: v.desc }); // an answer with a picture (T04 / T05)
  };
  for (const f of TEXT_FIELDS) if (entity?.[f] != null) walk(entity[f], f);
  return out;
}

/** The paths of the texts `from` has and `to` has not. */
export const missingIn = (kind, entity, from, to) => textSlots(kind, entity).filter((s) => hasText(s.map[from]) && !hasText(s.map[to])).map((s) => s.path);

/**
 * The entity with the texts of `lang` set by path ({ "task": "…", "answerList.0.0": "…" }); the other languages stay. → { entity,
 * fields (top-level attributes that changed), unknown (paths that are not texts of the entity) }.
 */
export function setTranslation(kind, entity, lang, texts) {
  const e = structuredClone(entity), slots = new Set(textSlots(kind, entity).map((s) => s.path)), unknown = [], fields = new Set();
  for (const [path, value] of Object.entries(texts ?? {})) {
    if (!slots.has(path)) { unknown.push(path); continue; }
    const parts = path.split("."), last = parts.pop();
    let at = e;
    for (const p of parts) at = at[/^\d+$/.test(p) ? Number(p) : p];
    const map = Array.isArray(at) ? at[Number(last)] : at[last];
    map[lang] = value == null ? null : String(value);
    fields.add(path.split(".")[0]);
  }
  return { entity: e, fields: [...fields], unknown };
}

const nameOf = (e, lang) => (e?.name && typeof e.name === "object" ? e.name[lang] || Object.values(e.name).find(hasText) : e?.name) || "";
const itemsOf = (model, l) => (l.itemList ?? []).map((it) => [it.type, model[it.type]?.[it.oid]]).filter(([, x]) => x);

/**
 * What `to` lacks of `from` in the whole course: { total (texts), structure: [{ key, name, paths }] (course, blocks, topics, tests),
 * lessons: [{ lessonOid, name, missing }] (the lesson and its cards and questions), items: [{ key, paths }] (every entity that lacks some) }.
 */
export function missingTranslations(model, { from, to }) {
  const items = [], counted = new Set();
  const check = (kind, e) => {
    const key = kind === "course" ? "course" : `${kind}/${e.oid}`, paths = missingIn(kind, e, from, to);
    if (paths.length && !counted.has(key)) { counted.add(key); items.push({ key, paths }); }
    return paths;
  };
  const structure = [];
  if (model.course) { const p = check("course", model.course); if (p.length) structure.push({ key: "course", name: nameOf(model.course, from), paths: p }); }
  for (const kind of STRUCTURE) for (const e of Object.values(model[kind] ?? {})) { if (e.state === "closed") continue; const p = check(kind, e); if (p.length) structure.push({ key: `${kind}/${e.oid}`, name: nameOf(e, from), paths: p }); }
  const lessons = [];
  for (const l of Object.values(model.lesson ?? {})) {
    if (l.state === "closed") continue;
    let missing = check("lesson", l).length;
    for (const [kind, x] of itemsOf(model, l)) if (x.state !== "closed") missing += check(kind, x).length;
    if (missing) lessons.push({ lessonOid: l.oid, name: nameOf(l, from), missing });
  }
  return { total: items.reduce((n, x) => n + x.paths.length, 0), structure, lessons, items };
}

/** The lesson and its cards and questions side by side for a review of the translation: [{ key, type, texts: [{ path, from, to }] }]. */
export function lessonPairs(model, lessonOid, { from, to }) {
  const l = model.lesson?.[lessonOid];
  if (!l) return [];
  const pairs = (kind, e) => ({ key: `${kind}/${e.oid}`, ...(e.type ? { type: e.type } : {}), texts: textSlots(kind, e).filter((s) => hasText(s.map[from]) || hasText(s.map[to])).map((s) => ({ path: s.path, from: hasText(s.map[from]) ? s.map[from] : null, to: hasText(s.map[to]) ? s.map[to] : null })) });
  return [pairs("lesson", l), ...itemsOf(model, l).filter(([, x]) => x.state !== "closed").map(([kind, x]) => pairs(kind, x))].filter((p) => p.texts.length);
}
