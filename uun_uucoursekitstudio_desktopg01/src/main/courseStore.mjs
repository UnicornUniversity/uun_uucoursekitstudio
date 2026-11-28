// The course on disk: one JSON file per entity (see docs/plan.md, "Lokální projekt").
//   course.json, rules.md, blocks/ topics/ lessons/ cards/ questions/ tests/ <oid>.json
//   .studio/project.json (name, linked course), .studio/remote.json (state of the last pull), .studio/snapshots/
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { KINDS, ENTITY_KINDS } from "./courseModel/normalize.mjs";

export const STUDIO_DIR = ".studio";
export const RULES_FILE = "rules.md";

/** File name of an entity: oid, a local id `local:x` becomes `local-x` (":" is not allowed on Windows). */
export const fileNameOf = (oid) => `${String(oid).replace(/^local:/, "local-").replace(/[^\w.-]/g, "_")}.json`;

async function readJson(file, fallback = null) {
  try { return JSON.parse(await readFile(file, "utf8")); } catch (e) { if (e.code === "ENOENT") return fallback; throw new Error(`${file}: ${e.message}`); }
}
/** Write through a temporary file, so a crash never leaves half a file. */
export async function writeJson(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(tmp, file);
}

export const emptyModel = () => ({ course: null, block: {}, topic: {}, lesson: {}, knowledgeCard: {}, question: {}, test: {} });

/** Reads the model of a course folder (or of a snapshot folder: same layout). */
export async function readModel(dir) {
  const model = emptyModel();
  model.course = await readJson(path.join(dir, KINDS.course.file));
  for (const kind of ENTITY_KINDS) {
    let names = [];
    try { names = (await readdir(path.join(dir, KINDS[kind].dir))).filter((n) => n.endsWith(".json")); } catch (e) { if (e.code !== "ENOENT") throw e; }
    for (const n of names.sort()) {
      const e = await readJson(path.join(dir, KINDS[kind].dir, n));
      if (e?.oid) model[kind][e.oid] = e;
    }
  }
  return model;
}

export async function writeEntity(dir, kind, data) {
  if (kind === "course") return writeJson(path.join(dir, KINDS.course.file), data);
  if (!data?.oid) throw new Error(`An entity of kind ${kind} has no oid.`);
  return writeJson(path.join(dir, KINDS[kind].dir, fileNameOf(data.oid)), data);
}

export async function deleteEntity(dir, kind, oid) {
  await rm(path.join(dir, KINDS[kind].dir, fileNameOf(oid)), { force: true });
}

/** Writes a whole model; files of entities that are not in the model any more are removed. */
export async function writeModel(dir, model) {
  if (model.course) await writeEntity(dir, "course", model.course);
  for (const kind of ENTITY_KINDS) {
    const folder = path.join(dir, KINDS[kind].dir);
    await mkdir(folder, { recursive: true });
    const keep = new Set();
    for (const e of Object.values(model[kind] ?? {})) { keep.add(fileNameOf(e.oid)); await writeEntity(dir, kind, e); }
    for (const n of await readdir(folder)) if (n.endsWith(".json") && !keep.has(n)) await rm(path.join(folder, n), { force: true });
  }
}

export const projectFile = (dir) => path.join(dir, STUDIO_DIR, "project.json");
export const remoteFile = (dir) => path.join(dir, STUDIO_DIR, "remote.json");
export const readProject = (dir) => readJson(projectFile(dir));
export const writeProject = (dir, p) => writeJson(projectFile(dir), p);
export const readRemote = (dir) => readJson(remoteFile(dir));
export const writeRemote = (dir, r) => writeJson(remoteFile(dir), r);
