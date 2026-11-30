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
const TEXT_ATTRS = new Set(["uu5string", "content", "header", "title", "label", "caption"]);

/** Text of a uu5string: tags dropped (their JSON and styles too), nested uu5strings unpacked, headers kept as headings. */
export function uu5ToText(src, depth = 0) {
  const s = String(src ?? "").replace(/<uu5string\s*\/>/gi, "").replace(/<uu5json\s*\/>/gi, "");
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
    let extra = "";
    for (const a of attrs.matchAll(ATTR)) {
      const raw = a[2] ?? a[3] ?? a[4] ?? "";
      const key = a[1], val = decode(a[4] != null ? raw : raw.replace(/\\(["'\\])/g, "$1"));
      if (!TEXT_ATTRS.has(key) || !val.trim() || /^<uu5json\/>|^[[{]/.test(val.trim())) continue;
      if (key === "uu5string" || key === "content") { if (depth < 6) extra += `\n${uu5ToText(val, depth + 1)}\n`; }
      else if (key === "header") extra += `\n<h3>${uu5ToText(val, depth + 1)}</h3>\n`;
      else if (/^[^<]{1,200}$/.test(val) && /\s/.test(val)) extra += ` ${val} `;
    }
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

export async function downloadBook(get, { maxPages = 500, parallel = 6, onProgress = () => {}, only = null } = {}) {
  const [book, structure] = await Promise.all([get("loadBook"), get("getBookStructure")]);
  const lang = book.primaryLanguage || book.languages?.[0] || "en";
  const map = structure.itemMap ?? {};
  const pick = only?.length ? new Set(only) : null; // the pages the author picked in the preview (else all)
  const codes = pageOrder(structure).filter((c) => map[c]?.visible !== false && map[c]?.state !== "closed" && (!pick || pick.has(c))).slice(0, maxPages);
  const pages = new Array(codes.length), failed = [];
  let next = 0, done = 0;
  onProgress({ done, total: codes.length });
  await Promise.all(Array.from({ length: Math.min(parallel, codes.length) }, async () => {
    while (next < codes.length) {
      const i = next++, code = codes[i];
      try {
        const p = await get("loadPage", { code });
        const body = (p.body ?? []).map((sec) => uu5ToText(lsiContent(sec.content, lang))).filter(Boolean).join("\n\n");
        pages[i] = { code, title: lsi(p.name, lang) || lsi(map[code]?.label, lang) || code, indent: map[code]?.indent ?? 1, text: body };
      } catch (e) { failed.push({ code, error: e.message }); }
      onProgress({ done: ++done, total: codes.length });
    }
  }));
  const title = lsi(book.name, lang) || "uuBookKit";
  const text = [`# ${title}`, ...pages.filter(Boolean).map((p) => `${"#".repeat(Math.min(2 + Math.max(0, p.indent - 1), 4))} ${p.title}\n\n${p.text}`.trim())].join("\n\n");
  return { title, text, pages: pages.filter(Boolean).length, failed, truncated: pageOrder(structure).length > maxPages };
}

/** Only the item of the book's language from an Lsi uu5string (else the whole string). */
function lsiContent(content, lang) {
  const s = String(content ?? "");
  const m = new RegExp(`<(?:UU5\\.Bricks|Uu5Bricks)\\.Lsi\\.Item\\s+language=['"]${lang}['"][^>]*>([\\s\\S]*?)</(?:UU5\\.Bricks|Uu5Bricks)\\.Lsi\\.Item>`).exec(s);
  return m ? m[1] : s;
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
  const pick = only?.length ? new Set(only) : null;
  const list = (first.pageList ?? []).filter((p) => !p.hidden && (!pick || pick.has(p.pageOid)));
  const pages = [], failed = [];
  onProgress({ done: 0, total: list.length });
  for (const [i, p] of list.entries()) {
    try {
      const page = p.pageOid === first.requestedPage?.oid ? first.requestedPage : (await load(p.pageOid)).requestedPage;
      const sections = [page?.topSection, ...(page?.mainPanel?.sectionList ?? []), page?.bottomSection].filter(Boolean);
      const text = sections.map((s) => eccToText(s.content)).filter(Boolean).join("\n\n");
      pages.push(list.length > 1 ? `## ${p.name}\n\n${text}` : text);
    } catch (e) { failed.push({ code: p.pageOid, error: e.message }); }
    onProgress({ done: i + 1, total: list.length });
  }
  const title = doc.name || first.name || "uuManagementKit";
  return { title, text: [`# ${title}`, ...pages].join("\n\n").replace(/\n{3,}/g, "\n\n"), pages: pages.length, failed };
}
