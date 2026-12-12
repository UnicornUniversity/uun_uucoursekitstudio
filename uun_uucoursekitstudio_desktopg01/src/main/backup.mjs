// An offline backup of a whole course project in one file (<name>-<date>.ckbackup, a ZIP), and its restore.
//
//   manifest.json        kind, version, the course link, counts, { files: { "<path in the zip>": { size, sha256 } } }, missingImages
//   course/…             every file of the project folder: the content, rules, sources, assets/, and .studio/ (link, last download,
//                        review, check, change history, versions, chats, the pictures from uuCourseKit in .studio/images)
//   agent-sessions/claude/<sessionId>.jsonl (+ <sessionId>/…)   the agent's conversations, so a chat goes on after a restore:
//   agent-sessions/codex/<path under ~/.codex/sessions>         Claude keeps them per folder, so they move with the course
//
// Pictures of uuCourseKit are cached only when someone looks at them; remoteImages() lists all the course uses, so the caller can
// download the missing ones before the export (export itself works offline and records what is missing).
//
// Restore: as a new course (a new folder linked to the same branch; its last-download state comes along, so unpublished changes
// stay unpublished changes), replacing an existing course of the same branch as a whole (after a safety backup of it), or into such
// a course as a version (kind "backup"), which the Versions tab compares and restores item by item. Nothing outside the target folder is ever written; every file is checked against the manifest.
import JSZip from "jszip";
import { createHash, randomBytes } from "node:crypto";
import { createWriteStream } from "node:fs";
import { lstat, mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { KINDS, ENTITY_KINDS } from "./courseModel/normalize.mjs";
import { VARIANTS, SIZES } from "./courseBackground.mjs";
import { readModel, readProject, readRemote, writeJson, writeModel, STUDIO_DIR, RULES_FILE } from "./courseStore.mjs";
import { transplant, KEEP_OF_TARGET } from "./courseModel/transplant.mjs";
import { cachedImage, saveAsset } from "./assets.mjs";
import { applyLayout } from "./courseModel/layout.mjs";
import { snapshotsDir, createSnapshot } from "./snapshots.mjs";
import { IMAGE_TYPES } from "./assets.mjs";
import { freeDir, slugOf } from "./projects.mjs";

export const BACKUP_KIND = "uucoursekit-studio-backup";
export const BACKUP_EXT = "ckbackup";
export const BACKUP_VERSION = 1;
const COURSE = "course/", CLAUDE = "agent-sessions/claude/", CODEX = "agent-sessions/codex/";
const MAX_FILES = 200000;
const DATE = new Date("2020-01-01T00:00:00Z"); // the same bytes for the same content
const STORED = /\.(png|jpe?g|gif|webp|zip|docx|xlsx|pptx|pdf|mp4|mp3|gz)$/i; // already compressed
const SKIP = (name) => name === ".DS_Store" || name === "Thumbs.db" || /\.tmp$/.test(name);
const HEX = /^[0-9a-f]{24}$/i;
const SRC = /\/(knowledgeCard|question|lesson|topic|block|test)\/ebc\/file\/get(?:Thumbnail)?DataByBidAndOid\?([^"'\s\\<>)]*)/g;

const sha256 = (data) => createHash("sha256").update(data).digest("hex");

/** A path inside a backup or a folder: "a/b/c", without "..", ".", empty parts, backslashes, drive letters or a leading "/". */
export function safeRel(rel) {
  const s = String(rel ?? "");
  const parts = s.split("/");
  if (!s || s.startsWith("/") || s.includes("\\") || s.includes("\0") || /^[a-z]:/i.test(s) || parts.some((p) => !p || p === "." || p === "..")) throw new Error(`Unsafe path in the backup: ${s}`);
  return s;
}
const inside = (root, rel) => {
  const file = path.resolve(root, ...safeRel(rel).split("/"));
  if (!file.startsWith(path.resolve(root) + path.sep)) throw new Error(`Unsafe path in the backup: ${rel}`);
  return file;
};

// ---- pictures of uuCourseKit ----

/**
 * The pictures in uuCourseKit the course uses: the background (branch files), topic tiles and pictures of answers (`imageOid`, a string
 * or a map per language) and pictures in texts (their src). → [{ fileOid, scope: "branch" | "entity", kind?, oid? }], each file once.
 */
export function remoteImages(model) {
  const out = new Map();
  const add = (fileOid, ref) => { if (typeof fileOid === "string" && HEX.test(fileOid) && !out.has(fileOid)) out.set(fileOid, { fileOid, ...ref }); };
  for (const v of VARIANTS) for (const s of SIZES) add(model.course?.[`${v}BackgroundImageMap`]?.[s], { scope: "branch" });
  const walk = (v, kind, oid) => {
    if (Array.isArray(v)) { for (const x of v) walk(x, kind, oid); return; }
    if (!v || typeof v !== "object") return;
    for (const [k, x] of Object.entries(v)) {
      if (k === "imageOid") { for (const f of typeof x === "string" ? [x] : x && typeof x === "object" ? Object.values(x) : []) add(f, { scope: "entity", kind, oid }); }
      else walk(x, kind, oid);
    }
  };
  for (const kind of ENTITY_KINDS) for (const e of Object.values(model[kind] ?? {})) {
    if (!e?.oid || !HEX.test(e.oid)) continue; // an entity made here has no pictures in uuCourseKit yet
    walk(e, kind, e.oid);
    for (const m of JSON.stringify(e).replace(/&amp;/g, "&").matchAll(SRC)) {
      const q = new URLSearchParams(m[2]), oid = q.get("oid");
      if (oid && HEX.test(oid)) add(q.get("uuEbcData.fileOid"), { scope: "entity", kind: m[1], oid });
    }
  }
  return [...out.values()];
}

/** Whether the picture is in the cache of the course (.studio/images/<fileOid>.<ext>). */
export async function isCached(dir, fileOid) {
  for (const ext of Object.keys(IMAGE_TYPES)) if (await stat(path.join(dir, STUDIO_DIR, "images", `${fileOid}${ext}`)).catch(() => null)) return true;
  return false;
}

// ---- the agent's conversations (kept by Claude Code / Codex outside the course folder) ----

const claudeHome = (env) => env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
const codexHome = (env) => env.CODEX_HOME || path.join(os.homedir(), ".codex");
/** The folder Claude Code keeps the conversations of a working folder in: the path with every other character than a letter or digit as "-". */
export const claudeProjectKey = (dir) => path.resolve(dir).replace(/[^a-zA-Z0-9]/g, "-");

async function chatSessions(dir) {
  let st = null;
  try { st = JSON.parse(await readFile(path.join(dir, STUDIO_DIR, "state.json"), "utf8")); } catch { return { claude: [], codex: [] }; }
  const chats = Array.isArray(st?.chats) ? st.chats : [];
  const ids = (k) => [...new Set(chats.map((c) => c?.[k]).filter((x) => typeof x === "string" && /^[\w-]+$/.test(x)))];
  return { claude: ids("sessionId"), codex: ids("codexSessionId") };
}

/** Every regular file under `root` (relative paths with "/"); links and junk are left out. */
async function filesUnder(root, rel = "") {
  const out = [];
  let entries = [];
  try { entries = await readdir(path.join(root, rel), { withFileTypes: true }); } catch (e) { if (e.code === "ENOENT") return out; throw e; }
  for (const d of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (SKIP(d.name)) continue;
    const r = rel ? `${rel}/${d.name}` : d.name;
    if (d.isDirectory()) out.push(...(await filesUnder(root, r)));
    else if (d.isFile()) out.push(r);
  }
  return out;
}

/** The conversation files of the chats of `dir`: [{ name (in the zip), file (on disk) }]. A missing one is left out. */
async function sessionFiles(dir, env) {
  const { claude, codex } = await chatSessions(dir), out = [];
  const cdir = path.join(claudeHome(env), "projects", claudeProjectKey(dir));
  for (const id of claude) {
    if (await stat(path.join(cdir, `${id}.jsonl`)).catch(() => null)) out.push({ name: `${CLAUDE}${id}.jsonl`, file: path.join(cdir, `${id}.jsonl`) });
    for (const r of await filesUnder(cdir, id)) out.push({ name: `${CLAUDE}${r}`, file: path.join(cdir, ...r.split("/")) }); // its subagents
  }
  if (codex.length) {
    const sroot = path.join(codexHome(env), "sessions");
    for (const r of await filesUnder(sroot)) if (codex.some((id) => r.endsWith(`${id}.jsonl`))) out.push({ name: `${CODEX}${r}`, file: path.join(sroot, ...r.split("/")) });
  }
  return out;
}

// ---- export ----

/**
 * Writes the backup of the project `dir` into `dest` (through a temporary file). missingImages: the pictures of uuCourseKit that are
 * not in the cache (recorded in the manifest). → the manifest without `files`, plus { files, size }.
 */
export async function exportBackup(dir, dest, { appVersion = "", missingImages = [], now = new Date(), env = process.env, onProgress = () => {} } = {}) {
  const project = await readProject(dir);
  if (!project) throw new Error("This folder is not a course project.");
  const remote = await readRemote(dir).catch(() => null), model = await readModel(dir);
  const list = [...(await filesUnder(dir)).map((r) => ({ name: `${COURSE}${r}`, file: path.join(dir, ...r.split("/")) })), ...(await sessionFiles(dir, env))];
  if (list.length > MAX_FILES) throw new Error(`The course has ${list.length} files, more than ${MAX_FILES}.`);
  const zip = new JSZip(), files = {};
  let done = 0;
  for (const it of list) {
    const data = await readFile(it.file);
    files[it.name] = { size: data.length, sha256: sha256(data) };
    zip.file(it.name, data, { date: DATE, binary: true, createFolders: false, compression: STORED.test(it.name) ? "STORE" : "DEFLATE" });
    if (++done % 50 === 0) onProgress({ step: "read", done, total: list.length });
  }
  const snapshots = new Set(Object.keys(files).map((n) => /^course\/\.studio\/snapshots\/([^/]+)\//.exec(n)?.[1]).filter(Boolean)).size;
  let chats = 0;
  try { chats = (JSON.parse(await readFile(path.join(dir, STUDIO_DIR, "state.json"), "utf8")).chats ?? []).length; } catch { /* no chats */ }
  const manifest = {
    kind: BACKUP_KIND, version: BACKUP_VERSION, appVersion, createdAt: now.toISOString(),
    // a course not linked (yet) has no course: `origin` says which branch its content came from
    name: project.name, course: project.course?.bid ? project.course : null, origin: project.course?.bid ? null : project.origin ?? null, courseName: remote?.courseName ?? null, pulledAt: remote?.pulledAt ?? null,
    counts: Object.fromEntries(ENTITY_KINDS.map((k) => [k, Object.keys(model[k]).length])), snapshots, chats,
    agentSessions: Object.keys(files).filter((n) => n.startsWith("agent-sessions/") && n.endsWith(".jsonl")).length,
    missingImages: missingImages.map(({ fileOid, kind = null, oid = null, error = null }) => ({ fileOid, kind, oid, error })),
    files,
  };
  zip.file("manifest.json", JSON.stringify(manifest, null, 2), { date: DATE, createFolders: false });
  onProgress({ step: "write", done: 0, total: 100 });
  const tmp = `${dest}.${process.pid}.${randomBytes(3).toString("hex")}.tmp`;
  try {
    await new Promise((resolve, reject) => {
      const out = createWriteStream(tmp);
      zip.generateNodeStream({ type: "nodebuffer", streamFiles: true, compression: "DEFLATE", compressionOptions: { level: 6 } }, (m) => onProgress({ step: "write", done: Math.round(m.percent), total: 100 }))
        .on("error", reject).pipe(out).on("error", reject).on("finish", resolve);
    });
    await rename(tmp, dest);
  } catch (e) { await rm(tmp, { force: true }).catch(() => {}); throw e; }
  const { files: _f, ...summary } = manifest;
  return { ...summary, files: list.length, size: (await stat(dest)).size };
}

// ---- reading and restore ----

/** A backup read back: { manifest, zip, size }. Refuses what is not a backup, a newer format and unsafe paths. */
export async function readBackup(file) {
  const buf = await readFile(file);
  let zip;
  try { zip = await JSZip.loadAsync(buf); } catch { throw new Error("The file is not a backup of a course (it is not a ZIP)."); }
  let manifest = null;
  try { manifest = JSON.parse(await zip.file("manifest.json")?.async("string") ?? "null"); } catch { /* below */ }
  if (manifest?.kind !== BACKUP_KIND || !manifest.files || typeof manifest.files !== "object") throw new Error("The file is not a backup of a course.");
  if (!(manifest.version >= 1) || manifest.version > BACKUP_VERSION) throw new Error("The backup was made by a newer version of the app: update the app first.");
  if (!manifest.course?.bid && !manifest.origin?.bid && manifest.course !== null) throw new Error("The backup does not say which course it belongs to.");
  for (const name of Object.keys(manifest.files)) safeRel(name);
  return { manifest, zip, size: buf.length };
}

/** What the window shows about a backup (the manifest without the file list). */
export const backupSummary = ({ manifest, size }) => {
  const { files, ...m } = manifest;
  return { ...m, size, files: Object.keys(files).length };
};

/**
 * Writes the files of the backup under `prefix` into `target`, each checked against its size and hash first. filter(rel) picks the
 * files; overwrite false keeps a file that is already there. → the number of files written.
 */
async function extract({ manifest, zip }, prefix, target, { filter = () => true, overwrite = true } = {}) {
  const todo = [];
  for (const [name, info] of Object.entries(manifest.files)) {
    if (!name.startsWith(prefix)) continue;
    const rel = safeRel(name.slice(prefix.length));
    if (!filter(rel)) continue;
    const f = zip.file(name);
    if (!f) throw new Error(`The backup is damaged: ${name} is missing.`);
    todo.push({ name, rel, info, f });
  }
  let n = 0;
  for (const { name, rel, info, f } of todo) {
    const file = inside(target, rel);
    if (!overwrite && (await lstat(file).catch(() => null))) continue;
    const data = await f.async("nodebuffer");
    if (data.length !== info.size || sha256(data) !== info.sha256) throw new Error(`The backup is damaged: ${name} does not match its checksum.`);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
    n++;
  }
  return n;
}

/**
 * Restores the backup as a new course project in `root` (a new folder from `name` or the name in the backup), with its chats; the
 * agent's conversations go where Claude Code / Codex look for them. linked false (or a backup of a course not linked): the project is
 * not linked to any branch (course null, origin = the branch of its content) until the author links it (courseLink.mjs).
 * → { dir, name, course, chatsRestored, warnings }.
 */
export async function restoreAsProject({ root, file, name = "", linked = true, now = new Date(), env = process.env }) {
  const backup = await readBackup(file), { manifest } = backup;
  await mkdir(root, { recursive: true });
  const dir = await freeDir(root, slugOf(name || manifest.name || manifest.courseName || "course"));
  const tmp = path.join(root, `.restore-${randomBytes(4).toString("hex")}`);
  try {
    await mkdir(tmp);
    await extract(backup, COURSE, tmp);
    const project = await readProject(tmp);
    if (!project) throw new Error("The backup has no course project.");
    const link = linked && project.course?.bid ? { course: project.course } : { course: null, origin: project.course?.bid ? project.course : project.origin ?? manifest.origin ?? null };
    await writeJson(path.join(tmp, STUDIO_DIR, "project.json"), { ...project, ...link, name: String(name || project.name || "").trim() || project.name, restoredAt: now.toISOString(), restoredFrom: { file: path.basename(file), createdAt: manifest.createdAt } });
    if (await stat(dir).catch(() => null)) throw new Error(`The folder already exists: ${dir}`);
    await rename(tmp, dir);
  } catch (e) { await rm(tmp, { recursive: true, force: true }).catch(() => {}); throw e; }
  const warnings = [];
  let chatsRestored = 0;
  try {
    chatsRestored += await extract(backup, CLAUDE, path.join(claudeHome(env), "projects", claudeProjectKey(dir)), { overwrite: false });
    chatsRestored += await extract(backup, CODEX, path.join(codexHome(env), "sessions"), { overwrite: false });
  } catch (e) { warnings.push(`The agent's conversations were not restored (${e.message}); the chats are kept, the agent starts them afresh.`); }
  const project = await readProject(dir);
  return { dir, name: project.name, course: project.course, chatsRestored, warnings };
}

/** Where the backups the app makes by itself (before a course is replaced) are kept: <projects root>/.backups (not a course). */
export const autoBackupsDir = (root) => path.join(root, ".backups");

/**
 * Replaces the course `dir` (the same branch) by the backup: the whole folder — content, rules, sources, pictures, versions, history,
 * chats. The current state is first exported into <root>/.backups/<slug>-<time>-before-replace.ckbackup (restore it the same way to
 * go back). The folder and the project name stay; the new content is written beside it and swapped in, so a failure keeps the course
 * as it was. → { dir, name, safety, chatsRestored, warnings }.
 */
export async function replaceProject({ root, dir, file, appVersion = "", now = new Date(), env = process.env }) {
  const backup = await readBackup(file), { manifest } = backup;
  const current = await readProject(dir);
  if (!current?.course?.bid) throw new Error("This folder is not a course project.");
  if (current.course.bid !== manifest.course?.bid) throw new Error("The backup belongs to another course (branch). Restore it as a new course instead.");
  await mkdir(autoBackupsDir(root), { recursive: true });
  const safety = path.join(autoBackupsDir(root), `${slugOf(current.name || path.basename(dir))}-${now.toISOString().replace(/[:.]/g, "-")}-before-replace.${BACKUP_EXT}`);
  await exportBackup(dir, safety, { appVersion, now, env });
  const tmp = path.join(root, `.restore-${randomBytes(4).toString("hex")}`), old = path.join(root, `.replaced-${randomBytes(4).toString("hex")}`);
  try {
    await mkdir(tmp);
    await extract(backup, COURSE, tmp);
    const project = await readProject(tmp);
    if (!project?.course?.bid) throw new Error("The backup has no link to a course.");
    await writeJson(path.join(tmp, STUDIO_DIR, "project.json"), { ...project, name: current.name || project.name, createdAt: current.createdAt ?? project.createdAt, restoredAt: now.toISOString(), restoredFrom: { file: path.basename(file), createdAt: manifest.createdAt, replaced: path.basename(safety) } });
  } catch (e) { await rm(tmp, { recursive: true, force: true }).catch(() => {}); throw e; }
  // the swap: the course moves aside, the new one takes its folder; if that fails, the course moves back
  await rename(dir, old);
  try { await rename(tmp, dir); } catch (e) { await rename(old, dir).catch(() => {}); await rm(tmp, { recursive: true, force: true }).catch(() => {}); throw e; }
  await rm(old, { recursive: true, force: true }).catch(() => {});
  const warnings = [];
  let chatsRestored = 0;
  try {
    // overwritten: the chats are now those of the backup (the conversations as they were are in the safety backup)
    chatsRestored += await extract(backup, CLAUDE, path.join(claudeHome(env), "projects", claudeProjectKey(dir)));
    chatsRestored += await extract(backup, CODEX, path.join(codexHome(env), "sessions"));
  } catch (e) { warnings.push(`The agent's conversations were not restored (${e.message}); the chats are kept, the agent starts them afresh.`); }
  return { dir, name: (await readProject(dir)).name, safety, chatsRestored, warnings };
}

/** The settings of the course `src` with the fields tied to the branch (name, logo, backgrounds…) taken from `target`. */
const keepOfTarget = (src, target) => {
  const course = { ...src };
  for (const k of KEEP_OF_TARGET) { if (target && k in target) course[k] = target[k]; else delete course[k]; }
  return course;
};

const CONTENT = (rel) => rel === KINDS.course.file || rel === RULES_FILE || ENTITY_KINDS.some((k) => rel.startsWith(`${KINDS[k].dir}/`));
const PICTURES = (rel) => rel.startsWith("assets/") || rel.startsWith(`${STUDIO_DIR}/images/`);

/**
 * Imports the content of the backup into the course `dir` as a version of kind "backup": nothing of the working state changes; the
 * pictures the version uses are added (never overwritten). A backup of the same branch keeps its oids, so the Versions tab pairs its
 * items with those of the course. A backup of another course (or of a course not linked) is transplanted first: its items get new
 * local ids and the settings tied to the branch are those of this course, so restoring the whole version is what mode "content" does
 * (without the rules and study materials) and restoring chosen items adds them as new ones. → the manifest of the version
 * (`foreign: true` for a backup of another course).
 */
export async function importAsSnapshot(dir, file, { now = new Date() } = {}) {
  const backup = await readBackup(file), { manifest } = backup;
  const project = await readProject(dir);
  if (!project) throw new Error("This folder is not a course project.");
  const foreign = !project.course?.bid || project.course.bid !== manifest.course?.bid;
  const day = String(manifest.createdAt ?? "").slice(0, 10);
  const id = `${now.toISOString().replace(/[:.]/g, "-")}-backup-${day || "import"}`;
  const target = path.join(snapshotsDir(dir), id);
  const tmp = foreign ? path.join(path.dirname(dir), `.import-${randomBytes(4).toString("hex")}`) : null;
  try {
    await mkdir(target, { recursive: true });
    await extract(backup, COURSE, dir, { filter: PICTURES, overwrite: false });
    let model;
    if (!foreign) {
      await extract(backup, COURSE, target, { filter: CONTENT });
      model = await readModel(target);
      if (!model.course) throw new Error("The backup has no course settings.");
    } else {
      await mkdir(tmp);
      await extract(backup, COURSE, tmp, { filter: CONTENT });
      const imageFor = async (fileOid, label) => {
        try { return await saveAsset(dir, await cachedImage(dir, fileOid, async () => { throw new Error("not in the backup"); }), label); } catch { return null; }
      };
      ({ model } = await transplant(await readModel(tmp), await readModel(dir), { imageFor }));
      for (const kind of ENTITY_KINDS) for (const [oid, e] of Object.entries(model[kind])) model[kind][oid] = applyLayout(kind, e);
      await writeModel(target, model);
      const rules = await readFile(path.join(tmp, RULES_FILE)).catch(() => null);
      if (rules) await writeFile(path.join(target, RULES_FILE), rules);
    }
    const snap = { id, label: `${manifest.name ?? manifest.courseName ?? ""} · ${day}`.replace(/^ · /, ""), kind: "backup", ...(foreign ? { foreign: true } : {}), createdAt: now.toISOString(), backupCreatedAt: manifest.createdAt ?? null, counts: Object.fromEntries(ENTITY_KINDS.map((k) => [k, Object.keys(model[k]).length])) };
    await writeJson(path.join(target, "manifest.json"), snap);
    return snap;
  } catch (e) { await rm(target, { recursive: true, force: true }).catch(() => {}); throw e; }
  finally { if (tmp) await rm(tmp, { recursive: true, force: true }).catch(() => {}); }
}

/**
 * Puts the content of a backup of ANY course into the course `dir` (its link, name and branch settings stay): the blocks, topics,
 * lessons, cards, questions and tests of the backup become new entities of this course (local ids), the ones it has now go, so the
 * next publish creates the content in the linked branch and deletes what was there. The rules and the study materials come with it;
 * the versions, history and chats of the backup do not (they belong to the other course). The current state is first exported into
 * <root>/.backups (…-before-import.ckbackup) and kept as a version "before restore". A backup of the same branch keeps its oids (only
 * the name, logo and backgrounds of the course stay), so the publish sends just what differs. → { dir, name, same, safety, counts,
 * pictures, warnings }.
 */
export async function importContent({ root, dir, file, appVersion = "", now = new Date(), env = process.env, safety = null }) {
  const backup = await readBackup(file), { manifest } = backup;
  const project = await readProject(dir);
  if (!project) throw new Error("This folder is not a course project.");
  if (!(await readRemote(dir))) throw new Error("Download the course from uuCourseKit first: the publish compares with the last download.");
  const current = await readModel(dir);
  // `safety`: the backup of the current state was already made by the caller (linking a course, courseLink.mjs)
  if (!safety) {
    await mkdir(autoBackupsDir(root), { recursive: true });
    safety = path.join(autoBackupsDir(root), `${slugOf(project.name || path.basename(dir))}-${now.toISOString().replace(/[:.]/g, "-")}-before-import.${BACKUP_EXT}`);
    await exportBackup(dir, safety, { appVersion, now, env });
  }
  const tmp = path.join(root, `.import-${randomBytes(4).toString("hex")}`);
  try {
    await mkdir(tmp);
    await extract(backup, COURSE, tmp, { filter: (rel) => CONTENT(rel) || rel.startsWith("sources/") });
    const src = await readModel(tmp);
    // the pictures of the backup: its own (assets/, kept by name) and those of its branch (.studio/images, by file id)
    await extract(backup, COURSE, dir, { filter: PICTURES, overwrite: false });
    const imageFor = async (fileOid, label) => {
      try { return await saveAsset(dir, await cachedImage(dir, fileOid, async () => { throw new Error("not in the backup"); }), label); } catch { return null; }
    };
    // a backup of the same branch keeps its oids: the publish then sends only what differs from the branch, nothing is created anew
    const same = Boolean(project.course?.bid) && project.course.bid === manifest.course?.bid;
    const { model, pictures } = same ? { model: { ...src, course: keepOfTarget(src.course, current.course) }, pictures: { converted: 0, missing: 0 } } : await transplant(src, current, { imageFor });
    await createSnapshot(dir, { label: "before restore", kind: "before-restore", now });
    for (const kind of ENTITY_KINDS) for (const [oid, e] of Object.entries(model[kind])) model[kind][oid] = applyLayout(kind, e);
    await writeModel(dir, model);
    const rules = await readFile(path.join(tmp, RULES_FILE)).catch(() => null);
    if (rules) await writeFile(path.join(dir, RULES_FILE), rules);
    // the study materials of the course: replaced by those of the backup
    if (await stat(path.join(tmp, "sources")).catch(() => null)) {
      await rm(path.join(dir, "sources"), { recursive: true, force: true });
      await rename(path.join(tmp, "sources"), path.join(dir, "sources"));
    }
    const warnings = [];
    if (pictures.missing) warnings.push(`${pictures.missing} pictures of the other course are not in the backup: they keep their address in its branch and are not copied into this course.`);
    const counts = Object.fromEntries(ENTITY_KINDS.map((k) => [k, Object.keys(model[k]).length]));
    return { dir, name: project.name, from: manifest.name ?? null, same, safety, counts, pictures, warnings };
  } finally { await rm(tmp, { recursive: true, force: true }).catch(() => {}); }
}

/** The name of the backup file: <course>-<YYYY-MM-DD>.ckbackup. */
export const backupFileName = (name, now = new Date()) => `${slugOf(name)}-${now.toISOString().slice(0, 10)}.${BACKUP_EXT}`;
