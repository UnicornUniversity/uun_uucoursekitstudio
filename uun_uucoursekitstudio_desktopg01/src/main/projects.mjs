// Course projects: one folder per course in ~/Documents/uuCourseKit Studio (STUDIO_PROJECTS_DIR overrides it).
import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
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

export const RULES_TEMPLATE = `# Pravidla kurzu

Pravidla, která agent dodržuje při návrhu struktury a obsahu tohoto kurzu.

## Cílová skupina
- Věk / úroveň:
- Předchozí znalosti:

## Jazyk a styl
- Jazyk obsahu:
- Tón (oslovení, formálnost):

## Obsah
- Délka lekce (počet kartiček a otázek):
- Preferované typy otázek:
- Co nepoužívat:

## Grafika
- Styl ilustrací:
`;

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
    out.push({ dir, name: p.name, course: p.course, createdAt: p.createdAt, pulledAt: r?.pulledAt ?? null, courseName: r?.courseName ?? null, logo: await readLogo(dir).catch(() => null) });
  }
  return out.sort((a, b) => String(b.pulledAt ?? b.createdAt).localeCompare(String(a.pulledAt ?? a.createdAt)));
}

/** A new project linked to a course branch. `courseUrl` is the address of the course in uuCourseKit (with ?bid=). */
export async function createProject({ root = projectsRoot(), name, courseUrl, now = new Date() }) {
  const course = parseCourseUri(courseUrl);
  if (!course.bid) throw new Error("The address has no branch: open the course in uuCourseKit and copy the address with ?bid=…");
  const base = slugOf(name || course.awid);
  let dir = path.join(root, base);
  for (let i = 2; await stat(dir).catch(() => null); i++) dir = path.join(root, `${base}-${i}`);
  await mkdir(dir, { recursive: true });
  const project = { name: name || base, createdAt: now.toISOString(), course: { ...course, url: formatCourseUri(course) } };
  await writeProject(dir, project);
  await writeFile(path.join(dir, RULES_FILE), RULES_TEMPLATE, { flag: "wx" }).catch(() => {});
  return { dir, ...project };
}
