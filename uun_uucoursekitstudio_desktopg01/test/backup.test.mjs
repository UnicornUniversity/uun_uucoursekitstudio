// The offline backup of a whole course: export (with the pictures of uuCourseKit downloaded first), restore as a new course with its
// chats, import into the same course as a version; damaged and unsafe backups are refused.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, mkdir, readdir, stat, realpath, rm, rename } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { createApi } from "../src/main/api.mjs";
import { createProject } from "../src/main/projects.mjs";
import { readModel, readProject } from "../src/main/courseStore.mjs";
import { listSnapshots, readSnapshotModel } from "../src/main/snapshots.mjs";
import { remoteImages, restoreAsProject, readBackup, safeRel, claudeProjectKey, BACKUP_KIND } from "../src/main/backup.mjs";
import { remoteCourse, fakeClient, OID, URL_WITH_BID, BASE, BID } from "./fixtures/remoteCourse.mjs";

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da6364f8ffbf1e000502027f3d3b3b0f0000000049454e44ae426082", "hex");

async function setup() {
  const tmp = await realpath(await mkdtemp(path.join(os.tmpdir(), "ckbak-"))); // the app works with real paths (inRoot)
  const root = path.join(tmp, "projects"), claude = path.join(tmp, "claude");
  process.env.CLAUDE_CONFIG_DIR = claude;
  const p = await createProject({ root, name: "Kurz zálohy", courseUrl: URL_WITH_BID });
  const fetched = [];
  const client = () => ({ ...fakeClient(remoteCourse()), getEntityFile: async (kind, bid, oid, fileOid) => { fetched.push(fileOid); return { type: "image/png", data: PNG }; }, getBranchFile: async (bid, fileOid) => { fetched.push(fileOid); return { type: "image/png", data: PNG }; } });
  let dest = null;
  const api = createApi({ root, auth: { status: async () => ({ signedIn: true, name: "Autor", uuIdentity: "1-1" }) }, clientFor: client, saveFile: async () => dest, appInfo: () => ({ version: "9.9.9" }) });
  await api["course:pull"](p.dir);
  // the pull downloads the pictures; a course pulled before that (or offline) has none of them: the export has to download them
  const pulled = fetched.length;
  await rm(path.join(p.dir, ".studio", "images"), { recursive: true, force: true });
  fetched.length = 0;
  return { tmp, pulled, root, claude, dir: p.dir, api, fetched, setDest: (d) => { dest = d; } };
}

test("the pictures of uuCourseKit the course uses: topic tiles, answers per language, pictures in texts, the background", () => {
  const hex = (n) => n.toString(16).padStart(24, "0");
  const model = {
    course: { fullBackgroundImageMap: { l: hex(90) } },
    block: {}, lesson: {}, test: {},
    topic: { [hex(1)]: { oid: hex(1), imageOid: hex(91) }, "local:abc": { oid: "local:abc", imageOid: hex(99) } },
    question: { [hex(2)]: { oid: hex(2), answerList: [{ imageOid: { cs: hex(92), en: hex(93) } }] } },
    knowledgeCard: { [hex(3)]: { oid: hex(3), content: { cs: `<uu5string/><img src="https://x/y/knowledgeCard/ebc/file/getDataByBidAndOid?bid=b&amp;oid=${hex(3)}&amp;uuEbcData.fileOid=${hex(94)}"/>` } } },
  };
  const refs = remoteImages(model);
  assert.deepEqual(refs.map((r) => r.fileOid).sort(), [hex(90), hex(91), hex(92), hex(93), hex(94)]);
  assert.deepEqual(refs.find((r) => r.fileOid === hex(90)), { fileOid: hex(90), scope: "branch" });
  assert.deepEqual(refs.find((r) => r.fileOid === hex(94)), { fileOid: hex(94), scope: "entity", kind: "knowledgeCard", oid: hex(3) });
});

test("export downloads the missing pictures, packs the whole course with its chats; restore makes a new course where the chat goes on", async () => {
  const s = await setup();
  assert.ok(s.pulled >= 1, "the pull downloaded the pictures of the course");
  // a local change, a new picture, a version, a chat with its conversation kept by Claude Code
  const q = (await s.api["course:entity"](s.dir, `question/${OID.q1}`)).data;
  await s.api["course:mutate"](s.dir, "updateEntity", `question/${OID.q1}`, { ...q, name: { cs: "Upraveno offline" } });
  await mkdir(path.join(s.dir, "assets"), { recursive: true });
  await writeFile(path.join(s.dir, "assets", "abc123-nova.png"), PNG);
  await s.api["snapshots:create"](s.dir, "Ruční");
  await writeFile(path.join(s.dir, ".studio", "state.json"), JSON.stringify({ chats: [{ id: "c1", sessionId: "sess-1", entries: [{ role: "user", text: "Ahoj" }] }], currentChatId: "c1" }));
  const cdir = path.join(s.claude, "projects", claudeProjectKey(s.dir));
  await mkdir(path.join(cdir, "sess-1", "subagents"), { recursive: true });
  await writeFile(path.join(cdir, "sess-1.jsonl"), '{"type":"user"}\n');
  await writeFile(path.join(cdir, "sess-1", "subagents", "a.jsonl"), "{}\n");

  const dest = path.join(s.tmp, "zaloha.ckbackup");
  s.setDest(dest);
  const r = await s.api["backup:export"](s.dir);
  assert.equal(r.path, dest);
  assert.ok(r.downloaded >= 1 && s.fetched.length === r.downloaded, "the topic tiles were downloaded before packing");
  assert.deepEqual(r.missingImages, []);
  assert.equal(r.chats, 1);
  assert.equal(r.agentSessions, 2);
  assert.ok(r.snapshots >= 2, "the pull version and the manual one");

  const info = await s.api["backup:inspect"](dest);
  assert.equal(info.name, "Kurz zálohy");
  assert.deepEqual(info.matches.map((m) => m.dir), [s.dir]);

  // the course of the branch is still in the app: a second one linked with it is refused, nothing is restored
  await assert.rejects(s.api["backup:restore"](dest, { mode: "new", name: "Obnovený kurz" }), /už je propojený kurz „Kurz zálohy“|already linked/);
  assert.equal((await s.api["projects:list"]()).length, 1);
  // the course is gone (a lost disk, another computer): the backup brings it back linked with its branch
  const orig = path.join(s.tmp, "puvodni");
  await rename(s.dir, orig);
  const restored = await s.api["backup:restore"](dest, { mode: "new", name: "Obnovený kurz" });
  assert.equal(restored.name, "Obnovený kurz");
  assert.deepEqual(await readModel(restored.dir), await readModel(orig), "the same content");
  assert.deepEqual(await readFile(path.join(restored.dir, "assets", "abc123-nova.png")), PNG);
  assert.equal((await readdir(path.join(restored.dir, ".studio", "images"))).length, (await readdir(path.join(orig, ".studio", "images"))).length);
  assert.equal((await listSnapshots(restored.dir)).length, (await listSnapshots(orig)).length);
  // still an unpublished change: the state of the last download came along
  const ch = await s.api["changes:list"](restored.dir, "unpublished");
  assert.ok(ch.changes.some((c) => c.key === `question/${OID.q1}`));
  // the chat and the agent's conversation, under the new folder
  assert.equal(JSON.parse(await readFile(path.join(restored.dir, ".studio", "state.json"), "utf8")).chats[0].sessionId, "sess-1");
  const ndir = path.join(s.claude, "projects", claudeProjectKey(restored.dir));
  assert.ok(await stat(path.join(ndir, "sess-1.jsonl")));
  assert.ok(await stat(path.join(ndir, "sess-1", "subagents", "a.jsonl")));
  assert.equal(restored.chatsRestored, 2);
  const proj = await readProject(restored.dir);
  assert.equal(proj.restoredFrom.file, "zaloha.ckbackup");
});

test("export offline: the pictures that cannot be downloaded are recorded, the backup is made anyway", async () => {
  const s = await setup();
  const dest = path.join(s.tmp, "offline.ckbackup");
  s.setDest(dest);
  const api = createApi({ root: s.root, auth: {}, clientFor: () => ({ getEntityFile: async () => { throw new Error("offline"); }, getBranchFile: async () => { throw new Error("offline"); } }), saveFile: async () => dest });
  const r = await api["backup:export"](s.dir);
  assert.ok(r.missingImages.length >= 1);
  assert.equal(r.missingImages[0].error, "offline");
  assert.equal(r.downloaded, 0);
  assert.ok((await stat(dest)).size > 0);
});

test("a backup imported into the same course is a version; the working state does not change", async () => {
  const s = await setup();
  const dest = path.join(s.tmp, "v.ckbackup");
  s.setDest(dest);
  await s.api["backup:export"](s.dir);
  const q = (await s.api["course:entity"](s.dir, `question/${OID.q1}`)).data;
  await s.api["course:mutate"](s.dir, "updateEntity", `question/${OID.q1}`, { ...q, name: { cs: "Po záloze" } });
  const before = await readModel(s.dir);
  const r = await s.api["backup:restore"](dest, { mode: "version", dir: s.dir });
  assert.equal(r.snapshot.kind, "backup");
  assert.deepEqual(await readModel(s.dir), before);
  const snap = await readSnapshotModel(s.dir, r.snapshot.id);
  assert.equal(snap.question[OID.q1].name.cs, "Otázka");
  const diff = await s.api["snapshots:diff"](s.dir, r.snapshot.id);
  assert.ok(JSON.stringify(diff).includes(OID.q1));
  // restoring the question from the version brings back the content of the backup
  await s.api["snapshots:restore"](s.dir, r.snapshot.id, [`question/${OID.q1}`]);
  assert.equal((await readModel(s.dir)).question[OID.q1].name.cs, "Otázka");
});

test("a backup of another branch is imported as a version with new local ids: the whole version replaces the content, a chosen item is added", async () => {
  const s = await setup();
  const dest = path.join(s.tmp, "o.ckbackup");
  s.setDest(dest);
  await s.api["backup:export"](s.dir);
  const zip = await JSZip.loadAsync(await readFile(dest));
  const m = JSON.parse(await zip.file("manifest.json").async("string"));
  m.course.bid = "0".repeat(24);
  zip.file("manifest.json", JSON.stringify(m));
  await writeFile(dest, await zip.generateAsync({ type: "nodebuffer" }));
  const before = await readModel(s.dir);
  const r = await s.api["backup:restore"](dest, { mode: "version", dir: s.dir });
  assert.equal(r.snapshot.kind, "backup");
  assert.equal(r.snapshot.foreign, true);
  assert.deepEqual(await readModel(s.dir), before, "the working state does not change");
  const snap = await readSnapshotModel(s.dir, r.snapshot.id);
  assert.ok(Object.keys(snap.question).length > 0 && Object.keys(snap.question).every((oid) => oid.startsWith("local:")), "new items of this course");
  assert.equal(snap.course.oid, before.course.oid, "the settings tied to the branch are those of the course");
  // a chosen question is added as a new one, the one the course has stays
  const q = Object.keys(snap.question)[0];
  await s.api["snapshots:restore"](s.dir, r.snapshot.id, [`question/${q}`]);
  const after = await readModel(s.dir);
  assert.ok(after.question[q] && after.question[OID.q1], "added next to the existing question");
  // the whole version: the content of the course becomes that of the backup
  const diff = await s.api["snapshots:diff"](s.dir, r.snapshot.id);
  const keys = (diff.changes ?? diff).map((d) => d.key);
  await s.api["snapshots:restore"](s.dir, r.snapshot.id, keys);
  const whole = await readModel(s.dir);
  assert.deepEqual(Object.keys(whole.question).sort(), Object.keys(snap.question).sort());
});

test("the content of a backup of the same branch replaces the content of the course with its oids kept: publish sends only the differences", async () => {
  const s = await setup();
  const dest = path.join(s.tmp, "same.ckbackup");
  s.setDest(dest);
  await s.api["backup:export"](s.dir);
  const q = (await s.api["course:entity"](s.dir, `question/${OID.q1}`)).data;
  await s.api["course:mutate"](s.dir, "updateEntity", `question/${OID.q1}`, { ...q, name: { cs: "Po záloze" } });
  const r = await s.api["backup:restore"](dest, { mode: "content", dir: s.dir });
  assert.equal(r.same, true);
  const model = await readModel(s.dir);
  assert.equal(model.question[OID.q1].name.cs, "Otázka", "the content of the backup, the same oid");
  assert.ok(!Object.keys(model.question).some((oid) => oid.startsWith("local:")));
  const pre = await s.api["publish:preview"](s.dir, {});
  assert.equal(pre.changes.filter((c) => c.status === "create" || c.status === "delete").length, 0, "nothing created or deleted");
  assert.ok((await listSnapshots(s.dir)).some((x) => x.kind === "before-restore"));
});

test("a second course linked with a branch the app has a course of is refused: Add a course, a new course from a backup with another address", async () => {
  const s = await setup();
  await assert.rejects(s.api["projects:create"]({ name: "Kopie", courseUrl: URL_WITH_BID }), /už je propojený kurz „Kurz zálohy“|already linked/);
  // the branch page (branch?id=) is the same branch as ?bid=
  await assert.rejects(s.api["projects:create"]({ name: "Kopie", courseUrl: `${BASE}/branch?id=${BID}` }), /už je propojený|already linked/);
  assert.deepEqual((await s.api["projects:peek"](`${BASE}/branch?id=${BID}`)).linkedIn, { dir: s.dir, name: "Kurz zálohy" });
  const peek = await s.api["projects:peek"](URL_WITH_BID);
  assert.deepEqual(peek.linkedIn, { dir: s.dir, name: "Kurz zálohy" });
  assert.equal((await s.api["projects:peek"](URL_WITH_BID, { except: s.dir })).linkedIn, null, "the course itself does not count");
  const dest = path.join(s.tmp, "dup.ckbackup");
  s.setDest(dest);
  await s.api["backup:export"](s.dir);
  await assert.rejects(s.api["backup:restore"](dest, { mode: "new", name: "Kopie", link: "other", courseUrl: URL_WITH_BID }), /už je propojený|already linked/);
  assert.equal((await s.api["projects:list"]()).length, 1, "nothing is restored");
});

test("damaged, foreign and unsafe backups are refused and leave nothing behind", async () => {
  const s = await setup();
  const dest = path.join(s.tmp, "d.ckbackup");
  s.setDest(dest);
  await s.api["backup:export"](s.dir);
  // a changed file: its checksum does not match
  const zip = await JSZip.loadAsync(await readFile(dest));
  zip.file("course/course.json", "{}");
  const bad = path.join(s.tmp, "bad.ckbackup");
  await writeFile(bad, await zip.generateAsync({ type: "nodebuffer" }));
  const before = (await readdir(s.root)).sort();
  await assert.rejects(restoreAsProject({ root: s.root, file: bad, env: { CLAUDE_CONFIG_DIR: s.claude } }), /damaged/);
  assert.deepEqual((await readdir(s.root)).sort(), before, "no half-restored folder");
  // a path out of the folder
  const evil = new JSZip();
  evil.file("manifest.json", JSON.stringify({ kind: BACKUP_KIND, version: 1, course: { bid: "x" }, files: { "course/../../evil.txt": { size: 1, sha256: "x" } } }));
  const ef = path.join(s.tmp, "evil.ckbackup");
  await writeFile(ef, await evil.generateAsync({ type: "nodebuffer" }));
  await assert.rejects(readBackup(ef), /Unsafe path/);
  // not a backup at all
  const nf = path.join(s.tmp, "x.ckbackup");
  await writeFile(nf, "hello");
  await assert.rejects(readBackup(nf), /not a backup/);
  // a newer format
  const nz = new JSZip();
  nz.file("manifest.json", JSON.stringify({ kind: BACKUP_KIND, version: 99, course: { bid: "x" }, files: {} }));
  const nn = path.join(s.tmp, "n.ckbackup");
  await writeFile(nn, await nz.generateAsync({ type: "nodebuffer" }));
  await assert.rejects(readBackup(nn), /newer version/);
  for (const p of ["a/../b", "/abs", "a\\b", "C:/x", "a//b", "./a"]) assert.throws(() => safeRel(p), /Unsafe/);
  assert.equal(safeRel("course/sources/files/1-Učebnice č. 1.pdf"), "course/sources/files/1-Učebnice č. 1.pdf");
});

test("replace: the whole course becomes the backup (rules, chats, versions too), the previous state is a backup itself and brings it back", async () => {
  const s = await setup();
  await writeFile(path.join(s.dir, "rules.md"), "# Pravidla\n- R-001 Ze zálohy\n");
  await writeFile(path.join(s.dir, ".studio", "state.json"), JSON.stringify({ chats: [{ id: "c1", sessionId: "sess-1", entries: [{ role: "user", text: "Ze zálohy" }] }], currentChatId: "c1" }));
  const cdir = path.join(s.claude, "projects", claudeProjectKey(s.dir));
  await mkdir(cdir, { recursive: true });
  await writeFile(path.join(cdir, "sess-1.jsonl"), "old\n");
  const dest = path.join(s.tmp, "r.ckbackup");
  s.setDest(dest);
  await s.api["backup:export"](s.dir);
  const fromBackup = await readModel(s.dir);
  // later work: content, rules, chat, the agent's conversation, a new file
  const q = (await s.api["course:entity"](s.dir, `question/${OID.q1}`)).data;
  await s.api["course:mutate"](s.dir, "updateEntity", `question/${OID.q1}`, { ...q, name: { cs: "Pozdější práce" } });
  await writeFile(path.join(s.dir, "rules.md"), "# Pravidla\n- R-001 Pozdější\n");
  await writeFile(path.join(s.dir, ".studio", "state.json"), JSON.stringify({ chats: [{ id: "c1", sessionId: "sess-1", entries: [{ role: "user", text: "Pozdější" }] }], currentChatId: "c1" }));
  await writeFile(path.join(cdir, "sess-1.jsonl"), "newer\n");
  await writeFile(path.join(s.dir, "assets-later.txt"), "x");
  const later = await readModel(s.dir);
  const name = (await readProject(s.dir)).name;

  const r = await s.api["backup:restore"](dest, { mode: "replace", dir: s.dir });
  assert.equal(r.dir, s.dir);
  assert.equal(r.name, name, "the course keeps its folder and name");
  assert.deepEqual(await readModel(s.dir), fromBackup);
  assert.match(await readFile(path.join(s.dir, "rules.md"), "utf8"), /Ze zálohy/);
  assert.match(await readFile(path.join(s.dir, ".studio", "state.json"), "utf8"), /Ze zálohy/);
  assert.equal(await readFile(path.join(cdir, "sess-1.jsonl"), "utf8"), "old\n", "the conversation matches the chat again");
  await assert.rejects(stat(path.join(s.dir, "assets-later.txt")), "files not in the backup are gone");
  assert.deepEqual((await readdir(s.root)).filter((n) => n.startsWith(".restore-") || n.startsWith(".replaced-")), [], "no leftovers");
  assert.ok(r.safety.startsWith(path.join(s.root, ".backups")));
  assert.deepEqual((await s.api["projects:list"]()).map((p) => p.dir), [s.dir], "the safety backup is not a course");

  // undo: the safety backup replaces it back
  await s.api["backup:restore"](r.safety, { mode: "replace", dir: s.dir });
  assert.deepEqual(await readModel(s.dir), later);
  assert.match(await readFile(path.join(s.dir, "rules.md"), "utf8"), /Pozdější/);
  assert.equal(await readFile(path.join(cdir, "sess-1.jsonl"), "utf8"), "newer\n");
});

test("replace refuses a backup of another branch and keeps the course", async () => {
  const s = await setup();
  const dest = path.join(s.tmp, "o2.ckbackup");
  s.setDest(dest);
  await s.api["backup:export"](s.dir);
  const zip = await JSZip.loadAsync(await readFile(dest));
  const m = JSON.parse(await zip.file("manifest.json").async("string"));
  m.course.bid = "0".repeat(24);
  zip.file("manifest.json", JSON.stringify(m));
  await writeFile(dest, await zip.generateAsync({ type: "nodebuffer" }));
  const before = await readModel(s.dir);
  await assert.rejects(s.api["backup:restore"](dest, { mode: "replace", dir: s.dir }), /another course/);
  assert.deepEqual(await readModel(s.dir), before);
});

test("the content of a backup of another course goes into a linked course: new local ids, the link and name stay, pictures become the course's own, publish creates it", async () => {
  const s = await setup();
  const dest = path.join(s.tmp, "jiny-kurz.ckbackup");
  s.setDest(dest);
  await s.api["backup:export"](s.dir);

  // the course the content goes into: another course in uuCourseKit, empty, with a name of its own
  const AWID2 = "0123456789abcdef0123456789abcdef", BID2 = "69df9feb12bffa3fed7b6d78", BASE2 = `https://uuapp.plus4u.net/uu-coursekit-maing02/${AWID2}`;
  const empty = remoteCourse();
  empty.structure.blockList = []; empty.lessonContents = {}; empty.tests = [];
  empty.branch.data.branchConfig.data = { ...empty.branch.data.branchConfig.data, oid: "69df9feb12bffa3fed7b6d79", name: { cs: "Nový kurz" }, finalTestOid: null, blockOidList: [], trialTestOidList: [] };
  const full = remoteCourse();
  const api = createApi({ root: s.root, auth: { status: async () => ({ signedIn: true }) }, clientFor: (base) => (base === BASE2 ? fakeClient(empty) : fakeClient(full)), saveFile: async () => null, appInfo: () => ({ version: "9.9.9" }) });
  const target = await createProject({ root: s.root, name: "Nový kurz", courseUrl: `${BASE2}/branch?id=${BID2}` });
  await api["course:pull"](target.dir);

  const info = await api["backup:inspect"](dest);
  assert.deepEqual(info.matches.map((m) => m.dir), [s.dir], "only the source course is of the same branch");
  assert.ok(info.projects.some((p) => p.dir === target.dir), "every linked course is offered for the content");

  const r = await api["backup:restore"](dest, { mode: "content", dir: target.dir });
  assert.equal(r.mode, "content");
  assert.ok(r.safety.endsWith("-before-import.ckbackup"));
  const model = await readModel(target.dir);
  assert.equal(Object.keys(model.lesson).length, 3);
  assert.ok(Object.keys(model.question).every((oid) => oid.startsWith("local:")), "new entities of this course");
  assert.equal(model.course.oid, "69df9feb12bffa3fed7b6d79", "the settings of the target course");
  assert.deepEqual(model.course.name, { cs: "Nový kurz" }, "the name of the target course stays");
  assert.equal((await readProject(target.dir)).course.bid, BID2, "the link stays");
  // references follow the new ids
  const [block] = Object.values(model.block), topics = Object.values(model.topic);
  assert.deepEqual(model.course.blockOidList, [block.oid]);
  assert.ok(topics.every((t) => t.blockOid === block.oid && block.topicOidList.includes(t.oid)));
  assert.ok(Object.values(model.lesson).every((l) => l.itemList.every((it) => it.oid.startsWith("local:") && (model.question[it.oid] || model.knowledgeCard[it.oid]))));
  assert.ok(model.test[model.course.finalTestOid], "the final test is the new one");
  // the topic tiles of the other branch are pictures of this course now
  assert.ok(topics.every((t) => /^assets\//.test(t.image) && !t.imageOid));
  // publish: everything is created, nothing deleted
  const pre = await api["publish:preview"](target.dir, {});
  const st = (x) => pre.changes.filter((c) => c.status === x).length;
  assert.equal(st("delete"), 0);
  assert.equal(st("create"), Object.values(model).filter((v) => v && typeof v === "object" && !v.oid).reduce((n, m) => n + Object.keys(m).length, 0));
  // the version before the restore
  assert.ok((await listSnapshots(target.dir)).some((x) => x.kind === "before-restore"));
});

test("a backup restored without its link: a course not linked, working offline; pull and publish say it is not linked; linked later with the branch it came from, everything stays", async () => {
  const s = await setup();
  const dest = path.join(s.tmp, "bez-propojeni.ckbackup");
  s.setDest(dest);
  await s.api["backup:export"](s.dir);
  const r = await s.api["backup:restore"](dest, { mode: "new", name: "Kopie", link: "none" });
  const p = await readProject(r.dir);
  assert.equal(p.course, null);
  assert.equal(p.origin.bid, (await readProject(s.dir)).course.bid, "it knows which branch its content came from");
  assert.deepEqual(await readModel(r.dir), await readModel(s.dir), "the content is all there");
  await assert.rejects(s.api["course:pull"](r.dir), /není propojený|not linked/);
  await assert.rejects(s.api["publish:preview"](r.dir, {}), /není propojený|not linked/);
  assert.equal(await s.api["course:remoteStatus"](r.dir), null);
  assert.equal(await s.api["share:auto"](r.dir), null);
  const listed = (await s.api["projects:list"]()).find((x) => x.dir === r.dir);
  assert.equal(listed.course, null);
  // a backup of the course not linked restores (and stays not linked)
  const again = path.join(s.tmp, "bez-propojeni-2.ckbackup");
  s.setDest(again);
  await s.api["backup:export"](r.dir);
  const info = await s.api["backup:inspect"](again);
  assert.deepEqual(info.matches, []);
  assert.equal((await readProject((await s.api["backup:restore"](again, { mode: "new", name: "Kopie 2" })).dir)).course, null);
  // linked with the branch it came from: refused while the course of that branch is in the app
  await assert.rejects(s.api["projects:link"](r.dir, { courseUrl: URL_WITH_BID, name: "Kopie" }), /už je propojený|already linked/);
  assert.equal((await readProject(r.dir)).course, null);
  // without it, the link comes back, nothing else changes
  await rename(s.dir, path.join(s.tmp, "puvodni"));
  const snaps = (await listSnapshots(r.dir)).length;
  const l = await s.api["projects:link"](r.dir, { courseUrl: URL_WITH_BID, name: "Kopie" });
  assert.equal(l.mode, "same");
  assert.ok(l.safety.endsWith("-before-link.ckbackup"));
  const linked = await readProject(r.dir);
  assert.equal(linked.course.bid, p.origin.bid);
  assert.equal(linked.origin, undefined);
  assert.equal((await listSnapshots(r.dir)).length, snaps, "the versions stay");
  await assert.rejects(s.api["projects:link"](r.dir, { courseUrl: URL_WITH_BID }), /already linked/);
});

test("a course not linked linked with another branch: its logo and name come from that branch, the content goes into it as new items, the versions of the old branch stay only in the backup", async () => {
  const s = await setup();
  const dest = path.join(s.tmp, "do-jineho.ckbackup");
  s.setDest(dest);
  await s.api["backup:export"](s.dir);
  const AWID2 = "0123456789abcdef0123456789abcdef", BID2 = "69df9feb12bffa3fed7b6d78", BASE2 = `https://uuapp.plus4u.net/uu-coursekit-maing02/${AWID2}`;
  const empty = remoteCourse();
  empty.structure.blockList = []; empty.lessonContents = {}; empty.tests = [];
  empty.branch.data.branchConfig.data = { ...empty.branch.data.branchConfig.data, oid: "69df9feb12bffa3fed7b6d79", name: null, finalTestOid: null, blockOidList: [], trialTestOidList: [] };
  const logo2 = { title: { cs: "Úplně nový kurz" }, subtitle: { cs: "" }, spec: "course", background: { from: "#000000", to: "#ffffff", direction: "bottomRight" } };
  let fail = false;
  const client2 = () => ({ ...fakeClient(empty), getLogo: async () => logo2, loadBranch: async () => { if (fail) throw new Error("Přihlaste se"); return structuredClone(empty.branch); } });
  const api = createApi({ root: s.root, auth: { status: async () => ({ signedIn: true }) }, clientFor: (base) => (base === BASE2 ? client2() : fakeClient(remoteCourse())), saveFile: async () => null, appInfo: () => ({ version: "9.9.9" }) });

  // the branch cannot be read: nothing changes, the course stays not linked
  const r0 = await api["backup:restore"](dest, { mode: "new", name: "Pokus", link: "none" });
  fail = true;
  const before = await readModel(r0.dir);
  await assert.rejects(api["projects:link"](r0.dir, { courseUrl: `${BASE2}/branch?id=${BID2}` }), /Přihlaste/);
  assert.equal((await readProject(r0.dir)).course, null);
  assert.deepEqual(await readModel(r0.dir), before);
  fail = false;

  // restored and linked with the new address in one step
  const r = await api["backup:restore"](dest, { mode: "new", name: "Úplně nový kurz", link: "other", courseUrl: `${BASE2}/branch?id=${BID2}` });
  assert.equal(r.mode, "new");
  assert.equal(r.linkError, undefined);
  const p = await readProject(r.dir);
  assert.equal(p.course.bid, BID2);
  assert.equal(p.name, "Úplně nový kurz");
  const model = await readModel(r.dir);
  assert.equal(Object.keys(model.lesson).length, 3);
  assert.ok(Object.keys(model.lesson).every((oid) => oid.startsWith("local:")), "new items of the new branch");
  assert.equal(model.course.oid, "69df9feb12bffa3fed7b6d79");
  const listed = (await api["projects:list"]()).find((x) => x.dir === r.dir);
  assert.deepEqual(listed.logo.title, { cs: "Úplně nový kurz" }, "the logo of the new course");
  assert.deepEqual(listed.courseName, { cs: "Úplně nový kurz" }, "the name of the course: its logo, the branch has none");
  assert.equal(r.linkMode, "content");
  assert.ok((await listSnapshots(r.dir)).every((x) => x.kind !== "backup"), "no version of the old branch");
  const pre = await api["publish:preview"](r.dir, {});
  assert.equal(pre.changes.filter((c) => c.status === "delete").length, 0);
  assert.ok(pre.changes.filter((c) => c.status === "create").length > 0, "the publish creates the content");
  // nothing left beside the courses
  assert.deepEqual((await readdir(s.root)).filter((n) => n.startsWith(".link")), []);
});

test("the content of a backup of another course that the branch already has (published from it before) keeps the oids of the branch: publish updates, creates no second block or topic", async () => {
  const s = await setup();
  const dest = path.join(s.tmp, "stejny-obsah.ckbackup");
  s.setDest(dest);
  await s.api["backup:export"](s.dir);
  // the same content in a backup of another branch (another course, published into this one before)
  const zip = await JSZip.loadAsync(await readFile(dest));
  const m = JSON.parse(await zip.file("manifest.json").async("string"));
  m.course.bid = "0".repeat(24);
  zip.file("manifest.json", JSON.stringify(m));
  await writeFile(dest, await zip.generateAsync({ type: "nodebuffer" }));
  const before = await readModel(s.dir);
  const r = await s.api["backup:restore"](dest, { mode: "content", dir: s.dir });
  assert.equal(r.mode, "content");
  const model = await readModel(s.dir);
  for (const kind of ["block", "topic", "lesson", "knowledgeCard", "question"]) {
    assert.deepEqual(Object.keys(model[kind]).sort(), Object.keys(before[kind]).sort(), `${kind}: the oids of the branch`);
  }
  assert.deepEqual(model.course.blockOidList, before.course.blockOidList);
  const pre = await s.api["publish:preview"](s.dir, {});
  const st = (x) => pre.changes.filter((c) => c.status === x && ["block", "topic", "lesson", "knowledgeCard", "question"].includes(c.kind));
  assert.deepEqual(st("create"), [], "nothing created twice");
  assert.deepEqual(st("delete"), [], "nothing deleted");
});
