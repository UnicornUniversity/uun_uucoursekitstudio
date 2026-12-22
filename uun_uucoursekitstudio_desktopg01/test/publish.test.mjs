import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { inEditableState, compare, planOps, toDtoIn, clean, execute, applyIdMap, previewPublish, publishCourse, everythingElse } from "../src/main/sync/publish.mjs";
import { normalizeCourse, entityMap, hashOf } from "../src/main/courseModel/normalize.mjs";
import * as E from "../src/main/courseModel/edit.mjs";
import { createProject } from "../src/main/projects.mjs";
import { pull } from "../src/main/sync/pull.mjs";
import { readModel, writeModel, readRemote } from "../src/main/courseStore.mjs";
import { listSnapshots } from "../src/main/snapshots.mjs";
import { remoteCourse, fakeClient, OID, BID, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";

const model = (r = remoteCourse()) => normalizeCourse({ branch: r.branch, structure: r.structure, lessonContents: Object.values(r.lessonContents), tests: r.tests }).model;
const baseOf = (m) => Object.fromEntries(Object.entries(entityMap(m)).map(([k, e]) => [k, { hash: hashOf(e) }]));

test("compare: create, update, delete, incoming, conflict, nothing", () => {
  const base = model(), local = structuredClone(base), remote = structuredClone(base);
  const q = E.addQuestion(local, OID.lesson3, "T08");                         // create (and lesson3 itemList: update)
  local.question[OID.q1].task = { cs: "<uu5string/>Moje" };                  // update
  delete local.knowledgeCard[OID.card1];                                      // delete
  remote.topic[OID.topic2].name = { cs: "Jejich" };                          // incoming
  local.lesson[OID.lesson2].name = { cs: "Moje" }; remote.lesson[OID.lesson2].name = { cs: "Jejich" }; // conflict
  local.test[OID.test1].maxDuration = 900; remote.test[OID.test1].maxDuration = 900; // same change both sides: nothing
  const by = Object.fromEntries(compare({ base: baseOf(base), local, remote }).map((c) => [c.key, c]));
  assert.equal(by[`question/${q}`].status, "create");
  assert.equal(by[`question/${OID.q1}`].status, "update");
  assert.deepEqual(by[`question/${OID.q1}`].fields, ["task.cs"]);
  assert.equal(by[`knowledgeCard/${OID.card1}`].status, "delete");
  assert.equal(by[`topic/${OID.topic2}`].status, "incoming");
  assert.equal(by[`lesson/${OID.lesson2}`].status, "conflict");
  assert.equal(by[`test/${OID.test1}`], undefined);
  assert.equal(by[`lesson/${OID.lesson3}`].status, "update");
});

test("plan: parents before children, lists after children, course order last; conflicts block until resolved", () => {
  const base = model(), local = structuredClone(base);
  const b = E.addBlock(local, { name: "Geometrie" }), t = E.addTopic(local, b, { name: "Úhly" }), l = E.addLesson(local, t, { name: "Pravý úhel" });
  const c = E.addCard(local, l, { name: "Pravý úhel" }), q = E.addQuestion(local, l, "T02");
  const remote = structuredClone(base); remote.question[OID.q1].name = { cs: "Jejich" }; local.question[OID.q1].name = { cs: "Moje" };
  const changes = compare({ base: baseOf(base), local, remote });
  const first = planOps({ changes, local, bid: BID, configOid: OID.config });
  assert.deepEqual(first.blocked, [`question/${OID.q1}`]);
  const { ops } = planOps({ changes, local, bid: BID, configOid: OID.config, resolutions: { [`question/${OID.q1}`]: "mine" } });
  const idx = (cmd, key) => ops.findIndex((o) => o.cmd === cmd && o.key === key);
  assert.ok(idx("block/createToBid", `block/${b}`) < idx("topic/createToBid", `topic/${t}`));
  assert.ok(idx("topic/createToBid", `topic/${t}`) < idx("lesson/createToBid", `lesson/${l}`));
  assert.ok(idx("lesson/createToBid", `lesson/${l}`) < idx("knowledgeCard/createToBid", `knowledgeCard/${c}`));
  assert.ok(idx("question/createToBid", `question/${q}`) < idx("lesson/updateByBidAndOid", `lesson/${l}`), "the new lesson gets its item list after its items exist");
  assert.ok(idx("question/updateByBidAndOid", `question/${OID.q1}`) >= 0, "the conflict resolved as mine is pushed");
  assert.equal(ops.at(-1).cmd, "branch/updateConfig", "the order of blocks last");
  assert.ok(ops.some((o) => o.cmd === "lesson/setStateByBidAndOid"), "new entities get the state of the draft");
  const theirs = planOps({ changes, local, bid: BID, resolutions: { [`question/${OID.q1}`]: "theirs" } });
  assert.equal(theirs.ops.some((o) => o.key === `question/${OID.q1}`), false);
});

test("dtoIn: no technical fields, no nulls, lists left out on create, references resolved, branch config shape", () => {
  const m = model();
  const q = toDtoIn("question", { ...m.question[OID.q1], hiddenQuestion: null, successFeedback: { cs: null, en: "" } }, { bid: BID });
  assert.equal(q.bid, BID); assert.equal(q.oid, OID.q1);
  assert.equal("type" in q, false, "the type is set only on create");
  assert.equal("hiddenQuestion" in q, false); assert.equal("successFeedback" in q, false); assert.equal("state" in q, false);
  const created = toDtoIn("lesson", { oid: "local:l1", name: { cs: "L" }, topicOid: "local:t1", itemList: [{ oid: "local:q1", type: "question" }] }, { bid: BID, create: true, idMap: { "local:t1": OID.topic1 } });
  assert.deepEqual(created, { bid: BID, name: { cs: "L" }, topicOid: OID.topic1 });
  assert.throws(() => toDtoIn("lesson", { oid: OID.lesson1, name: { cs: "L" }, itemList: [{ oid: "local:x", type: "question" }] }, { bid: BID }), /not been created/);
  const cfg = toDtoIn("course", m.course, { bid: BID, configOid: OID.config });
  assert.equal(cfg.oid, OID.config); assert.deepEqual(cfg.blockList, [OID.block]); assert.equal("blockOidList" in cfg, false); assert.equal("trialTestOidList" in cfg, false);
  const img = toDtoIn("question", { oid: "local:i", type: "T04", name: { cs: "Obr" }, answerList: [{ imageOid: null, desc: { cs: "a" } }] }, { bid: BID, create: true });
  assert.equal(img.type, "T04"); assert.equal("answerList" in img, false);
  assert.deepEqual(clean({ a: null, b: { cs: "x", en: null }, c: { cs: "" }, d: [1, null] }), { b: { cs: "x" }, d: [1, null] });
});

test("execute maps local ids to the oids uuCourseKit returns and stops at the first failure", async () => {
  const local = model(); const l = E.addLesson(local, OID.topic1, { name: "Nová" }); const q = E.addQuestion(local, l, "T08");
  const changes = compare({ base: baseOf(model()), local, remote: model() });
  const { ops } = planOps({ changes, local, bid: BID });
  let n = 0; const calls = [];
  const client = { post: async (cmd, dto) => { calls.push([cmd, dto]); if (cmd.endsWith("createToBid")) return { data: { oid: (900 + ++n).toString(16).padStart(24, "0") } }; return { data: {} }; },
    postFile: async (cmd, dto) => { calls.push([cmd, dto]); return { data: {} }; }, getEntityFile: async () => ({ type: "image/png", data: Buffer.from("png") }) };
  const r = await execute(ops, client);
  assert.equal(r.failed, null);
  assert.equal(Object.keys(r.idMap).length, 2);
  const qCreate = calls.find(([cmd]) => cmd === "question/createToBid")[1];
  assert.deepEqual(qCreate.usageList, [{ oid: r.idMap[l], type: "lesson" }], "the question points to the oid of the new lesson");
  const fixed = applyIdMap(local, r.idMap);
  assert.ok(fixed.question[r.idMap[q]] && fixed.lesson[r.idMap[l]].itemList[0].oid === r.idMap[q]);
  const broken = await execute(ops, { post: async (cmd) => { if (cmd === "question/createToBid") throw new Error("boom"); return { data: { oid: "a".repeat(24) } }; } });
  assert.equal(broken.failed.error, "boom");
  assert.ok(broken.done.length > 0 && broken.done.length < ops.length);
});

test("publish end to end with a fake branch: snapshot, calls, download again", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckpub-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const remote = remoteCourse();
  const posts = [];
  const client = { ...fakeClient(remote), post: async (cmd, dto) => { posts.push([cmd, dto]); return cmd.endsWith("createToBid") ? { data: { oid: "b".repeat(24) } } : { data: {} }; } };
  await pull({ dir: p.dir, client });
  const m = await readModel(p.dir);
  m.question[OID.q1].task = { cs: "<uu5string/>Upraveno" };
  await writeModel(p.dir, m);
  const pre = await previewPublish({ dir: p.dir, client });
  assert.deepEqual(pre.ops.map((o) => o.cmd), ["question/updateByBidAndOid"]);
  const r = await publishCourse({ dir: p.dir, client });
  assert.equal(r.ok, true);
  assert.equal(posts[0][1].task.cs, "<uu5string/>Upraveno");
  assert.deepEqual(r.keys, [`question/${OID.q1}`], "what went to uuCourseKit (for the journal)");
  assert.ok((await listSnapshots(p.dir)).some((s) => s.kind === "before-publish"));
  assert.ok(await readRemote(p.dir));
  const again = await publishCourse({ dir: p.dir, client: fakeClient(remote) });
  assert.equal(again.ok, true); // the fake branch did not take the change, so the new download restored it: nothing to publish but the edit is in the snapshot
});

test("pictures of T04 / T05 answers are uploaded after the question exists, never sent as paths", async () => {
  const base = model(), local = structuredClone(base);
  const q = E.addQuestion(local, OID.lesson1, "T05");
  local.question[q].answerList = [
    { imageOid: null, desc: { cs: "<uu5string/>Pes" }, imageFile: { cs: "assets/aa-pes.png" } },
    { imageOid: null, desc: { cs: "<uu5string/>Kočka" }, imageFile: { cs: "assets/bb-kocka.png", en: "assets/cc-cat.png" } },
  ];
  local.question[q].correctAnswerIndexList = [0];
  const changes = compare({ base: baseOf(base), local, remote: model() });
  const { ops } = planOps({ changes, local, bid: BID });
  const create = ops.findIndex((o) => o.cmd === "question/createToBid");
  const uploads = ops.filter((o) => o.cmd === "question/addImageByBidAndOid");
  assert.equal(uploads.length, 3);
  assert.ok(ops.indexOf(uploads[0]) > create);
  assert.deepEqual(uploads.map((u) => [u.upload.index, u.upload.language]), [[0, "cs"], [1, "cs"], [1, "en"]]);
  const calls = [];
  const client = {
    post: async (cmd, dto) => { calls.push([cmd, dto]); return cmd.endsWith("createToBid") ? { data: { oid: "c".repeat(24) } } : { data: {} }; },
    addQuestionImage: async (bid, oid, o) => { calls.push(["addImage", { bid, oid, ...o, image: o.image.name }]); return { data: {} }; },
  };
  const r = await execute(ops, client, { readImage: async (file) => ({ name: file.split("/").pop(), type: "image/png", data: Buffer.from("x") }) });
  assert.equal(r.failed, null);
  const imgs = calls.filter(([c]) => c === "addImage").map(([, d]) => d);
  assert.deepEqual(imgs[0], { bid: BID, oid: "c".repeat(24), language: "cs", index: 0, desc: "<uu5string/>Pes", image: "aa-pes.png" });
  assert.equal(JSON.stringify(calls.filter(([c]) => c !== "addImage")).includes("imageFile"), false);
  const upd = toDtoIn("question", { ...local.question[q], oid: OID.q1 }, { bid: BID });
  assert.ok(upd.answerList.every((a) => !("imageFile" in a)));
});

test("plan: a new picture of a topic goes with its update (multipart image) and with a create", () => {
  const base = model(), local = structuredClone(base);
  local.topic[OID.topic1].image = "assets/ab12cd-uhly.png";
  const b = E.addBlock(local, { name: "Geometrie" }), t = E.addTopic(local, b, { name: "Úhly" }); local.topic[t].image = "assets/ef34gh-nove.png";
  const { ops } = planOps({ changes: compare({ base: baseOf(base), local, remote: structuredClone(base) }), local, bid: BID, configOid: OID.config });
  const upd = ops.find((o) => o.key === `topic/${OID.topic1}`);
  assert.equal(upd.cmd, "topic/updateByBidAndOid"); assert.equal(upd.file, "assets/ab12cd-uhly.png");
  assert.equal(upd.dto({}).image, undefined, "the path is never sent in the dtoIn");
  assert.equal(ops.find((o) => o.key === `topic/${t}` && o.cmd === "topic/createToBid").file, "assets/ef34gh-nove.png");
});

test("a new checkpoint and exam: tests created after the questions, the block linked to the checkpoint after it exists", async () => {
  const local = model();
  const cp = E.addTest(local, { kind: "checkpoint", blockOid: OID.block });
  const exam = E.addTest(local, { kind: "exam" });
  E.setHidden(local, [OID.q3]);
  const changes = compare({ base: baseOf(model()), local, remote: model() });
  const { ops } = planOps({ changes, local, bid: BID, configOid: OID.config });
  const idx = (cmd, key) => ops.findIndex((o) => o.cmd === cmd && o.key === key);
  const blockUpdates = ops.map((o, i) => [o, i]).filter(([o]) => o.cmd === "block/updateByBidAndOid");
  assert.ok(idx("test/createToBid", `test/${cp}`) >= 0 && idx("test/createToBid", `test/${exam}`) >= 0);
  assert.ok(blockUpdates.some(([, i]) => i > idx("test/createToBid", `test/${cp}`)), "the block is linked after its checkpoint is created");
  let n = 0; const calls = [];
  const client = { post: async (cmd, dto) => { calls.push([cmd, dto]); if (cmd.endsWith("createToBid")) return { data: { oid: (700 + ++n).toString(16).padStart(24, "0") } }; return { data: {} }; } };
  const r = await execute(ops, client);
  assert.equal(r.failed, null);
  const blockDtos = calls.filter(([cmd]) => cmd === "block/updateByBidAndOid").map(([, d]) => d);
  assert.equal(blockDtos.at(-1).testOid, r.idMap[cp]);
  assert.ok(blockDtos.slice(0, -1).every((d) => !d.testOid || !d.testOid.startsWith("local:")));
  const examDto = ops.find((o) => o.creates === exam).dto(r.idMap);
  assert.equal("category" in examDto, false, "an exam is created without a category");
  assert.equal(examDto.limitType, "testLimit");
  assert.equal(examDto.priorityRanges[0].hiddenQuestionsShare, 30);
  assert.ok(calls.some(([cmd, d]) => cmd === "question/updateByBidAndOid" && d.hiddenQuestion === true));
});

test("pictures inside texts go into the attachments of the entity and the texts get their addresses", async () => {
  const base = model(), local = structuredClone(base);
  const img = (rel) => `<Uu5ImagingBricks.Image src="${rel}" fileName="x.png" fit="contain"/>`;
  local.knowledgeCard[OID.card1].solution = { cs: `<uu5string/>Text ${img("assets/aa-schema.png")}`, en: `<uu5string/><Uu5RichTextBricks.Block uu5String="<uu5string/>${img("assets/aa-schema.png").replace(/"/g, '\\"')}"/>` };
  const q = E.addQuestion(local, OID.lesson1, "T02");
  local.question[q].task = { cs: `<uu5string/>Co je na obrázku? ${img("assets/bb-flow.png")}` };
  const { ops } = planOps({ changes: compare({ base: baseOf(base), local, remote: model() }), local, bid: BID });
  const inline = ops.filter((o) => o.inline);
  assert.deepEqual(inline.map((o) => [o.kind, o.inline.files]), [["knowledgeCard", ["assets/aa-schema.png"]], ["question", ["assets/bb-flow.png"]]]);
  assert.ok(ops.indexOf(inline[1]) > ops.findIndex((o) => o.cmd === "question/createToBid"));
  const calls = [], NEW = "c".repeat(24);
  const client = {
    baseUri: "https://h/uu-coursekit-maing02/" + "a".repeat(32),
    post: async (cmd, dto) => { calls.push([cmd, dto]); return cmd.endsWith("createToBid") ? { data: { oid: NEW } } : { data: {} }; },
    attachmentsOf: async (kind, bid, oid) => `col-${oid}`,
    uploadEntityFile: async (kind, bid, oid, col, image) => { calls.push(["upload", { kind, oid, col, name: image.name }]); return "f".repeat(24); },
  };
  const kept = [];
  const r = await execute(ops, client, { readImage: async (file) => ({ name: file.split("/").pop(), type: "image/png", data: Buffer.from("x") }), keepImage: async (fileOid, img) => kept.push([fileOid, img.name]) });
  assert.equal(r.failed, null);
  assert.deepEqual(kept, [["f".repeat(24), "aa-schema.png"], ["f".repeat(24), "bb-flow.png"]], "every uploaded picture is kept under its id in uuCourseKit");
  assert.deepEqual(calls.filter(([c]) => c === "upload").map(([, d]) => d), [
    { kind: "knowledgeCard", oid: OID.card1, col: `col-${OID.card1}`, name: "aa-schema.png" },
    { kind: "question", oid: NEW, col: `col-${NEW}`, name: "bb-flow.png" },
  ]);
  const cardUpd = calls.filter(([c]) => c === "knowledgeCard/updateByBidAndOid").at(-1)[1];
  // the whole card goes with its texts (uuCourseKit validates an update as a whole)
  assert.deepEqual(Object.keys(cardUpd).sort(), ["bid", "lessonOidList", "name", "oid", "solution", "task"]);
  const url = `${client.baseUri}/knowledgeCard/ebc/file/getDataByBidAndOid?bid=${BID}&oid=${OID.card1}&uuEbcData.fileOid=${"f".repeat(24)}`;
  assert.ok(cardUpd.solution.cs.includes(`src="${url}"`));
  assert.ok(cardUpd.solution.en.includes(`src=\\"${url}\\"`));
  assert.ok(!JSON.stringify(cardUpd).includes("assets/"));
  assert.ok(calls.filter(([c]) => c === "question/updateByBidAndOid").at(-1)[1].task.cs.includes("/question/ebc/file/getDataByBidAndOid?"));
});

test("a downloaded checkpoint without blockOid gets the block that points to it (uuCourseKit checkpointIsNotValid)", () => {
  const local = { course: {}, block: { b1: { oid: "b1", testOid: "t1" } }, topic: {}, lesson: {}, knowledgeCard: {}, question: {}, test: { t1: { oid: "t1", name: { cs: "Checkpoint" }, category: "checkpoint", state: "published" } } };
  const { ops } = planOps({ changes: [{ kind: "test", key: "test/t1", oid: "t1", status: "update" }], local, bid: "b" });
  const op = ops.find((o) => o.cmd === "test/updateByBidAndOid");
  assert.equal(op.dto({}).blockOid, "b1");
});

test("publishing everything on request sends every entity, not only the changes, and applyLayoutAll wraps downloaded texts", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckpub-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const client = fakeClient(remoteCourse());
  await pull({ dir: p.dir, client });
  const changesOnly = await previewPublish({ dir: p.dir, client });
  assert.equal(changesOnly.ops.length, 0);
  const all = await previewPublish({ dir: p.dir, client, full: true });
  const m = await readModel(p.dir);
  const cmds = all.ops.map((o) => o.cmd);
  assert.ok(cmds.includes("question/updateByBidAndOid") && cmds.includes("lesson/updateByBidAndOid") && cmds.includes("block/updateByBidAndOid"));
  assert.equal(cmds.filter((c) => c === "question/updateByBidAndOid").length, Object.keys(m.question).length);
  // everything again, but only the picked part: re-publishing chosen items that did not change
  const q = `question/${Object.keys(m.question)[0]}`;
  const picked = await previewPublish({ dir: p.dir, client, full: true, only: [q] });
  assert.deepEqual(picked.ops.map((o) => o.cmd), ["question/updateByBidAndOid"]);
  assert.ok(picked.tree?.length > 0, "the tree to pick from lists the entities sent again");
  const pending = E.layoutPending(m);
  assert.ok(pending.knowledgeCard + pending.question > 0);
  assert.equal(E.applyLayoutAll(m), pending.knowledgeCard + pending.question, "the upkeep counts what the unifying changes");
  assert.equal(pending.items.length, pending.knowledgeCard + pending.question);
  assert.ok(pending.items.every((it) => /^(knowledgeCard|question)\//.test(it.key)));
  assert.deepEqual(E.layoutPending(m), { knowledgeCard: 0, question: 0, items: [] });
  assert.match(m.question[OID.q1].task.cs ?? Object.values(m.question[OID.q1].task)[0], /Uu5Bricks\.Section|^[^<]/);
  assert.equal(E.applyLayoutAll(m), 0, "idempotent");
});

test("a topic update never uploads the picture uuCourseKit has; a topic that lost its picture gets it back from the cache", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckpub-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const remote = remoteCourse();
  const files = [], fetched = [];
  let pulls = 0;
  const base = fakeClient(remote);
  const client = { ...base, post: async () => ({ data: {} }),
    postFile: async (cmd, dto, bin) => { files.push([cmd, dto, bin]); return { data: {} }; },
    getEntityFile: async (kind, bid, oid, fileOid) => { fetched.push([kind, oid, fileOid]); return { type: "image/png", data: Buffer.from("png") }; },
    // uuCourseKit dropped the pictures of the topics: the download after the publish has none
    loadStructure: async (...a) => { const st = await base.loadStructure(...a); if (pulls++ > 0) JSON.stringify(st, (k, v) => { if (v && typeof v === "object" && "imageOid" in v && "lessonList" in v) v.imageOid = null; return v; }); return st; } };
  await pull({ dir: p.dir, client });
  const r = await publishCourse({ dir: p.dir, client, full: true });
  assert.equal(r.ok, true);
  assert.equal(files.length, 0, "no picture uploaded again");
  assert.ok(fetched.length > 0, "the pictures of the topics are cached before the publish");
  assert.ok(r.lostPictures?.length > 0 && r.lostPictures.every((x) => x.restored));
  const m = await readModel(p.dir);
  const t = Object.values(m.topic).find((x) => x.image);
  assert.match(t.image, /^assets\//);
  const again = await previewPublish({ dir: p.dir, client });
  assert.ok(again.ops.some((o) => o.cmd === "topic/updateByBidAndOid"), "the next publish uploads the restored picture");
});

test("every topic update carries its picture (uuCourseKit unlinks it otherwise); a full publish leaves unchanged topics out", async () => {
  const base = model(); base.topic[OID.topic1].imageOid = "6b12e41323f02eed2c5c2666";
  const local = structuredClone(base), remote = structuredClone(base), bse = baseOf(base);
  local.topic[OID.topic1].name = { cs: "Přejmenované téma" };
  // a new topic with a lesson: created without its picture, the update with its lessons right after sends it (one upload)
  const b = E.addBlock(local, { name: "Geometrie" }), t = E.addTopic(local, b, { name: "Úhly" }); local.topic[t].image = "assets/ef34gh-nove.png";
  E.addLesson(local, t, { name: "Úvod" });
  const { ops } = planOps({ changes: compare({ base: bse, local, remote }), local, bid: BID, configOid: OID.config });
  const upd = ops.find((o) => o.key === `topic/${OID.topic1}` && o.cmd === "topic/updateByBidAndOid");
  assert.equal(upd.keepImage, "6b12e41323f02eed2c5c2666");
  assert.equal(ops.find((o) => o.key === `topic/${t}` && o.cmd === "topic/createToBid").file, undefined);
  assert.equal(ops.find((o) => o.key === `topic/${t}` && o.cmd === "topic/updateByBidAndOid").file, "assets/ef34gh-nove.png");
  const sent = [];
  let n = 0;
  const client = { post: async (cmd, dto) => { sent.push([cmd, dto, null]); return cmd.endsWith("createToBid") ? { data: { oid: (900 + ++n).toString(16).padStart(24, "0") } } : { data: {} }; },
    postFile: async (cmd, dto, bin) => { sent.push([cmd, dto, bin]); return cmd.endsWith("createToBid") ? { data: { oid: (900 + ++n).toString(16).padStart(24, "0") } } : { data: {} }; } };
  const r = await execute(ops, client, { readImage: async () => ({ name: "nove.png", type: "image/png", data: Buffer.from("new") }), readKept: async () => ({ type: "image/png", data: Buffer.from("kept") }) });
  assert.equal(r.failed, null);
  const kept = sent.find(([cmd, d]) => cmd === "topic/updateByBidAndOid" && d.oid === OID.topic1);
  assert.equal(kept[2].field, "image"); assert.equal(kept[2].data.toString(), "kept");
  assert.equal(sent.filter(([, , bin]) => bin?.data?.toString() === "new").length, 1, "the new picture is uploaded once");
  // the picture cannot be read: the update is not sent without it
  const r2 = await execute([upd], { post: async () => ({}), postFile: async () => ({}) }, { readKept: async () => { throw new Error("offline"); } });
  assert.match(r2.failed.error, /odpojila|unlink/);
  // full publish: no topic is sent only because everything is
  assert.ok(everythingElse([], base, structuredClone(base)).every((c) => c.kind !== "topic"));
});

test("the task of a T01 question is sent with $1, not &#36;1", () => {
  const dto = toDtoIn("question", { type: "T01", name: { cs: "x" }, task: { cs: "<uu5string />Období se nazývá &#36;1." }, answerList: [{ cs: "a" }, { cs: "b" }] }, { bid: "b", create: true });
  assert.equal(dto.task.cs, "<uu5string />Období se nazývá $1.");
});

test("publishing a part: the picked changes and what they need go; the rest stays a local change after the download", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckpub-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const remote = remoteCourse();
  const posts = [];
  const client = { ...fakeClient(remote), post: async (cmd, dto) => { posts.push([cmd, dto]); return cmd.endsWith("createToBid") ? { data: { oid: "c".repeat(24) } } : { data: {} }; } };
  await pull({ dir: p.dir, client });
  const m = await readModel(p.dir);
  m.question[OID.q1].task = { cs: "<uu5string/>Upraveno" };   // update
  m.knowledgeCard[OID.card1].name = { cs: "Nový název" };      // update
  const nq = E.addQuestion(m, OID.lesson3, "T08");             // create + lesson3 update
  await writeModel(p.dir, m);

  // the tree: block › topic › lesson › items with changes
  const all = await previewPublish({ dir: p.dir, client });
  const [block] = all.tree;
  assert.equal(block.key, `block/${OID.block}`);
  const lessons = block.children.flatMap((t) => t.children);
  assert.ok(lessons.find((l) => l.key === `lesson/${OID.lesson3}`).children.some((i) => i.key === `question/${nq}`));

  // a new question pulls its lesson (the list that links it); nothing else goes
  const pre = await previewPublish({ dir: p.dir, client, only: [`question/${nq}`] });
  assert.deepEqual(pre.added, [`lesson/${OID.lesson3}`]);
  assert.deepEqual(pre.ops.map((o) => o.cmd), ["question/createToBid", "lesson/updateByBidAndOid", "question/setStateByBidAndOid"].filter((c) => pre.ops.some((o) => o.cmd === c)));
  assert.ok(!pre.ops.some((o) => o.key === `question/${OID.q1}` || o.key === `knowledgeCard/${OID.card1}`));

  // an existing card alone: the new question waits, its lesson is not touched
  const onlyCard = await previewPublish({ dir: p.dir, client, only: [`knowledgeCard/${OID.card1}`] });
  assert.deepEqual(onlyCard.ops.map((o) => o.key), [`knowledgeCard/${OID.card1}`]);

  const r = await publishCourse({ dir: p.dir, client, only: [`knowledgeCard/${OID.card1}`] });
  assert.equal(r.ok, true);
  assert.deepEqual(posts.map((x) => x[0]), ["knowledgeCard/updateByBidAndOid"]);
  // the rest is still here, on top of the branch downloaded again
  const after = await readModel(p.dir);
  assert.deepEqual(after.question[OID.q1].task, { cs: "<uu5string/>Upraveno" });
  assert.ok(after.question[nq], "the new question waits for a later publish");
  assert.ok(after.lesson[OID.lesson3].itemList.some((i) => i.oid === nq));
  const next = await previewPublish({ dir: p.dir, client });
  assert.deepEqual(next.changes.filter((c) => c.status !== "incoming").map((c) => c.key).sort(), [`lesson/${OID.lesson3}`, `question/${OID.q1}`, `question/${nq}`].sort());
});

test("a partial publish is not blocked by a conflict outside the part: it stays a conflict, the version here kept", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckpub-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const remote = remoteCourse();
  const client = { ...fakeClient(remote), post: async () => ({ data: {} }) };
  await pull({ dir: p.dir, client });
  const m = await readModel(p.dir);
  m.knowledgeCard[OID.card1].name = { cs: "Nový název" };     // the part
  m.question[OID.q3].task = { cs: "<uu5string/>Moje" };        // a conflict outside it
  await writeModel(p.dir, m);
  remote.lessonContents[OID.lesson3].lessonContentList[0].task = { cs: "<uu5string/>Jejich" };
  const q3 = `question/${OID.q3}`, card = `knowledgeCard/${OID.card1}`;

  assert.deepEqual((await previewPublish({ dir: p.dir, client })).blocked, [q3], "everything: the conflict blocks");
  const pre = await previewPublish({ dir: p.dir, client, only: [card] });
  assert.deepEqual(pre.blocked, [], "the part: it does not");
  assert.equal(pre.changes.find((c) => c.key === q3).status, "conflict", "it is still listed");
  assert.deepEqual((await previewPublish({ dir: p.dir, client, only: [q3] })).blocked, [q3], "picked: it must be decided");

  const r = await publishCourse({ dir: p.dir, client, only: [card] });
  assert.equal(r.ok, true);
  assert.deepEqual((await readModel(p.dir)).question[OID.q3].task, { cs: "<uu5string/>Moje" }, "the version here is kept");
  const next = await previewPublish({ dir: p.dir, client });
  assert.equal(next.changes.find((c) => c.key === q3)?.status, "conflict", "and it is a conflict again, not an update over theirs");
  assert.deepEqual(next.blocked, [q3]);
});

test("publishing one new topic of two, then the other: the block sent with the shorter list is no conflict after the download", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckpub-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const remote = remoteCourse();
  let n = 0;
  // a server that does what is sent: a new topic goes to its block, the block takes the order of its topics
  const post = async (cmd, dto) => {
    const block = remote.structure.blockList[0];
    if (cmd === "topic/createToBid") {
      const oid = (900 + ++n).toString(16).padStart(24, "0"), like = block.topicList[0];
      block.topicList.push({ ...structuredClone(like), oid, id: oid, name: dto.name, desc: null, imageOid: null, lessonList: [] });
      return { data: { oid } };
    }
    if (cmd === "block/updateByBidAndOid" && dto.topicOidList) block.topicList = dto.topicOidList.map((o) => block.topicList.find((t) => t.oid === o)).filter(Boolean);
    if (cmd === "topic/setStateByBidAndOid") { const t = block.topicList.find((x) => x.oid === dto.oid); if (t) t.state = dto.state; }
    return { data: {} };
  };
  const client = { ...fakeClient(remote), post };
  await pull({ dir: p.dir, client });
  const m = await readModel(p.dir);
  const t1 = E.addTopic(m, OID.block, { name: "První" }), t2 = E.addTopic(m, OID.block, { name: "Druhé" });
  await writeModel(p.dir, m);

  const r1 = await publishCourse({ dir: p.dir, client, only: [`topic/${t1}`] });
  assert.equal(r1.ok, true);
  const mid = await previewPublish({ dir: p.dir, client });
  assert.deepEqual(mid.blocked, [], "the block is not a conflict");
  assert.equal(mid.changes.find((c) => c.key === `block/${OID.block}`)?.status, "update", "it waits for the second topic");
  assert.deepEqual(mid.changes.filter((c) => c.status !== "incoming").map((c) => c.key).sort(), [`block/${OID.block}`, `topic/${t2}`].sort(), "the first topic is published");

  const pre2 = await previewPublish({ dir: p.dir, client, only: [`topic/${t2}`] });
  assert.deepEqual(pre2.blocked, []);
  assert.ok(pre2.ops.length > 0, "the second topic can be published");
  const r2 = await publishCourse({ dir: p.dir, client, only: [`topic/${t2}`] });
  assert.equal(r2.ok, true);
  const end = await previewPublish({ dir: p.dir, client });
  assert.deepEqual(end.changes.filter((c) => c.status !== "incoming"), [], "everything is published");
});

test("a partial publish keeps a deleted item whose deletion waits in the list of a parent it sends", async () => {
  const { selectChanges, withoutPending, pendingOf, keptOf } = await import("../src/main/sync/selection.mjs");
  const base = model(), local = structuredClone(base);
  delete local.knowledgeCard[OID.card1];
  local.lesson[OID.lesson1].itemList = local.lesson[OID.lesson1].itemList.filter((i) => i.oid !== OID.card1);
  const nq = E.addQuestion(local, OID.lesson1, "T08");
  const changes = compare({ base: baseOf(base), local, remote: base });
  const sel = selectChanges(changes, [`question/${nq}`], local, base);
  assert.ok(sel.keys.has(`lesson/${OID.lesson1}`) && !sel.keys.has(`knowledgeCard/${OID.card1}`));
  const view = withoutPending(local, pendingOf(changes, sel.keys), { kept: keptOf(changes, sel.keys), remote: base });
  const ids = view.lesson[OID.lesson1].itemList.map((i) => i.oid);
  assert.equal(ids[0], OID.card1, "the card stays first, where it was");
  assert.ok(ids.includes(nq));
});

test("a passive question takes its pictures and its whole content before its state; the update with the pictures has its answers", async () => {
  const base = model(), local = structuredClone(base);
  const q = E.addQuestion(local, OID.lesson1, "T02");
  local.question[q].task = { cs: `<uu5string/>Co je na obrázku? <Uu5ImagingBricks.Image src="assets/bb-flow.png" fileName="x.png"/>` };
  local.question[q].state = "passive";
  const { ops } = planOps({ changes: compare({ base: baseOf(base), local, remote: model() }), local, bid: BID });
  const at = (pred) => ops.findIndex(pred);
  const pic = at((o) => o.inline && o.kind === "question"), state = at((o) => o.cmd === "question/setStateByBidAndOid");
  assert.ok(pic >= 0 && state > pic, "the state after the picture");
  assert.ok(state > at((o) => o.cmd === "lesson/updateByBidAndOid"), "the state after the update of the lesson too");
  const calls = [], NEW = "c".repeat(24);
  const client = {
    baseUri: "https://h/uu-coursekit-maing02/" + "a".repeat(32),
    post: async (cmd, dto) => { calls.push([cmd, dto]); return cmd.endsWith("createToBid") ? { data: { oid: NEW } } : { data: {} }; },
    attachmentsOf: async () => "col", uploadEntityFile: async () => "f".repeat(24),
  };
  const r = await execute(ops, client, { readImage: async () => ({ name: "x.png", type: "image/png", data: Buffer.from("x") }) });
  assert.equal(r.failed, null);
  const upd = calls.filter(([c]) => c === "question/updateByBidAndOid").at(-1)[1];
  assert.ok(Array.isArray(upd.answerList) && upd.answerList.length, "the answers go with the texts");
  assert.equal(upd.oid, NEW);
  assert.ok(upd.task.cs.includes("/question/ebc/file/getDataByBidAndOid?"));
});

test("a question passive in uuCourseKit goes to underConstruction for the picture and back to passive after", async () => {
  const calls = [];
  let passive = true;
  const notInState = Object.assign(new Error("question/ebc/collection/createFileToBid: Object of type question is not in correct state."), {
    errorMap: { "uu-coursekit-maing02/question/ebc/collection/createFileToBid/uuBusinessBrickObjectIsNotInCorrectState": { type: "error", paramMap: { state: "passive", allowedStateList: ["underConstruction", "onReview", "published"] } } },
  });
  const client = { post: async (cmd, dto) => { calls.push([cmd, dto.state]); if (cmd.endsWith("setStateByBidAndOid")) passive = dto.state === "passive"; return {}; } };
  const run = async () => { if (passive) throw notInState; calls.push(["upload"]); return "ok"; };
  assert.equal(await inEditableState(client, { kind: "question" }, { bid: "b", oid: "o" }, run), "ok");
  assert.deepEqual(calls, [["question/setStateByBidAndOid", "underConstruction"], ["upload"], ["question/setStateByBidAndOid", "passive"]]);
  // another error is not touched
  await assert.rejects(inEditableState(client, { kind: "question" }, { bid: "b", oid: "o" }, async () => { throw new Error("other"); }), /other/);
});

test("an item uuCourseKit would refuse is a warning before publishing; a stopped publish does not send the logo", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckpub-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const remote = remoteCourse();
  await pull({ dir: p.dir, client: fakeClient(remote) });
  const m = await readModel(p.dir);
  const q = m.question[OID.q1];
  m.question[OID.q1] = { ...q, type: "T07", horizontal: false, answerList: Array.from({ length: 6 }, (_, i) => ({ cs: `<uu5string/>${i}` })) };
  await writeModel(p.dir, m);
  const pre = await previewPublish({ dir: p.dir, client: fakeClient(remote) });
  const w = pre.warnings.find((x) => x.key === `question/${OID.q1}`);
  assert.ok(w, "the vertical order with 6 items is named before the publish");
  assert.match(w.message, /at most 5/);
  const client = { ...fakeClient(remote), post: async (cmd) => { const e = new Error(`${cmd}: AnswerList for vertical sorting type contains more items than allowed.`); e.status = 400; throw e; } };
  const r = await publishCourse({ dir: p.dir, client });
  assert.equal(r.ok, false);
  assert.equal(r.logo, undefined, "the logo waits: its message would hide the error");
});
