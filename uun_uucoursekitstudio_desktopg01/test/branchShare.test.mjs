import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { sharedFiles, sharedRel, zipShared, uploadShared, downloadShared, shareState, autoTakeShared, dataKey, rulesKey, hash } from "../src/main/branchShare.mjs";

async function project(files) {
  const dir = await mkdtemp(path.join(tmpdir(), "ckshare-"));
  for (const [rel, text] of Object.entries(files)) { await mkdir(path.dirname(path.join(dir, rel)), { recursive: true }); await writeFile(path.join(dir, rel), text); }
  return dir;
}
const BASE = { "rules.md": "# Pravidla\n- R-1 Tykat", "sources/sources.json": "[]", "sources/text/src_a.md": "# Kniha", ".studio/audit.json": "{}", ".studio/remote.json": "{}", "lessons/l1.json": "{}" };

/** A branch with attachments in memory: create / update / list / getData as the uuEbc commands answer. */
function fakeBranch() {
  const files = new Map(); let n = 0;
  const at = () => new Date(Date.UTC(2026, 11, 6, 9, n, 0)).toISOString(); // every upload its own time
  return {
    files: async () => new Map([...files.values()].map((f) => [f.searchKey, { ...f }])),
    create: async ({ searchKey, name }, b) => { const f = { oid: `f${++n}`, searchKey, name, data: Buffer.from(b.data), binaryCode: `c${n}`, binaryMts: at(), sys: { uuIdentity: "1-1" } }; files.set(f.oid, f); return { createdFile: { oid: f.oid } }; },
    update: async ({ fileOid, name }, b) => { const f = files.get(fileOid); Object.assign(f, { name, data: Buffer.from(b.data), binaryCode: `c${++n}`, binaryMts: at() }); return { oid: f.oid }; },
    getData: async (oid) => ({ data: files.get(oid).data }),
    other(searchKey, data) { const f = [...files.values()].find((x) => x.searchKey === searchKey); Object.assign(f, { data, binaryCode: `x${++n}`, binaryMts: at(), sys: { uuIdentity: "2-2" } }); },
    recode(searchKey) { const f = [...files.values()].find((x) => x.searchKey === searchKey); f.binaryCode = `r${++n}`; }, // the same upload, another code
  };
}

test("only the studio data is shared: rules, materials, the check – not the course content or the link", async () => {
  const dir = await project(BASE);
  assert.deepEqual(await sharedFiles(dir), [".studio/audit.json", "rules.md", "sources/sources.json", "sources/text/src_a.md"]);
  assert.equal(sharedRel("../x"), null);
  assert.equal(sharedRel("lessons/l1.json"), null);
  assert.equal(sharedRel(".studio/remote.json"), null);
  assert.equal((await zipShared(dir)).equals(await zipShared(dir)), true); // the same data, the same bytes
});

test("upload, the other author downloads, a change is uploaded only once, a newer branch is a conflict", async () => {
  const branch = fakeBranch(), bid = "b1";
  const a = await project(BASE);
  const r1 = await uploadShared(a, branch, { bid, courseName: "Makroekonomie" });
  assert.deepEqual(r1.uploaded, ["makroekonomie.ckstudio.zip", "rules.md"]);
  assert.equal((await uploadShared(a, branch, { bid })).unchanged, true);
  assert.equal((await branch.files()).has(rulesKey(bid)), true);

  const b = await project({ "lessons/l1.json": "{}" }); // the other author: the course linked, nothing shared yet
  const s = await shareState(b, branch, bid);
  assert.equal(s.newer, true);
  const d = await downloadShared(b, branch, { bid });
  assert.equal(d.ok, true);
  assert.equal(await readFile(path.join(b, "rules.md"), "utf8"), BASE["rules.md"]);
  assert.equal((await shareState(b, branch, bid)).newer, false);
  assert.equal((await shareState(a, branch, bid)).newer, false); // the uploader does not see its own upload as newer

  branch.other(dataKey(bid), (await branch.getData([...(await branch.files()).values()].find((f) => f.searchKey === dataKey(bid)).oid)).data);
  assert.ok((await uploadShared(a, branch, { bid })).conflict);
  assert.equal((await uploadShared(a, branch, { bid, force: true })).ok, true);
});

test("download backs up the local data and removes shared files the branch does not have", async () => {
  const branch = fakeBranch(), bid = "b2";
  const a = await project({ "rules.md": "- R-1 A" });
  await uploadShared(a, branch, { bid });
  const b = await project({ "rules.md": "- R-1 B", "sources/text/old.md": "old" });
  const d = await downloadShared(b, branch, { bid });
  assert.ok(d.backup);
  assert.deepEqual(await sharedFiles(b), ["rules.md"]);
  assert.equal((await readdir(path.join(b, ".studio", "backups"))).length, 1);
});

test("the check and the review marks merge on download: the other author's findings and comments stay, and wait for the upload", async () => {
  const branch = fakeBranch(), bid = "b3";
  const audit = (findings, comments = {}) => JSON.stringify({ version: 1, runs: [], findings, comments, answers: {}, dismissed: {}, coverage: {}, reviewed: {} });
  const a = await project({ "rules.md": "- R-1", ".studio/audit.json": audit([{ id: "f1", status: "open", at: "2026-11-01T00:00:00Z" }]), ".studio/review.json": JSON.stringify({ marks: { "question/q1": { fp: "x", at: "2026-11-01" } } }) });
  await uploadShared(a, branch, { bid });
  const b = await project({ "rules.md": "- R-1", ".studio/audit.json": audit([{ id: "f2", status: "open", at: "2026-11-02T00:00:00Z" }], { f2: [{ id: "c1", at: "2026-11-02T00:00:00Z", text: "B" }] }) });
  const d = await downloadShared(b, branch, { bid });
  assert.deepEqual(d.merged, [".studio/audit.json"]);
  const merged = JSON.parse(await readFile(path.join(b, ".studio/audit.json"), "utf8"));
  assert.deepEqual(merged.findings.map((f) => f.id).sort(), ["f1", "f2"]);
  assert.equal(merged.comments.f2[0].text, "B");
  assert.ok(JSON.parse(await readFile(path.join(b, ".studio/review.json"), "utf8")).marks["question/q1"], "the review marks travel too");
  assert.equal((await shareState(b, branch, bid)).local.changed, true, "what was merged in is to be uploaded");
  // a download where the branch has no check keeps the local one
  const c = await project({ "rules.md": "- R-2" });
  await uploadShared(c, branch, { bid: "b4" });
  const e = await project({ ".studio/audit.json": audit([{ id: "keep", status: "open", at: "2026-11-01T00:00:00Z" }]) });
  await downloadShared(e, branch, { bid: "b4" });
  assert.equal(JSON.parse(await readFile(path.join(e, ".studio/audit.json"), "utf8")).findings[0].id, "keep");
});

test("the branch attachments of uuCourseKit: file data goes by file/…ByOid, the newer name only when that one does not exist", async () => {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const u = String(url);
    calls.push(u.replace(/\?.*$/, "").split("/branch/")[1]);
    const ok = (data) => ({ ok: true, status: 200, json: async () => data, text: async () => JSON.stringify(data), arrayBuffer: async () => new ArrayBuffer(0), headers: new Map([["content-type", "application/json"]]) });
    if (u.includes("/branch/load")) return ok({ oid: "b", uuEbcData: { uuBbAttachmentsCollectionOid: "c" } });
    if (u.includes("updateDataByOid")) return ok({ oid: "f1" });
    return { ok: false, status: 404, json: async () => ({ uuAppErrorMap: { x: { type: "error", message: "Resource with path does not exist." } } }), text: async () => "", headers: new Map() };
  };
  const { branchEbc } = await import("../src/main/branchShare.mjs");
  const ebc = branchEbc({ baseUri: "https://x/uu-coursekit-maing02/a", bid: "b", token: async () => "t", fetch });
  await ebc.update({ fileOid: "f1", name: "x.zip" }, { data: Buffer.from("z"), name: "x.zip", type: "application/zip" });
  assert.ok(calls.includes("ebc/file/updateDataByOid"));
  assert.ok(!calls.includes("ebc/file/updateData"), "the newer name is not needed when …ByOid answers");
});

test("after an upload, reading the check (which tidies it) does not make the shared data look changed", async () => {
  const branch = fakeBranch(), bid = "b9";
  // an older audit.json without the newer keys: reading it adds them in memory only
  const a = await project({ "rules.md": "- R-1", ".studio/audit.json": JSON.stringify({ version: 1, runs: [], findings: [] }) });
  await uploadShared(a, branch, { bid });
  const { updateAudit } = await import("../src/main/audit.mjs");
  await updateAudit(a, () => {}); // what audit:get does on every look at the Check tab
  assert.equal((await shareState(a, branch, bid)).local.changed, false);
  await updateAudit(a, (x) => { x.findings.push({ id: "n" }); });
  assert.equal((await shareState(a, branch, bid)).local.changed, true, "a real change is to be uploaded");
});

test("the zip of the same data is the same at another time (no folder entries dated now)", async () => {
  const dir = await project(BASE);
  const realNow = Date.now;
  const first = await zipShared(dir);
  Date.now = () => realNow() + 3 * 3600_000; // JSZip dates new folders with the current time
  const OrigDate = globalThis.Date;
  globalThis.Date = class extends OrigDate { constructor(...a) { super(...(a.length ? a : [realNow() + 3 * 3600_000])); } static now() { return realNow() + 3 * 3600_000; } };
  try { assert.equal(hash(await zipShared(dir)), hash(first)); } finally { globalThis.Date = OrigDate; Date.now = realNow; }
});

test("the author's own upload reported under another binaryCode is not data of another author", async () => {
  const branch = fakeBranch(), bid = "b9";
  const a = await project(BASE);
  await uploadShared(a, branch, { bid, courseName: "Kurz" });
  branch.recode(dataKey(bid));
  const s = await shareState(a, branch, bid);
  assert.equal(s.newer, false);
  assert.equal(s.synced, true);
  assert.equal((await uploadShared(a, branch, { bid })).unchanged, true, "no conflict with its own upload");
  branch.other(dataKey(bid), Buffer.from("x"));
  assert.equal((await shareState(a, branch, bid)).newer, true, "an upload of someone else (another time) still is");
});

test("after a download the newer shared data is taken by itself, unless local data changed since the last sync", async () => {
  const branch = fakeBranch(), bid = "b1";
  const a = await project(BASE), b = await project({ ...BASE, "rules.md": "# Starší" });
  await uploadShared(a, branch, { bid, courseName: "Kurz" });
  // b never synced and has its own rules: the author decides
  assert.deepEqual(await autoTakeShared(b, branch, bid), { ask: true });
  await downloadShared(b, branch, { bid, force: true });
  assert.deepEqual(await autoTakeShared(b, branch, bid), { none: true }); // nothing newer
  // a uploads again: b has not changed anything since, so it is taken
  await writeFile(path.join(a, "rules.md"), "# Pravidla\n- R-1 Vykat");
  await uploadShared(a, branch, { bid, courseName: "Kurz" });
  const r = await autoTakeShared(b, branch, bid);
  assert.ok(r.taken);
  assert.equal(await readFile(path.join(b, "rules.md"), "utf8"), "# Pravidla\n- R-1 Vykat");
  // a uploads once more while b changed its rules: ask, keep b's rules
  await writeFile(path.join(a, "rules.md"), "# Pravidla\n- R-1 Tykat");
  await uploadShared(a, branch, { bid, courseName: "Kurz" });
  await writeFile(path.join(b, "rules.md"), "# Moje");
  assert.deepEqual(await autoTakeShared(b, branch, bid), { ask: true });
  assert.equal(await readFile(path.join(b, "rules.md"), "utf8"), "# Moje");
  // a project without any shared data takes it
  const c = await project({ ".studio/remote.json": "{}" });
  assert.ok((await autoTakeShared(c, branch, bid)).taken);
});
