// The look of the texts of cards and questions the way uuCourseKit courses use it: the text is a Uu5RichTextBricks.Block inside a
// Uu5Bricks.Section that carries the font size and alignment.
//   card task      28 px, bold, centred          card solution  15 px, centred
//   question task  18–24 px by its length, centred   answers   15 px
// T01 / T09 (cloze) keep their task plain text (uuCourseKit puts the answer fields into it), so they are left as they are.
// Pure (no Node or DOM): the main process normalises what it saves, the editors show the text inside the wrapper.

const UU5 = "<uu5string/>";
// uuCourseKit's own editor may put a zero-width space (or a BOM) right after <uu5string/>: it counts as white space here
const PREFIX = /^[\s\u200b\ufeff]*<uu5string\s*\/>[\s\u200b\ufeff]*/;
const CLOZE = new Set(["T01", "T09"]);
/** The gaps of a T01 / T09 task as plain $n: the visual editor (uu5richtext) writes "$" as &#36;, which uuCourseKit does not count as a gap. */
export const gapSigns = (s) => (typeof s === "string" ? s.replace(/&(?:#36|#x24|dollar);(?=\d)/gi, "$") : s);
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
const plainLength = (s) => plainText(s).length;
const isEmpty = (s) => !String(s ?? "").replace(PREFIX, "").trim();

const WRAPPED = /^[\s\u200b\ufeff]*<uu5string\s*\/>[\s\u200b\ufeff]*<Uu5Bricks\.Section\s+style=(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*>\s*<Uu5RichTextBricks\.Block\s+style=(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s+uu5String="((?:[^"\\]|\\.)*)"\s*\/>\s*<\/Uu5Bricks\.Section>\s*$/;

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
const HAS_MEDIA = new RegExp(MEDIA.source);
// a tag with its attributes; a quoted value may hold ">" or escaped quotes (a style, a nested uu5String)
const TAG = /<(\/?)([A-Za-z][\w.]*)((?:\s+[\w-]+(?:\s*=\s*(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^\s>"']+))?)*)\s*(\/?)>/g;
const VOID = new Set(["br", "hr", "img", "wbr"]);

/**
 * The body cut into text and pictures: a picture at the top level is cut out alone; a picture inside an element of the author's (a
 * centring Section around it) takes that whole element with it, so no Block is left with half of a tag pair. [{ s, media }]
 */
function cutMedia(body) {
  const out = [];
  let text = "", depth = 0, start = 0, at = 0;
  const push = (s, media) => { if (media) { if (text) out.push({ s: text, media: false }); text = ""; out.push({ s, media: true }); } else text += s; };
  for (const m of body.matchAll(TAG)) {
    const [tag, close, name, , self] = m;
    const selfClosing = self === "/" || VOID.has(name.toLowerCase());
    if (depth === 0) {
      push(body.slice(at, m.index), false);
      if (close) { push(tag, false); at = m.index + tag.length; continue; } // a stray closing tag: text as it was
      if (selfClosing) { push(tag, HAS_MEDIA.test(tag) && new RegExp(`^${MEDIA.source}$`).test(tag)); at = m.index + tag.length; continue; }
      depth = 1; start = m.index;
    } else if (close) {
      if (--depth === 0) { const el = body.slice(start, m.index + tag.length); push(el, HAS_MEDIA.test(el)); at = m.index + tag.length; }
    } else if (!selfClosing) depth++;
  }
  push(body.slice(depth ? start : at), false); // an element never closed stays text
  if (text) out.push({ s: text, media: false });
  return out;
}

/**
 * The text in the wrapper of `layout` (an object or a function of the inner text). An empty text stays empty; a text already wrapped
 * (its Blocks and the pictures between them) gets the current layout; a text with its own Section (several blocks, an InfoBlock …) is kept as the author made it.
 */
export function wrap(text, layout) {
  const s = String(text ?? "");
  if (isEmpty(s)) return s;
  const plain = unlayout(s); // a text already in the wrapper (its Blocks and the pictures between them) gets the current layout
  // Blocks and other bricks with no Section around them (written in the section editor): the author's own content, in the Section of the layout
  if (plain === s && BARE.test(s)) {
    const l = typeof layout === "function" ? layout(s) : layout;
    return `${UU5}<Uu5Bricks.Section style=${style(l.section)}>${s.replace(PREFIX, "").trim()}</Uu5Bricks.Section>`;
  }
  const inner = plain !== s ? plain : unwrap(s) ?? (/^[\s\u200b\ufeff]*(<uu5string\s*\/>)?[\s\u200b\ufeff]*<Uu5Bricks\.Section\b/.test(s) ? null : PREFIX.test(s) ? s : UU5 + s);
  if (inner == null) return s;
  const l = typeof layout === "function" ? layout(inner) : layout;
  const parts = cutMedia(inner.replace(PREFIX, "")).map(({ s: t, media }) => (media ? t : t.trim() ? `<Uu5RichTextBricks.Block style=${style(l.block)} uu5String="${esc(UU5 + t.trim())}"/>` : ""));
  return `${UU5}<Uu5Bricks.Section style=${style(l.section)}>${parts.join("")}</Uu5Bricks.Section>`;
}

// the style in double quotes (as Studio writes it) or in single quotes (as uuCourseKit's editor may)
const SECTION = /^[\s\u200b\ufeff]*<uu5string\s*\/>[\s\u200b\ufeff]*<Uu5Bricks\.Section\s+style=(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*>([\s\S]*)<\/Uu5Bricks\.Section>\s*$/;
const BLOCK = /<Uu5RichTextBricks\.Block\s+(?:style=(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s+)?uu5String="((?:[^"\\]|\\.)*)"\s*\/>/g;
// a text that starts with a Block and has no Section around it
const BARE = /^[\s\u200b\ufeff]*(<uu5string\s*\/>)?[\s\u200b\ufeff]*<Uu5RichTextBricks\.Block\b/;
/**
 * The text without the look: the Blocks of a wrapped text (and the pictures between them) joined back into one uu5string, so that
 * wrapping a text (or changing its font size) is not a change of what it says. A text that is not wrapped comes back as it is.
 */
export function unlayout(text) {
  if (typeof text !== "string") return text;
  // in a Section, or Blocks with no Section around them (what the section editor of uuEcc writes into an empty text)
  const body = SECTION.exec(text)?.[1] ?? (BARE.test(text) ? text.replace(PREFIX, "") : null);
  if (body == null) return text;
  const parts = [];
  for (const c of cutMedia(body)) {
    if (c.media) { parts.push(c.s); continue; }
    const rest = c.s.replace(BLOCK, "");
    if (rest.trim()) return text; // a Section of the author's own (other bricks in it)
    for (const b of c.s.matchAll(BLOCK)) parts.push(unesc(b[1]).replace(PREFIX, ""));
  }
  // a text wrapped twice (an earlier version did not see uuCourseKit's own wrapper and put it into another one): down to the text
  return (parts.length === 1 && nestedText(UU5 + parts[0])) || UU5 + parts.join("");
}

// the start of a wrapper with one Block, its end optional: a wrapper put into another one, whose end the visual editor may have lost
const Q = `(?:"(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*')`;
const NESTED = new RegExp(`^[\\s\\u200b\\ufeff]*<uu5string\\s*\\/>[\\s\\u200b\\ufeff]*<Uu5Bricks\\.Section\\s+style=${Q}\\s*>\\s*<Uu5RichTextBricks\\.Block\\s+style=${Q}\\s+uu5String="((?:[^"\\\\]|\\\\.)*)(?:"\\s*\\/>\\s*(?:<\\/Uu5Bricks\\.Section>)?\\s*)?$`);
/** The text inside a wrapper of one Block (also one cut short), down through wrappers in wrappers; null when `s` is not one. */
function nestedText(s) {
  const m = NESTED.exec(s);
  if (!m) return null;
  const c = unesc(m[1]);
  return nestedText(c) ?? (PREFIX.test(c) ? c : UU5 + c);
}

/**
 * A text wrapped twice (a wrapper with one Block that holds a wrapper again, maybe cut short) as one wrapper with the innermost text:
 * what the previews show, since the nested one does not render (the student would see "Section"). Any other text comes back as it is.
 */
export function singleWrap(text) {
  const m = typeof text === "string" ? SECTION.exec(text) : null;
  if (!m) return text;
  const blocks = [...m[1].matchAll(BLOCK)];
  if (blocks.length !== 1 || m[1].replace(BLOCK, "").trim()) return text;
  const inner = nestedText(unesc(blocks[0][1]));
  if (!inner) return text;
  const b = blocks[0], at = m[0].indexOf(m[1]) + b.index + b[0].indexOf(`uu5String="`) + 11;
  return text.slice(0, at) + esc(inner) + text.slice(at + b[1].length);
}

/** The text of a uu5string as a reader sees it: tags go with all their attributes (a style too), the texts of nested blocks stay. */
export function plainText(v) {
  const once = (s) => String(s ?? "").replace(PREFIX, "").replace(TAG, (tag) => {
    const inner = [...tag.matchAll(/uu5String="((?:[^"\\]|\\.)*)"/g)].map((x) => once(unesc(x[1]))).join(" ");
    return inner ? ` ${inner} ` : /^<\/?(br|p|div|li|h\d)\b/i.test(tag) ? " " : "";
  }).replace(/<uu5string\s*\/>/g, "");
  return once(v).replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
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
  if (kind === "question" && CLOZE.has(data.type)) return data.task ? { ...data, task: mapLsi(data.task, gapSigns) } : data;
  if (kind === "question" && !CLOZE.has(data.type)) {
    const out = { ...data };
    if (data.task) out.task = mapLsi(data.task, (s) => wrap(s, questionTaskLayout));
    if (UU5_ANSWERS.has(data.type) && Array.isArray(data.answerList)) out.answerList = data.answerList.map(wrapAnswer);
    return out;
  }
  return data;
}
