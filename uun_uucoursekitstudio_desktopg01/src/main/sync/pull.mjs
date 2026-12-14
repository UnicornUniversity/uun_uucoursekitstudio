// Pull: loads the linked course branch from uuCourseKit into the working state of the project.
// A plain pull does not merge local changes (pullKeepingLocal in sync.mjs does): when the working state differs from the last pull,
// a "before-pull" snapshot keeps it, so nothing is lost and entities can be restored from it. The "pull" snapshot is the base of the
// local changes (remote.json baseSnapshot); what changed since the previous base is kept in .studio/incoming.json (changes.mjs).
import { normalizeCourse, entityMap, hashOf } from "../courseModel/normalize.mjs";
import { validateEntity } from "../courseModel/schemas.mjs";
import { readModel, writeModel, readProject, readRemote, writeRemote } from "../courseStore.mjs";
import { createSnapshot } from "../snapshots.mjs";
import { baseSnapshotId, recordIncoming } from "../changes.mjs";
import { saveLogo, readServerLogo, readLocalLogo, pruneLogoLocal, logoConflict } from "../courseLogo.mjs";
import { cachedImage } from "../assets.mjs";
import { remoteImages, isCached } from "../backup.mjs";
import { loadSources } from "../courseSources.mjs";

/** Entities whose working copy differs from the last pull: [key]. All of them when there was no pull. */
export function localChanges(model, remote) {
  const ents = entityMap(model), known = remote?.entities ?? {};
  const changed = Object.entries(ents).filter(([k, e]) => known[k]?.hash !== hashOf(e)).map(([k]) => k);
  const removed = Object.keys(known).filter((k) => !(k in ents));
  return [...changed, ...removed].sort();
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

/** The current state of a course branch in uuCourseKit, normalized to the local model: { model, meta }. Writes nothing. */
export async function fetchRemote(client, bid, onProgress = () => {}) {
  onProgress({ step: "branch" });
  const branch = await client.loadBranch(bid);
  // the sources (Zdroje) are a document of their own; a failure stops the download: without them the course would look changed
  const sources = client.loadSourcesDocument ? await loadSources(client, branch, bid) : undefined;
  onProgress({ step: "structure" });
  const structure = await client.loadStructure(bid);
  const lessonOids = [...new Set((structure.blockList ?? []).flatMap((b) => (b.topicList ?? []).flatMap((t) => (t.lessonList ?? []).map((l) => l.oid))))];
  let done = 0;
  const lessonContents = await mapLimit(lessonOids, 4, async (oid) => {
    const c = await client.loadLessonContent(bid, oid);
    onProgress({ step: "lessons", done: ++done, total: lessonOids.length });
    return c;
  });
  onProgress({ step: "tests" });
  const tests = await client.listTests(bid);
  return normalizeCourse({ branch, structure, lessonContents, tests, sources });
}

/**
 * Downloads the pictures of uuCourseKit the model uses that are not in .studio/images yet (4 at a time; the first alone, so that offline
 * or without access all of them are not tried). → { total, downloaded, failed }; never throws.
 */
export async function downloadImages(dir, client, bid, model, onProgress = () => {}) {
  const refs = remoteImages(model).filter((r) => (r.scope === "branch" ? client.getBranchFile : client.getEntityFile));
  const missing = [];
  for (const r of refs) if (!(await isCached(dir, r.fileOid))) missing.push(r);
  const out = { total: refs.length, downloaded: 0, failed: 0 };
  if (!missing.length) return out;
  const get = async (r) => {
    try { await cachedImage(dir, r.fileOid, () => (r.scope === "branch" ? client.getBranchFile(bid, r.fileOid) : client.getEntityFile(r.kind, bid, r.oid, r.fileOid))); out.downloaded++; return true; }
    catch { out.failed++; return false; }
    finally { onProgress({ step: "images", done: out.downloaded + out.failed, total: missing.length }); }
  };
  onProgress({ step: "images", done: 0, total: missing.length });
  if (!(await get(missing[0]))) { out.failed = missing.length; return out; }
  await mapLimit(missing.slice(1), 4, get);
  return out;
}

/**
 * Downloads the branch into the working state. Without `merge` the working state becomes the branch (local changes go to the snapshot
 * "before-pull"). With `merge(remoteModel, working, remoteBefore)` → { model } | { blocked } the working state becomes `model` (the branch
 * with the local changes kept, sync.mjs); `blocked` stops the pull before anything is written; `keepBase` (keys) keeps their base of
 * before, for conflicts left undecided.
 */
const namedOr = (v) => (v && (typeof v !== "object" || Object.values(v).some(Boolean)) ? v : null);

export async function pull({ dir, client, onProgress = () => {}, now = () => new Date(), trackIncoming = true, merge = null }) {
  const project = await readProject(dir);
  if (!project?.course?.bid) throw new Error("The project is not linked to a course branch.");
  const { bid } = project.course;

  const working = await readModel(dir);
  const remoteBefore = await readRemote(dir);
  const changed = remoteBefore ? localChanges(working, remoteBefore) : [];
  const baseBefore = await baseSnapshotId(dir, remoteBefore).catch(() => null); // to tell what this pull brings from uuCourseKit

  const { model, meta } = await fetchRemote(client, bid, onProgress);
  const merged = merge ? await merge(model, working, remoteBefore) : null;
  if (merged?.blocked) return { ok: false, blocked: merged.blocked, changes: merged.changes ?? [] };
  let beforeSnapshot = null;
  if (changed.length) beforeSnapshot = (await createSnapshot(dir, { kind: "before-pull", label: `local changes before pull (${changed.length})`, now: now() })).id;
  const issues = [];
  for (const [key, e] of Object.entries(entityMap(model))) {
    const kind = key.split("/")[0];
    const r = validateEntity(kind, e);
    if (!r.ok) issues.push({ key, name: e?.name ?? null, issues: r.issues.slice(0, 5) });
  }

  onProgress({ step: "logo" });
  // the look of the course tile; the edits of the author stay (a field changed in uuCourseKit meanwhile is reported, the edit wins); a failure does not stop the pull
  const logoBefore = await readServerLogo(dir);
  const logo = client.getLogo ? await saveLogo(dir, client).catch(() => null) : null;
  const logoConflicts = logo ? logoConflict(logoBefore, logo, await readLocalLogo(dir)) : [];
  if (logo) await pruneLogoLocal(dir).catch(() => {});

  // the pictures in uuCourseKit the course uses (background, topic tiles, answers, pictures in texts), kept for the preview offline and for
  // the agent; only the missing ones are downloaded, a failure does not stop the pull (the window downloads a picture again when it shows it)
  const images = await downloadImages(dir, client, bid, model, onProgress);

  onProgress({ step: "write" });
  await writeModel(dir, model);
  const pulledAt = now().toISOString();
  const entities = Object.fromEntries(Object.entries(entityMap(model)).map(([k, e]) => [k, { ...(meta[k] ?? {}), hash: hashOf(e) }]));
  // a conflict the merge left undecided keeps its old base, so it is still a conflict (changed here and there) after this pull
  for (const k of merged?.keepBase ?? []) { if (remoteBefore?.entities?.[k]) entities[k] = remoteBefore.entities[k]; else delete entities[k]; }
  // a branch whose config has no name: the name of the course is the title of its logo, never the name of the branch ("Master")
  const courseName = namedOr(model.course?.name) ?? namedOr(logo?.title) ?? meta.course?.branch?.name ?? null;
  // the snapshot of what was pulled is the base of the local changes (their content before), remote.json points to it
  const snapshot = await createSnapshot(dir, { kind: "pull", label: "pull", now: now() });
  await writeRemote(dir, { baseUri: project.course.baseUri, awid: project.course.awid, bid, pulledAt, courseName, branch: meta.course?.branch ?? null, entities, baseSnapshot: snapshot.id });
  // after a publish the "new" content is what this author published: not something that came from uuCourseKit
  const incoming = trackIncoming ? await recordIncoming(dir, baseBefore, snapshot.id, pulledAt).catch(() => null) : null;
  // the local changes kept on top of the branch: the base (snapshot, remote.json) stays the branch, so they are local changes again
  if (merged) await writeModel(dir, merged.model);
  const counts = Object.fromEntries(Object.entries(model).filter(([k]) => k !== "course").map(([k, v]) => [k, Object.keys(v).length]));
  onProgress({ step: "done" });
  return { ok: true, pulledAt, counts, logo: Boolean(logo), logoConflict: logoConflicts, images, issues, localChangesKept: changed.length, merged: Boolean(merged), keptLocal: merged ? localChanges(merged.model, { entities }).length : 0, beforeSnapshot, snapshot: snapshot.id, incoming: incoming?.keys.length ?? 0 };
}
