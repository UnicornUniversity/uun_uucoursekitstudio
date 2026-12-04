import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { carryStudioData, deriveIdMap, swapIds } from "../src/main/idRemap.mjs";
import { reviewState, setReviewed } from "../src/main/review.mjs";
import { compare } from "../src/main/sync/publish.mjs";
import { entityMap, hashOf } from "../src/main/courseModel/normalize.mjs";

const model = (lessonOid, qOid) => ({
  course: { oid: "c" }, block: {}, topic: {}, knowledgeCard: {}, test: {},
  lesson: { [lessonOid]: { oid: lessonOid, name: { cs: "Lekce" }, itemList: [{ oid: qOid, type: "question" }] } },
  question: { [qOid]: { oid: qOid, name: { cs: "Otázka" }, lessonOid } },
});

test("swapIds replaces local ids inside keys and other ids", () => {
  assert.equal(swapIds("auto:x:question/local:ab12", { "local:ab12": "6b1" }), "auto:x:question/6b1");
});

test("after a publish the review marks, findings and comments follow the new oids and keep holding", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "ckremap-"));
  await mkdir(path.join(dir, ".studio"), { recursive: true });
  const before = model("local:l1", "local:q1"), idMap = { "local:l1": "L1", "local:q1": "Q1" }, after = model("L1", "Q1");
  await setReviewed(dir, "question/local:q1", before.question["local:q1"], true);
  const { fingerprint } = await import("../src/main/review.mjs");
  await writeFile(path.join(dir, ".studio/audit.json"), JSON.stringify({ findings: [{ id: "f", key: "question/local:q1", fp: fingerprint(before.question["local:q1"]), status: "open" }], reviewed: { "local:l1": { fps: { "question/local:q1": fingerprint(before.question["local:q1"]) } } } }));
  await writeFile(path.join(dir, ".studio/notes.json"), JSON.stringify({ notes: { "question/local:q1": { note: "x" } }, removed: {} }));
  await carryStudioData(dir, idMap, before, after);
  assert.deepEqual(await reviewState(dir, entityMap(after)), { "question/Q1": "ok" });
  const audit = JSON.parse(await readFile(path.join(dir, ".studio/audit.json"), "utf8"));
  assert.equal(audit.findings[0].key, "question/Q1");
  assert.equal(audit.findings[0].fp, fingerprint(after.question.Q1));
  assert.ok(audit.reviewed.L1.fps["question/Q1"]);
  assert.ok(JSON.parse(await readFile(path.join(dir, ".studio/notes.json"), "utf8")).notes["question/Q1"]);
});

test("deriveIdMap pairs entities that moved from local ids to oids by their content", () => {
  assert.deepEqual(deriveIdMap(model("local:l1", "local:q1"), model("6b12b5c023f02eed2c5b9a5a", "6b12b61923f02eed2c5b9ff7")), { "local:l1": "6b12b5c023f02eed2c5b9a5a", "local:q1": "6b12b61923f02eed2c5b9ff7" });
});

test("an entity a stopped publish created is updated, not taken for deleted in uuCourseKit", () => {
  const local = model("L1", "Q1"), remote = { ...model("L1", "Q1"), question: {} }; // created, but not linked into the lesson yet
  const base = { "lesson/L1": { hash: hashOf(local.lesson.L1) } };
  assert.equal(compare({ base, local, remote }).find((c) => c.key === "question/Q1").status, "remoteDeleted");
  const c = compare({ base, local, remote, created: new Set(["Q1"]) }).find((x) => x.key === "question/Q1");
  assert.equal(c.status, "update");
});

test("a successful answer with identity entries in its uuAppErrorMap is not an error", async () => {
  const { firstError } = await import("../src/main/courseKitClient.mjs");
  const map = { identity: { _uuIdentity: "6-11-1" }, clientIdentity: { _uuIdentity: "2497-3626-1" } };
  assert.equal(firstError(map, { ok: true }), null);
  assert.deepEqual(firstError({ ...map, "x/y": { type: "error", message: "Bad" } }, { ok: true }), { code: "x/y", message: "Bad" });
  assert.deepEqual(firstError({ ...map, "x/z": { message: "Denied" } }, { ok: false }), { code: "x/z", message: "Denied" });
  assert.equal(firstError({ "w": { type: "warning", message: "w" } }, { ok: true }), null);
});

test("content uuCourseKit returns in its own form is not sent again", async () => {
  const { sameForPublish } = await import("../src/main/sync/publish.mjs");
  const card = { oid: "6b12b5e823f02eed2c5b9c8f", name: { cs: "Karta" }, task: { cs: "a" }, solution: { cs: "b" }, state: "underConstruction", lessonOidList: [] };
  assert.equal(sameForPublish("knowledgeCard", card, { ...card, taskLayout: null, studyMaterial: null, sys: { rev: 3 } }), true);
  assert.equal(sameForPublish("knowledgeCard", card, { ...card, solution: { cs: "c" } }), false);
  assert.equal(sameForPublish("knowledgeCard", card, { ...card, state: "active" }), false);
  const q = { oid: "q", name: { cs: "Q" }, type: "T02", answerList: [{ cs: "x" }], isForCompetition: false, state: "underConstruction" };
  assert.equal(sameForPublish("question", q, { ...q, isForCompetition: undefined }), true);
});

test("a picture in the text not uploaded yet is a change, even when uuCourseKit has the same text", async () => {
  const { sameForPublish } = await import("../src/main/sync/publish.mjs");
  const card = { oid: "k", name: { cs: "Karta" }, task: { cs: "<uu5string/><Uu5ImagingBricks.Image src=\"assets/pic.png\"/>" }, state: "underConstruction", lessonOidList: [] };
  assert.equal(sameForPublish("knowledgeCard", card, { ...card }), false);
});

test("deletes wait for the entity that still uses them (a question used by a lesson deleted too)", async () => {
  const { execute } = await import("../src/main/sync/publish.mjs");
  const closed = new Set(), deleted = [];
  const client = { post: async (cmd, { oid }) => {
    if (cmd.endsWith("setStateClosedByBidAndOid")) {
      if (oid === "q" && !deleted.includes("l")) throw Object.assign(new Error("Question is currently in use."), { code: "uu-coursekit-maing02/question/setStateClosedByBidAndOid/questionIsInUse" });
      closed.add(oid);
    } else { assert.ok(closed.has(oid)); deleted.push(oid); }
    return {};
  } };
  const pair = (kind, oid) => [
    { id: `${oid}c`, label: `close ${oid}`, cmd: `${kind}/setStateClosedByBidAndOid`, key: `${kind}/${oid}`, deletes: `${kind}/${oid}`, dto: () => ({ bid: "b", oid }) },
    { id: `${oid}d`, label: `delete ${oid}`, cmd: `${kind}/deleteByBidAndOid`, key: `${kind}/${oid}`, deletes: `${kind}/${oid}`, dto: () => ({ bid: "b", oid }) },
  ];
  const r = await execute([...pair("question", "q"), ...pair("lesson", "l")], client);
  assert.equal(r.failed, null);
  assert.deepEqual(deleted, ["l", "q"]);
  assert.equal(r.done.length, 4);

  // used by something that stays: stops with the refusal
  const stays = { post: async (cmd) => { if (cmd.endsWith("setStateClosedByBidAndOid")) throw Object.assign(new Error("in use"), { code: "x/questionIsInUse" }); return {}; } };
  const r2 = await execute(pair("question", "q"), stays);
  assert.equal(r2.failed.op.id, "qc");
});

test("a new picture of a topic created by a stopped publish is uploaded, though the topic has a picture in uuCourseKit", () => {
  const oid = "6b12b5b690e5de48c6e988a5", key = `topic/${oid}`;
  const remoteTopic = { oid, name: { cs: "T" }, lessonOidList: [], state: "underConstruction", imageOid: "6b12bbf190e5de48c6e9b777" };
  const localTopic = { oid, name: { cs: "T" }, lessonOidList: [], state: "underConstruction", image: "assets/ab12cd-T-tile.png" };
  const m = (t) => ({ course: { oid: "c" }, block: {}, topic: { [oid]: t }, lesson: {}, knowledgeCard: {}, question: {}, test: {} });
  const changes = compare({ base: {}, local: m(localTopic), remote: m(remoteTopic), created: new Set([oid]) });
  assert.equal(changes.find((c) => c.key === key)?.status, "update");
  // the same picture already uploaded by the stopped publish: not again
  const again = compare({ base: {}, local: m(localTopic), remote: m(remoteTopic), created: new Set([oid]), sent: { [key]: hashOf(localTopic) } });
  assert.equal(again.find((c) => c.key === key), undefined);
});
