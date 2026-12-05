import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createProject } from "../src/main/projects.mjs";
import { pull, localChanges } from "../src/main/sync/pull.mjs";
import { remoteStatus, pullKeepingLocal, mergeModels } from "../src/main/sync/sync.mjs";
import { readModel, writeModel, readRemote } from "../src/main/courseStore.mjs";
import { listSnapshots } from "../src/main/snapshots.mjs";
import { changesFor, markIncomingSeen } from "../src/main/changes.mjs";
import * as E from "../src/main/courseModel/edit.mjs";
import { remoteCourse, fakeClient, OID, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";

async function downloaded() {
  const root = await mkdtemp(path.join(os.tmpdir(), "cksync-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const remote = remoteCourse();
  await pull({ dir: p.dir, client: fakeClient(remote) });
  return { dir: p.dir, remote };
}
const contentOf = (remote, lessonOid, i) => remote.lessonContents[lessonOid].lessonContentList[i];

test("remoteStatus: nothing new right after a download; a change in uuCourseKit is incoming, one on both sides a conflict; writes nothing", async () => {
  const { dir, remote } = await downloaded();
  const none = await remoteStatus({ dir, client: fakeClient(remote) });
  assert.equal(none.total, 0);
  contentOf(remote, OID.lesson1, 0).name = { cs: "Zlomek jinak" };            // card1 changed in uuCourseKit
  contentOf(remote, OID.lesson1, 1).task = { cs: "<uu5string/>Jejich" };      // q1 changed there…
  const m = await readModel(dir); m.question[OID.q1].task = { cs: "<uu5string/>Moje" }; await writeModel(dir, m); // …and here
  const before = await readRemote(dir);
  const s = await remoteStatus({ dir, client: fakeClient(remote) });
  assert.equal(s.incoming, 1); assert.equal(s.conflicts, 1); assert.equal(s.total, 2);
  assert.deepEqual(s.changes.map((c) => [c.key, c.status]).sort(), [[`knowledgeCard/${OID.card1}`, "incoming"], [`question/${OID.q1}`, "conflict"]]);
  assert.deepEqual(await readRemote(dir), before, "the check writes nothing");
  assert.equal((await readModel(dir)).question[OID.q1].task.cs, "<uu5string/>Moje");
});

test("pullKeepingLocal: takes what changed in uuCourseKit, keeps new, changed and deleted items here; they stay local changes", async () => {
  const { dir, remote } = await downloaded();
  contentOf(remote, OID.lesson1, 0).name = { cs: "Zlomek jinak" };            // incoming
  const m = await readModel(dir);
  m.question[OID.q3].task = { cs: "<uu5string/>Moje" };                       // changed here
  const added = E.addQuestion(m, OID.lesson2, "T08");                         // new here (lesson2 itemList changed here)
  await writeModel(dir, m);
  const r = await pullKeepingLocal({ dir, client: fakeClient(remote) });
  assert.equal(r.ok, true); assert.equal(r.merged, true);
  const after = await readModel(dir);
  assert.equal(after.knowledgeCard[OID.card1].name.cs, "Zlomek jinak", "the change from uuCourseKit came");
  assert.equal(after.question[OID.q3].task.cs, "<uu5string/>Moje", "the local change stayed");
  assert.ok(after.question[added], "the new local question stayed");
  const left = localChanges(after, await readRemote(dir));
  assert.ok(left.includes(`question/${OID.q3}`) && left.includes(`question/${added}`) && !left.includes(`knowledgeCard/${OID.card1}`), "only the local edits are still to publish");
  assert.equal(r.keptLocal, left.length);
  assert.ok((await listSnapshots(dir)).some((x) => x.kind === "before-pull"), "the state before is kept as always");
});

test("pullKeepingLocal: an undecided conflict stops it before anything is written; mine / theirs decide it", async () => {
  const { dir, remote } = await downloaded();
  contentOf(remote, OID.lesson1, 1).task = { cs: "<uu5string/>Jejich" };
  const m = await readModel(dir); m.question[OID.q1].task = { cs: "<uu5string/>Moje" }; await writeModel(dir, m);
  const snapsBefore = (await listSnapshots(dir)).length, remoteBefore = await readRemote(dir);
  const blocked = await pullKeepingLocal({ dir, client: fakeClient(remote) });
  assert.equal(blocked.ok, false);
  assert.deepEqual(blocked.blocked, [`question/${OID.q1}`]);
  assert.equal((await listSnapshots(dir)).length, snapsBefore, "no snapshot");
  assert.deepEqual(await readRemote(dir), remoteBefore, "nothing written");
  const mine = await pullKeepingLocal({ dir, client: fakeClient(remote), resolutions: { [`question/${OID.q1}`]: "mine" } });
  assert.equal(mine.ok, true);
  assert.equal((await readModel(dir)).question[OID.q1].task.cs, "<uu5string/>Moje");
  assert.ok(localChanges(await readModel(dir), await readRemote(dir)).includes(`question/${OID.q1}`), "kept as mine: still to publish");
  // the same conflict decided the other way: uuCourseKit's text, nothing left to publish
  const other = await downloaded();
  contentOf(other.remote, OID.lesson1, 1).task = { cs: "<uu5string/>Jejich" };
  const m2 = await readModel(other.dir); m2.question[OID.q1].task = { cs: "<uu5string/>Moje" }; await writeModel(other.dir, m2);
  const theirs = await pullKeepingLocal({ dir: other.dir, client: fakeClient(other.remote), resolutions: { [`question/${OID.q1}`]: "theirs" } });
  assert.equal(theirs.ok, true);
  assert.equal((await readModel(other.dir)).question[OID.q1].task.cs, "<uu5string/>Jejich");
  assert.equal(theirs.keptLocal, 0);
});

test("mergeModels: a local deletion stays deleted, an item deleted in uuCourseKit and unchanged here goes unless kept as mine", () => {
  const remote = { course: { oid: "c" }, question: { a: { oid: "a", v: 1 }, b: { oid: "b", v: 1 } } };
  const local = { course: { oid: "c" }, question: { b: { oid: "b", v: 1 }, x: { oid: "x", v: 1 } } };
  const changes = [{ key: "question/a", status: "delete" }, { key: "question/x", status: "remoteDeleted" }];
  assert.deepEqual(Object.keys(mergeModels({ changes, local, remote }).model.question).sort(), ["b"]);
  assert.deepEqual(Object.keys(mergeModels({ changes, local, remote, resolutions: { "question/x": "mine" } }).model.question).sort(), ["b", "x"]);
});

test("remoteStatus: a block loaded with its test response (rts new on every load) is not a change from uuCourseKit", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "cksync-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const remote = remoteCourse();
  remote.structure.blockList[0].test = { data: { oid: OID.test1, name: { cs: "CP" } }, rts: "2026-12-05T08:23:34.246Z", rBid: "x" };
  await pull({ dir: p.dir, client: fakeClient(remote) });
  assert.equal("test" in (await readModel(p.dir)).block[OID.block], false, "the block keeps testOid, not the response");
  remote.structure.blockList[0].test.rts = "2026-12-05T08:29:14.401Z";
  assert.equal((await remoteStatus({ dir: p.dir, client: fakeClient(remote) })).total, 0);
});

test("what a download brought can be marked as gone through; the next download that brings changes offers them again", async () => {
  const { dir, remote } = await downloaded();
  contentOf(remote, OID.lesson1, 0).name = { cs: "Zlomek jinak" };
  await pull({ dir, client: fakeClient(remote) });
  const inc = await changesFor(dir, "incoming");
  assert.equal(inc.changes.length, 1); assert.equal(inc.seenAt, null);
  await markIncomingSeen(dir, new Date("2026-12-05T10:00:00Z"));
  const seen = await changesFor(dir, "incoming");
  assert.equal(seen.seenAt, "2026-12-05T10:00:00.000Z"); assert.equal(seen.changes.length, 1, "the list stays");
  contentOf(remote, OID.lesson1, 0).name = { cs: "Zlomek potřetí" };
  await pull({ dir, client: fakeClient(remote) });
  assert.equal((await changesFor(dir, "incoming")).seenAt, null);
});

test("a change only in fields that are not content (a block's kept test response) is not listed as a change", async () => {
  const { diffModels } = await import("../src/main/snapshots.mjs");
  const a = { course: { oid: "c" }, block: { b: { oid: "b", name: { cs: "Blok" }, test: { rts: "1" } } } };
  const b = { course: { oid: "c" }, block: { b: { oid: "b", name: { cs: "Blok" } } } };
  assert.deepEqual(diffModels(a, b), []);
  b.block.b.name = { cs: "Jiný" };
  assert.deepEqual(diffModels(a, b).map((c) => c.fields), [["name.cs"]]);
});
