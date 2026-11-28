import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createApi } from "../src/main/api.mjs";
import { createProject } from "../src/main/projects.mjs";
import { remoteCourse, fakeClient, OID, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";

async function setup() {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckapi-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const api = createApi({ root, auth: { status: async () => ({ signedIn: true }) }, clientFor: () => fakeClient(remoteCourse()) });
  await api["course:pull"](p.dir);
  return { api, dir: p.dir, root };
}

test("mutate writes only what changed and reports validation", async () => {
  const { api, dir } = await setup();
  const r = await api["course:mutate"](dir, "addQuestion", OID.lesson3, "T03");
  assert.match(r.result, /^local:/);
  assert.deepEqual(r.changed.sort(), [`lesson/${OID.lesson3}`, `question/${r.result}`].sort());
  assert.deepEqual(r.issues, {});
  const lesson = await api["course:lesson"](dir, OID.lesson3);
  assert.equal(lesson.items.at(-1).data.type, "T03");
  assert.ok((await readdir(path.join(dir, "questions"))).includes(`local-${r.result.slice(6)}.json`));
  const bad = await api["course:mutate"](dir, "updateEntity", `question/${r.result}`, { ...lesson.items.at(-1).data, answerList: [{ cs: "jen jedna" }] });
  assert.ok(bad.issues[`question/${r.result}`], "an invalid draft is saved but reported");
  const del = await api["course:mutate"](dir, "removeStructure", "topic", OID.topic2);
  assert.ok(del.removed.includes(`lesson/${OID.lesson3}`));
  await assert.rejects(api["course:mutate"](dir, "eval", "x"), /Unknown change/);
});

test("rules round-trip and paths outside the projects folder are refused", async () => {
  const { api, dir } = await setup();
  assert.match(await api["course:rules"](dir), /Cílová skupina/);
  await api["course:setRules"](dir, "# Pravidla\n- věk 10–11 let");
  assert.equal(await api["course:rules"](dir), "# Pravidla\n- věk 10–11 let");
  await assert.rejects(api["course:rules"](os.tmpdir()), /not a project/);
  await assert.rejects(api["course:open"](path.join(dir, "..", "..")), /not a project/);
});

test("the name of a new project comes from the course", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckpeek-"));
  const api = createApi({ root, auth: { status: async () => ({ signedIn: true }) }, clientFor: () => fakeClient(remoteCourse()) });
  const p = await api["projects:peek"](URL_WITH_BID);
  assert.equal(p.courseName, "Matematika 6");
  assert.equal(p.branchName, "Testovací větev");
  assert.equal(p.primaryLanguage, "cs");
});
