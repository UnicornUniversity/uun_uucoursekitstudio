// What changed in a course, with the content before and after (for the review of changes and the hand-over of changes):
//   "unpublished"  the base (the state of the last pull or publish: its snapshot) → the working copy;
//   "incoming"     what the last pull brought from uuCourseKit (.studio/incoming.json: the base before → the base after);
//   "snapshot/<id>" a version of the Versions tab → the working copy;
//   "taken"        the changes taken over from another author (.studio/taken.json: the state before → the working copy).
import { readFile } from "node:fs/promises";
import path from "node:path";
import { entityMap, hashOf } from "./courseModel/normalize.mjs";
import { readModel, readRemote, writeJson, STUDIO_DIR } from "./courseStore.mjs";
import { listSnapshots, readSnapshotModel, diffModels } from "./snapshots.mjs";

export const INCOMING_FILE = path.join(STUDIO_DIR, "incoming.json");
export const TAKEN_FILE = path.join(STUDIO_DIR, "taken.json");
const readJson = async (file) => { try { return JSON.parse(await readFile(file, "utf8")); } catch { return null; } };

/** The snapshot holding the base of `remote` (the content as uuCourseKit had it at the last pull): its id or null. */
export async function baseSnapshotId(dir, remote) {
  if (!remote) return null;
  const list = await listSnapshots(dir);
  if (remote.baseSnapshot && list.some((s) => s.id === remote.baseSnapshot)) return remote.baseSnapshot;
  // older projects: the newest pull snapshot whose content matches the hashes of the last pull
  for (const s of list.filter((x) => x.kind === "pull").slice(0, 5)) {
    const ents = entityMap(await readSnapshotModel(dir, s.id));
    const keys = Object.keys(remote.entities ?? {});
    if (keys.length === Object.keys(ents).length && keys.every((k) => ents[k] && hashOf(ents[k]) === remote.entities[k].hash)) return s.id;
  }
  return null;
}

/** The differences of model `a` (before) and `b` (after) with the entities: [{ key, kind, oid, change, name, fields, before, after }]. */
export function changeSet(a, b, only = null) {
  const ea = entityMap(a), eb = entityMap(b), keep = only ? new Set(only) : null;
  return diffModels(a, b).filter((c) => !keep || keep.has(c.key)).map((c) => ({ ...c, before: ea[c.key] ?? null, after: eb[c.key] ?? null }));
}

/** The changes of one scope: { scope, from: { kind, id, at }, changes } — throws when the base is not known. */
export async function changesFor(dir, scope = "unpublished") {
  if (scope === "unpublished") {
    const remote = await readRemote(dir), id = await baseSnapshotId(dir, remote);
    if (!id) throw new Error("The state of the last download is not known: download the course from uuCourseKit first.");
    return { scope, from: { kind: "pull", id, at: remote.pulledAt }, changes: changeSet(await readSnapshotModel(dir, id), await readModel(dir)) };
  }
  if (scope === "incoming") {
    const inc = await readJson(path.join(dir, INCOMING_FILE));
    if (!inc) return { scope, from: null, changes: [] };
    const [a, b] = await Promise.all([readSnapshotModel(dir, inc.from), readSnapshotModel(dir, inc.to)]);
    return { scope, from: { kind: "pull", id: inc.from, at: inc.at }, seenAt: inc.seenAt ?? null, changes: changeSet(a, b) };
  }
  if (scope === "taken") {
    const tk = await readJson(path.join(dir, TAKEN_FILE));
    if (!tk) return { scope, from: null, changes: [] };
    return { scope, from: { kind: "taken", id: tk.snapshot, at: tk.at, by: tk.from ?? null, note: tk.note ?? null }, changes: changeSet(await readSnapshotModel(dir, tk.snapshot), await readModel(dir), tk.keys) };
  }
  if (String(scope).startsWith("snapshot/")) {
    const id = String(scope).slice(9), s = (await listSnapshots(dir)).find((x) => x.id === id);
    if (!s) throw new Error("The version does not exist.");
    return { scope, from: { kind: s.kind, id, at: s.createdAt, label: s.label }, changes: changeSet(await readSnapshotModel(dir, id), await readModel(dir)) };
  }
  throw new Error(`Unknown scope: ${scope}`);
}

/** After a pull: what came from uuCourseKit since the previous base (nothing on the first pull). */
/** The author went through what the last download brought: it is no longer offered (the list stays in Changes in the course). */
export async function markIncomingSeen(dir, now = new Date()) {
  const f = path.join(dir, INCOMING_FILE), inc = await readJson(f);
  if (!inc) return null;
  const v = { ...inc, seenAt: now.toISOString() };
  await writeJson(f, v);
  return v;
}

export async function recordIncoming(dir, fromId, toId, at) {
  if (!fromId) return null;
  const keys = diffModels(await readSnapshotModel(dir, fromId), await readSnapshotModel(dir, toId)).map((c) => c.key);
  const v = { from: fromId, to: toId, at, keys };
  await writeJson(path.join(dir, INCOMING_FILE), v);
  return v;
}
