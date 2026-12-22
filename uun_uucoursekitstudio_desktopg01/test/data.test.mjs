import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, readdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { normalizeCourse, courseTree, entityMap, hashOf, stableStringify } from "../src/main/courseModel/normalize.mjs";
import { readModel, writeModel, writeEntity, fileNameOf, readRemote } from "../src/main/courseStore.mjs";
import { createProject, listProjects, slugOf } from "../src/main/projects.mjs";
import { createSnapshot, listSnapshots, diffModels, fieldChanges, restoreEntities, readSnapshotModel } from "../src/main/snapshots.mjs";
import { pull, localChanges } from "../src/main/sync/pull.mjs";
import { createCourseKitClient, CourseKitError } from "../src/main/courseKitClient.mjs";
import { validateEntity } from "../src/main/courseModel/schemas.mjs";
import { remoteCourse, fakeClient, OID, BID, BASE, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";

const tmp = () => mkdtemp(path.join(os.tmpdir(), "ckstudio-"));
const normalized = () => { const r = remoteCourse(); return normalizeCourse({ branch: r.branch, structure: r.structure, lessonContents: Object.values(r.lessonContents), tests: r.tests }); };

// ---- normalize -----------------------------------------------------------------------------
test("normalize: read names become the local model, technical attributes go to meta", () => {
  const { model, meta } = normalized();
  assert.deepEqual(model.course.blockOidList, [OID.block]);
  assert.equal("blockList" in model.course, false);
  assert.deepEqual(model.block[OID.block].topicOidList, [OID.topic1, OID.topic2]);
  assert.deepEqual(model.topic[OID.topic1].lessonOidList, [OID.lesson1, OID.lesson2]);
  assert.equal(model.topic[OID.topic1].imageOid.length, 24);
  assert.deepEqual(model.knowledgeCard[OID.card1].lessonOidList, [OID.lesson1]);
  assert.equal("type" in model.knowledgeCard[OID.card1], false);
  assert.equal(Object.keys(model.question).length, 3, "a question shared by two lessons is one entity");
  for (const e of Object.values(entityMap(model))) for (const k of ["sys", "awid", "bid", "uuEbcData", "predecessor", "artifactId"]) assert.equal(k in e, false, k);
  assert.equal(meta[`lesson/${OID.lesson1}`].rev, 1);
  assert.ok(meta[`question/${OID.q1}`].uuEbcData);
  assert.equal(meta.course.branch.branchConfigOid, OID.config);
});

test("normalize: every entity passes the model schemas", () => {
  for (const [key, e] of Object.entries(entityMap(normalized().model))) {
    const r = validateEntity(key.split("/")[0], e);
    assert.ok(r.ok, `${key}: ${JSON.stringify(r.issues)}`);
  }
});

test("courseTree follows the order of references and reports missing ones", () => {
  const { model } = normalized();
  const t = courseTree(model);
  assert.deepEqual(t.blocks[0].topics.map((x) => x.name.cs), ["Zlomky a desetinná čísla", "Procenta"]);
  assert.deepEqual(t.blocks[0].topics[0].lessons.map((x) => x.name.cs), ["Zlomky", "Desetinná čísla"]);
  const item = t.blocks[0].topics[0].lessons[0].items.find((x) => x.type === "knowledgeCard");
  assert.equal(item.graphics, undefined);
  model.knowledgeCard[item.oid].task = { cs: '<uu5string/><UuBml.Draw.Diagram data="{}"/><Uu5ImagingBricks.Image src="assets/a.png"/>' };
  assert.equal(courseTree(model).blocks[0].topics[0].lessons[0].items.find((x) => x.oid === item.oid).graphics, 2); // a diagram and a picture
  delete model.lesson[OID.lesson2];
  assert.deepEqual(courseTree(model).missing, [`lesson/${OID.lesson2}`]);
});

test("stable hash does not depend on key order", () => {
  assert.equal(hashOf({ a: 1, b: { c: 2, d: 3 } }), hashOf({ b: { d: 3, c: 2 }, a: 1 }));
  assert.equal(stableStringify({ a: undefined, b: 1 }), '{"b":1}');
});

// ---- store -----------------------------------------------------------------------------------
test("store: a model round-trips through files; removed entities lose their file", async () => {
  const dir = await tmp();
  const { model } = normalized();
  await writeModel(dir, model);
  assert.deepEqual(await readModel(dir), model);
  delete model.question[OID.q3];
  await writeModel(dir, model);
  assert.deepEqual((await readdir(path.join(dir, "questions"))).sort(), [fileNameOf(OID.q1), fileNameOf(OID.q2)].sort());
  await writeEntity(dir, "lesson", { oid: "local:new1", name: { cs: "Nová" } });
  assert.ok((await readdir(path.join(dir, "lessons"))).includes("local-new1.json"));
  assert.equal((await readModel(dir)).lesson["local:new1"].name.cs, "Nová");
});

// ---- projects ---------------------------------------------------------------------------------
test("projects: create a project linked to a branch, list it", async () => {
  const root = await tmp();
  const p = await createProject({ root, name: "Matematika 6. třída", courseUrl: URL_WITH_BID });
  assert.equal(path.basename(p.dir), "matematika-6-trida");
  assert.equal(p.course.bid, BID);
  assert.equal(p.course.baseUri, BASE);
  assert.match(await readFile(path.join(p.dir, "rules.md"), "utf8"), /## Obecné/);
  const again = await createProject({ root, name: "Matematika 6. třída", courseUrl: URL_WITH_BID });
  assert.equal(path.basename(again.dir), "matematika-6-trida-2");
  assert.equal((await listProjects(root)).length, 2);
  await assert.rejects(createProject({ root, name: "x", courseUrl: `${BASE}/home` }), /branch/);
  assert.equal(slugOf("  Žluťoučký kůň! "), "zlutoucky-kun");
});

// ---- pull ---------------------------------------------------------------------------------------
async function pulledProject(remote = remoteCourse()) {
  const root = await tmp();
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const client = fakeClient(remote);
  const progress = [];
  const r = await pull({ dir: p.dir, client, onProgress: (e) => progress.push(e.step) });
  return { dir: p.dir, client, r, progress, remote };
}

test("pull: loads the branch, writes the model, records remote state and a snapshot", async () => {
  const { dir, client, r, progress } = await pulledProject();
  assert.deepEqual(r.counts, { block: 1, topic: 2, lesson: 3, knowledgeCard: 1, question: 3, test: 1 });
  assert.deepEqual(r.issues, []);
  assert.equal(r.localChangesKept, 0);
  assert.ok(client.calls.filter((c) => !["getLogo", "getBinary"].includes(c[0])).every((c) => c.includes(BID)), "every call of course content names the branch (the logo belongs to the workspace)");
  assert.equal(client.calls.filter((c) => c[0] === "loadLessonContent").length, 3);
  assert.deepEqual([progress[0], progress.at(-1)], ["branch", "done"]);
  const remote = await readRemote(dir);
  assert.equal(remote.bid, BID);
  assert.equal(remote.entities[`question/${OID.q1}`].hash, hashOf((await readModel(dir)).question[OID.q1]));
  assert.equal(remote.entities[`question/${OID.q1}`].rev, 1);
  assert.deepEqual((await listSnapshots(dir)).map((s) => s.kind), ["pull"]);
  assert.deepEqual(localChanges(await readModel(dir), remote), []);
  // the logo of Visual settings is kept for the tile of the course
  const [listed] = await listProjects(path.dirname(dir));
  assert.equal(listed.logo.title.cs, "Matematika 6");
  assert.equal(listed.logo.background.from, "#083da8");
  assert.match(listed.logo.imageUrl, /^data:image\/svg\+xml;base64,/);
});

test("pull again: local changes are kept in a before-pull snapshot, remote changes arrive", async () => {
  const { dir, remote } = await pulledProject();
  const m = await readModel(dir);
  m.question[OID.q1].task = { cs: "<uu5string/>Upraveno lokálně" };
  await writeModel(dir, m);
  assert.deepEqual(localChanges(await readModel(dir), await readRemote(dir)), [`question/${OID.q1}`]);
  remote.lessonContents[OID.lesson3].lessonContentList[0].task = { cs: "<uu5string/>Změna v uuCourseKit" };
  const r = await pull({ dir, client: fakeClient(remote) });
  assert.equal(r.localChangesKept, 1);
  const snaps = await listSnapshots(dir);
  assert.ok(snaps.some((s) => s.kind === "before-pull" && s.id === r.beforeSnapshot));
  const now = await readModel(dir);
  assert.equal(now.question[OID.q3].task.cs, "<uu5string/>Změna v uuCourseKit");
  assert.notEqual(now.question[OID.q1].task.cs, "<uu5string/>Upraveno lokálně");
  // the local edit can be restored from the snapshot
  await restoreEntities(dir, r.beforeSnapshot, [`question/${OID.q1}`]);
  assert.equal((await readModel(dir)).question[OID.q1].task.cs, "<uu5string/>Upraveno lokálně");
});

test("pull reports entities that do not pass the schemas but still saves them", async () => {
  const remote = remoteCourse();
  remote.lessonContents[OID.lesson1].lessonContentList[1].answerList = [{ cs: "jen jedna" }];
  const { r } = await pulledProject(remote);
  assert.equal(r.issues.length, 1);
  assert.equal(r.issues[0].key, `question/${OID.q1}`);
});

// ---- snapshots ---------------------------------------------------------------------------------------
test("snapshots: diff by entity and field, LSI per language", async () => {
  const { dir } = await pulledProject();
  const m = await readModel(dir);
  m.question[OID.q1].task.en = "<uu5string/>How much is 1/2 + 1/2?";
  m.lesson[OID.lesson1].minScoreToPass = 70;
  delete m.question[OID.q3];
  m.knowledgeCard["local:c2"] = { oid: "local:c2", name: { cs: "Nová kartička" }, lessonOidList: [OID.lesson1] };
  await writeModel(dir, m);
  const manual = await createSnapshot(dir, { label: "Moje verze" });
  assert.equal(manual.counts.knowledgeCard, 2);
  const [pullSnap] = (await listSnapshots(dir)).filter((s) => s.kind === "pull");
  const d = diffModels(await readSnapshotModel(dir, pullSnap.id), await readSnapshotModel(dir, manual.id));
  const by = Object.fromEntries(d.map((x) => [x.key, x]));
  assert.deepEqual(by[`question/${OID.q1}`].fields, ["task.en"]);
  assert.deepEqual(by[`lesson/${OID.lesson1}`].fields, ["minScoreToPass"]);
  assert.equal(by[`question/${OID.q3}`].change, "removed");
  assert.equal(by["knowledgeCard/local:c2"].change, "added");
  assert.equal(by["knowledgeCard/local:c2"].name, "Nová kartička");
  assert.deepEqual(fieldChanges({ a: 1 }, { a: 1 }), []);
});

test("restore of an entity missing in the snapshot removes it; a before-restore snapshot is made", async () => {
  const { dir } = await pulledProject();
  const [pullSnap] = await listSnapshots(dir);
  await writeEntity(dir, "question", { oid: "local:q9", name: { cs: "Navíc" }, type: "T08", correctAnswer: true });
  const r = await restoreEntities(dir, pullSnap.id, ["question/local:q9"]);
  assert.equal((await readModel(dir)).question["local:q9"], undefined);
  assert.ok((await listSnapshots(dir)).some((s) => s.id === r.before));
  await assert.rejects(readSnapshotModel(dir, "../x"), /Invalid snapshot/);
});

// ---- client ----------------------------------------------------------------------------------------
test("client: GET with query and Bearer token; uuAppErrorMap becomes CourseKitError; paging", async () => {
  const seen = [];
  const fetch = async (url, opts) => {
    seen.push({ url, opts });
    if (url.includes("test/listByBid")) {
      const page = Number(new URL(url).searchParams.get("pageIndex"));
      return new Response(JSON.stringify({ itemList: page === 0 ? [{ oid: "a" }, { oid: "b" }] : [{ oid: "c" }], pageInfo: { pageIndex: page, pageSize: 2, total: 3 }, uuAppErrorMap: {} }));
    }
    if (url.includes("lesson/")) return new Response(JSON.stringify({ uuAppErrorMap: { "uu-coursekit-maing02/lesson/x/userIsNotAuthorizedByBranch": { type: "error", message: "User has no rights to work in the branch" } } }), { status: 403 });
    return new Response(JSON.stringify({ blockList: [], uuAppErrorMap: {} }));
  };
  const c = createCourseKitClient({ baseUri: BASE, token: async () => "TKN", fetch });
  await c.loadStructure(BID);
  assert.equal(seen[0].url, `${BASE}/branch/loadStructure?id=${BID}`);
  assert.equal(seen[0].opts.headers.Authorization, "Bearer TKN");
  assert.equal(seen[0].opts.method, "GET");
  const items = await c.listAll("test/listByBid", { bid: BID }, 2);
  assert.deepEqual(items.map((i) => i.oid), ["a", "b", "c"]);
  await assert.rejects(c.loadLessonContent(BID, OID.lesson1), (e) => e instanceof CourseKitError && e.status === 403 && /no rights/.test(e.message));
  assert.throws(() => createCourseKitClient({ baseUri: "https://x/uu-bookkit-maing01/abc", token: async () => "" }), /base URI/);
});

test("concurrent writes of one file do not collide and the last one wins", async () => {
  const { writeJson } = await import("../src/main/courseStore.mjs");
  const dir = await tmp();
  const f = path.join(dir, ".studio", "state.json");
  await Promise.all(Array.from({ length: 30 }, (_, i) => writeJson(f, { i })));
  assert.deepEqual(JSON.parse(await readFile(f, "utf8")), { i: 29 });
});

test("the courses keep the order set on the dashboard; a course linked since comes first", async () => {
  const { mkdtemp, mkdir: mk } = await import("node:fs/promises");
  const os = await import("node:os"), path = await import("node:path");
  const { listProjects, setProjectOrder } = await import("../src/main/projects.mjs");
  const { writeProject } = await import("../src/main/courseStore.mjs");
  const root = await mkdtemp(path.join(os.tmpdir(), "ck-order-"));
  for (const [n, at] of [["a", "2026-01-01"], ["b", "2026-02-01"], ["c", "2026-03-01"]]) { await mk(path.join(root, n)); await writeProject(path.join(root, n), { name: n, createdAt: `${at}T00:00:00Z`, course: {} }); }
  assert.deepEqual((await listProjects(root)).map((p) => p.name), ["c", "b", "a"]); // no order yet: newest first
  await setProjectOrder(root, ["a", "c", "b"].map((n) => path.join(root, n)));
  assert.deepEqual((await listProjects(root)).map((p) => p.name), ["a", "c", "b"]);
  await mk(path.join(root, "d")); await writeProject(path.join(root, "d"), { name: "d", createdAt: "2025-01-01T00:00:00Z", course: {} });
  assert.deepEqual((await listProjects(root)).map((p) => p.name), ["d", "a", "c", "b"]);
  assert.equal(await setProjectOrder(root, ["/elsewhere/x", path.join(root, "b")]), 1); // only folders of the projects folder
});

test("pull: a branch whose config has no name keeps the title of the logo as the name of the course, not the branch name", async () => {
  const remote = remoteCourse();
  remote.branch.data.branchConfig.data.name = null;
  const { dir } = await pulledProject(remote);
  const r = await readRemote(dir);
  assert.equal(r.courseName.cs, "Matematika 6");
  assert.notEqual(r.courseName, r.branch?.name);
});

test("a broken connection is tried again for an update, never for a create; the error then says what happened", async () => {
  const { createCourseKitClient } = await import("../src/main/courseKitClient.mjs");
  const BASE2 = "https://h/uu-coursekit-maing02/" + "a".repeat(32);
  const broken = () => Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNRESET" } });
  let n = 0;
  const flaky = async () => { if (n++ < 2) throw broken(); return new Response(JSON.stringify({ data: {} }), { status: 200 }); };
  const c = createCourseKitClient({ baseUri: BASE2, token: async () => "T", fetch: flaky, retryDelays: [0, 0, 0] });
  await c.post("question/updateByBidAndOid", { bid: "b", oid: "o" });
  assert.equal(n, 3);
  let m = 0;
  const c2 = createCourseKitClient({ baseUri: BASE2, token: async () => "T", fetch: async () => { m++; throw broken(); }, retryDelays: [0, 0, 0] });
  await assert.rejects(c2.post("question/createToBid", { bid: "b" }), (e) => e.code === "network" && /ECONNRESET/.test(e.message));
  assert.equal(m, 1, "a create is sent once");
});
