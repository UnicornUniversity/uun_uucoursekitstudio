// Keeping the working state in step with the branch in uuCourseKit without publishing:
// - remoteStatus: what changed in uuCourseKit since the last download (and what conflicts with the local changes), writes nothing;
// - pullKeepingLocal: downloads the branch and keeps the local changes on top of it (conflicts decided like in a publish).
// Both compare the same three states as a publish (compare in publish.mjs): the last download, the working state, the branch now.
import { entityMap } from "../courseModel/normalize.mjs";
import { readModel, readRemote, readProject } from "../courseStore.mjs";
import { compare, readCreated, readSent } from "./publish.mjs";
import { fetchRemote, pull } from "./pull.mjs";

/** Statuses of compare that mean "uuCourseKit has something this working state does not". */
const FROM_REMOTE = new Set(["incoming", "remoteDeleted", "conflict"]);
const summary = (c) => ({ key: c.key, kind: c.kind, oid: c.oid, status: c.status, fields: c.fields, name: c.name });

async function compareWith(dir, remoteModel, local, remoteState) {
  const [created, sent] = await Promise.all([readCreated(dir, local, remoteState), readSent(dir)]);
  return compare({ base: remoteState.entities, local, remote: remoteModel, created, sent });
}

/**
 * What changed in uuCourseKit since the last download: { incoming, remoteDeleted, conflicts, changes, checkedAt } (changes: only those that
 * come from uuCourseKit). Reads the branch, writes nothing.
 */
export async function remoteStatus({ dir, client, onProgress = () => {}, now = () => new Date() }) {
  const project = await readProject(dir), bid = project?.course?.bid;
  if (!bid) throw new Error("The project is not linked to a course branch.");
  const [local, remoteState] = await Promise.all([readModel(dir), readRemote(dir)]);
  if (!remoteState) throw new Error("Download the course first.");
  const { model } = await fetchRemote(client, bid, onProgress);
  const changes = (await compareWith(dir, model, local, remoteState)).filter((c) => FROM_REMOTE.has(c.status)).map(summary);
  const n = (s) => changes.filter((c) => c.status === s).length;
  return { incoming: n("incoming"), remoteDeleted: n("remoteDeleted"), conflicts: n("conflict"), total: changes.length, changes, pulledAt: remoteState.pulledAt, checkedAt: now().toISOString() };
}

/**
 * The branch with the local changes on top: { model } or, while a conflict is undecided, { blocked: [key], changes }.
 * - new, changed and deleted here: kept;
 * - changed or deleted only in uuCourseKit: taken from uuCourseKit (an item deleted there and unchanged here stays deleted, unless
 *   `resolutions[key] === "mine"`);
 * - changed on both sides (conflict): `resolutions[key]` "mine" keeps the local version (or its deletion), "theirs" takes uuCourseKit's.
 */
export function mergeModels({ changes, local, remote, resolutions = {} }) {
  const blocked = changes.filter((c) => c.status === "conflict" && !resolutions[c.key]).map((c) => c.key);
  if (blocked.length) return { blocked, changes: changes.filter((c) => FROM_REMOTE.has(c.status)).map(summary) };
  const model = structuredClone(remote), L = entityMap(local);
  const keepMine = (key) => {
    const [kind, oid] = key.split("/"), e = L[key];
    if (kind === "course") { if (e) model.course = structuredClone(e); return; }
    model[kind] ??= {};
    if (e) model[kind][oid] = structuredClone(e); else delete model[kind][oid];
  };
  for (const c of changes) {
    const mine = c.status === "create" || c.status === "update" || c.status === "delete"
      || ((c.status === "conflict" || c.status === "remoteDeleted") && resolutions[c.key] === "mine");
    if (mine) keepMine(c.key);
  }
  return { model };
}

/**
 * Downloads the branch and keeps the local changes: { ok: true, ...pull result } or { ok: false, blocked, changes } with nothing written
 * while a conflict is undecided. The working state before is kept in the snapshot "before-pull" as with every download.
 */
export function pullKeepingLocal({ dir, client, resolutions = {}, onProgress = () => {}, now = () => new Date() }) {
  return pull({
    dir, client, onProgress, now,
    merge: async (remoteModel, working, remoteBefore) => {
      if (!remoteBefore) return { model: remoteModel }; // nothing downloaded before: nothing to keep
      return mergeModels({ changes: await compareWith(dir, remoteModel, working, remoteBefore), local: working, remote: remoteModel, resolutions });
    },
  });
}
