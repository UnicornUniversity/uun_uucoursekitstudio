import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeCourse, entityMap, hashOf } from "../src/main/courseModel/normalize.mjs";
import * as E from "../src/main/courseModel/edit.mjs";
import { compare, planOps } from "../src/main/sync/publish.mjs";
import { remoteCourse, OID, BID } from "./fixtures/remoteCourse.mjs";

const model = () => { const r = remoteCourse(); return normalizeCourse({ branch: r.branch, structure: r.structure, lessonContents: Object.values(r.lessonContents), tests: r.tests }).model; };
const baseOf = (m) => Object.fromEntries(Object.entries(entityMap(m)).map(([k, e]) => [k, { hash: hashOf(e) }]));

test("setStates: one entity, a subtree, filtered by kind and by the current state", () => {
  const m = model();
  const block = m.course.blockOidList[0];
  assert.deepEqual(E.setStates(m, [`lesson/${OID.lesson2}`], "onReview"), [`lesson/${OID.lesson2}`]);
  const all = E.subtreeKeys(m, `block/${block}`);
  assert.ok(all.length > 3 && all[0] === `block/${block}`);
  const lessons = E.setStates(m, [`block/${block}`], "onReview", { withContent: true, kinds: ["lesson"] });
  assert.ok(lessons.every((k) => k.startsWith("lesson/")));
  assert.ok(!lessons.includes(`lesson/${OID.lesson2}`), "already in the state: not changed");
  const pub = E.setStates(m, ["course"], "published", { withContent: true, from: ["onReview"] });
  assert.ok(pub.includes(`lesson/${OID.lesson2}`) && pub.every((k) => k.startsWith("lesson/")));
  assert.throws(() => E.setStates(m, ["course"], "published"), /course itself/);
  assert.throws(() => E.setStates(m, [`lesson/${OID.lesson2}`], "closed"), /cannot be set/);
  assert.equal(E.stateSummary(m).lesson.published >= 1, true);
});

test("publish: a changed state is set with setStateByBidAndOid, without an update when nothing else changed", () => {
  const base = model(), local = structuredClone(base);
  E.setStates(local, [`lesson/${OID.lesson2}`], "passive");
  local.question[OID.q1].state = "onReview"; local.question[OID.q1].name = { cs: "Nové" };
  const { ops } = planOps({ changes: compare({ base: baseOf(base), local, remote: structuredClone(base) }), local, bid: BID });
  const lesson = ops.filter((o) => o.key === `lesson/${OID.lesson2}`);
  assert.deepEqual(lesson.map((o) => o.cmd), ["lesson/setStateByBidAndOid"]);
  assert.deepEqual(lesson[0].dto({}), { bid: BID, oid: OID.lesson2, state: "passive" });
  assert.deepEqual(ops.filter((o) => o.key === `question/${OID.q1}`).map((o) => o.cmd), ["question/updateByBidAndOid", "question/setStateByBidAndOid"]);
});

test("course languages: a language taken out is no longer published nor primary", () => {
  const m = model();
  E.updateEntity(m, "course", { ...m.course, languages: ["cs"], publishedLanguages: ["en", "cs"], primaryLanguage: "en" });
  assert.deepEqual(m.course.publishedLanguages, ["cs"]);
  assert.equal(m.course.primaryLanguage, "cs");
});
