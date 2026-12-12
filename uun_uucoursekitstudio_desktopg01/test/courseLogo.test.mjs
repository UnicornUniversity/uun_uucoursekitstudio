import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, access } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { saveLogo, readLogo, setLogoLocal, logoChanges, discardLogoLocal, pruneLogoLocal, writeServerLogo, logoConflict, sameValue, mergeLogo, readServerLogo } from "../src/main/courseLogo.mjs";
import { createProject } from "../src/main/projects.mjs";
import { pull } from "../src/main/sync/pull.mjs";
import { remoteCourse, fakeClient, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";
import { createCourseKitClient } from "../src/main/courseKitClient.mjs";

const SERVER = { title: { cs: "Kurz", en: "Course" }, subtitle: { cs: "" }, spec: "course", background: { from: "#083da8", to: "#0094dd", direction: "bottomRight" },
  imageUri: "https://x/public/assets/default-logo.svg", textBackground: "dark", typeMap: { social: { logoUri: "https://x/s.png" } } };
const client = (logo = SERVER) => ({ getLogo: async () => structuredClone(logo), getBinary: async () => ({ type: "image/svg+xml", data: Buffer.from("<svg/>") }) });
async function course() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "cklogo-"));
  await mkdir(path.join(dir, ".studio"), { recursive: true });
  await saveLogo(dir, client());
  return dir;
}
const exists = (f) => access(f).then(() => true, () => false);

test("sameValue: empty strings and empty LSI equal null, LSI keys order does not matter", () => {
  assert.ok(sameValue({ cs: "" }, null));
  assert.ok(sameValue({ cs: "A", en: "" }, { cs: "A" }));
  assert.ok(sameValue({ en: "B", cs: "A" }, { cs: "A", en: "B" }));
  assert.ok(!sameValue({ cs: "A" }, { cs: "B" }));
  assert.ok(sameValue(undefined, ""));
});

test("saveLogo keeps the whole dtoOut, typeMap included", async () => {
  const dir = await course();
  const s = await readServerLogo(dir);
  assert.deepEqual(s.typeMap, SERVER.typeMap);
  assert.equal(s.textBackground, "dark");
  assert.equal(s.image, "logo.svg");
});

test("setLogoLocal keeps only changed editable fields; the same value as the server removes the edit", async () => {
  const dir = await course();
  let l = await setLogoLocal(dir, { title: { cs: "Nový", en: "Course" }, typeMap: { icon: {} } });
  assert.deepEqual(l.pending, ["title"], "typeMap is not editable");
  assert.equal(l.title.cs, "Nový");
  l = await setLogoLocal(dir, { title: SERVER.title });
  assert.deepEqual(l.pending, []);
  assert.equal(await exists(path.join(dir, ".studio", "logo.local.json")), false, "no edit, no file");
});

test("logoChanges: changed fields, a removed one as null", async () => {
  const dir = await course();
  await setLogoLocal(dir, { textBackground: "light", imageUri: null });
  const ch = await logoChanges(dir);
  assert.deepEqual(ch.fields.sort(), ["imageUri", "textBackground"]);
  assert.deepEqual(ch.dtoIn, { textBackground: "light", imageUri: null });
  await discardLogoLocal(dir);
  assert.equal(await logoChanges(dir), null);
});

test("readLogo: a changed picture is shown from its address, an unchanged one from the copy", async () => {
  const dir = await course();
  assert.match((await readLogo(dir)).imageUrl, /^data:image\/svg\+xml;base64,/);
  await setLogoLocal(dir, { imageUri: "https://y/own.png" });
  assert.equal((await readLogo(dir)).imageUrl, "https://y/own.png");
  await setLogoLocal(dir, { imageUri: null });
  assert.equal((await readLogo(dir)).imageUrl, null);
});

test("logoConflict: a field edited here that changed on the server since", () => {
  const prev = SERVER, now = { ...SERVER, title: { cs: "Jinak" } };
  assert.deepEqual(logoConflict(prev, now, { title: { cs: "Moje" }, textBackground: "light" }), ["title"]);
  assert.deepEqual(logoConflict(prev, now, null), []);
  assert.deepEqual(logoConflict(null, now, { title: { cs: "Moje" } }), []);
});

test("mergeLogo: null in the edit removes the field", () => {
  const m = mergeLogo(SERVER, { imageUri: null, textBackground: "light" });
  assert.equal("imageUri" in m, false);
  assert.equal(m.textBackground, "light");
});

test("pull keeps the edits of the logo and reports a field changed on both sides", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "cklogopull-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const c = fakeClient(remoteCourse());
  await pull({ dir: p.dir, client: c });
  await setLogoLocal(p.dir, { title: { cs: "Moje" }, textBackground: "light" });
  const base = await c.getLogo();
  c.getLogo = async () => ({ ...base, title: { cs: "Jejich" } });
  const r = await pull({ dir: p.dir, client: c });
  assert.deepEqual(r.logoConflict, ["title"]);
  const l = await readLogo(p.dir);
  assert.equal(l.title.cs, "Moje", "the edit wins");
  assert.deepEqual(l.pending.sort(), ["textBackground", "title"]);
  c.getLogo = async () => ({ ...base, title: { cs: "Moje" } });
  const r2 = await pull({ dir: p.dir, client: c });
  assert.deepEqual(r2.logoConflict, []);
  assert.deepEqual((await readLogo(p.dir)).pending, ["textBackground"], "uuCourseKit has the title now: no longer an edit");
});

test("client: setLogo posts the fields, setProductLogo sends a PNG as multipart", async () => {
  const sent = [];
  const fetch = async (url, init) => { sent.push({ url, init }); return new Response(JSON.stringify({ uuAppErrorMap: {} }), { status: 200 }); };
  const base = "https://uuapp.plus4u.net/uu-coursekit-maing02/b8f667b40a6134f85ba3b9d4bddc916f";
  const c = createCourseKitClient({ baseUri: base, token: async () => "T", fetch });
  await c.setLogo({ textBackground: "light", imageUri: null });
  assert.equal(sent[0].url, `${base}/sys/uuAppWorkspace/productInfo/setLogo`);
  assert.equal(sent[0].init.method, "POST");
  assert.deepEqual(JSON.parse(sent[0].init.body), { textBackground: "light", imageUri: null });
  await c.setProductLogo("icon", Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  assert.equal(sent[1].url, `${base}/sys/uuAppWorkspace/productLogo/set`);
  assert.match(sent[1].init.headers["Content-Type"], /^multipart\/form-data; boundary=/);
  const body = Buffer.from(sent[1].init.body).toString("latin1");
  assert.match(body, /name="type"\r\n\r\nicon/);
  assert.match(body, /name="language"\r\n\r\nen/);
  assert.match(body, /name="logo"; filename="icon\.png"/);
});

test("pruneLogoLocal drops only the edits uuCourseKit has now; writeServerLogo replaces the server copy", async () => {
  const dir = await course();
  await setLogoLocal(dir, { textBackground: "light", subtitle: { cs: "Jiný" } });
  await pruneLogoLocal(dir);
  assert.deepEqual((await readLogo(dir)).pending.sort(), ["subtitle", "textBackground"], "nothing changed in uuCourseKit");
  await writeServerLogo(dir, { ...(await readServerLogo(dir)), textBackground: "light" });
  await pruneLogoLocal(dir);
  assert.deepEqual((await readLogo(dir)).pending, ["subtitle"]);
  assert.equal((await readServerLogo(dir)).textBackground, "light");
});

test("setLogoLocal / pruneLogoLocal / discardLogoLocal are serialized per course: interleaved edits are not lost", async () => {
  const dir = await course();
  // not awaited one by one: a debounced logoSet of the card and a generated picture arriving at the same time
  await Promise.all([
    setLogoLocal(dir, { textBackground: "light" }),
    setLogoLocal(dir, { imageUri: "data:image/png;base64,AAAA" }),
    setLogoLocal(dir, { subtitle: { cs: "Podnadpis" } }),
    pruneLogoLocal(dir),
  ]);
  assert.deepEqual((await readLogo(dir)).pending.sort(), ["imageUri", "subtitle", "textBackground"]);
  // a discard queued after an edit runs after it
  await Promise.all([setLogoLocal(dir, { title: { cs: "Jiný" } }), discardLogoLocal(dir)]);
  assert.deepEqual((await readLogo(dir)).pending, []);
});
