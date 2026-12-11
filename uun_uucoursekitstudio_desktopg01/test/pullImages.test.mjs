// The pull downloads the pictures of uuCourseKit the course uses into .studio/images; a failure does not stop it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createProject } from "../src/main/projects.mjs";
import { pull } from "../src/main/sync/pull.mjs";
import { readModel } from "../src/main/courseStore.mjs";
import { remoteImages } from "../src/main/backup.mjs";
import { remoteCourse, fakeClient, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);

test("pull downloads the pictures of the course once (also those served as application/octet-stream)", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckpi-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const fetched = [], steps = [];
  const client = { ...fakeClient(remoteCourse()), getEntityFile: async (kind, bid, oid, fileOid) => { fetched.push(fileOid); return { type: "application/octet-stream", data: PNG }; }, getBranchFile: async (bid, fileOid) => { fetched.push(fileOid); return { type: "image/png", data: PNG }; } };
  const r = await pull({ dir: p.dir, client, onProgress: (x) => steps.push(x) });
  const refs = remoteImages(await readModel(p.dir));
  assert.ok(refs.length >= 1);
  assert.deepEqual(r.images, { total: refs.length, downloaded: refs.length, failed: 0 });
  assert.deepEqual((await readdir(path.join(p.dir, ".studio", "images"))).sort(), refs.map((x) => `${x.fileOid}.png`).sort());
  assert.ok(steps.some((x) => x.step === "images" && x.done === refs.length && x.total === refs.length));
  // the next pull downloads nothing again
  fetched.length = 0;
  const again = await pull({ dir: p.dir, client });
  assert.deepEqual(fetched, []);
  assert.equal(again.images.downloaded, 0);
});

test("pull offline: the pictures are not downloaded, the pull goes on and tries only one", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckpi-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  let tries = 0;
  const fail = async () => { tries++; throw new Error("offline"); };
  const r = await pull({ dir: p.dir, client: { ...fakeClient(remoteCourse()), getEntityFile: fail, getBranchFile: fail } });
  assert.equal(r.ok, true);
  assert.equal(tries, 1);
  assert.equal(r.images.downloaded, 0);
  assert.equal(r.images.failed, r.images.total);
});
