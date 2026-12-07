import { test } from "node:test";
import assert from "node:assert/strict";
import { sourcesText, sourcesRef, loadSources, writeSources, SOURCES_BLOCK } from "../src/main/courseSources.mjs";
import { compare, planOps, execute } from "../src/main/sync/publish.mjs";
import { normalizeCourse, entityMap, hashOf } from "../src/main/courseModel/normalize.mjs";
import { validateEntity } from "../src/main/courseModel/schemas.mjs";
import { remoteCourse, BID, OID } from "./fixtures/remoteCourse.mjs";

const DOC = "d0c000000000000000000001", PANEL = "9a2e10000000000000000001";
const section = (oid, content, trashed = false) => ({ oid, trashed, content });
const block = (s) => ({ uu5Tag: SOURCES_BLOCK, props: { uu5String: s } });
const docOf = (sections) => ({ name: "Sources", requestedPage: { mainPanelOid: PANEL, mainPanel: { oid: PANEL, sectionList: sections } }, uuAppErrorMap: {} });

/** A uuCourseKit with a sources document: records the calls, keeps the sections. */
function eccClient(sections = []) {
  const calls = [], state = { sections: structuredClone(sections) };
  let n = 0;
  const branch = () => ({ data: { ...remoteCourse().branch.data, uuEccData: { sourcesDocumentOid: DOC } } });
  return {
    calls, state,
    loadBranch: async () => branch(),
    loadSourcesDocument: async (oid, documentOid) => { calls.push(["load", oid, documentOid]); return docOf(state.sections); },
    post: async (cmd, dto) => {
      calls.push([cmd, dto.uuEccData]);
      const d = dto.uuEccData;
      if (cmd === "branch/ecc/panel/createSection") { state.sections.push(section(`5ec${String(++n).padStart(21, "0")}`, [])); return { oid: PANEL, sectionList: state.sections }; }
      if (cmd === "branch/ecc/section/updateByOid") { state.sections.find((s) => s.oid === d.sectionOid).content = d.content; return {}; }
      if (cmd === "branch/ecc/panel/trashSectionByOid") { state.sections.find((s) => s.oid === d.sectionOid).trashed = true; return {}; }
      return {};
    },
  };
}

test("sourcesText: one Block gives its text, more components their tags, trashed and empty sections nothing", () => {
  assert.equal(sourcesText(docOf([])), null);
  assert.equal(sourcesText(docOf([section("a", [])])), null);
  assert.equal(sourcesText(docOf([section("a", [block("Kniha A")])])), "<uu5string/>Kniha A");
  assert.equal(sourcesText({ data: docOf([section("a", [block("<uu5string/>Kniha A")])]) }), "<uu5string/>Kniha A", "a dtoOut, a prefix not doubled");
  assert.equal(sourcesText(docOf([section("a", [block("Staré")], true), section("b", [block("Nové")])])), "<uu5string/>Nové");
  const two = sourcesText(docOf([section("a", [block("A \"x\"")]), section("b", [{ uu5Tag: "Uu5Bricks.Link", props: { href: "https://x.cz", newTab: true } }])]));
  assert.equal(two, '<uu5string/><Uu5RichTextBricks.Block uu5String="A \\"x\\""/>\n<Uu5Bricks.Link href="https://x.cz" newTab="<uu5json/>true"/>');
});

test("sourcesRef: the document of the branch, none for a branch without it", () => {
  assert.deepEqual(sourcesRef({ data: { oid: OID.branch, uuEccData: { sourcesDocumentOid: DOC } } }, BID), { oid: OID.branch, documentOid: DOC });
  assert.equal(sourcesRef({ data: { oid: OID.branch } }, BID), null);
});

test("loadSources reads the document of the branch", async () => {
  const c = eccClient([section("a", [block("Kniha A")])]);
  assert.equal(await loadSources(c, await c.loadBranch(), BID), "<uu5string/>Kniha A");
  assert.deepEqual(c.calls[0], ["load", OID.branch, DOC]);
  assert.equal(await loadSources(c, remoteCourse().branch, BID), null, "no sources document: no sources");
});

test("writeSources: a new section when there is none, locked while it is written", async () => {
  const c = eccClient();
  const r = await writeSources(c, BID, "<uu5string/><ul><li>Kniha A</li></ul>");
  assert.deepEqual(c.calls.slice(1).map(([cmd]) => cmd), ["branch/ecc/panel/createSection", "branch/ecc/section/lockByOid", "branch/ecc/section/updateByOid", "branch/ecc/section/unlockByOid"]);
  assert.deepEqual(c.state.sections[0].content, [block("<uu5string/><ul><li>Kniha A</li></ul>")], "the Block takes a uu5string with its prefix (without it uuCourseKit shows the tags as text)");
  assert.deepEqual(r.trashed, []);
  assert.equal(sourcesText(docOf(c.state.sections)), "<uu5string/><ul><li>Kniha A</li></ul>", "what was written reads back the same");
});

test("writeSources: the text into the first section, the others to the trash; empty text trashes them all", async () => {
  const c = eccClient([section("a", [block("A")]), section("b", [block("B")]), section("z", [block("Z")], true)]);
  const r = await writeSources(c, BID, "Nové");
  assert.equal(r.section, "a");
  assert.deepEqual(r.trashed, ["b"]);
  assert.ok(!c.calls.some(([cmd]) => cmd === "branch/ecc/panel/createSection"));
  assert.equal(sourcesText(docOf(c.state.sections)), "<uu5string/>Nové");
  const e = eccClient([section("a", [block("A")])]);
  assert.deepEqual(await writeSources(e, BID, "<uu5string/> "), { section: null, trashed: ["a"] });
  assert.equal(sourcesText(docOf(e.state.sections)), null);
});

test("writeSources: a branch without a sources document is an error", async () => {
  const c = { ...eccClient(), loadBranch: async () => remoteCourse().branch };
  await assert.rejects(writeSources(c, BID, "x"), /sourcesDocumentOid/);
});

test("normalizeCourse keeps the sources on the course; the schema takes them", () => {
  const r = remoteCourse();
  const { model } = normalizeCourse({ branch: r.branch, structure: r.structure, lessonContents: Object.values(r.lessonContents), tests: r.tests, sources: "<uu5string/>Kniha A" });
  assert.equal(model.course.sources, "<uu5string/>Kniha A");
  assert.ok(validateEntity("course", model.course).ok);
  const none = normalizeCourse({ branch: r.branch, structure: r.structure, lessonContents: Object.values(r.lessonContents), tests: r.tests }).model;
  assert.ok(!("sources" in none.course), "no sources: no attribute (a course without them stays unchanged)");
});

const plan = (base, local, remote = base) => {
  const b = Object.fromEntries(Object.entries(entityMap(base)).map(([k, e]) => [k, { hash: hashOf(e) }]));
  return planOps({ changes: compare({ base: b, local, remote }), local, bid: BID, configOid: OID.config }).ops;
};
const modelOf = (sources) => { const r = remoteCourse(); return normalizeCourse({ branch: r.branch, structure: r.structure, lessonContents: Object.values(r.lessonContents), tests: r.tests, sources }).model; };

test("planOps: a change of the sources alone writes the sources, not the course settings", () => {
  const base = modelOf("<uu5string/>A"), local = structuredClone(base);
  local.course.sources = "<uu5string/>B";
  const ops = plan(base, local);
  assert.deepEqual(ops.map((o) => o.cmd), ["branch/ecc/section/updateByOid"]);
  assert.deepEqual(ops[0].sources, { text: "<uu5string/>B" });
});

test("planOps: other settings without the sources; both when both changed; cleared sources are written as empty", () => {
  const base = modelOf("<uu5string/>A");
  const name = structuredClone(base); name.course.name = { cs: "Jiný" };
  assert.deepEqual(plan(base, name).map((o) => o.cmd), ["branch/updateConfig"]);
  const both = structuredClone(name); both.course.sources = "<uu5string/>B";
  assert.deepEqual(plan(base, both).map((o) => o.cmd), ["branch/updateConfig", "branch/ecc/section/updateByOid"]);
  const cleared = structuredClone(base); cleared.course.sources = "";
  assert.deepEqual(plan(base, cleared).map((o) => o.sources), [{ text: "" }]);
});

test("planOps: a course downloaded before the app knew the sources never overwrites them", () => {
  const old = modelOf(null), remote = modelOf("<uu5string/>Theirs"), local = structuredClone(old);
  local.course.name = { cs: "Můj" };
  const b = Object.fromEntries(Object.entries(entityMap(old)).map(([k, e]) => [k, { hash: hashOf(e) }]));
  const changes = compare({ base: b, local, remote });
  assert.equal(changes.find((c) => c.key === "course").status, "conflict");
  const { ops } = planOps({ changes, local, bid: BID, configOid: OID.config, resolutions: { course: "mine" } });
  assert.deepEqual(ops.map((o) => o.cmd), ["branch/updateConfig"]);
});

test("execute runs the sources operation through writeSources", async () => {
  const base = modelOf("<uu5string/>A"), local = structuredClone(base);
  local.course.sources = "<uu5string/>B";
  const c = eccClient([section("a", [block("A")])]);
  const r = await execute(plan(base, local), c);
  assert.equal(r.failed, null);
  assert.equal(sourcesText(docOf(c.state.sections)), "<uu5string/>B");
});
