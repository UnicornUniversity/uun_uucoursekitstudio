// Study materials of a course: files (md, txt, html, docx) copied into sources/ with their text, and links to Plus4U documents
// (uuBookKit books, uuManagementKit documents) or web pages. sources.json keeps the list and which lessons each source covers.
//   sources/sources.json   [{ id, kind: "file" | "bookkit" | "managementkit" | "web", title, file?, text?, url?, addedAt, lessonOids: [] }]
//   sources/files/<name>   the original file
//   sources/text/<id>.md   the text the agent reads
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { writeJson } from "./courseStore.mjs";

export const SOURCES_DIR = "sources";
const listFile = (dir) => path.join(dir, SOURCES_DIR, "sources.json");
const textFile = (dir, id) => path.join(dir, SOURCES_DIR, "text", `${id}.md`);
const newId = () => `src_${randomBytes(4).toString("hex")}`;

export async function listSources(dir) {
  try { return JSON.parse(await readFile(listFile(dir), "utf8")); } catch (e) { if (e.code === "ENOENT") return []; throw e; }
}
const saveSources = (dir, list) => writeJson(listFile(dir), list);

/** Kind of a link from its address. */
export function linkKind(url) {
  const u = String(url);
  if (/\/uu-bookkit-maing01\//.test(u)) return "bookkit";
  if (/\/uu-managementkit-maing\d+\//.test(u)) return "managementkit";
  if (/^https?:\/\//.test(u)) return "web";
  throw new Error("Not an address of a document or a web page.");
}

/** Plain text of HTML: scripts and styles out, block elements become new lines, entities decoded. */
export function htmlToText(html) {
  return String(html)
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, "")
    .replace(/<\/(p|div|section|article|li|h[1-6]|tr|br)\s*>|<br\s*\/?>/gi, "\n")
    .replace(/<h([1-6])[^>]*>/gi, (_m, n) => `\n${"#".repeat(Number(n))} `)
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

async function textOf(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === ".md" || ext === ".txt" || ext === ".markdown") return readFile(file, "utf8");
  if (ext === ".html" || ext === ".htm") return htmlToText(await readFile(file, "utf8"));
  if (ext === ".docx") { const mammoth = (await import("mammoth")).default; return (await mammoth.extractRawText({ path: file })).value; }
  throw new Error(`Files of type ${ext || "(none)"} are not supported yet (md, txt, html, docx).`);
}

/** Copies a file into the course and extracts its text. */
export async function addFileSource(dir, filePath, { title } = {}) {
  const id = newId(), name = `${id}-${path.basename(filePath).replace(/[^\w.-]+/g, "_")}`;
  const text = await textOf(filePath);
  await mkdir(path.join(dir, SOURCES_DIR, "files"), { recursive: true });
  await mkdir(path.join(dir, SOURCES_DIR, "text"), { recursive: true });
  await copyFile(filePath, path.join(dir, SOURCES_DIR, "files", name));
  await writeFile(textFile(dir, id), text, "utf8");
  const list = await listSources(dir);
  const src = { id, kind: "file", title: title || path.basename(filePath), file: `files/${name}`, text: `text/${id}.md`, chars: text.length, addedAt: new Date().toISOString(), lessonOids: [] };
  await saveSources(dir, [...list, src]);
  return src;
}

/** A link to a Plus4U document or a web page. The agent reads documents with its uuBookKit / uuManagementKit tools; a web page is fetched here. */
export async function addLinkSource(dir, url, { title, pages, fetch = globalThis.fetch } = {}) {
  const kind = linkKind(url);
  const id = newId();
  const src = { id, kind, title: title || url, url, addedAt: new Date().toISOString(), lessonOids: [] };
  if (pages?.length && kind !== "web") src.pages = pages; // a book / document: only the pages the author picked in the preview
  if (kind === "web") {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      const html = await res.text();
      const text = htmlToText(html);
      await mkdir(path.join(dir, SOURCES_DIR, "text"), { recursive: true });
      await writeFile(textFile(dir, id), text, "utf8");
      Object.assign(src, { text: `text/${id}.md`, chars: text.length, title: title || (/<title>([^<]*)<\/title>/i.exec(html)?.[1]?.trim() || url) });
    } catch (e) { src.error = `The page could not be read: ${e.message}`; }
  }
  await saveSources(dir, [...(await listSources(dir)), src]);
  return src;
}

/** Downloads a web page again (a link added offline, or a page that has changed). */
export async function refreshLinkSource(dir, id, { fetch = globalThis.fetch } = {}) {
  const list = await listSources(dir), src = list.find((s) => s.id === id);
  if (!src) throw new Error(`Source ${id} does not exist.`);
  if (src.kind !== "web") throw new Error("Only a web page can be downloaded again.");
  const res = await fetch(src.url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`The page answered ${res.status}.`);
  const text = htmlToText(await res.text());
  await mkdir(path.join(dir, SOURCES_DIR, "text"), { recursive: true });
  await writeFile(textFile(dir, id), text, "utf8");
  const next = { ...src, text: `text/${id}.md`, chars: text.length, fetchedAt: new Date().toISOString() };
  delete next.error;
  await saveSources(dir, list.map((s) => (s.id === id ? next : s)));
  return next;
}

/** Keeps a downloaded text of a source (an offline copy of a linked document). */
export async function saveSourceText(dir, id, text, patch = {}) {
  const list = await listSources(dir), src = list.find((s) => s.id === id);
  if (!src) throw new Error(`Source ${id} does not exist.`);
  await mkdir(path.join(dir, SOURCES_DIR, "text"), { recursive: true });
  await writeFile(textFile(dir, id), text, "utf8");
  const next = { ...src, ...patch, text: `text/${id}.md`, chars: text.length, fetchedAt: new Date().toISOString() };
  delete next.error;
  await saveSources(dir, list.map((s) => (s.id === id ? next : s)));
  return next;
}

/** Absolute path of the original file of a source (only inside sources/). */
export function sourceFile(dir, src) {
  const file = path.resolve(dir, SOURCES_DIR, String(src?.file ?? ""));
  if (!src?.file || !file.startsWith(path.resolve(dir, SOURCES_DIR) + path.sep)) throw new Error("The material has no file.");
  return file;
}

export async function removeSource(dir, id) {
  const list = await listSources(dir), src = list.find((s) => s.id === id);
  if (!src) return false;
  if (src.file) await rm(path.join(dir, SOURCES_DIR, src.file), { force: true });
  await rm(textFile(dir, id), { force: true });
  await saveSources(dir, list.filter((s) => s.id !== id));
  return true;
}

/** The text of a source, a part of it: { text, total, offset }. */
export async function readSource(dir, id, { offset = 0, limit = 20000 } = {}) {
  const src = (await listSources(dir)).find((s) => s.id === id);
  if (!src) throw new Error(`Source ${id} does not exist.`);
  if (!src.text) return { source: src, text: null, total: 0, offset: 0, note: src.kind === "web" ? src.error ?? "No text." : `A ${src.kind} document: read it with the ${src.kind === "bookkit" ? "uuBookKit" : "uuManagementKit"} tools (address ${src.url}).` };
  const all = await readFile(textFile(dir, id), "utf8");
  return { source: src, text: all.slice(offset, offset + limit), total: all.length, offset };
}

/** Lines of the source texts that contain all the words of `query`: [{ id, title, line, text }]. */
export async function searchSources(dir, query, { max = 40 } = {}) {
  const words = String(query).toLowerCase().split(/\s+/).filter(Boolean);
  const out = [];
  for (const s of await listSources(dir)) {
    if (!s.text) continue;
    const lines = (await readFile(textFile(dir, s.id), "utf8").catch(() => "")).split("\n");
    lines.forEach((l, i) => { const t = l.toLowerCase(); if (words.length && words.every((w) => t.includes(w)) && out.length < max) out.push({ id: s.id, title: s.title, line: i + 1, text: l.trim().slice(0, 300) }); });
  }
  return out;
}

/** Sets which sources cover a lesson (the coverage matrix). */
export async function setCoverage(dir, lessonOid, sourceIds) {
  const want = new Set(sourceIds);
  const list = (await listSources(dir)).map((s) => ({ ...s, lessonOids: want.has(s.id) ? [...new Set([...(s.lessonOids ?? []), lessonOid])] : (s.lessonOids ?? []).filter((o) => o !== lessonOid) }));
  await saveSources(dir, list);
  return list.filter((s) => s.lessonOids.includes(lessonOid)).map((s) => s.id);
}
