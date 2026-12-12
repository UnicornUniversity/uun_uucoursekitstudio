import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { generateLogoPicture, LOGO_PICTURE, shortImageUri } from "../src/main/logoPicture.mjs";
import { readLogo, logoChanges, discardLogoLocal, saveLogo, pruneLogoLocal, logoConflict, readServerLogo } from "../src/main/courseLogo.mjs";
import { logoPicturePrompt } from "../src/main/imagePrompt.mjs";
import { createProject } from "../src/main/projects.mjs";
import { pull } from "../src/main/sync/pull.mjs";
import { fakeClient, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";

const PNG = (n = 200) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(n, 7)]);
async function course() {
  const root = await mkdtemp(path.join(os.tmpdir(), "cklogopic-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  await pull({ dir: p.dir, client: fakeClient() });
  return p.dir;
}
/** A fake image generator: writes the picture into assets/ as the real one does, remembers the prompts. */
function fakeImages({ bytes = PNG(), fitLogo } = {}) {
  const prompts = [];
  return {
    prompts,
    generate: async (dir, { prompt, name }) => { prompts.push(prompt); await mkdir(path.join(dir, "assets"), { recursive: true }); await writeFile(path.join(dir, "assets", `${name}.png`), bytes); return { file: `assets/${name}.png` }; },
    ...(fitLogo ? { fitLogo } : {}),
  };
}

test("generateLogoPicture: the picture becomes a local edit of the logo (a data URL), saved in .studio/logo-picture.png", async () => {
  const dir = await course();
  const images = fakeImages({ fitLogo: async (buf, { size }) => { assert.equal(size, LOGO_PICTURE.size); return PNG(300); } });
  const r = await generateLogoPicture(dir, { extra: "anténa LoRa", rules: ["Barvy kurzu: modrá a oranžová."], lang: "cs", images });
  assert.equal(r.ok, true, r.message);
  assert.match(r.logo.imageUri, /^data:image\/png;base64,/);
  assert.equal(r.logo.imageUrl, r.logo.imageUri, "the window shows the data URL");
  assert.deepEqual(r.logo.pending, ["imageUri"]);
  assert.deepEqual(await readFile(path.join(dir, ".studio", "logo-picture.png")), PNG(300));
  assert.match(images.prompts[0], /Matematika 6/);
  assert.match(images.prompts[0], /anténa LoRa/);
  assert.match(images.prompts[0], /modrá a oranžová/);
  assert.match(images.prompts[0], /#083da8/, "the colours of the logo background");
  // publishing sends it by setLogo; taking back the logo changes drops it
  assert.deepEqual((await logoChanges(dir)).fields, ["imageUri"]);
  await discardLogoLocal(dir);
  assert.match((await readLogo(dir)).imageUri, /default-logo\.svg$/);
});

test("generateLogoPicture: a picture over the size cap is made smaller, one that never fits is refused", async () => {
  const dir = await course();
  const sizes = [];
  let r = await generateLogoPicture(dir, { images: fakeImages({ fitLogo: async (buf, { size }) => { sizes.push(size); return PNG(size >= 192 ? 90 * 1024 : 40 * 1024); } }) });
  assert.equal(r.ok, true);
  assert.deepEqual(sizes, [256, 224, 192, 160]);
  assert.ok((await readFile(path.join(dir, ".studio", "logo-picture.png"))).length <= LOGO_PICTURE.maxBytes);
  r = await generateLogoPicture(dir, { images: fakeImages({ fitLogo: async () => PNG(100 * 1024) }) });
  assert.equal(r.ok, false);
  assert.match(r.message, /too large/);
  // without fitLogo (no nativeImage) a large raw picture is refused too
  r = await generateLogoPicture(dir, { images: fakeImages({ bytes: PNG(LOGO_PICTURE.maxBytes + 10) }) });
  assert.equal(r.ok, false);
});

test("generateLogoPicture: without an image model, switched off, or before the download, a message and no change", async () => {
  const dir = await course();
  assert.deepEqual(await generateLogoPicture(dir, { images: null }), { ok: false, message: "Picture generation is not available in this app." });
  const off = await generateLogoPicture(dir, { images: { generate: async () => ({ message: "Picture generation is switched off." }) } });
  assert.equal(off.ok, false);
  assert.match(off.message, /switched off/);
  assert.deepEqual((await readLogo(dir)).pending, []);
  const none = await mkdtemp(path.join(os.tmpdir(), "cklogopic-none-"));
  assert.match((await generateLogoPicture(none, { images: fakeImages() })).message, /download the course first/);
});

test("a data: picture survives a download: the same in uuCourseKit ends the edit, a changed picture there is a conflict", async () => {
  const dir = await course();
  const r = await generateLogoPicture(dir, { images: fakeImages({ fitLogo: async () => PNG(500) }) });
  const uri = r.logo.imageUri;
  const prev = await readServerLogo(dir);
  // uuCourseKit took the data URL as it is (fetch reads a data: URL as the picture)
  const base = await fakeClient().getLogo();
  await saveLogo(dir, { getLogo: async () => ({ ...base, imageUri: uri }), getBinary: async (u) => { const res = await fetch(u); return { type: res.headers.get("content-type"), data: Buffer.from(await res.arrayBuffer()) }; } });
  await pruneLogoLocal(dir);
  const l = await readLogo(dir);
  assert.deepEqual(l.pending, []);
  assert.match(l.imageUrl, /^data:image\/png;base64,/);
  // an edit of the picture here while uuCourseKit changed it too: the edit wins and is reported
  await generateLogoPicture(dir, { images: fakeImages({ bytes: PNG(77) }) });
  const now = await readServerLogo(dir);
  assert.deepEqual(logoConflict(prev, { ...now, imageUri: "https://x/other.png" }, { imageUri: "data:image/png;base64,AAAA" }), ["imageUri"]);
});

test("logoPicturePrompt: a square emblem on white, readable small, no text", () => {
  const p = logoPicturePrompt({ course: { name: { cs: "Bezdrátové IoT sítě" } }, topic: { a: { name: { cs: "LoRaWAN" } } } }, { lang: "cs", rules: [] });
  assert.match(p, /Bezdrátové IoT sítě/);
  assert.match(p, /LoRaWAN/);
  assert.match(p, /32 × 32/);
  assert.match(p, /white background/);
  assert.match(p, /No text/);
});

test("shortImageUri: a data URL is shortened for the agent, an address stays", () => {
  assert.equal(shortImageUri("https://x/a.svg"), "https://x/a.svg");
  assert.match(shortImageUri(`data:image/png;base64,${"A".repeat(4096)}`), /^data:image\/png \(a picture generated here, 3 kB\)$/);
  assert.equal(shortImageUri(null), null);
});
