// The journal of a course: who changed what and when, kept on disk (.studio/journal/), unlike undo (history.mjs, in memory only).
//   log.jsonl     the closed entries, one per line, oldest first (only appended to; rewritten by prune and remap)
//   open.json     the newest entry, still open: the next change of the same group (the same author editing the same items within two
//                 minutes, one turn of the agent) is merged into it instead of making a new entry
//   objects/<hash>.json  the content of an entity as an entry saw it (before / after), kept once per content
// An entry: { id, at, updatedAt, by: { name, uuIdentity, agent? }, source, label, group, items: [{ key, change, name, fields, before, after }] }
//   source: edit | undo | redo | agent | pull | publish | take | restore; before / after: the hash of the content or null (did not exist)
import { mkdir, readFile, readdir, rm, writeFile, appendFile, stat } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { hashOf } from "./courseModel/normalize.mjs";
import { STUDIO_DIR, writeJson } from "./courseStore.mjs";
import { fieldChanges, NOT_CONTENT } from "./snapshots.mjs";

export const journalDir = (dir) => path.join(dir, STUDIO_DIR, "journal");
const logFile = (dir) => path.join(journalDir(dir), "log.jsonl");
const openFile = (dir) => path.join(journalDir(dir), "open.json");
const objectFile = (dir, hash) => path.join(journalDir(dir), "objects", `${hash}.json`);
const prunedFile = (dir) => path.join(journalDir(dir), "pruned.json");

export const SOURCES = ["edit", "undo", "redo", "agent", "pull", "publish", "take", "restore"];
/** Edits of the same items by the same author closer than this are one entry. */
export const MERGE_WITHIN = 2 * 60 * 1000;

// writes of the journal of one course go one after another
const queues = new Map();
function serial(dir, fn) {
  const next = (queues.get(dir) ?? Promise.resolve()).then(fn, fn);
  const done = next.finally(() => { if (queues.get(dir) === done) queues.delete(dir); });
  queues.set(dir, done.catch(() => {}));
  return next;
}

const readJson = async (file) => { try { return JSON.parse(await readFile(file, "utf8")); } catch { return null; } };
async function readLog(dir) {
  let text = "";
  try { text = await readFile(logFile(dir), "utf8"); } catch (e) { if (e.code !== "ENOENT") throw e; }
  const out = [];
  for (const line of text.split("\n")) if (line.trim()) { try { out.push(JSON.parse(line)); } catch { /* a broken line (a crash in the middle of a write) */ } }
  return out;
}
const writeLog = async (dir, entries) => { await mkdir(journalDir(dir), { recursive: true }); await writeFile(logFile(dir), entries.map((e) => `${JSON.stringify(e)}\n`).join(""), "utf8"); };

/** Keeps the content of an entity once: its hash, or null for "did not exist". */
async function keep(dir, entity) {
  if (entity == null) return null;
  const hash = hashOf(entity), file = objectFile(dir, hash);
  try { await stat(file); } catch { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, JSON.stringify(entity), "utf8"); }
  return hash;
}
/** The content of an entity the journal kept (null for null or a content pruned away). */
export const objectOf = async (dir, hash) => (hash ? readJson(objectFile(dir, hash)) : null);

/** One item of an entry from the content before and after, or null when nothing that counts changed. */
function itemOf(key, a, b, hashes) {
  if (a == null && b == null) return null;
  const kind = key.split("/")[0];
  const change = a == null ? "added" : b == null ? "removed" : "changed";
  const fields = change === "changed" ? fieldChanges(a, b).filter((f) => !NOT_CONTENT[kind]?.has(f.split(".")[0])) : [];
  if (change === "changed" && !fields.length) return null;
  const e = b ?? a;
  return { key, change, name: e?.name ?? null, fields, before: hashes.before, after: hashes.after };
}

const newId = (now) => `${now.getTime().toString(36)}-${randomBytes(3).toString("hex")}`;

/**
 * Records a change: `before` / `after` map key → entity | null for every touched key (a key missing in one of them counts as null
 * there). Nothing is recorded when nothing that counts changed. An entry of the same `group` still open (and, with
 * `mergeWithin`, updated no longer ago than that) takes the change in: each item keeps its first "before" and gets the new "after".
 * → the entry (as it is now) or null.
 */
export function recordChange(dir, { source, label, by = null, before = {}, after = {}, group = null, mergeWithin = null, now = new Date() }) {
  if (!SOURCES.includes(source)) throw new Error(`Unknown source of a change: ${source}`);
  return serial(dir, async () => {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
    const open = await readJson(openFile(dir));
    const at = now.toISOString();
    const merging = open && group && open.group === group && (mergeWithin == null || now - new Date(open.updatedAt ?? open.at) <= mergeWithin);
    if (merging) {
      const items = new Map(open.items.map((it) => [it.key, it]));
      for (const k of keys) {
        const was = items.get(k);
        const first = was ? await objectOf(dir, was.before) : before[k] ?? null;
        const firstHash = was ? was.before : await keep(dir, before[k] ?? null);
        const last = after[k] ?? null;
        const it = itemOf(k, first, last, { before: firstHash, after: await keep(dir, last) });
        if (it) items.set(k, it); else items.delete(k);
      }
      const entry = { ...open, updatedAt: at, label: label ?? open.label, items: [...items.values()].sort((x, y) => x.key.localeCompare(y.key)) };
      if (!entry.items.length) { await rm(openFile(dir), { force: true }); return null; } // edited back to where it started
      await writeJson(openFile(dir), entry);
      return entry;
    }
    const items = [];
    for (const k of keys) {
      const a = before[k] ?? null, b = after[k] ?? null;
      const it = itemOf(k, a, b, { before: null, after: null });
      if (it) items.push({ ...it, before: await keep(dir, a), after: await keep(dir, b) });
    }
    if (!items.length) return null;
    const entry = { id: newId(now), at, updatedAt: at, by, source, label: label ?? null, group, items };
    await mkdir(journalDir(dir), { recursive: true });
    if (open) await appendFile(logFile(dir), `${JSON.stringify(open)}\n`, "utf8");
    await writeJson(openFile(dir), entry);
    return entry;
  });
}

/**
 * A publish: the items that went to uuCourseKit, as they are now (no content changed: before = after). Never merged with anything.
 */
export function recordPublish(dir, { label, by = null, entities = {}, now = new Date() }) {
  return serial(dir, async () => {
    const items = [];
    for (const [key, e] of Object.entries(entities).sort(([a], [b]) => a.localeCompare(b))) {
      const h = await keep(dir, e ?? null);
      items.push({ key, change: e == null ? "removed" : "published", name: e?.name ?? null, fields: [], before: h, after: h });
    }
    if (!items.length) return null;
    const at = now.toISOString(), entry = { id: newId(now), at, updatedAt: at, by, source: "publish", label: label ?? null, group: null, items };
    const open = await readJson(openFile(dir));
    await mkdir(journalDir(dir), { recursive: true });
    if (open) await appendFile(logFile(dir), `${JSON.stringify(open)}\n`, "utf8");
    await writeJson(openFile(dir), entry);
    return entry;
  });
}

/** All entries, newest first. */
async function allEntries(dir) {
  const [log, open] = await Promise.all([readLog(dir), readJson(openFile(dir))]);
  if (open) log.push(open);
  return log.reverse();
}

/**
 * Entries newest first. Filters: keys (only entries touching one of them, with only those items), source, by (uuIdentity), until (only
 * entries before this ISO time), limit. → { entries, more }.
 */
export async function readJournal(dir, { keys = null, source = null, by = null, until = null, limit = 500 } = {}) {
  const want = keys ? new Set(keys) : null, out = [];
  let more = false;
  await queues.get(dir);
  for (const e of await allEntries(dir)) {
    if (source && (Array.isArray(source) ? !source.includes(e.source) : e.source !== source)) continue;
    if (by && e.by?.uuIdentity !== by) continue;
    if (until && e.at >= until) continue;
    const items = want ? e.items.filter((it) => want.has(it.key)) : e.items;
    if (!items.length) continue;
    if (out.length >= limit) { more = true; break; }
    out.push(want ? { ...e, items } : e);
  }
  return { entries: out, more };
}

export async function journalEntry(dir, id) {
  await queues.get(dir);
  return (await allEntries(dir)).find((e) => e.id === id) ?? null;
}

const LOCAL = /local:[0-9a-z]+/g;
/**
 * After a publish: keys and contents that point at local ids (local:…) are moved to the oids the entities got (idMap { "local:…": oid }),
 * so the history of a new item goes on under its oid and putting a version back does not make a copy under the old local id.
 */
export function remapJournal(dir, idMap) {
  if (!idMap || !Object.keys(idMap).length) return Promise.resolve(0);
  const swap = (t) => String(t).replace(LOCAL, (m) => idMap[m] ?? m);
  return serial(dir, async () => {
    let moved = 0;
    const objects = new Map();
    const remapHash = async (hash) => {
      if (!hash) return hash;
      if (objects.has(hash)) return objects.get(hash);
      let h = hash;
      try {
        const text = await readFile(objectFile(dir, hash), "utf8"), s = swap(text);
        if (s !== text) h = await keep(dir, JSON.parse(s));
      } catch { /* pruned */ }
      objects.set(hash, h);
      return h;
    };
    const remap = async (e) => {
      const items = [];
      for (const it of e.items) {
        const n = { ...it, key: swap(it.key), before: await remapHash(it.before), after: await remapHash(it.after) };
        if (n.key !== it.key || n.before !== it.before || n.after !== it.after) moved++;
        items.push(n);
      }
      return { ...e, items, group: e.group ? swap(e.group) : e.group };
    };
    const log = await readLog(dir), newLog = [];
    for (const e of log) newLog.push(await remap(e));
    if (log.length) await writeLog(dir, newLog);
    const open = await readJson(openFile(dir));
    if (open) await writeJson(openFile(dir), await remap(open));
    return moved;
  });
}

/**
 * Drops entries older than `maxAgeDays` and the contents no entry needs any more. Runs at most once a day per course (`force` always).
 * → { removed, objects } or null when it did not run.
 */
export function pruneJournal(dir, { maxAgeDays = 180, now = new Date(), force = false } = {}) {
  return serial(dir, async () => {
    const last = await readJson(prunedFile(dir));
    if (!force && last?.at && now - new Date(last.at) < 864e5) return null;
    try { await stat(journalDir(dir)); } catch { return null; }
    const cut = new Date(now.getTime() - maxAgeDays * 864e5).toISOString();
    const log = await readLog(dir), keepLog = log.filter((e) => (e.updatedAt ?? e.at) >= cut);
    if (keepLog.length !== log.length) await writeLog(dir, keepLog);
    const open = await readJson(openFile(dir));
    const used = new Set([...keepLog, ...(open ? [open] : [])].flatMap((e) => e.items.flatMap((it) => [it.before, it.after])).filter(Boolean));
    let objects = 0;
    for (const n of await readdir(path.join(journalDir(dir), "objects")).catch(() => [])) {
      if (n.endsWith(".json") && !used.has(n.slice(0, -5))) { await rm(path.join(journalDir(dir), "objects", n), { force: true }); objects++; }
    }
    await writeJson(prunedFile(dir), { at: now.toISOString() });
    return { removed: log.length - keepLog.length, objects };
  });
}
