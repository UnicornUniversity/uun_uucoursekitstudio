import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createProject } from "../src/main/projects.mjs";
import { pull } from "../src/main/sync/pull.mjs";
import { publishCourse, previewPublish } from "../src/main/sync/publish.mjs";
import { publishLogo, typesToRender } from "../src/main/sync/publishLogo.mjs";
import { setLogoLocal, readLogo, readServerLogo, discardLogoLocal } from "../src/main/courseLogo.mjs";
import { remoteCourse, fakeClient, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";

async function downloaded() {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckpublogo-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const c = fakeClient(remoteCourse());
  let server = await c.getLogo();
  c.getLogo = async () => structuredClone(server);
  c.sent = [];
  c.setLogo = async (dto) => { c.sent.push(["setLogo", dto]); server = { ...server, ...dto }; for (const [k, v] of Object.entries(dto)) if (v == null) delete server[k]; return {}; };
  c.setProductLogo = async (type, png) => { c.sent.push(["setProductLogo", type, png.length]); return {}; };
  await pull({ dir: p.dir, client: c });
  return { dir: p.dir, c };
}
const render = async (logo, types) => Object.fromEntries(types.map((t) => [t, Buffer.from([1, 2, 3])]));

test("typesToRender: a type with its own picture is not generated", () => {
  assert.deepEqual(typesToRender({}), ["social", "icon"]);
  assert.deepEqual(typesToRender({ typeMap: { social: { logoUri: "https://x/s.png" } } }), ["icon"]);
});

test("publishLogo: sends the difference, uploads the pictures, the edits are gone and the logo is downloaded again", async () => {
  const { dir, c } = await downloaded();
  assert.equal(await publishLogo({ dir, client: c, renderLogo: render }), null, "nothing waits");
  await setLogoLocal(dir, { textBackground: "light" });
  const r = await publishLogo({ dir, client: c, renderLogo: render });
  assert.equal(r.ok, true);
  assert.deepEqual(c.sent, [["setLogo", { textBackground: "light" }], ["setProductLogo", "social", 3], ["setProductLogo", "icon", 3]]);
  const l = await readLogo(dir);
  assert.deepEqual(l.pending, []);
  assert.equal(l.textBackground, "light");
});

test("publishLogo: refused by uuCourseKit → the edit stays, the reason is told", async () => {
  const { dir, c } = await downloaded();
  c.setLogo = async () => { throw Object.assign(new Error("sys/uuAppWorkspace/productInfo/setLogo: denied"), { status: 403, code: "uu-appg01/authorization/accessDenied" }); };
  await setLogoLocal(dir, { textBackground: "light" });
  const r = await publishLogo({ dir, client: c, renderLogo: render });
  assert.equal(r.ok, false);
  assert.equal(r.denied, true);
  assert.deepEqual((await readLogo(dir)).pending, ["textBackground"]);
});

test("publishLogo: the settings saved but a picture not → ok with images.ok false; the edit is published", async () => {
  const { dir, c } = await downloaded();
  await setLogoLocal(dir, { textBackground: "light" });
  const r = await publishLogo({ dir, client: c, renderLogo: async () => { throw new Error("no window"); } });
  assert.equal(r.ok, true);
  assert.equal(r.images.ok, false);
  assert.match(r.images.error, /no window/);
  assert.deepEqual((await readLogo(dir)).pending, []);
});

test("previewPublish lists the logo; publishCourse with only the logo publishes it", async () => {
  const { dir, c } = await downloaded();
  await setLogoLocal(dir, { title: { cs: "Jiný název" } });
  const pre = await previewPublish({ dir, client: c });
  assert.deepEqual(pre.logo, { fields: ["title"] });
  assert.ok(pre.ops.some((o) => o.id === "logo" && o.key === "logo"));
  assert.equal(pre.plan.some((o) => o.id === "logo"), false, "not an operation of the content");
  const r = await publishCourse({ dir, client: c, renderLogo: render });
  assert.equal(r.ok, true);
  assert.equal(r.logo.ok, true);
  assert.equal(r.nothing, undefined);
  assert.deepEqual((await readLogo(dir)).pending, []);
});

test("publishLogo: an internal failure (not in the client calls) is contained: ok false, no throw", async () => {
  const { c } = await downloaded();
  const r = await publishLogo({ dir: null, client: c, renderLogo: render });
  assert.equal(r.ok, false);
  assert.ok(r.error);
});

test("publishCourse: a logo the server answers with an unexpected error leaves the content result intact", async () => {
  const { dir, c } = await downloaded();
  await setLogoLocal(dir, { textBackground: "light" });
  c.setLogo = async () => { throw new TypeError("boom"); };
  const r = await publishCourse({ dir, client: c, renderLogo: render });
  assert.equal(r.logo.ok, false);
  assert.match(r.logo.error, /boom/);
  assert.deepEqual((await readLogo(dir)).pending, ["textBackground"]);
});

test("publishCourse: `only` without logo does not publish it; only: [logo] does", async () => {
  const { dir, c } = await downloaded();
  await setLogoLocal(dir, { textBackground: "light" });
  const r1 = await publishCourse({ dir, client: c, renderLogo: render, only: ["course"] });
  assert.equal(c.sent.some((x) => x[0] === "setLogo"), false);
  assert.ok(!r1.logo);
  const r2 = await publishCourse({ dir, client: c, renderLogo: render, only: ["logo"] });
  assert.equal(r2.logo.ok, true);
  assert.equal(c.sent.some((x) => x[0] === "setLogo"), true);
});

test("previewPublish: a partial selection lists the logo op only when it is picked", async () => {
  const { dir, c } = await downloaded();
  await setLogoLocal(dir, { textBackground: "light" });
  const none = await previewPublish({ dir, client: c, only: [] });
  assert.ok(none.logo, "the card is still shown");
  assert.equal(none.ops.some((o) => o.id === "logo"), false);
  const picked = await previewPublish({ dir, client: c, only: ["logo"] });
  assert.ok(picked.ops.some((o) => o.id === "logo"));
  const all = await previewPublish({ dir, client: c });
  assert.ok(all.ops.some((o) => o.id === "logo"));
});

test("publishLogo: an edit made while setLogo runs stays an edit; only what went out is dropped", async () => {
  const { dir, c } = await downloaded();
  await setLogoLocal(dir, { textBackground: "light" });
  const send = c.setLogo;
  c.setLogo = async (dto) => { await setLogoLocal(dir, { subtitle: { cs: "Nový podnadpis" } }); return send(dto); };
  const r = await publishLogo({ dir, client: c, renderLogo: render });
  assert.equal(r.ok, true);
  assert.deepEqual(c.sent[0], ["setLogo", { textBackground: "light" }]);
  const l = await readLogo(dir);
  assert.deepEqual(l.pending, ["subtitle"]);
  assert.equal(l.subtitle.cs, "Nový podnadpis");
  assert.equal(l.textBackground, "light");
});

test("publishLogo: the refresh after setLogo fails → logo.json has what was sent, no edit is left", async () => {
  const { dir, c } = await downloaded();
  await setLogoLocal(dir, { textBackground: "light", imageUri: "https://x/new.png" });
  c.getLogo = async () => { throw new Error("offline"); };
  const r = await publishLogo({ dir, client: c, renderLogo: render });
  assert.equal(r.ok, true);
  const s = await readServerLogo(dir);
  assert.equal(s.textBackground, "light");
  assert.equal(s.imageUri, "https://x/new.png");
  assert.equal(s.image, null, "the downloaded copy belonged to the old picture");
  assert.deepEqual((await readLogo(dir)).pending, []);
});

test("publishLogo: setLogo refuses a data: picture → sent again once without it; the rest is published, the picture stays an edit", async () => {
  const { dir, c } = await downloaded();
  const real = c.setLogo;
  c.setLogo = async (dto) => { if (/^data:/.test(dto.imageUri ?? "")) { c.sent.push(["refused", Object.keys(dto)]); throw new Error("invalid dtoIn: imageUri"); } return real(dto); };
  await setLogoLocal(dir, { textBackground: "light", imageUri: "data:image/png;base64,AAAA" });
  const r = await publishLogo({ dir, client: c, renderLogo: render });
  assert.equal(r.ok, true);
  assert.equal(r.imageRefused, true);
  assert.deepEqual(r.fields, ["textBackground"], "only what was sent");
  assert.match(r.imageError, /invalid dtoIn/);
  assert.match(r.message, /obrázek|picture/i);
  assert.deepEqual(c.sent.slice(0, 2), [["refused", ["textBackground", "imageUri"]], ["setLogo", { textBackground: "light" }]]);
  const l = await readLogo(dir);
  assert.equal(l.textBackground, "light");
  assert.deepEqual(l.pending, ["imageUri"], "the picture waits, the published field does not");
  assert.match(l.imageUri, /^data:/);
});

test("publishLogo: the retry without the picture fails too → the original error, all edits stay", async () => {
  const { dir, c } = await downloaded();
  let n = 0;
  c.setLogo = async (dto) => { n++; throw new Error(dto.imageUri ? "first: picture too large" : "second: something else"); };
  await setLogoLocal(dir, { textBackground: "light", imageUri: "data:image/png;base64,AAAA" });
  const r = await publishLogo({ dir, client: c, renderLogo: render });
  assert.equal(n, 2);
  assert.equal(r.ok, false);
  assert.match(r.error, /first: picture too large/);
  assert.deepEqual((await readLogo(dir)).pending.sort(), ["imageUri", "textBackground"]);
});

test("publishLogo: no retry when the picture is an address or the only change is the data: picture", async () => {
  const { dir, c } = await downloaded();
  let n = 0;
  c.setLogo = async () => { n++; throw new Error("refused"); };
  await setLogoLocal(dir, { imageUri: "https://x/a.png", textBackground: "light" });
  assert.equal((await publishLogo({ dir, client: c, renderLogo: render })).ok, false);
  assert.equal(n, 1);
  await discardLogoLocal(dir);
  await setLogoLocal(dir, { imageUri: "data:image/png;base64,AAAA" });
  n = 0;
  const r = await publishLogo({ dir, client: c, renderLogo: render });
  assert.equal(r.ok, false);
  assert.equal(n, 1, "nothing else to send");
});
