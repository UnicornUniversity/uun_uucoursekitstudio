// What the window may ask the main process for (exposed through preload.cjs as window.studio). Kept free of Electron so it can be tested.
// Every project path the window sends is checked to lie inside the projects folder.
import path from "node:path";
import { realpath } from "node:fs/promises";
import { listProjects, createProject, projectsRoot } from "./projects.mjs";
import { readModel, readProject, readRemote } from "./courseStore.mjs";
import { courseTree, entityMap } from "./courseModel/normalize.mjs";
import { validateEntity } from "./courseModel/schemas.mjs";
import { listSnapshots, createSnapshot, readSnapshotModel, diffModels, restoreEntities } from "./snapshots.mjs";
import { pull, localChanges } from "./sync/pull.mjs";
import { createCourseKitClient } from "./courseKitClient.mjs";

/**
 * auth: { status(), login(), logout(), tokenFor(uri, { interactive }) } (plus4uAuth of the core)
 * emit(channel, payload): sends an event to the window (pull progress)
 */
export function createApi({ auth, emit = () => {}, reveal = () => {}, root = projectsRoot(), clientFor = (baseUri) => createCourseKitClient({ baseUri, token: async () => { const t = await auth.tokenFor(baseUri, { interactive: true }); return typeof t === "string" ? t : t.access; } }) }) {
  async function inRoot(dir) {
    if (typeof dir !== "string" || !dir) throw new Error("No project folder.");
    const [r, d] = await Promise.all([realpath(root).catch(() => path.resolve(root)), realpath(dir).catch(() => path.resolve(dir))]);
    const rel = path.relative(r, d);
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) throw new Error("The folder is not a project of uuCourseKit Studio.");
    return d;
  }

  async function openCourse(dir) {
    dir = await inRoot(dir);
    const [project, model, remote] = await Promise.all([readProject(dir), readModel(dir), readRemote(dir)]);
    const tree = courseTree(model);
    const counts = Object.fromEntries(Object.entries(model).filter(([k]) => k !== "course").map(([k, v]) => [k, Object.keys(v).length]));
    const invalid = Object.entries(entityMap(model)).filter(([k, e]) => !validateEntity(k.split("/")[0], e).ok).map(([k]) => k);
    return { dir, project, course: model.course, tree, counts, remote: remote ? { pulledAt: remote.pulledAt, bid: remote.bid, branch: remote.branch, courseName: remote.courseName } : null, localChanges: remote ? localChanges(model, remote) : [], invalid };
  }

  return {
    "app:info": async () => ({ root }),
    "account:status": () => auth.status(),
    "account:login": () => auth.login(),
    "account:logout": () => auth.logout(),
    "account:photo": () => auth.photo?.() ?? null,
    "projects:reveal": async (dir) => { reveal(dir ? await inRoot(dir) : root); return true; },
    "projects:list": () => listProjects(root),
    "projects:create": ({ name, courseUrl }) => createProject({ root, name, courseUrl }),
    "course:open": (dir) => openCourse(dir),
    "course:entity": async (dir, key) => {
      dir = await inRoot(dir);
      const model = await readModel(dir);
      const e = entityMap(model)[key];
      if (!e) throw new Error(`Not found: ${key}`);
      return { key, data: e, validation: validateEntity(key.split("/")[0], e) };
    },
    "course:pull": async (dir) => {
      dir = await inRoot(dir);
      const project = await readProject(dir);
      return pull({ dir, client: clientFor(project.course.baseUri), onProgress: (p) => emit("pull:progress", { dir, ...p }) });
    },
    "snapshots:list": async (dir) => listSnapshots(await inRoot(dir)),
    "snapshots:create": async (dir, label) => createSnapshot(await inRoot(dir), { label, kind: "manual" }),
    /** Diff of snapshot `from` to `to` (a snapshot id, or "working" for the current state). */
    "snapshots:diff": async (dir, from, to = "working") => {
      dir = await inRoot(dir);
      const load = (id) => (id === "working" ? readModel(dir) : readSnapshotModel(dir, id));
      return diffModels(await load(from), await load(to));
    },
    "snapshots:restore": async (dir, id, keys) => restoreEntities(await inRoot(dir), id, keys),
  };
}

