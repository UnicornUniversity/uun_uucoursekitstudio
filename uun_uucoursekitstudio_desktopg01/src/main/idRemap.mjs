// After a publish the new entities have their oids from uuCourseKit instead of local ids (local:…). The side data of the studio that
// points at entities by key (review marks, findings and fact review of Check, comments for the agent) must follow them, and the
// fingerprints that held before the publish must keep holding: the publish (and the download after it) changes references and the
// form of the data, not what the author reviewed. A course published by an older version is repaired on open from its snapshot.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { STUDIO_DIR, readModel } from "./courseStore.mjs";
import { entityMap } from "./courseModel/normalize.mjs";
import { fingerprint, fpMatches } from "./review.mjs";
import { updateAudit } from "./audit.mjs";
import { listSnapshots, readSnapshotModel } from "./snapshots.mjs";
import { remapJournal } from "./journal.mjs";

const LOCAL = /local:[0-9a-z]+/g;
/** Every local id in a text replaced by its oid (keys like "question/local:…" and ids inside other ids, e.g. "auto:…:question/local:…"). */
export const swapIds = (text, idMap) => String(text).replace(LOCAL, (m) => idMap[m] ?? m);
const swapDeep = (v, idMap) => JSON.parse(swapIds(JSON.stringify(v), idMap));

const fileOf = (dir, f) => path.join(dir, STUDIO_DIR, f);
async function readJsonFile(dir, f) { try { return JSON.parse(await readFile(fileOf(dir, f), "utf8")); } catch { return null; } }

/**
 * Moves the side data from local ids to oids (idMap { "local:…": oid }) and refreshes the fingerprints that held on `before` (the model
 * the data was made on) to the same entity in `after` (the model now). Returns { review, findings, notes }: how many were moved.
 */
export async function carryStudioData(dir, idMap, before, after) {
  const was = Object.fromEntries(Object.entries(entityMap(before)).map(([k, e]) => [swapIds(k, idMap), e])), now = entityMap(after);
  /** The fingerprint of `key` now when `fp` held before the publish; else as it was (a mark of a changed entity stays changed). */
  const refresh = (key, fp) => (was[key] && now[key] && fpMatches(fp, was[key]) ? fingerprint(now[key]) : fp);
  const out = { review: 0, findings: 0, notes: 0 };

  const review = await readJsonFile(dir, "review.json");
  if (review?.marks) {
    const marks = {};
    for (const [k, m] of Object.entries(review.marks)) {
      const key = swapIds(k, idMap), fp = refresh(key, m.fp);
      if (key !== k || fp !== m.fp) out.review++;
      marks[key] = { ...m, fp };
    }
    if (out.review) await writeFile(fileOf(dir, "review.json"), JSON.stringify({ ...review, marks }, null, 2));
  }

  await updateAudit(dir, (a) => {
    const s = swapDeep(a, idMap);
    for (const f of s.findings ?? []) { const fp = refresh(f.key, f.fp); if (fp !== f.fp) f.fp = fp; }
    for (const rec of Object.values(s.reviewed ?? {})) for (const [k, fp] of Object.entries(rec?.fps ?? {})) rec.fps[k] = refresh(k, fp);
    out.findings = (s.findings ?? []).filter((f, i) => JSON.stringify(f) !== JSON.stringify(a.findings[i])).length;
    for (const k of Object.keys(a)) delete a[k];
    Object.assign(a, s);
  });

  const notes = await readJsonFile(dir, "notes.json");
  if (notes) {
    const text = JSON.stringify(notes, null, 2), moved = swapIds(text, idMap);
    if (moved !== text) { out.notes = (text.match(LOCAL) ?? []).filter((m) => idMap[m]).length; await writeFile(fileOf(dir, "notes.json"), moved); }
  }
  out.journal = await remapJournal(dir, idMap).catch(() => 0); // the history of a new item goes on under its oid
  return out;
}

/** An entity without its own id and with every id in it masked: the same content under local ids and under oids looks the same. */
const shape = (e) => JSON.stringify({ ...e, oid: undefined }).replace(LOCAL, "#").replace(/"[0-9a-f]{24}"/g, "\"#\"");

/**
 * The local ids of `older` (a model before a publish) that became oids in `newer`: pairs of entities of the same kind, one only under a
 * local id in `older`, the other only in `newer`, with the same content (ids masked) and no other entity of that content.
 */
export function deriveIdMap(older, newer) {
  const idMap = {};
  for (const kind of Object.keys(older)) {
    if (kind === "course" || !older[kind] || !newer[kind]) continue;
    const gone = Object.values(older[kind]).filter((e) => /^local:/.test(e.oid) && !newer[kind][e.oid]);
    const fresh = Object.values(newer[kind]).filter((e) => !older[kind][e.oid] && !/^local:/.test(e.oid));
    const by = (list) => { const m = new Map(); for (const e of list) { const s = shape(e); m.set(s, m.has(s) ? null : e); } return m; };
    const a = by(gone), b = by(fresh);
    for (const [s, e] of a) if (e && b.get(s)) idMap[e.oid] = b.get(s).oid;
  }
  return idMap;
}

/**
 * On open: side data that still points at local ids the course no longer has (published by a version before this fix) is moved to the
 * oids, matched against the latest snapshot made before a publish. Does nothing when nothing points at a missing local id.
 */
export async function repairOrphanIds(dir) {
  const orphansNow = async () => {
    const texts = await Promise.all(["review.json", "audit.json", "notes.json"].map((f) => readFile(fileOf(dir, f), "utf8").catch(() => "")));
    const used = new Set(texts.join("\n").match(LOCAL) ?? []);
    if (!used.size) return [];
    const model = await readModel(dir);
    return [...used].filter((id) => !Object.values(model).some((m) => m && typeof m === "object" && !m.oid && m[id]));
  };
  let orphans = await orphansNow();
  if (!orphans.length) return null;
  const model = await readModel(dir), out = { snapshots: [], review: 0, findings: 0, notes: 0 };
  // a publish that stopped may have been run again: each snapshot before a publish knows the local ids of its own run
  for (const s of (await listSnapshots(dir)).filter((x) => x.kind === "before-publish")) {
    const older = await readSnapshotModel(dir, s.id), idMap = deriveIdMap(older, model);
    if (!orphans.some((id) => idMap[id])) continue;
    const r = await carryStudioData(dir, idMap, older, model);
    out.snapshots.push(s.id); out.review += r.review; out.findings += r.findings; out.notes += r.notes;
    orphans = await orphansNow();
    if (!orphans.length) break;
  }
  return out.snapshots.length ? out : null;
}
