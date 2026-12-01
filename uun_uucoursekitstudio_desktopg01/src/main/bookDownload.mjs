// An offline copy of a uuBookKit book as text: getBookStructure for the order of the pages, loadPage for each page, the uu5strings of the
// sections turned into Markdown-like text that the agent and the viewer read without Plus4U.
import { htmlToText } from "./sources.mjs";

// the awid of an app may carry the territory before it: `78462435-a9265f297b4c4b17a18db8a4bdb26034`
const AWID = String.raw`(?:\d+-)?[0-9a-f]{32}`;
/** The base URI of a book from any of its addresses (the book, a page with ?code=…): https://host/uu-bookkit-maing01/<awid>. */
export const BOOK_RE = new RegExp(String.raw`^(https:\/\/[^/]+\/uu-bookkit-maing\d+\/${AWID})(?:[/?#]|$)`, "i");
export const bookBase = (url) => BOOK_RE.exec(String(url))?.[1] ?? null;

const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const lsi = (v, lang) => (v && typeof v === "object" ? v[lang] ?? v.en ?? v.cs ?? Object.values(v)[0] ?? "" : String(v ?? ""));

// attribute values may escape their quotes with a backslash (uu5string): "a \"b\" c"
const TAG = /<(\/?)([A-Za-z][\w.:-]*)((?:\s+[\w.:-]+(?:\s*=\s*(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^\s>"']+))?)*)\s*(\/?)>/g;
const ATTR = /([\w.:-]+)(?:\s*=\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^\s>"']+)))?/g;
const BLOCK = /(?:Div|P|Block|Section|Li|Row|Column|Table|Tr|Ul|Ol|Header|Title|Box|Panel|Card|Accordion|Tabs|Item)$|^(?:p|div|li|tr|h[1-6]|br|ul|ol|section|article|table)$/i;
const TEXT_ATTRS = new Set(["uu5string", "content", "header", "title", "label", "caption"]); // compared in lower case: uu5String too

const LSI = String.raw`(?:UU5\.Bricks|Uu5Bricks)\.Lsi`;
const LSI_TAG = new RegExp(String.raw`<(\/?)${LSI}(\.Item)?\b((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>`, "g");
/**
 * A uu5string with every Lsi block (UU5.Bricks.Lsi / Uu5Bricks.Lsi, nested ones too) replaced by its item in `lang` (else en, cs, the
 * first one). The text outside the blocks stays: a section often has several Lsi blocks one after another and all of them count.
 */
export function pickLsi(src, lang) {
  const s = String(src ?? "");
  if (!lang || !new RegExp(String.raw`<${LSI}\b`).test(s)) return s;
  const toks = [...s.matchAll(new RegExp(LSI_TAG.source, "g"))];
  let i = 0, pos = 0;
  // the text up to the closing tag of `stop` ("item", "" = the end), the blocks inside it picked
  const seq = (stop) => {
    let out = "";
    while (i < toks.length) {
      const [all, close, item, , self] = toks[i];
      out += s.slice(pos, toks[i].index); pos = toks[i].index + all.length; i++;
      if (self) continue;
      if (close) { if (item && stop === "item") return out; continue; }
      if (item) { out += seq("item"); continue; } // an item outside a block: kept as it is
      const items = []; // inside a block only its items count
      while (i < toks.length) {
        const [a2, c2, it2, at2, sf2] = toks[i];
        pos = toks[i].index + a2.length; i++;
        if (c2 && !it2) break;
        if (!c2 && it2 && !sf2) items.push({ lang: /language\s*=\s*["']?([\w-]+)/.exec(at2)?.[1], text: seq("item") });
      }
      const hit = items.find((x) => x.lang === lang) ?? items.find((x) => x.lang === "en") ?? items.find((x) => x.lang === "cs") ?? items[0];
      out += hit?.text ?? "";
    }
    return out + s.slice(pos);
  };
  const out = seq("");
  return out;
}

const parseJson = (v) => { try { return JSON.parse(String(v).replace(/^\s*<uu5json\/>/, "")); } catch { return null; } };
/** A uu5json table (rows of cells or objects; columns from columnList, else the first row) as a Markdown table. */
function jsonTable(rows, cols, lang) {
  if (!Array.isArray(rows) || !rows.length) return "";
  const cellText = (v) => uu5ToText(typeof v === "string" ? v : v?.content ?? v?.header ?? (v == null ? "" : JSON.stringify(v)), 6, lang).replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|");
  let head = Array.isArray(cols) && cols.length ? cols.map(cellText) : null, body = rows;
  if (!head) {
    if (Array.isArray(rows[0])) { head = rows[0].map(cellText); body = rows.slice(1); }
    else head = Object.keys(rows[0] ?? {});
  }
  const keys = !Array.isArray(rows[0]) ? Object.keys(rows[0] ?? {}) : null;
  const line = (r) => `| ${(Array.isArray(r) ? r : keys.map((k) => r?.[k])).map(cellText).join(" | ")} |`;
  return [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...body.map(line)].join("\n");
}

/**
 * Text of a uu5string: tags dropped (their styles too), nested uu5strings unpacked, headers kept as headings, formulas as $…$, uu5json
 * tables as Markdown tables. `lang`: of the Lsi blocks only the item in this language (else all of them).
 */
export function uu5ToText(src, depth = 0, lang = null) {
  const s = pickLsi(src, lang).replace(/<uu5string\s*\/>/gi, "").replace(/<uu5json\s*\/>/gi, "");
  const tag = new RegExp(TAG.source, "g"); // own regex: the nested calls must not move its position
  let out = "", last = 0, m;
  while ((m = tag.exec(s))) {
    out += s.slice(last, m.index);
    last = tag.lastIndex;
    const [, close, name, attrs] = m;
    const block = BLOCK.test(name);
    if (/Header$/i.test(name) || /^h[1-6]$/i.test(name)) { out += close ? "</h3>" : "\n<h3>"; continue; }
    if (/^li$|Li$/.test(name)) { out += close ? "" : "\n- "; continue; }
    if (close) { out += block ? "\n" : " "; continue; }
    let extra = "", data = null, cols = null;
    for (const a of attrs.matchAll(ATTR)) {
      const raw = a[2] ?? a[3] ?? a[4] ?? "";
      const key = a[1].toLowerCase(), val = decode(a[4] != null ? raw : raw.replace(/\\(["'\\])/g, "$1")), v = val.trim();
      // a formula (UU5.Math.Expression) as LaTeX; a table (UuApp.DesignKit.Table, Uu5TilesBricks.Table) from its uu5json data
      if (key === "expression" && v) { extra += ` $${v}$ `; continue; }
      if (key === "data" && /^(?:<uu5json\/>)?\s*\[/.test(v)) { data = parseJson(v); continue; }
      if (key === "columnlist" && /^(?:<uu5json\/>)?\s*\[/.test(v)) { cols = parseJson(v); continue; }
      if (!TEXT_ATTRS.has(key) || !v || v === "null" || /^<uu5json\/>|^[[{]/.test(v)) continue;
      if (key === "uu5string" || key === "content") { if (depth < 6) extra += `\n${uu5ToText(val, depth + 1, lang)}\n`; }
      else if (key === "header") extra += `\n<h3>${uu5ToText(val, depth + 1, lang)}</h3>\n`;
      else if (/^[^<]{1,200}$/.test(val) && /\s/.test(val)) extra += ` ${val} `;
    }
    if (data && depth < 6) { const tbl = jsonTable(data, cols, lang); if (tbl) extra += `\n\n${tbl.replace(/</g, "&lt;")}\n\n`; }
    out += (block ? "\n" : " ") + extra;
  }
  out += s.slice(last);
  return htmlToText(out.replace(/<(?!\/?h3>)/g, "&lt;")).replace(/^ +| +$/gm, "").replace(/ {2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/** Page codes in reading order. */
export function pageOrder(structure) {
  if (Array.isArray(structure?.pageOrderList) && structure.pageOrderList.length) return structure.pageOrderList;
  const map = structure?.itemMap ?? {}, codes = Object.keys(map);
  let cur = codes.find((c) => !map[c].previous || !map[map[c].previous]);
  const out = [], seen = new Set();
  while (cur && map[cur] && !seen.has(cur)) { seen.add(cur); out.push(cur); cur = map[cur].next; }
  return out.length ? out.concat(codes.filter((c) => !seen.has(c))) : codes;
}

/**
 * Downloads a book: `get(cmd, params)` calls the book's uuCmd. Returns { title, text, pages, failed }.
 * At most `maxPages` visible pages, `parallel` at a time; `onProgress({ done, total })`.
 */
/** The pages of a book for picking before the download: { title, pages: [{ code, title, indent }] } in the order of the book. */
export async function previewBook(get) {
  const [book, structure] = await Promise.all([get("loadBook"), get("getBookStructure")]);
  const lang = book.primaryLanguage || book.languages?.[0] || "en";
  const map = structure.itemMap ?? {};
  const pages = pageOrder(structure).filter((c) => map[c] && map[c].visible !== false && map[c].state !== "closed").map((code) => ({ code, title: lsi(map[code].label, lang) || code, indent: map[code].indent ?? 1 }));
  return { title: lsi(book.name, lang) || "uuBookKit", pages };
}

/**
 * Downloads a book: `get(cmd, params)` calls the book's uuCmd. At most `maxPages` visible pages, `parallel` at a time; a page that fails
 * is tried once more, and if it still fails it stays in the text as a note (the agent sees the gap) and in `failed`.
 * Returns { title, text, pages (downloaded), total (visible pages of the book), picked (pages asked for), failed: [{ code, title, error }], truncated }.
 */
export async function downloadBook(get, { maxPages = 500, parallel = 6, onProgress = () => {}, only = null } = {}) {
  const [book, structure] = await Promise.all([get("loadBook"), get("getBookStructure")]);
  const lang = book.primaryLanguage || book.languages?.[0] || "en";
  const map = structure.itemMap ?? {};
  const pick = Array.isArray(only) && only.length ? new Set(only) : null; // the pages the author picked in the preview (else all)
  const visible = pageOrder(structure).filter((c) => map[c]?.visible !== false && map[c]?.state !== "closed");
  const wanted = visible.filter((c) => !pick || pick.has(c));
  const codes = wanted.slice(0, maxPages);
  const pages = new Array(codes.length), failed = [];
  const label = (code, p) => lsi(p?.name, lang) || lsi(map[code]?.label, lang) || code;
  let next = 0, done = 0;
  onProgress({ done, total: codes.length });
  await Promise.all(Array.from({ length: Math.min(parallel, codes.length) }, async () => {
    while (next < codes.length) {
      const i = next++, code = codes[i];
      const base = { code, indent: map[code]?.indent ?? 1 };
      try {
        const p = await get("loadPage", { code }).catch(() => get("loadPage", { code }));
        const body = (p.body ?? []).map((sec) => uu5ToText(sec.content, 0, lang)).filter(Boolean).join("\n\n");
        pages[i] = { ...base, title: label(code, p), text: body };
      } catch (e) {
        failed.push({ code, title: label(code), error: e.message });
        pages[i] = { ...base, title: label(code), text: `> (The page could not be downloaded: ${e.message})`, failed: true };
      }
      onProgress({ done: ++done, total: codes.length });
    }
  }));
  const title = lsi(book.name, lang) || "uuBookKit";
  const text = [`# ${title}`, ...pages.map((p) => `${"#".repeat(Math.min(2 + Math.max(0, p.indent - 1), 4))} ${p.title}\n\n${p.text}`.trim())].join("\n\n");
  failed.sort((a, b) => codes.indexOf(a.code) - codes.indexOf(b.code));
  return { title, text, pages: pages.filter((p) => !p.failed).length, total: visible.length, picked: wanted.length, failed, truncated: wanted.length > maxPages };
}

// ---- uuManagementKit documents ------------------------------------------------------------------------------------------------
// document/load gives uuEccData.documentOid; document/ecc/document/load gives the page list and a page with its sections, whose content
// is a tree of components ({ uu5Tag, props, children } or text).
export const MK_RE = new RegExp(String.raw`^(https:\/\/[^/]+\/uu-managementkit-maing\d+\/${AWID})(?:[/?#]|$)`, "i");
export function mkTarget(url) {
  const base = MK_RE.exec(String(url))?.[1];
  if (!base) return null;
  const q = new URL(url).searchParams;
  return { base, oid: q.get("oid") || q.get("id"), pageOid: q.get("pageOid") };
}

const json = (v) => { try { return JSON.parse(String(v).replace(/^<uu5json\/>/, "")); } catch { return null; } };
const cell = (v) => uu5ToText(typeof v === "string" ? v : v?.content ?? v?.header ?? JSON.stringify(v ?? "")).replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|");

/** Text of an uuEcc content tree. */
export function eccToText(node) {
  if (node == null) return "";
  if (typeof node === "string") return node.includes("<") ? uu5ToText(node) : node.trim();
  if (Array.isArray(node)) return node.map(eccToText).filter(Boolean).join("\n\n");
  const p = node.props ?? {}, out = [];
  if (typeof p.header === "string" && p.header.trim()) out.push(`### ${uu5ToText(p.header)}`);
  if (typeof p.uu5String === "string") out.push(uu5ToText(p.uu5String));
  const cols = json(p.columnList), rows = json(p.data);
  if (Array.isArray(rows) && rows.length) {
    const head = Array.isArray(cols) && cols.length ? cols.map(cell) : (Array.isArray(rows[0]) ? rows[0].map((_, i) => `${i + 1}`) : Object.keys(rows[0]));
    const body = rows.map((r) => (Array.isArray(r) ? r : head.map((h, i) => r?.[Object.keys(r)[i]])).map(cell));
    out.push([`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...body.map((r) => `| ${r.join(" | ")} |`)].join("\n"));
  }
  if (node.children != null) out.push(eccToText(node.children));
  return out.filter(Boolean).join("\n\n");
}

/** Downloads a uuManagementKit document: all its visible pages. Returns { title, text, pages, failed }. */
/** The pages of a uuManagementKit document for picking: { title, pages: [{ code: pageOid, title, indent }] }. */
export async function previewMkDocument(get, { oid }) {
  if (!oid) throw new Error("The address does not name a document (oid=…).");
  const doc = (await get("document/load", { oid })).data ?? {};
  const eccOid = doc.uuEccData?.documentOid;
  if (!eccOid) throw new Error("The document has no content.");
  const first = await get("document/ecc/document/load", { oid, "uuEccData.documentOid": eccOid });
  const pages = (first.pageList ?? []).filter((p) => !p.hidden).map((p) => ({ code: p.pageOid, title: p.name || p.pageOid, indent: (p.level ?? p.depth ?? 0) + 1 }));
  return { title: doc.name || first.name || "uuManagementKit", pages };
}

export async function downloadMkDocument(get, { oid, onProgress = () => {}, only = null }) {
  if (!oid) throw new Error("The address does not name a document (oid=…).");
  const doc = (await get("document/load", { oid })).data ?? {};
  const eccOid = doc.uuEccData?.documentOid;
  if (!eccOid) throw new Error("The document has no content.");
  const load = (pageOid) => get("document/ecc/document/load", { oid, "uuEccData.documentOid": eccOid, ...(pageOid ? { "uuEccData.pageOid": pageOid } : {}) });
  const first = await load();
  const pick = Array.isArray(only) && only.length ? new Set(only) : null;
  const visible = (first.pageList ?? []).filter((p) => !p.hidden);
  const list = visible.filter((p) => !pick || pick.has(p.pageOid));
  const pages = [], failed = [];
  onProgress({ done: 0, total: list.length });
  for (const [i, p] of list.entries()) {
    try {
      const page = p.pageOid === first.requestedPage?.oid ? first.requestedPage : (await load(p.pageOid)).requestedPage;
      const sections = [page?.topSection, ...(page?.mainPanel?.sectionList ?? []), page?.bottomSection].filter(Boolean);
      const text = sections.map((s) => eccToText(s.content)).filter(Boolean).join("\n\n");
      pages.push(list.length > 1 ? `## ${p.name}\n\n${text}` : text);
    } catch (e) {
      failed.push({ code: p.pageOid, title: p.name || p.pageOid, error: e.message });
      pages.push(`## ${p.name || p.pageOid}\n\n> (The page could not be downloaded: ${e.message})`);
    }
    onProgress({ done: i + 1, total: list.length });
  }
  const title = doc.name || first.name || "uuManagementKit";
  return { title, text: [`# ${title}`, ...pages].join("\n\n").replace(/\n{3,}/g, "\n\n"), pages: list.length - failed.length, total: visible.length, picked: list.length, failed };
}
