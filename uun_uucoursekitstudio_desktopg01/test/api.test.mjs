import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, realpath } from "node:fs/promises";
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
  assert.match(await api["course:rules"](dir), /## Obecné/);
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

test("a course whose branch config has no name takes the name of its logo; linking without a name does not fail", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckpeek-"));
  const remote = remoteCourse();
  const client = fakeClient(remote);
  const loadBranch = client.loadBranch;
  client.loadBranch = async (bid) => { const r = structuredClone(await loadBranch(bid)); r.data.branchConfig.data.name = null; return r; };
  client.getLogo = async () => ({ title: { cs: "Staré pověsti české" } });
  const api = createApi({ root, auth: { status: async () => ({ signedIn: true }) }, clientFor: () => client });
  assert.equal((await api["projects:peek"](URL_WITH_BID)).courseName, "Staré pověsti české");
  const p = await api["projects:create"]({ name: "", courseUrl: URL_WITH_BID });
  assert.ok(p.name, "the project gets a name even when none was given");
});

test("the journal: a download, edits (merged while typing), undo, and putting a change back", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckjournal-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const api = createApi({ root, auth: { status: async () => ({ signedIn: true, name: "Autor", uuIdentity: "1-1" }) }, clientFor: () => fakeClient(remoteCourse()) });
  const dir = p.dir;
  await api["course:pull"](dir);
  let j = await api["journal:list"](dir);
  assert.deepEqual(j.entries.map((e) => e.source), ["pull"]);
  assert.ok(j.entries[0].items.length > 3, "the first download brings the whole course");
  assert.deepEqual(j.entries[0].by, { name: "Autor", uuIdentity: "1-1" });
  assert.ok(j.snapshots.some((s) => s.kind === "pull"));

  const key = `question/${OID.q1}`;
  const q = (await api["course:entity"](dir, key)).data;
  await api["course:mutate"](dir, "updateEntity", key, { ...q, name: { cs: "První" } });
  await api["course:mutate"](dir, "updateEntity", key, { ...q, name: { cs: "Druhý" } });
  j = await api["journal:list"](dir);
  assert.deepEqual(j.entries.map((e) => e.source), ["edit", "pull"], "two saves of one item while typing: one entry");
  const edit = j.entries[0];
  assert.deepEqual(edit.items.map((i) => i.key), [key]);
  assert.equal(await api["journal:groupEntry"](dir, edit.group), edit.id, "the entry of a group is found (the chat links to the entry of a request)");
  assert.equal(await api["journal:groupEntry"](dir, "agent:none"), null);
  assert.ok(edit.items[0].fields.includes("name.cs"));
  assert.ok(edit.items[0].lessons.includes(OID.lesson1));
  const d = await api["journal:entry"](dir, edit.id, key);
  assert.deepEqual(d.before.name, q.name);
  assert.equal(d.after.name.cs, "Druhý");

  await api["course:undo"](dir);
  j = await api["journal:list"](dir);
  assert.equal(j.entries[0].source, "undo");
  assert.equal((await api["course:entity"](dir, key)).data.name.cs, "První");

  // the edit is not the last state of the item any more: putting it back needs force
  const r = await api["journal:revert"](dir, edit.id, [key]);
  assert.deepEqual(r.conflicts, [key]);
  assert.equal((await api["journal:revert"](dir, edit.id, [key], { force: true })).restored, 1);
  assert.deepEqual((await api["course:entity"](dir, key)).data.name, q.name);
  j = await api["journal:list"](dir);
  assert.equal(j.entries[0].source, "restore");
  assert.ok((await api["snapshots:list"](dir)).some((s) => s.kind === "before-restore"));
  // restoring a version (the state after an entry)
  assert.equal((await api["journal:revert"](dir, edit.id, [key], { which: "after" })).restored, 1);
  assert.equal((await api["course:entity"](dir, key)).data.name.cs, "Druhý");

  const one = await api["journal:list"](dir, { keys: [key] });
  assert.ok(one.entries.every((e) => e.items.every((i) => i.key === key)));
  assert.deepEqual(one.snapshots, []);
});

test("logo: an edit waits, Discard takes it back", async () => {
  const { api, dir } = await setup();
  let l = await api["course:logoSet"](dir, { textBackground: "light" });
  assert.deepEqual(l.pending, ["textBackground"]);
  assert.equal((await api["course:logo"](dir)).textBackground, "light");
  l = await api["course:logoDiscard"](dir);
  assert.deepEqual(l.pending, []);
});

test("logo: a download and a publish with the logo tell the window (course:logoChanged, the real path)", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckapi-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const events = [];
  const client = fakeClient(remoteCourse());
  client.setLogo = async () => ({});
  const api = createApi({ root, auth: { status: async () => ({ signedIn: true }) }, emit: (name, data) => events.push([name, data?.dir]), clientFor: () => client });
  await api["course:pull"](p.dir);
  const real = await realpath(p.dir);
  assert.ok(events.some(([n, d]) => n === "course:logoChanged" && d === real), "after a download");
  await api["course:logoSet"](p.dir, { textBackground: "light" });
  events.length = 0;
  const r = await api["publish:run"](p.dir, {}, { only: ["logo"] });
  assert.equal(r.logo?.ok, true);
  assert.ok(events.some(([n, d]) => n === "course:logoChanged" && d === real), "after a publish of the logo");
});

test("logo: course:logoGenerate sets the generated picture as an edit and tells the window; without a model a message", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckapi-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const events = [];
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(500, 3)]);
  const { writeFile, mkdir } = await import("node:fs/promises");
  const images = { reset() {}, generate: async (dir, { name }) => { await mkdir(path.join(dir, "assets"), { recursive: true }); await writeFile(path.join(dir, "assets", `${name}.png`), png); return { file: `assets/${name}.png` }; }, fitLogo: async (buf) => buf };
  const api = createApi({ root, setup: { images, channels: {} }, auth: { status: async () => ({ signedIn: true }) }, emit: (name, data) => events.push([name, data?.dir]), clientFor: () => fakeClient(remoteCourse()) });
  await api["course:pull"](p.dir);
  events.length = 0;
  const r = await api["course:logoGenerate"](p.dir, { extra: "anténa" });
  assert.equal(r.ok, true, r.message);
  assert.deepEqual(r.logo.pending, ["imageUri"]);
  assert.match(r.logo.imageUrl, /^data:image\/svg\+xml;base64,/);
  assert.ok(events.some(([n]) => n === "course:logoChanged"));
  const bare = createApi({ root, auth: { status: async () => ({ signedIn: true }) }, clientFor: () => fakeClient(remoteCourse()) });
  const none = await bare["course:logoGenerate"](p.dir, {});
  assert.equal(none.ok, false);
  assert.equal(none.message, "Generování obrázků není v této aplikaci k dispozici.", "in the language of the app (Czech until the window says otherwise)");
  assert.deepEqual(none.logo.pending, ["imageUri"], "the logo as it is");
});

test("logo: course:logoGenerate takes null options, caps the wish, makes each request a new prompt and says when the picture was reused", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckapi-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(500, 3)]);
  const { writeFile, mkdir } = await import("node:fs/promises");
  const prompts = [];
  let reused = false;
  const images = { reset() {}, generate: async (dir, { prompt, name }) => { prompts.push(prompt); await mkdir(path.join(dir, "assets"), { recursive: true }); await writeFile(path.join(dir, "assets", `${name}.png`), png); return { file: `assets/${name}.png`, reused }; }, fitLogo: async (buf) => buf };
  const api = createApi({ root, setup: { images, channels: {} }, auth: { status: async () => ({ signedIn: true }) }, clientFor: () => fakeClient(remoteCourse()) });
  await api["course:pull"](p.dir);
  const a = await api["course:logoGenerate"](p.dir, null);
  assert.equal(a.ok, true, a.message);
  assert.equal(a.reused, false);
  await api["course:logoGenerate"](p.dir, { extra: "y".repeat(5000) });
  assert.notEqual(prompts[0].replace(/Variant \S+/, ""), prompts[0], "a variation in the prompt");
  assert.ok(!prompts[1].includes("y".repeat(301)) && prompts[1].includes("y".repeat(300)), "the wish capped at 300 characters");
  reused = true;
  const c = await api["course:logoGenerate"](p.dir, {});
  assert.equal(c.reused, true);
  // the image generator throws (an error of OpenAI): a message, not a throw
  images.generate = async () => { throw new Error("OpenAI returned 500."); };
  const e = await api["course:logoGenerate"](p.dir, {});
  assert.equal(e.ok, false);
  assert.match(e.message, /Obrázek se nepodařilo vygenerovat: OpenAI returned 500/);
});
