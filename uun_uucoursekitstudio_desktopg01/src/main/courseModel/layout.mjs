// The look of the texts of cards and questions the way uuCourseKit courses use it: the text is a Uu5RichTextBricks.Block inside a
// Uu5Bricks.Section that carries the font size and alignment.
//   card task      28 px, bold, centred          card solution  15 px, centred
//   question task  18–24 px by its length, centred   answers   15 px
// T01 / T09 (cloze) keep their task plain text (uuCourseKit puts the answer fields into it), so they are left as they are.
// Pure (no Node or DOM): the main process normalises what it saves, the editors show the text inside the wrapper.

const UU5 = "<uu5string/>";
const PREFIX = /^\s*<uu5string\s*\/>\s*/;
const CLOZE = new Set(["T01", "T09"]);
const UU5_ANSWERS = new Set(["T02", "T03", "T06", "T07"]);

export const CARD_TASK = { section: { textAlign: "center", fontSize: "28px", lineHeight: "38px", fontWeight: "bold" }, block: {} };
export const CARD_SOLUTION = { section: { textAlign: "center", fontSize: "15px", lineHeight: "22px", fontWeight: "normal" }, block: { marginTop: "12px", marginBottom: "12px" } };
export const ANSWER = { section: { fontSize: "15px" }, block: {} };

/** The task of a question: the shorter, the bigger (24 px for a short question down to 18 px for a long one). */
export function questionTaskLayout(inner) {
  const n = plainLength(inner);
  const size = n <= 50 ? 24 : n <= 100 ? 22 : n <= 160 ? 20 : 18;
  return { section: { textAlign: "center", fontSize: `${size}px`, lineHeight: `${Math.round(size * 1.35)}px` }, block: {} };
}

const esc = (s) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
const unesc = (s) => s.replace(/\\(.)/g, "$1");
const style = (o) => `"<uu5json/>${esc(JSON.stringify(o))}"`;
const plainLength = (s) => String(s ?? "").replace(PREFIX, "").replace(/<[^>]*>/g, "").replace(/&nbsp;|\s+/g, " ").trim().length;
const isEmpty = (s) => !String(s ?? "").replace(PREFIX, "").trim();

const WRAPPED = /^\s*<uu5string\s*\/>\s*<Uu5Bricks\.Section\s+style="(?:[^"\\]|\\.)*"\s*>\s*<Uu5RichTextBricks\.Block\s+style="(?:[^"\\]|\\.)*"\s+uu5String="((?:[^"\\]|\\.)*)"\s*\/>\s*<\/Uu5Bricks\.Section>\s*$/;

/** The uu5string inside the wrapper (Section with one Block), or null when the text is not wrapped that way. */
export function unwrap(text) {
  const m = WRAPPED.exec(String(text ?? ""));
  if (!m) return null;
  const inner = unesc(m[1]);
  return PREFIX.test(inner) ? inner : UU5 + inner;
}

// pictures and diagrams stay children of the Section, outside the Blocks: the tools that find them (diagram_set, the picture upload)
// read them unescaped
const MEDIA = /<(?:Uu5ImagingBricks\.Image|UuBml\.Draw\.Diagram)\b(?:[^>"]|"(?:[^"\\]|\\.)*")*\/>/g;

/**
 * The text in the wrapper of `layout` (an object or a function of the inner text). An empty text stays empty; a text already wrapped in
 * one Block gets the current layout; a text with its own Section (several blocks, an InfoBlock …) is kept as the author made it.
 */
export function wrap(text, layout) {
  const s = String(text ?? "");
  if (isEmpty(s)) return s;
  const inner = unwrap(s) ?? (/^\s*(<uu5string\s*\/>)?\s*<Uu5Bricks\.Section\b/.test(s) ? null : PREFIX.test(s) ? s : UU5 + s);
  if (inner == null) return s;
  const l = typeof layout === "function" ? layout(inner) : layout;
  const body = inner.replace(PREFIX, "");
  const parts = [];
  let at = 0;
  const block = (t) => { if (t.trim()) parts.push(`<Uu5RichTextBricks.Block style=${style(l.block)} uu5String="${esc(UU5 + t.trim())}"/>`); };
  for (const m of body.matchAll(MEDIA)) { block(body.slice(at, m.index)); parts.push(m[0]); at = m.index + m[0].length; }
  block(body.slice(at));
  return `${UU5}<Uu5Bricks.Section style=${style(l.section)}>${parts.join("")}</Uu5Bricks.Section>`;
}

const SECTION = /^\s*<uu5string\s*\/>\s*<Uu5Bricks\.Section\s+style="(?:[^"\\]|\\.)*"\s*>([\s\S]*)<\/Uu5Bricks\.Section>\s*$/;
const BLOCK = /<Uu5RichTextBricks\.Block\s+style="(?:[^"\\]|\\.)*"\s+uu5String="((?:[^"\\]|\\.)*)"\s*\/>/g;
/**
 * The text without the look: the Blocks of a wrapped text (and the pictures between them) joined back into one uu5string, so that
 * wrapping a text (or changing its font size) is not a change of what it says. A text that is not wrapped comes back as it is.
 */
export function unlayout(text) {
  const m = typeof text === "string" ? SECTION.exec(text) : null;
  if (!m) return text;
  const rest = m[1].replace(BLOCK, "").replace(MEDIA, "");
  if (rest.trim()) return text; // a Section of the author's own (other bricks in it)
  const parts = [];
  for (const b of m[1].matchAll(new RegExp(`${BLOCK.source}|${MEDIA.source}`, "g"))) {
    parts.push(b[1] != null ? unesc(b[1]).replace(PREFIX, "") : b[0]);
  }
  return UU5 + parts.join("");
}

const mapLsi = (v, f) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).map(([k, s]) => [k, typeof s === "string" ? f(s) : s])) : v);
const wrapAnswer = (a) => (Array.isArray(a) ? a.map(wrapAnswer) : mapLsi(a, (s) => wrap(s, ANSWER)));

/** The layout of a field of an entity for the editors: (kind, field, questionType) → layout, or null when the field is not wrapped. */
export function layoutOf(kind, field, type) {
  if (kind === "knowledgeCard") return field === "task" ? CARD_TASK : field === "solution" ? CARD_SOLUTION : null;
  if (kind === "question" && !CLOZE.has(type)) return field === "task" ? questionTaskLayout : field === "answer" && UU5_ANSWERS.has(type) ? ANSWER : null;
  return null;
}

/** The data of a card or a question with its texts in the layout (other kinds unchanged). */
export function applyLayout(kind, data) {
  if (!data || typeof data !== "object") return data;
  if (kind === "knowledgeCard") return { ...data, ...(data.task ? { task: mapLsi(data.task, (s) => wrap(s, CARD_TASK)) } : {}), ...(data.solution ? { solution: mapLsi(data.solution, (s) => wrap(s, CARD_SOLUTION)) } : {}) };
  if (kind === "question" && !CLOZE.has(data.type)) {
    const out = { ...data };
    if (data.task) out.task = mapLsi(data.task, (s) => wrap(s, questionTaskLayout));
    if (UU5_ANSWERS.has(data.type) && Array.isArray(data.answerList)) out.answerList = data.answerList.map(wrapAnswer);
    return out;
  }
  return data;
}
