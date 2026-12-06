// Versions of a course: snapshots of the whole model in .studio/snapshots/<id>/ (same layout as the project), a diff by entity
// and field, and a selective restore of entities into the working state.
import { cp, mkdir, readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { KINDS, ENTITY_KINDS, entityMap, stableStringify } from "./courseModel/normalize.mjs";
import { readModel, writeEntity, deleteEntity, writeJson, STUDIO_DIR, RULES_FILE } from "./courseStore.mjs";

export const snapshotsDir = (dir) => path.join(dir, STUDIO_DIR, "snapshots");
const slug = (s) => String(s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "snapshot";

/** Copies the model of `dir` into a new snapshot. kind: "manual" | "pull" | "before-pull" | "before-restore" | "before-publish". */
export async function createSnapshot(dir, { label = "", kind = "manual", now = new Date() } = {}) {
  const id = `${now.toISOString().replace(/[:.]/g, "-")}-${slug(label || kind)}`;
  const target = path.join(snapshotsDir(dir), id);
  await mkdir(target, { recursive: true });
  const parts = [KINDS.course.file, RULES_FILE, ...ENTITY_KINDS.map((k) => KINDS[k].dir)];
  for (const p of parts) await cp(path.join(dir, p), path.join(target, p), { recursive: true }).catch((e) => { if (e.code !== "ENOENT") throw e; });
  const model = await readModel(target);
  const counts = Object.fromEntries(ENTITY_KINDS.map((k) => [k, Object.keys(model[k]).length]));
  const manifest = { id, label: label || null, kind, createdAt: now.toISOString(), counts };
  await writeJson(path.join(target, "manifest.json"), manifest);
  return manifest;
}

export async function listSnapshots(dir) {
  let ids = [];
  try { ids = await readdir(snapshotsDir(dir)); } catch (e) { if (e.code === "ENOENT") return []; throw e; }
  const out = [];
  for (const id of ids) {
    try { out.push(JSON.parse(await readFile(path.join(snapshotsDir(dir), id, "manifest.json"), "utf8"))); } catch { /* not a snapshot */ }
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

const snapshotPath = (dir, id) => {
  if (!/^[\w-]+$/.test(id)) throw new Error(`Invalid snapshot id: ${id}`);
  return path.join(snapshotsDir(dir), id);
};
export const readSnapshotModel = async (dir, id) => readModel(snapshotPath(dir, id));
export const deleteSnapshot = async (dir, id) => rm(snapshotPath(dir, id), { recursive: true, force: true });

const isLsi = (v) => v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length > 0 && Object.keys(v).every((k) => /^[a-z]{2}(-[a-z]{2})?$/.test(k));

/** Changed fields of two versions of an entity: top-level keys, LSI texts per language (`task.cs`). */
export function fieldChanges(a = {}, b = {}) {
  const out = [];
  for (const k of [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])].sort()) {
    if (stableStringify(a?.[k]) === stableStringify(b?.[k])) continue;
    if (isLsi(a?.[k]) || isLsi(b?.[k])) {
      for (const l of [...new Set([...Object.keys(a?.[k] ?? {}), ...Object.keys(b?.[k] ?? {})])].sort()) if (stableStringify(a?.[k]?.[l]) !== stableStringify(b?.[k]?.[l])) out.push(`${k}.${l}`);
    } else out.push(k);
  }
  return out;
}

export const nameOf = (e) => (e?.name && typeof e.name === "object" ? Object.values(e.name).find((v) => v && String(v).trim()) : e?.name) ?? null;

/**
 * Fields that are not content: a change in them alone is no change for the author. A block downloaded by an older version kept the
 * whole response of its test (with the time of the response, new on every load); the next download drops it.
 */
export const NOT_CONTENT = { block: new Set(["test"]) };

/** Differences from model `a` (older) to model `b` (newer): [{ key, kind, oid, change: added|removed|changed, name, fields }]. */
export function diffModels(a, b) {
  const ea = entityMap(a), eb = entityMap(b), out = [];
  for (const key of [...new Set([...Object.keys(ea), ...Object.keys(eb)])].sort()) {
    const [kind, oid = null] = key.split("/");
    if (!(key in ea)) out.push({ key, kind, oid, change: "added", name: nameOf(eb[key]), fields: [] });
    else if (!(key in eb)) out.push({ key, kind, oid, change: "removed", name: nameOf(ea[key]), fields: [] });
    else {
      const fields = fieldChanges(ea[key], eb[key]).filter((f) => !NOT_CONTENT[kind]?.has(f.split(".")[0]));
      if (fields.length) out.push({ key, kind, oid, change: "changed", name: nameOf(eb[key]), fields });
    }
  }
  return out;
}

/** Puts entities of a snapshot back into the working state (an entity missing in the snapshot is removed). A snapshot of the current state is made first. */
export async function restoreEntities(dir, id, keys) {
  const snap = entityMap(await readSnapshotModel(dir, id));
  const before = await createSnapshot(dir, { kind: "before-restore", label: `before restore from ${id.slice(0, 19)}` });
  for (const key of keys) {
    const [kind, oid] = key.split("/");
    if (!KINDS[kind]) throw new Error(`Unknown entity: ${key}`);
    if (key in snap) await writeEntity(dir, kind, snap[key]);
    else if (kind !== "course") await deleteEntity(dir, kind, oid);
  }
  return { restored: keys.length, before: before.id };
}
