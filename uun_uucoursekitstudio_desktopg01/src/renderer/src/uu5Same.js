// Whether two uu5strings read and look the same. The visual editor (uu5RichText) writes a text it only opened in its own way: the attributes
// and the keys of a style in another order, `<br/>` for `<br />`, an italic over a line break split in two, zero-width spaces and a non-breaking
// space before a line break. None of that is a change of the text, so the editor does not save it (RichEditor.jsx).

const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);
const sortJson = (j) => { try { return JSON.stringify(sortKeys(JSON.parse(j))); } catch { return j; } };
const ATTR = /([\w.:-]+)="((?:[^"\\]|\\.)*)"/g;
const INLINE = "b|i|u|s|em|strong|sub|sup";

/** The canonical form of a uu5string: the same for two texts that differ only in the way the editor writes them. */
export function uu5Canon(s) {
  return String(s ?? "")
    .replace(/​/g, "")
    .replace(/^\s*<uu5string\s*\/>/, "")
    // the uu5json of an attribute (a style): its keys in one order
    .replace(/"<uu5json\s*\/>((?:[^"\\]|\\.)*)"/g, (m, j) => `"<uu5json/>${sortJson(j.replace(/\\"/g, '"')).replace(/"/g, '\\"')}"`)
    // a tag: its attributes in one order, `<x />` as `<x/>`
    .replace(/<([a-zA-Z][\w.]*)((?:\s+[\w.:-]+="(?:[^"\\]|\\.)*")*)\s*(\/?)>/g, (m, tag, attrs, slash) => {
      const list = [...attrs.matchAll(ATTR)].map((x) => `${x[1]}="${x[2]}"`).sort();
      return `<${tag}${list.length ? ` ${list.join(" ")}` : ""}${slash}>`;
    })
    // an inline mark without attributes closed and opened again (around a line break) is one mark
    .replace(new RegExp(`</(${INLINE})>(<br/>)?<\\1>`, "g"), "$2")
    // spaces before a line break or the end of a paragraph do not show: one plain space
    .replace(/[  ]+((?:<\/[\w.]+>)*(?:<br\/>|<\/p>))/g, " $1")
    .trim();
}

/** Whether `a` and `b` are the same text (see uu5Canon). */
export const sameUu5 = (a, b) => a === b || uu5Canon(a) === uu5Canon(b);
