import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, access } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { generateLogoPicture, LOGO_PICTURE, LOGO_WISH_MAX, shortImageUri, logoPictureMessage } from "../src/main/logoPicture.mjs";
import { setUiLang } from "@uun/uustudio-core/uiLang";
import { readLogo, logoChanges, discardLogoLocal, saveLogo, pruneLogoLocal, logoConflict, readServerLogo } from "../src/main/courseLogo.mjs";
import { logoPicturePrompt, logoContrast } from "../src/main/imagePrompt.mjs";
import { createProject } from "../src/main/projects.mjs";
import { pull } from "../src/main/sync/pull.mjs";
import { fakeClient, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";

const exists = (f) => access(f).then(() => true, () => false);
const PNG = (n = 200) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(n, 7)]);
async function course() {
  const root = await mkdtemp(path.join(os.tmpdir(), "cklogopic-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  await pull({ dir: p.dir, client: fakeClient() });
  return p.dir;
}
/** A fake image generator: writes the picture into assets/ as the real one does, remembers the prompts. */
function fakeImages({ bytes = PNG(), fitLogo, reused = false, wait = null } = {}) {
  const prompts = [];
  return {
    prompts,
    generate: async (dir, { prompt, name }) => { prompts.push(prompt); if (wait) await wait; await mkdir(path.join(dir, "assets"), { recursive: true }); await writeFile(path.join(dir, "assets", `${name}.png`), bytes); return { file: `assets/${name}.png`, ...(reused ? { reused } : {}) }; },
    ...(fitLogo ? { fitLogo } : {}),
  };
}

test("generateLogoPicture: the picture becomes a local edit of the logo (a data URL), the only copy: the full-size picture is deleted", async () => {
  const dir = await course();
  const images = fakeImages({ fitLogo: async (buf, { size }) => { assert.equal(size, LOGO_PICTURE.size); return PNG(300); } });
  const r = await generateLogoPicture(dir, { extra: "anténa LoRa", rules: ["Barvy kurzu: modrá a oranžová."], lang: "cs", images });
  assert.equal(r.ok, true, r.message);
  // an SVG around the PNG: Plus4U stretches the picture of the 16x9 tile to its box (64 × the height left), an SVG keeps its proportions
  assert.match(r.logo.imageUri, /^data:image\/svg\+xml;base64,/);
  const svg = Buffer.from(r.logo.imageUri.split(",")[1], "base64").toString("utf8");
  assert.match(svg, /preserveAspectRatio="xMidYMid meet"/);
  const inner = /href="data:image\/png;base64,([^"]+)"/.exec(svg)?.[1];
  assert.equal(r.logo.imageUrl, r.logo.imageUri, "the window shows the data URL");
  assert.deepEqual(r.logo.pending, ["imageUri"]);
  assert.equal(Buffer.from(inner ?? "", "base64").toString("hex"), PNG(300).toString("hex"));
  assert.equal(await exists(path.join(dir, ".studio", "logo-picture.png")), false, "no second copy");
  assert.equal(await exists(path.join(dir, "assets", "logo.png")), false, "the full-size picture is not kept");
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
  assert.ok(Buffer.from(r.logo.imageUri.split(",")[1], "base64").length <= LOGO_PICTURE.maxBytes);
  r = await generateLogoPicture(dir, { images: fakeImages({ fitLogo: async () => PNG(100 * 1024) }) });
  assert.equal(r.ok, false);
  assert.match(r.message, /too large/);
  // without fitLogo (no nativeImage) a large raw picture is refused too
  r = await generateLogoPicture(dir, { images: fakeImages({ bytes: PNG(LOGO_PICTURE.maxBytes + 10) }) });
  assert.equal(r.ok, false);
});

test("generateLogoPicture: without an image model, switched off, or before the download, a message and no change", async () => {
  const dir = await course();
  assert.deepEqual(await generateLogoPicture(dir, { images: null }), { ok: false, code: "noModel", message: "Picture generation is not available in this app." });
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
  assert.match(l.imageUrl, /^data:image\/svg\+xml;base64,/);
  // an edit of the picture here while uuCourseKit changed it too: the edit wins and is reported
  await generateLogoPicture(dir, { images: fakeImages({ bytes: PNG(77) }) });
  const now = await readServerLogo(dir);
  assert.deepEqual(logoConflict(prev, { ...now, imageUri: "https://x/other.png" }, { imageUri: "data:image/png;base64,AAAA" }), ["imageUri"]);
});

test("logoPicturePrompt: a square emblem on a plain background (black: uuCourseKit's default logo is dark), readable small, no text", () => {
  const p = logoPicturePrompt({ course: { name: { cs: "Bezdrátové IoT sítě" } }, topic: { a: { name: { cs: "LoRaWAN" } } } }, { lang: "cs", rules: [] });
  assert.match(p, /Bezdrátové IoT sítě/);
  assert.doesNotMatch(p, /LoRaWAN/, "no list of topics: it makes busy pictures");
  assert.match(p, /32 × 32/);
  assert.match(p, /black background \(#000000\)/);
  assert.match(p, /No text/);
});

test("shortImageUri: a data URL is shortened for the agent, an address stays", () => {
  assert.equal(shortImageUri("https://x/a.svg"), "https://x/a.svg");
  assert.match(shortImageUri(`data:image/png;base64,${"A".repeat(4096)}`), /^data:image\/png \(a picture generated here, 3 kB\)$/);
  assert.equal(shortImageUri(null), null);
});

test("generateLogoPicture: a picture reused from the cache is not deleted (it may be used elsewhere), and says reused", async () => {
  const dir = await course();
  const r = await generateLogoPicture(dir, { images: fakeImages({ reused: true }) });
  assert.equal(r.ok, true);
  assert.equal(r.reused, true);
  assert.equal(await exists(path.join(dir, "assets", "logo.png")), true);
});

test("generateLogoPicture: a variation makes each request a new prompt (a new picture, not the cached one)", async () => {
  const dir = await course();
  const images = fakeImages();
  await generateLogoPicture(dir, { images, variation: "a1" });
  await generateLogoPicture(dir, { images, variation: "b2" });
  assert.notEqual(images.prompts[0], images.prompts[1]);
  assert.match(images.prompts[1], /b2/);
});

test("generateLogoPicture: the wish is capped; a second generation of the same course while one runs is refused", async () => {
  const dir = await course();
  let go;
  const images = fakeImages({ wait: new Promise((r) => { go = r; }) });
  const first = generateLogoPicture(dir, { images, extra: "x".repeat(1000) });
  await new Promise((r) => setTimeout(r, 20));
  const second = await generateLogoPicture(dir, { images });
  assert.equal(second.ok, false);
  assert.equal(second.code, "busy");
  go();
  assert.equal((await first).ok, true);
  assert.ok(!images.prompts[0].includes("x".repeat(LOGO_WISH_MAX + 1)), "at most LOGO_WISH_MAX characters of the wish");
  assert.ok(images.prompts[0].includes("x".repeat(LOGO_WISH_MAX)));
  // once finished, it can run again
  assert.equal((await generateLogoPicture(dir, { images: fakeImages() })).ok, true);
});

test("logoPictureMessage: the messages for the window in the language of the app (the agent keeps the English ones)", async () => {
  try {
    setUiLang("cs");
    assert.match(logoPictureMessage({ code: "noModel" }), /není v této aplikaci k dispozici/);
    assert.match(logoPictureMessage({ code: "busy" }), /už běží/);
    assert.match(logoPictureMessage({ code: "notDownloaded" }), /stáhněte/i);
    assert.match(logoPictureMessage({ code: "tooLarge", kb: 90 }), /90 kB/);
    assert.match(logoPictureMessage({ code: "generator", message: "Picture generation is switched off. Ask the user to turn it on (X) and enter an OpenAI API key." }), /vypnuté/);
    assert.match(logoPictureMessage({ code: "generator", message: "Picture generation has no OpenAI API key. Ask the user to enter it (X)." }), /klíč/);
    setUiLang("en");
    assert.equal(logoPictureMessage({ code: "noModel" }), "Picture generation is not available in this app.");
    assert.match(logoPictureMessage({ code: "busy" }), /already/);
  } finally { setUiLang("cs"); }
});

test("logoContrast: a dark blue gradient wants a light picture in a contrasting hue, drawn on black", () => {
  const c = logoContrast({ from: "#083da8", to: "#0094dd" }, "light");
  assert.equal(c.dark, true);
  assert.equal(c.hue, "blue");
  assert.equal(c.key, "#000000");
});

test("logoContrast: a pale background wants a dark picture drawn on white; nothing known → uuCourseKit's dark default, black key", () => {
  const c = logoContrast({ from: "#f4f6fb", to: "#e8eef9" }, "dark");
  assert.equal(c.dark, false);
  assert.equal(c.key, "#FFFFFF");
  assert.equal(logoContrast(null).key, "#000000");
  assert.equal(logoContrast(null, "dark").key, "#FFFFFF");
});

test("logoPicturePrompt: on a dark blue logo it asks for light tones, no blue, a black key, and puts this over the colour rules", () => {
  const p = logoPicturePrompt({ course: { name: { cs: "IoT" } } }, { lang: "cs", rules: ["Používej modrou paletu."], background: { from: "#083da8", to: "#0094dd" }, textBackground: "light" });
  assert.match(p, /#083da8/);
  assert.match(p, /dark/i);
  assert.match(p, /not .*blue/i);
  assert.match(p, /black background \(#000000\)/);
  assert.doesNotMatch(p, /white background/);
  assert.ok(p.indexOf("Používej modrou") < p.indexOf("#000000"), "the contrast and key come after the rules");
  assert.match(p, /takes precedence over any colour rule/i);
});

test("logoPicturePrompt: one bold glyph; the wish first and decisive; a long description cut; only rules about the logo", () => {
  const desc = "Kurz poskytuje praktický úvod do bezdrátových sítí. " + "Další věta o podrobnostech. ".repeat(20);
  const p = logoPicturePrompt({ course: { name: { cs: "IoT" }, desc: { cs: desc } } }, {
    lang: "cs", extra: "jednoduchá anténa",
    rules: ["Obrázky témat jsou tenké liniové ikony, 1–2 symboly.", "Logo kurzu má být výrazné a jednoduché."],
  });
  assert.ok(p.indexOf("jednoduchá anténa") < p.indexOf("Square") || /wish.*precedence/i.test(p));
  assert.match(p, /takes precedence/i);
  assert.match(p, /single/i);
  assert.match(p, /thick/i);
  assert.ok(!p.includes("Další věta o podrobnostech. Další věta"), "the description is cut to its first sentence");
  assert.doesNotMatch(p, /liniové/, "rules for topic pictures are not for the logo");
  assert.match(p, /Logo kurzu má být výrazné/);
});
