// Course projects: one folder per course in ~/Documents/uuCourseKit Studio (STUDIO_PROJECTS_DIR overrides it).
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseCourseUri, formatCourseUri } from "./courseUri.mjs";
import { readProject, writeProject, readRemote, RULES_FILE } from "./courseStore.mjs";
import { readLogo } from "./courseLogo.mjs";

export const projectsRoot = ({ env = process.env, home = os.homedir() } = {}) => env.STUDIO_PROJECTS_DIR || path.join(home, "Documents", "uuCourseKit Studio");

/** A folder name from a project name: letters, digits and dashes, without diacritics. */
export function slugOf(name) {
  return String(name ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "course";
}

export { TEMPLATE as RULES_TEMPLATE } from "./rules.mjs"; // rules.md of a new course (R-001 … in sections)
import { TEMPLATE as RULES_TEMPLATE } from "./rules.mjs";

export async function listProjects(root = projectsRoot()) {
  let names = [];
  try { names = await readdir(root); } catch (e) { if (e.code === "ENOENT") return []; throw e; }
  const out = [];
  for (const n of names) {
    const dir = path.join(root, n);
    if (n.startsWith(".") || !(await stat(dir).catch(() => null))?.isDirectory()) continue;
    const p = await readProject(dir).catch(() => null);
    if (!p) continue;
    const r = await readRemote(dir).catch(() => null);
    const logo = await readLogo(dir).catch(() => null);
    // a course pulled before 0.3.45 whose branch has no name kept the name of the branch ("Master") as its name: the logo has the right one
    const branchOnly = r?.courseName && JSON.stringify(r.courseName) === JSON.stringify(r.branch?.name);
    const courseName = (branchOnly ? logo?.title || null : null) ?? r?.courseName ?? null;
    out.push({ dir, name: p.name, course: p.course, createdAt: p.createdAt, pulledAt: r?.pulledAt ?? null, courseName, logo });
  }
  // the order the author set on the dashboard (.order.json, folder names); courses not in it (linked since) come first, newest first
  const order = await readOrder(root), at = (p) => order.indexOf(path.basename(p.dir));
  return out.sort((a, b) => {
    const ia = at(a), ib = at(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0 || ib >= 0) return ia >= 0 ? 1 : -1;
    return String(b.pulledAt ?? b.createdAt).localeCompare(String(a.pulledAt ?? a.createdAt));
  });
}

/**
 * The course of the app linked with the branch `course` ({ awid, bid }), other than `except`: two courses linked with one branch would
 * publish into it and overwrite each other. → { dir, name } | null.
 */
export async function linkedCourse(root, course, except = null) {
  if (!course?.bid) return null;
  const same = (a, b) => path.resolve(a) === path.resolve(b);
  const p = (await listProjects(root)).find((x) => x.course?.bid === course.bid && (!course.awid || !x.course.awid || x.course.awid === course.awid) && !(except && same(x.dir, except)));
  return p ? { dir: p.dir, name: p.name } : null;
}

const ORDER_FILE = ".order.json";
async function readOrder(root) {
  try { const v = JSON.parse(await readFile(path.join(root, ORDER_FILE), "utf8")); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; }
}
/**
 * Removes a linked course from Studio: its folder (with everything Studio keeps of it, .studio/ too) goes to the trash of the system,
 * from where it can be put back; nothing changes in uuCourseKit. `trash(path)` moves a path to the trash (Electron's shell.trashItem).
 */
export async function removeProject(root, dir, { trash }) {
  if (path.dirname(path.resolve(dir)) !== path.resolve(root)) throw new Error("Only a course folder of the projects folder can be removed.");
  if (!(await readProject(dir).catch(() => null))) throw new Error("The folder is not a linked course.");
  await trash(dir);
  const order = await readOrder(root), name = path.basename(dir);
  if (order.includes(name)) await writeFile(path.join(root, ORDER_FILE), JSON.stringify(order.filter((n) => n !== name), null, 2));
  return true;
}

/** The order of the courses on the dashboard: `dirs` = the project folders in the new order (only folders of `root` are kept). */
export async function setProjectOrder(root, dirs) {
  const names = (Array.isArray(dirs) ? dirs : []).filter((d) => typeof d === "string" && path.dirname(d) === root).map((d) => path.basename(d));
  await mkdir(root, { recursive: true });
  await writeFile(path.join(root, ORDER_FILE), JSON.stringify([...new Set(names)], null, 2));
  return names.length;
}

/** A folder of `root` that does not exist yet: `base`, else `base-2`, `base-3` … */
export async function freeDir(root, base) {
  let dir = path.join(root, base);
  for (let i = 2; await stat(dir).catch(() => null); i++) dir = path.join(root, `${base}-${i}`);
  return dir;
}

/** A new project linked to a course branch. `courseUrl` is the address of the course in uuCourseKit (with ?bid=). */
export async function createProject({ root = projectsRoot(), name, courseUrl, now = new Date() }) {
  const course = parseCourseUri(courseUrl);
  if (!course.bid) throw new Error("The address has no branch: open the course in uuCourseKit and copy the address with ?bid=…");
  const dir = await freeDir(root, slugOf(name || course.awid));
  await mkdir(dir, { recursive: true });
  const project = { name: name || course.awid, createdAt: now.toISOString(), course: { ...course, url: formatCourseUri(course) } };
  await writeProject(dir, project);
  await writeFile(path.join(dir, RULES_FILE), RULES_TEMPLATE, { flag: "wx" }).catch(() => {});
  return { dir, ...project };
}
