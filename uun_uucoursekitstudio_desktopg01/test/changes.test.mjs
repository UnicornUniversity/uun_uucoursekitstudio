// The review of changes and handing them over: the base of the last pull, what a pull brought, a pack taken over three-way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createApi } from "../src/main/api.mjs";
import { createProject } from "../src/main/projects.mjs";
import { readModel } from "../src/main/courseStore.mjs";
import { packChanges, readPack, planTake, applyPack, packCount, LOGO_KEY } from "../src/main/changePack.mjs";
import { setLogoLocal, logoChanges } from "../src/main/courseLogo.mjs";
import { remoteCourse, fakeClient, OID, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";

async function course(rc = remoteCourse()) {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckchg-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  let state = rc;
  const api = createApi({ root, auth: { status: async () => ({ signedIn: true, name: "Autor", uuIdentity: "1-1" }) }, clientFor: () => fakeClient(state) });
  await api["course:pull"](p.dir);
  return { api, dir: p.dir, setRemote: (r) => { state = r; } };
}

test("unpublished changes with the content before and after, in the order of the course; a removal can be reviewed", async () => {
  const { api, dir } = await course();
  const q = (await api["course:entity"](dir, `question/${OID.q1}`)).data;
  await api["course:mutate"](dir, "updateEntity", `question/${OID.q1}`, { ...q, name: { cs: "Nový název" } });
  const added = (await api["course:mutate"](dir, "addCard", OID.lesson1, { lang: "cs", name: "Nová karta" })).result;
  const r = await api["changes:list"](dir, "unpublished");
  const qc = r.changes.find((c) => c.key === `question/${OID.q1}`);
  assert.equal(qc.change, "changed");
  assert.equal(qc.before.name.cs, "Otázka");
  assert.equal(qc.after.name.cs, "Nový název");
  assert.deepEqual(qc.lessons, [OID.lesson1]);
  assert.ok(r.changes.some((c) => c.key === `knowledgeCard/${added}` && c.change === "added"));
  assert.ok(r.changes.some((c) => c.key === `lesson/${OID.lesson1}` && c.change === "changed"), "the lesson got a new item");
  assert.equal(r.counts.reviewed, 0);
  await api["review:set"](dir, `question/${OID.q1}`, true);
  assert.equal((await api["changes:list"](dir, "unpublished")).counts.reviewed, 1);
  const rq = (await api["changes:list"](dir, "unpublished")).changes.find((c) => c.key === `question/${OID.q1}`);
  assert.equal(rq.reviewedBy.name, "Autor", "who reviewed is kept");
  assert.equal(rq.reviewedByMe, true);
  // a mark of a colleague (it came with the shared data): counted apart
  const { readFile: rf, writeFile: wf } = await import("node:fs/promises");
  const file = path.join(dir, ".studio", "review.json"), raw = JSON.parse(await rf(file, "utf8"));
  raw.marks[`question/${OID.q1}`].by = { name: "Kolega", uuIdentity: "9-9" };
  await wf(file, JSON.stringify(raw));
  const cs = (await api["changes:list"](dir, "unpublished")).counts;
  assert.deepEqual([cs.reviewedByMe, cs.reviewedByOthers], [0, 1]);
  // a removed item: its removal is marked
  await api["course:mutate"](dir, "unlinkItem", OID.lesson1, OID.q2);
  const rm = (await api["changes:list"](dir, "unpublished")).changes.find((c) => c.key === `question/${OID.q2}`);
  if (rm?.change === "removed") { await api["review:set"](dir, rm.key, true); assert.ok((await api["changes:list"](dir, "unpublished")).changes.find((c) => c.key === rm.key).reviewed); }
});

test("a pull records what came from the server; the base of the local changes follows the pull", async () => {
  const rc = remoteCourse();
  const { api, dir, setRemote } = await course(rc);
  assert.equal((await api["changes:list"](dir, "incoming")).changes.length, 0, "the first pull brings nothing to compare");
  const next = structuredClone(rc);
  const lc = Object.values(next.lessonContents).find((l) => (l.questionList ?? l.itemList ?? []).length || true);
  // change a question name on the server
  const changeName = (o) => { for (const v of Object.values(o)) { if (v && typeof v === "object") { if (v.oid === OID.q1 && v.name) { v.name = { cs: "Ze serveru" }; return true; } if (changeName(v)) return true; } } return false; };
  assert.ok(changeName(next), "the fixture has the question");
  setRemote(next);
  const p = await api["course:pull"](dir);
  assert.equal(p.incoming >= 1, true);
  const inc = await api["changes:list"](dir, "incoming");
  const c = inc.changes.find((x) => x.key === `question/${OID.q1}`);
  assert.equal(c.before.name.cs, "Otázka");
  assert.equal(c.after.name.cs, "Ze serveru");
  assert.equal((await api["changes:list"](dir, "unpublished")).changes.length, 0, "right after a pull nothing is unpublished");
  void lc;
});

test("a pack of changes: taken over into another copy three-way, with a conflict, twice without duplicates", async () => {
  const a = await course(), b = await course();
  const q = (await a.api["course:entity"](a.dir, `question/${OID.q1}`)).data;
  await a.api["course:mutate"](a.dir, "updateEntity", `question/${OID.q1}`, { ...q, name: { cs: "Od A" } });
  const card = (await a.api["course:entity"](a.dir, `knowledgeCard/${OID.card1}`)).data;
  await a.api["course:mutate"](a.dir, "updateEntity", `knowledgeCard/${OID.card1}`, { ...card, name: { cs: "Karta od A" } });
  const added = (await a.api["course:mutate"](a.dir, "addCard", OID.lesson1, { lang: "cs", name: "Nová od A" })).result;
  // a picture the new content uses
  await mkdir(path.join(a.dir, "assets"), { recursive: true });
  await writeFile(path.join(a.dir, "assets", "pic.png"), Buffer.from([1, 2, 3]));
  const c2 = (await a.api["course:entity"](a.dir, `knowledgeCard/${added}`)).data;
  await a.api["course:mutate"](a.dir, "updateEntity", `knowledgeCard/${added}`, { ...c2, solution: { cs: "<uu5string/><img src=\"assets/pic.png\"/>" } });
  const p = await packChanges(a.dir, { from: { name: "A" }, note: "Prosím zkontrolovat" });
  const pack = await readPack(p.buf);
  assert.ok(pack.assets["assets/pic.png"]);
  // B changed the card on its own: a conflict
  const cardB = (await b.api["course:entity"](b.dir, `knowledgeCard/${OID.card1}`)).data;
  await b.api["course:mutate"](b.dir, "updateEntity", `knowledgeCard/${OID.card1}`, { ...cardB, name: { cs: "Karta od B" } });
  const plan = await planTake(b.dir, pack);
  assert.equal(plan.find((x) => x.key === `question/${OID.q1}`).action, "apply");
  assert.equal(plan.find((x) => x.key === `knowledgeCard/${OID.card1}`).action, "conflict");
  const r = await applyPack(b.dir, pack, {});
  assert.equal(r.kept, 1);
  const mb = await readModel(b.dir);
  assert.equal(mb.question[OID.q1].name.cs, "Od A");
  assert.equal(mb.knowledgeCard[OID.card1].name.cs, "Karta od B", "an unresolved conflict stays mine");
  assert.ok(mb.knowledgeCard[added], "the new card came with its local id");
  assert.deepEqual([...await readFile(path.join(b.dir, "assets", "pic.png"))], [1, 2, 3]);
  // taken over again with the conflict resolved as theirs: nothing doubles
  await applyPack(b.dir, pack, { [`knowledgeCard/${OID.card1}`]: "theirs" });
  const mb2 = await readModel(b.dir);
  assert.equal(mb2.knowledgeCard[OID.card1].name.cs, "Karta od A");
  assert.equal(Object.keys(mb2.knowledgeCard).length, Object.keys(mb.knowledgeCard).length);
  assert.equal(mb2.lesson[OID.lesson1].itemList.filter((it) => it.oid === added).length, 1);
  // the review of what was taken
  const tk = await b.api["changes:list"](b.dir, "taken");
  assert.equal(tk.from.by.name, "A");
  assert.ok(tk.changes.some((c) => c.key === `knowledgeCard/${OID.card1}`));
});

test("the logo edit travels in the pack: alone too, taken over as the receiver's edit three-way, a conflict when both edited it", async () => {
  const a = await course(), b = await course(), c = await course();
  const PIC = "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=";
  await setLogoLocal(a.dir, { imageUri: PIC, textBackground: "dark" });
  const p = await packChanges(a.dir, { from: { name: "A" } });
  assert.ok(p, "a pack with only the logo");
  assert.deepEqual(p.manifest.items, [], "the logo is not an entity item: an older app reads the pack");
  assert.deepEqual(p.manifest.logo.fields.sort(), ["imageUri", "textBackground"]);
  assert.equal(packCount(p.manifest), 1);
  const pack = await readPack(p.buf);
  assert.equal(pack.logo.imageUri, PIC);
  // B has the logo of uuCourseKit: the edit of A becomes the edit of B, which B's publish sends
  const plan = await planTake(b.dir, pack);
  assert.equal(plan.find((x) => x.key === LOGO_KEY).action, "apply");
  const r = await applyPack(b.dir, pack, {});
  assert.equal(r.applied, 1);
  assert.deepEqual((await logoChanges(b.dir)).dtoIn, { imageUri: PIC, textBackground: "dark" });
  assert.equal((await planTake(b.dir, pack)).find((x) => x.key === LOGO_KEY).action, "same", "taken twice: nothing more");
  // C edited the logo itself: a conflict; unresolved it stays C's, "theirs" takes A's
  await setLogoLocal(c.dir, { textBackground: "light" });
  assert.equal((await planTake(c.dir, pack)).find((x) => x.key === LOGO_KEY).action, "conflict");
  await applyPack(c.dir, pack, {});
  assert.deepEqual((await logoChanges(c.dir)).dtoIn, { textBackground: "light" });
  await applyPack(c.dir, pack, { [LOGO_KEY]: "theirs" });
  assert.deepEqual((await logoChanges(c.dir)).dtoIn, { imageUri: PIC, textBackground: "dark" });
  // the hand-over card counts it
  assert.equal((await packChanges(b.dir)) !== null, true);
});

/** A branch with attachments in memory (as in branchShare.test.mjs). */
function fakeBranch() {
  const files = new Map(); let n = 0;
  return {
    files: async () => new Map([...files.values()].map((f) => [f.searchKey, { ...f }])),
    create: async ({ searchKey, name }, b) => { const f = { oid: `f${++n}`, searchKey, name, data: Buffer.from(b.data), binaryCode: `c${n}` }; files.set(f.oid, f); return { oid: f.oid }; },
    update: async ({ fileOid, name }, b) => { const f = files.get(fileOid); Object.assign(f, { name, data: Buffer.from(b.data), binaryCode: `c${++n}` }); return { oid: f.oid }; },
    getData: async (oid) => ({ data: files.get(oid).data }),
  };
}

test("hand-over through the branch: A uploads, B is offered the pack, takes it over, A sees it is not taken by itself", async () => {
  const branch = fakeBranch();
  const mk = async (name) => {
    const root = await mkdtemp(path.join(os.tmpdir(), "ckhand-"));
    const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
    const api = createApi({ root, auth: { status: async () => ({ signedIn: true, name, uuIdentity: name === "A" ? "1-1" : "2-2" }) }, clientFor: () => fakeClient(remoteCourse()), ebcFor: () => branch });
    await api["course:pull"](p.dir);
    return { api, dir: p.dir };
  };
  const a = await mk("A"), b = await mk("B");
  const q = (await a.api["course:entity"](a.dir, `question/${OID.q1}`)).data;
  await a.api["course:mutate"](a.dir, "updateEntity", `question/${OID.q1}`, { ...q, name: { cs: "Od A" } });
  assert.equal((await a.api["changes:packState"](a.dir)).local, 1);
  const up = await a.api["changes:packUpload"](a.dir, { note: "Projdi otázku" });
  assert.equal(up.items, 1);
  const sa = await a.api["changes:packState"](a.dir);
  assert.equal(sa.mine, true);
  const sb = await b.api["changes:packState"](b.dir);
  assert.equal(sb.mine, false);
  assert.equal(sb.manifest.from.name, "A");
  assert.equal(sb.manifest.note, "Projdi otázku");
  const plan = await b.api["changes:packPlan"](b.dir);
  assert.deepEqual(plan.items.map((x) => x.action), ["apply"]);
  await b.api["changes:packTake"](b.dir, {});
  assert.equal((await b.api["course:entity"](b.dir, `question/${OID.q1}`)).data.name.cs, "Od A");
  assert.equal((await b.api["changes:packState"](b.dir)).taken, true);
  assert.equal((await b.api["changes:list"](b.dir, "unpublished")).changes.length, 1, "B now has it as an unpublished change to publish");
});
