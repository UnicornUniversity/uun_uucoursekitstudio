import { test } from "node:test";
import assert from "node:assert/strict";

test("removeProject moves a linked course folder to the trash and drops it from the order; other folders are refused", async () => {
  const { removeProject, createProject, setProjectOrder, listProjects } = await import("../src/main/projects.mjs");
  const { mkdtemp, mkdir, rm } = await import("node:fs/promises");
  const os = await import("node:os"), path = await import("node:path");
  const root = await mkdtemp(path.join(os.tmpdir(), "ck-rm-"));
  try {
    const a = await createProject({ root, name: "A", courseUrl: "https://uuapp.plus4u.net/uu-coursekit-maing02/09b38230c8dd380271bf8d958e1d8daa/branch?id=69df9feb12bffa3fed7b6d78" });
    const b = await createProject({ root, name: "B", courseUrl: "https://uuapp.plus4u.net/uu-coursekit-maing02/09b38230c8dd380271bf8d958e1d8daa/branch?id=69df9feb12bffa3fed7b6d79" });
    await setProjectOrder(root, [a.dir, b.dir]);
    const trashed = [];
    const trash = async (p) => { trashed.push(p); await rm(p, { recursive: true }); };
    await removeProject(root, a.dir, { trash });
    assert.deepEqual(trashed, [a.dir]);
    assert.deepEqual((await listProjects(root)).map((p) => p.name), ["B"]);
    await mkdir(path.join(root, "plain"));
    await assert.rejects(removeProject(root, path.join(root, "plain"), { trash }), /not a linked course/);
    await assert.rejects(removeProject(root, root, { trash }), /Only a course folder/);
    await assert.rejects(removeProject(root, path.join(b.dir, ".studio"), { trash }), /Only a course folder/);
    assert.equal(trashed.length, 1);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("listProjects: a course whose branch has no name and kept the branch name (Master) as its name shows the title of its logo", async () => {
  const { createProject, listProjects } = await import("../src/main/projects.mjs");
  const { writeRemote, writeJson, STUDIO_DIR } = await import("../src/main/courseStore.mjs");
  const { mkdtemp, rm } = await import("node:fs/promises");
  const os = await import("node:os"), path = await import("node:path");
  const root = await mkdtemp(path.join(os.tmpdir(), "ck-name-"));
  try {
    const a = await createProject({ root, name: "Pověsti", courseUrl: "https://uuapp.plus4u.net/uu-coursekit-maing02/09b38230c8dd380271bf8d958e1d8daa/branch?id=69df9feb12bffa3fed7b6d78" });
    const b = await createProject({ root, name: "Makro", courseUrl: "https://uuapp.plus4u.net/uu-coursekit-maing02/09b38230c8dd380271bf8d958e1d8daa/branch?id=69df9feb12bffa3fed7b6d79" });
    const branch = { code: "master", name: "Master" };
    await writeRemote(a.dir, { pulledAt: "2026-12-11T10:00:00Z", courseName: "Master", branch });
    await writeJson(path.join(a.dir, STUDIO_DIR, "logo.json"), { title: { cs: "Staré pověsti české" } });
    await writeRemote(b.dir, { pulledAt: "2026-12-11T10:00:00Z", courseName: { cs: "Makroekonomie" }, branch });
    const byName = Object.fromEntries((await listProjects(root)).map((p) => [p.name, p.courseName]));
    assert.deepEqual(byName["Pověsti"], { cs: "Staré pověsti české" });
    assert.deepEqual(byName["Makro"], { cs: "Makroekonomie" });
  } finally { await rm(root, { recursive: true, force: true }); }
});
