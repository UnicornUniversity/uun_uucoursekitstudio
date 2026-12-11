// Linking a course that is not linked to uuCourseKit (restored from a backup without its link, backup.mjs restoreAsProject) with a
// branch, once the author has its address.
//  - the branch its content came from (project.origin): the link comes back, everything stays (the next download merges as usual);
//  - another branch: the branch is downloaded (its course settings, logo, title: the right name of the course) and the content of
//    the course is put into it as new items (backup.mjs importContent), so the next publish creates it there and deletes what the
//    branch has. The versions, the history and the check of the course belong to the branch it came from: they are left out (the
//    backup made first keeps them, <root>/.backups/…-before-link.ckbackup).
// A failure leaves the course as it was.
import { cp, mkdir, rename, rm } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { parseCourseUri, formatCourseUri } from "./courseUri.mjs";
import { readProject, writeProject, STUDIO_DIR } from "./courseStore.mjs";
import { exportBackup, importContent, autoBackupsDir, BACKUP_EXT } from "./backup.mjs";
import { slugOf } from "./projects.mjs";
import { pull } from "./sync/pull.mjs";

/** What in .studio belongs to the branch a course is linked to (keyed by its ids or describing its state): not kept for another one. */
export const BRANCH_STATE = ["remote.json", "snapshots", "journal", "incoming.json", "packs.json", "published.json", "publish-error.json", "share.json", "taken.json", "audit.json", "review.json", "review.json.bak", "notes.json", "logo.json", "logo.svg", "logo.png", "logo.jpg", "logo.webp", "logo.gif"];

export const isLinked = (project) => Boolean(project?.course?.bid);
const sameBranch = (a, b) => Boolean(a?.bid && b?.bid && a.bid === b.bid && a.awid === b.awid);

/**
 * Links the course `dir` (not linked) with the branch of `courseUrl`. `client` reads that branch (createCourseKitClient of its
 * baseUri); `name` renames the project (the name of the course in uuCourseKit, as the window offers it). → { dir, name, course, mode:
 * "same" | "content", safety, counts?, warnings }.
 */
export async function linkProject({ root, dir, courseUrl, name = "", client, appVersion = "", now = new Date(), env = process.env, onProgress = () => {} }) {
  const project = await readProject(dir);
  if (!project) throw new Error("This folder is not a course project.");
  if (isLinked(project)) throw new Error("The course is already linked to uuCourseKit.");
  const parsed = parseCourseUri(courseUrl);
  if (!parsed.bid) throw new Error("The address has no branch: open the course in uuCourseKit and copy the address with ?bid=…");
  const course = { ...parsed, url: formatCourseUri(parsed) };
  const named = { ...project, name: String(name || "").trim() || project.name };

  // the backup of the course as it is: the way back, and the content the other branch gets
  await mkdir(autoBackupsDir(root), { recursive: true });
  const safety = path.join(autoBackupsDir(root), `${slugOf(project.name || path.basename(dir))}-${now.toISOString().replace(/[:.]/g, "-")}-before-link.${BACKUP_EXT}`);
  await exportBackup(dir, safety, { appVersion, now, env });

  if (sameBranch(project.origin, course)) {
    const { origin: _o, ...rest } = named;
    await writeProject(dir, { ...rest, course, linkedAt: now.toISOString() });
    return { dir, name: rest.name, course, mode: "same", safety, warnings: [] };
  }

  // the branch is read before anything changes: no access, no sign-in or a wrong address stop here
  await client.loadBranch(course.bid);
  const keep = path.join(path.dirname(dir), `.link-${randomBytes(4).toString("hex")}`);
  await cp(dir, keep, { recursive: true });
  try {
    for (const f of BRANCH_STATE) await rm(path.join(dir, STUDIO_DIR, f), { recursive: true, force: true });
    const { origin: _o, ...rest } = named;
    await writeProject(dir, { ...rest, course, linkedAt: now.toISOString(), linkedFrom: project.origin ?? null });
    await pull({ dir, client, now: () => now, trackIncoming: false, onProgress });
    const r = await importContent({ root, dir, file: safety, appVersion, now, env, safety });
    await rm(keep, { recursive: true, force: true }).catch(() => {});
    return { dir, name: rest.name, course, mode: "content", safety, counts: r.counts, pictures: r.pictures, warnings: r.warnings };
  } catch (e) {
    // back as it was: the copy made before takes the folder again
    const failed = path.join(path.dirname(dir), `.link-failed-${randomBytes(4).toString("hex")}`);
    await rename(dir, failed).catch(() => {});
    await rename(keep, dir).catch(() => {});
    await rm(failed, { recursive: true, force: true }).catch(() => {});
    throw e;
  }
}
