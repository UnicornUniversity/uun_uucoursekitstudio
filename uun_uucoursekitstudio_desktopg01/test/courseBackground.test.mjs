import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { inflateSync } from "node:zlib";
import { resolveLook, cleanColorConfig, imageOf, backgroundOps, drawPattern, encodePng, patternColors, makeBackground, withBackground, withoutBackground, backgroundSummary, copyBackground, textToneOn, parseHex } from "../src/main/courseBackground.mjs";
import { backgroundRules, backgroundPrompt } from "../src/main/imagePrompt.mjs";
import { planOps, compare, execute } from "../src/main/sync/publish.mjs";
import { normalizeCourse, entityMap, hashOf } from "../src/main/courseModel/normalize.mjs";
import { createProject } from "../src/main/projects.mjs";
import { pull } from "../src/main/sync/pull.mjs";
import { readModel } from "../src/main/courseStore.mjs";
import { createCourseTools } from "../src/main/courseMcp.mjs";
import { remoteCourse, fakeClient, OID, BID, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";

const LOGO = { primaryColor: null, background: { from: "#083da8", to: "#0094dd", direction: "bottomRight" } };

test("the look as uuStudyEngine resolves it: the colour config, else the logo gradient, else the default blue", () => {
  const own = resolveLook({ mainColor: "#112233", textTone: "light" }, LOGO);
  assert.equal(own.mainColor, "#112233");
  assert.equal(own.gradient, null); // a main colour of its own: the logo gradient is not used
  const fromLogo = resolveLook(null, LOGO);
  assert.deepEqual(fromLogo.gradient, { firstColor: "#083da8", secondColor: "#0094dd", direction: "bottomRight" });
  assert.equal(fromLogo.source, "logo");
  assert.equal(resolveLook(null, { primaryColor: "#ffffff", textBackground: "light" }).textTone, "dark");
  assert.equal(resolveLook(null, null).mainColor, "#083da8");
});

test("colour configs are cleaned to what uuCourseKit takes", () => {
  assert.equal(cleanColorConfig({ mainColor: "nope" }), null);
  assert.deepEqual(cleanColorConfig({ mainColor: "#FFF" }), { mainColor: "#ffffff", textTone: "dark" });
  assert.deepEqual(cleanColorConfig({ mainColor: "#000", textTone: "light", gradient: { firstColor: "#000", secondColor: "#123456", direction: "x" } }).gradient, { firstColor: "#000000", secondColor: "#123456", direction: "bottomRight" });
  assert.equal(textToneOn(parseHex("#083da8")), "light");
});

test("the picture shown: a local change first, then the uuCourseKit file of the size, then default", () => {
  const course = { fullBackgroundImageMap: { m: "a".repeat(24), l: "b".repeat(24), xl: null }, dimmedBackgroundImageMap: { default: "c".repeat(24) } };
  assert.deepEqual(imageOf(course, "full", "l"), { kind: "remote", fileOid: "b".repeat(24) });
  assert.deepEqual(imageOf(course, "dimmed", "xl"), { kind: "remote", fileOid: "c".repeat(24) });
  assert.deepEqual(imageOf({ ...course, backgroundFile: { full: { remove: true } } }, "full"), { kind: "removed" });
  assert.deepEqual(imageOf({ ...course, backgroundFile: { full: { l: "assets/x.jpg" } } }, "full"), { kind: "new", file: "assets/x.jpg" });
  assert.deepEqual(imageOf({}, "full"), { kind: "none" });
});

test("publish: the course settings first, then one updateConfig per variant and size; removal only of what is there", () => {
  const r = remoteCourse();
  const base = normalizeCourse({ branch: r.branch, structure: r.structure, lessonContents: Object.values(r.lessonContents), tests: r.tests }).model;
  base.course.fullBackgroundImageMap = { m: "a".repeat(24), l: "b".repeat(24), xl: null };
  const local = structuredClone(base);
  local.course.backgroundFile = { full: { remove: true }, dimmed: { m: "assets/d-m.jpg", l: "assets/d-l.jpg", xl: "assets/d-xl.jpg" } };
  const baseHashes = Object.fromEntries(Object.entries(entityMap(base)).map(([k, e]) => [k, { hash: hashOf(e) }]));
  const changes = compare({ base: baseHashes, local, remote: base });
  const { ops } = planOps({ changes, local, bid: BID, configOid: OID.config });
  assert.deepEqual(ops.map((o) => o.cmd), Array(6).fill("branch/updateConfig"));
  assert.equal(ops[0].dto({}).backgroundFile, undefined); // the local field is never sent
  const removes = ops.filter((o) => !o.file).slice(1).map((o) => o.dto({}).background);
  assert.deepEqual(removes, [{ variant: "full", size: "m", data: null }, { variant: "full", size: "l", data: null }]);
  const up = ops.filter((o) => o.file);
  assert.deepEqual(up.map((o) => [o.file, o.field, o.dto({})["background.size"], o.dto({})["background.variant"]]), [["assets/d-m.jpg", "background.data", "m", "dimmed"], ["assets/d-l.jpg", "background.data", "l", "dimmed"], ["assets/d-xl.jpg", "background.data", "xl", "dimmed"]]);
  assert.deepEqual(backgroundOps({}, { bid: BID, configOid: OID.config }), []);
});

test("execute sends a background picture as the file part background.data", async () => {
  const sent = [];
  const client = { postFile: async (cmd, dto, bin) => { sent.push([cmd, dto, bin.field, bin.type]); return {}; }, post: async () => ({}) };
  const ops = [{ id: 1, label: "x", cmd: "branch/updateConfig", file: "assets/a.jpg", field: "background.data", dto: () => ({ bid: BID, oid: OID.config, "background.variant": "full", "background.size": "m" }) }];
  const r = await execute(ops, client, { readImage: async () => ({ name: "a.jpg", type: "image/jpeg", data: Buffer.from("x") }) });
  assert.equal(r.failed, null);
  assert.deepEqual(sent[0], ["branch/updateConfig", { bid: BID, oid: OID.config, "background.variant": "full", "background.size": "m" }, "background.data", "image/jpeg"]);
});

test("drawn by code: a valid PNG of the size, the dimmed variant darker, the same colours give the same picture", () => {
  const a = drawPattern({ width: 64, height: 40, first: "#083da8", second: "#0094dd", seed: "k" });
  const b = drawPattern({ width: 64, height: 40, first: "#083da8", second: "#0094dd", seed: "k" });
  const d = drawPattern({ width: 64, height: 40, first: "#083da8", second: "#0094dd", seed: "k", dimmed: true });
  assert.ok(a.equals(b));
  const sum = (px) => px.reduce((s, v, i) => (i % 4 === 3 ? s : s + v), 0);
  assert.ok(sum(d) < sum(a));
  const png = encodePng(64, 40, a);
  assert.deepEqual([...png.subarray(1, 4)].map((c) => String.fromCharCode(c)).join(""), "PNG");
  assert.equal(png.readUInt32BE(16), 64);
  assert.equal(png.readUInt32BE(20), 40);
  const idat = png.indexOf("IDAT");
  assert.equal(inflateSync(png.subarray(idat + 4, idat + 4 + png.readUInt32BE(idat - 4))).length, (64 * 3 + 1) * 40);
});

test("the colours of the drawing: explicit, else the colour config, else the logo", () => {
  assert.deepEqual(patternColors({}, LOGO), { first: "#083da8", second: "#0094dd", direction: "bottomRight" });
  assert.equal(patternColors({ fullBackgroundColorConfig: { mainColor: "#123456", textTone: "light" } }, LOGO).first, "#123456");
  assert.deepEqual(patternColors({}, LOGO, { first: "#ff0000", second: "#00ff00", direction: "topRight" }), { first: "#ff0000", second: "#00ff00", direction: "topRight" });
});

test("a new background waits in backgroundFile with matching colours; removal and taking back", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "ckbg-"));
  const r = await makeBackground({ dir, model: { course: { name: { cs: "Kurz" } } }, logo: LOGO, mode: "pattern" });
  assert.deepEqual(Object.keys(r.files.full), ["m", "l", "xl"]);
  assert.ok((await readFile(path.join(dir, r.files.dimmed.xl))).length > 1000);
  assert.equal(r.configs.full.textTone, "light");
  const c = withBackground({ name: "x" }, r);
  assert.equal(c.backgroundFile.full.l, r.files.full.l);
  assert.equal(c.fullBackgroundColorConfig.mainColor, r.configs.full.mainColor);
  assert.equal(backgroundSummary(c, LOGO).full.image, "new");
  assert.deepEqual(withoutBackground({ fullBackgroundImageMap: { l: "b".repeat(24) } }, "both").backgroundFile, { full: { remove: true } });
  assert.equal(withoutBackground(c, "both", { undo: true }).backgroundFile, undefined);
  const m = await makeBackground({ dir, model: { course: {} }, logo: LOGO, mode: "model" });
  assert.match(m.message, /not available/);
});

test("the rules of the background and the prompt for the model", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckbgr-"));
  const dir = path.join(root, "kurz");
  await (await import("node:fs/promises")).mkdir(dir);
  await writeFile(path.join(dir, "rules.md"), "# Pravidla\n\n## Grafika\n\n- R-001 Ploché ilustrace\n- R-002 Barvy kurzu: tmavě modrá a tyrkysová\n\n## Pozadí kurzu\n\n- R-003 Abstraktní grafy a mapy světa, klidné\n");
  const rules = await backgroundRules(dir);
  assert.deepEqual(rules, ["Barvy kurzu: tmavě modrá a tyrkysová", "Abstraktní grafy a mapy světa, klidné"]);
  const p = backgroundPrompt({ course: { name: { cs: "Makroekonomie" }, languages: ["cs"] }, topic: { a: { name: { cs: "Inflace" } } } }, { rules, colors: { first: "#083da8", second: "#0094dd" }, extra: "more maps" });
  assert.match(p, /Makroekonomie/);
  assert.match(p, /Inflace/);
  assert.match(p, /#083da8/);
  assert.match(p, /mapy světa/);
  assert.match(p, /more maps/);
  assert.match(p, /No text/);
});

test("pull keeps the background pictures for the preview; the agent sets colours and draws a background", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckbgp-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const remote = remoteCourse();
  remote.branch.data.branchConfig.data.fullBackgroundImageMap = { m: "d".repeat(24), l: null, xl: null };
  const got = [];
  const client = { ...fakeClient(remote), getBranchFile: async (bid, oid) => { got.push([bid, oid]); return { type: "image/png", data: encodePng(2, 2, Buffer.alloc(16, 200)) }; } };
  await pull({ dir: p.dir, client });
  assert.deepEqual(got, [[BID, "d".repeat(24)]]);
  assert.ok((await readFile(path.join(p.dir, ".studio", "images", `${"d".repeat(24)}.png`))).length > 0);

  const { tools } = createCourseTools({ dir: p.dir });
  const call = async (name, args = {}) => { const r = await tools.find((x) => x.name === name).handler(args, {}); return { ...r, json: JSON.parse(r.content[0].text) }; };
  const g = (await call("course_background_get")).json;
  assert.equal(g.full.image, "remote");
  assert.equal(g.dimmed.image, "none");
  const s = await call("course_background_colors_set", { variant: "dimmed", mainColor: "#102030" });
  assert.equal(s.json.ok, true);
  assert.deepEqual((await readModel(p.dir)).course.dimmedBackgroundColorConfig, { mainColor: "#102030", textTone: "light" });
  assert.ok(tools.some((x) => x.name === "course_background_copy"));
  const d = (await call("course_background_generate", { mode: "pattern", first: "#2a6f86", second: "#4bb0c2" })).json;
  assert.equal(d.ok, true);
  const c = (await readModel(p.dir)).course;
  assert.ok(c.backgroundFile.full.xl && c.backgroundFile.dimmed.m);
  assert.equal(c.fullBackgroundColorConfig.gradient.firstColor, "#2a6f86");
  assert.equal((await call("course_background_generate", { mode: "model" })).json.ok, false); // no picture generation in the tests
});

test("the dimmed variant can be the same picture as the full one", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "ckbgs-"));
  const r = await makeBackground({ dir, model: { course: { name: { cs: "Kurz" } } }, logo: LOGO, mode: "pattern", dimmed: "same" });
  assert.deepEqual(r.files.dimmed, r.files.full);
  assert.deepEqual(r.configs.dimmed, r.configs.full);
  assert.equal((await (await import("node:fs/promises")).readdir(path.join(dir, "assets"))).filter((x) => x.includes("dimmed")).length, 0); // nothing drawn for it
});

test("the background of another course is taken over: pictures by size (missing ones from the nearest), its colours", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "ckbgc-"));
  const png = encodePng(2, 2, Buffer.alloc(16, 120));
  const asked = [];
  const client = {
    loadBranch: async (bid) => ({ data: { branchConfig: { data: { fullBackgroundImageMap: { m: "a".repeat(24), l: "b".repeat(24), xl: null }, dimmedBackgroundImageMap: { m: null, l: null, xl: null }, fullBackgroundColorConfig: { mainColor: "#eeeeee", textTone: "dark" } } } }, bid }),
    getBranchFile: async (bid, oid) => { asked.push([bid, oid]); return { type: "image/png", data: png }; },
    getLogo: async () => LOGO,
  };
  const r = await copyBackground(dir, { client, bid: BID });
  assert.deepEqual(asked.map((a) => a[1]), ["a".repeat(24), "b".repeat(24)]);
  assert.equal(r.files.full.xl, r.files.full.l); // xl missing there: the nearest size
  assert.equal(r.files.dimmed, undefined); // no dimmed pictures there: this course keeps its own
  assert.deepEqual(r.configs.full, { mainColor: "#eeeeee", textTone: "dark" });
  assert.deepEqual(r.source, { full: "picture", dimmed: "none" });
  assert.ok((await readFile(path.join(dir, r.files.full.m))).equals(png));
  const none = await copyBackground(dir, { client: { ...client, loadBranch: async () => ({ data: { branchConfig: { data: {} } } }), getLogo: null } , bid: BID });
  assert.match(none.message, /no background/);
});

test("rules about other pictures (white background of topic icons) are not rules of the course background", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckbgq-"));
  const dir = path.join(root, "kurz");
  await (await import("node:fs/promises")).mkdir(dir);
  await writeFile(path.join(root, "GLOBAL_RULES.md"), "# G\n\n## Grafika a média\n\n- G-068 Obrázky v jedné otázce mají jednotný styl a bílé pozadí.\n- G-073 Obrázky témat jsou jednobarevné tyrkysové liniové ikony na bílém pozadí.\n- G-074 Barvy kurzu: tmavě modrá a tyrkysová.\n");
  assert.deepEqual(await backgroundRules(dir), ["Barvy kurzu: tmavě modrá a tyrkysová."]);
});
