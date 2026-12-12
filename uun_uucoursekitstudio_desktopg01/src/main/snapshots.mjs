// Versions of a course: snapshots of the whole model in .studio/snapshots/<id>/ (same layout as the project), a diff by entity
// and field, and a selective restore of entities into the working state. Copying, listing and the diff are in @uun/uustudio-core
// (snapshots.mjs); what a version of a course holds and how its entities are read is here.
import * as core from "@uun/uustudio-core/snapshots";
import { KINDS, ENTITY_KINDS, entityMap } from "./courseModel/normalize.mjs";
import { readModel, writeEntity, deleteEntity, RULES_FILE } from "./courseStore.mjs";

export { snapshotsDir, listSnapshots, deleteSnapshot, fieldChanges, nameOf } from "@uun/uustudio-core/snapshots";

/** The files and folders of a course a version holds: course.json, rules.md and the folders of the entities. */
const PARTS = () => [KINDS.course.file, RULES_FILE, ...ENTITY_KINDS.map((k) => KINDS[k].dir)];
const counts = async (target) => { const model = await readModel(target); return Object.fromEntries(ENTITY_KINDS.map((k) => [k, Object.keys(model[k]).length])); };

/** Copies the model of `dir` into a new snapshot. kind: "manual" | "pull" | "before-pull" | "before-restore" | "before-publish". */
export const createSnapshot = (dir, { label = "", kind = "manual", now = new Date() } = {}) => core.createSnapshot(dir, { label, kind, now, parts: PARTS(), counts });

export const readSnapshotModel = async (dir, id) => readModel(core.snapshotPath(dir, id));

/**
 * Fields that are not content: a change in them alone is no change for the author. A block downloaded by an older version kept the
 * whole response of its test (with the time of the response, new on every load); the next download drops it.
 */
export const NOT_CONTENT = { block: new Set(["test"]) };

/** Differences from model `a` (older) to model `b` (newer): [{ key, kind, oid, change: added|removed|changed, name, fields }]. */
export const diffModels = (a, b) => core.diffEntities(entityMap(a), entityMap(b), { notContent: NOT_CONTENT });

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
