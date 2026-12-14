import { test } from "node:test";
import { unwrap } from "../src/main/courseModel/layout.mjs";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createCourseTools, checkUu5String, writeToolNames, WRITE_TOOLS } from "../src/main/courseMcp.mjs";
import { readJournal } from "../src/main/journal.mjs";
import { addFileSource, addLinkSource, listSources, htmlToText, linkKind } from "../src/main/sources.mjs";
import { createProject } from "../src/main/projects.mjs";
import { pull } from "../src/main/sync/pull.mjs";
import { readModel } from "../src/main/courseStore.mjs";
import { readPersonas } from "../src/main/audit.mjs";
import { fakeClient, OID, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";

async function setup() {
  const root = await mkdtemp(path.join(os.tmpdir(), "cktools-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  await pull({ dir: p.dir, client: fakeClient() });
  const changes = [];
  const { tools } = createCourseTools({ dir: p.dir, onChange: (k) => changes.push(...k) });
  const call = async (name, args = {}) => { const t = tools.find((x) => x.name === name); assert.ok(t, name); const r = await t.handler(args, {}); return { ...r, json: (() => { try { return JSON.parse(r.content[0].text); } catch { return r.content[0].text; } })() }; };
  return { dir: p.dir, call, changes, tools };
}

test("the agent reads the outline, an entity and a lesson", async () => {
  const { call } = await setup();
  const o = (await call("course_outline")).json;
  assert.equal(o.course.name.cs, "Matematika 6");
  assert.equal(o.blocks[0].topics[0].lessons[0].oid, OID.lesson1);
  assert.equal(o.blocks[0].topics[0].lessons[0].questions, 2);
  assert.equal((await call("entity_get", { key: `question/${OID.q1}` })).json.data.type, "T02");
  assert.equal((await call("lesson_get", { lessonOid: OID.lesson1 })).json.items.length, 3);
  assert.equal((await call("entity_get", { key: "lesson/nope" })).isError, true);
  assert.match((await call("rules_get")).json, /Pravidla kurzu/);
});

test("the agent builds structure and content; the window hears about it", async () => {
  const { call, dir, changes } = await setup();
  const t = (await call("structure_add", { kind: "topic", parentOid: OID.block, name: "Geometrie" })).json;
  const l = (await call("structure_add", { kind: "lesson", parentOid: t.oid, name: "Úhly" })).json;
  const c = (await call("card_add", { lessonOid: l.oid, name: "Pravý úhel", task: "<uu5string/>Co je pravý úhel?", solution: "<uu5string/>Úhel 90°." })).json;
  assert.equal(c.ok, true);
  const q = (await call("question_add", { lessonOid: l.oid, type: "T02", data: { name: { cs: "Velikost pravého úhlu" }, task: { cs: "<uu5string/>Kolik stupňů má pravý úhel?" }, answerList: [{ cs: "<uu5string/>90°" }, { cs: "<uu5string/>45°" }, { cs: "<uu5string/>180°" }] } })).json;
  assert.equal(q.ok, true, JSON.stringify(q.problems));
  const m = await readModel(dir);
  assert.deepEqual(m.lesson[l.oid].itemList.map((i) => i.type), ["knowledgeCard", "question"]);
  assert.equal(unwrap(m.question[q.oid].answerList[0].cs), "<uu5string/>90°"); // answers 15 px (courseModel/layout.mjs)
  assert.equal(unwrap(m.knowledgeCard[c.oid].task.cs), "<uu5string/>Co je pravý úhel?");
  assert.ok(changes.includes(`question/${q.oid}`));
});

test("problems are reported back so the agent can fix them", async () => {
  const { call } = await setup();
  const bad = (await call("entity_update", { key: `question/${OID.q1}`, patch: { answerList: [{ cs: "jen jedna" }], task: { cs: "<uu5string/><Uu5Bricks.Section>neuzavřeno" } } })).json;
  assert.equal(bad.ok, false);
  assert.ok(bad.problems[`question/${OID.q1}`].schema.length);
  assert.ok(bad.problems[`question/${OID.q1}`].uu5string["task.cs"]);
  assert.deepEqual(checkUu5String("<uu5string/><Uu5Bricks.Section style='<uu5json/>{\"a\":1}'><Uu5RichTextBricks.Block uu5String=\"<uu5string/>x\"/></Uu5Bricks.Section>"), []);
  assert.match(checkUu5String("Bez prefixu <b>x</b>")[0], /must start/);
  assert.match(checkUu5String("<uu5string/><a>x</b>")[0], /does not match/);
  assert.equal((await call("structure_add", { kind: "lesson", name: "bez rodiče" })).isError, true);
});

test("sources: files with text, links, search, coverage", async () => {
  const { dir, call } = await setup();
  const f = path.join(path.dirname(dir), "zlomky.md");
  await writeFile(f, "# Zlomky\nZlomek je část celku.\nJmenovatel říká, na kolik dílů.\n");
  const s = await addFileSource(dir, f);
  const h = path.join(path.dirname(dir), "stranka.html");
  await writeFile(h, "<html><head><title>T</title><style>x{}</style></head><body><h1>Procenta</h1><p>Procento je setina.</p></body></html>");
  await addFileSource(dir, h);
  await addLinkSource(dir, "https://uuapp.plus4u.net/uu-bookkit-maing01/abc/book/page?code=1", { title: "Kniha" });
  assert.equal((await listSources(dir)).length, 3);
  assert.deepEqual((await call("sources_search", { query: "část celku" })).json.map((x) => x.id), [s.id]);
  assert.match((await call("source_read", { id: s.id })).json.text, /Jmenovatel/);
  const link = (await listSources(dir)).find((x) => x.kind === "bookkit");
  assert.match((await call("source_read", { id: link.id })).json.note, /uuBookKit tools/);
  assert.deepEqual((await call("coverage_set", { lessonOid: OID.lesson1, sourceIds: [s.id] })).json.sources, [s.id]);
  assert.deepEqual((await listSources(dir)).find((x) => x.id === s.id).lessonOids, [OID.lesson1]);
  assert.equal(htmlToText("<p>a&amp;b</p><script>x</script><li>c</li>"), "a&b\n- c");
  assert.equal(linkKind("https://uuapp.plus4u.net/uu-managementkit-maing02/x/document?oid=1"), "managementkit");
});

test("Plan mode removes every tool that writes", () => {
  assert.ok(writeToolNames().every((n) => n.startsWith("mcp__course-studio__")));
  assert.equal(writeToolNames().length, WRITE_TOOLS.length);
  assert.ok(!WRITE_TOOLS.includes("course_outline"));
});

test("the agent records and changes rules (of the course and of all courses); they are not writing tools of Plan mode", async () => {
  const { call } = await setup();
  assert.equal((await call("rules_add", { text: "Cílová skupina: studenti VŠ, základy sítí a Linuxu" })).json.id, "R-001");
  assert.equal((await call("rules_add", { text: "Odpovědi bez zkratek", scope: "global", section: "Jazyk a styl" })).json.id, "G-001");
  assert.match((await call("rules_get")).json, /- R-001 Cílová skupina: studenti VŠ/);
  assert.match((await call("rules_get", { scope: "global" })).json, /## Jazyk a styl\n\n- G-001 Odpovědi bez zkratek/);
  await call("rules_update", { id: "R-001", text: "Cílová skupina: studenti 1. ročníku VŠ" });
  assert.match((await call("rules_get")).json, /- R-001 Cílová skupina: studenti 1\. ročníku VŠ/);
  assert.equal((await call("rules_update", { id: "R-009", text: "x" })).isError, true);
  assert.ok(!WRITE_TOOLS.includes("rules_add") && !WRITE_TOOLS.includes("rules_update"));
});

test("the agent builds a checkpoint and an exam, sees missing hidden questions and adds them", async () => {
  const { call, dir } = await setup();
  const cp = (await call("test_add", { kind: "checkpoint", blockOid: OID.block })).json;
  assert.equal(cp.check.kind, "checkpoint");
  assert.equal((await readModel(dir)).block[OID.block].testOid, cp.oid);
  const exam = (await call("test_add", { kind: "exam", settings: { maxQuestionNumber: 4 } })).json;
  assert.equal(exam.check.ranges.reduce((s, r) => s + r.priority, 0), 100);
  const missing = exam.check.missingHidden.reduce((s, x) => s + x.missing, 0);
  assert.ok(missing > 0, "an exam with 30 % hidden questions needs hidden ones the course does not have");
  for (const m of exam.check.missingHidden) for (let i = 0; i < m.missing; i++) await call("question_add", { lessonOid: m.lessonOid, type: "T08", hidden: true, data: { task: { cs: "<uu5string/>Tvrzení" }, correctAnswer: true } });
  const again = (await call("test_check", { oid: exam.oid })).json;
  assert.deepEqual(again.missingHidden, []);
  assert.ok(!again.problems.some((p) => /hidden questions from it/.test(p)));
  const o = (await call("course_outline")).json;
  assert.equal(o.tests.find((t) => t.oid === exam.oid).kind, "exam");
  assert.ok(o.blocks[0].topics.flatMap((t) => t.lessons).some((l) => l.hiddenQuestions > 0));
  assert.ok(WRITE_TOOLS.includes("test_add") && WRITE_TOOLS.includes("question_set_hidden"));
});

test("the agent reads and changes the personas of the persona test; a rule stays a rule", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "cktools-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  await pull({ dir: p.dir, client: fakeClient() });
  let heard = 0;
  const { tools } = createCourseTools({ dir: p.dir, onPersonas: () => heard++ });
  const call = async (name, args = {}) => { const r = await tools.find((x) => x.name === name).handler(args, {}); return { ...r, json: (() => { try { return JSON.parse(r.content[0].text); } catch { return null; } })() }; };
  const first = (await call("persona_list")).json[0];
  const changed = (await call("persona_set", { id: first.id, background: "Programuje v JavaScriptu a Pythonu; sítě nezná." })).json;
  assert.equal(changed.persona.background, "Programuje v JavaScriptu a Pythonu; sítě nezná.");
  assert.equal(changed.persona.name, first.name, "only the given fields change");
  assert.equal((await readPersonas(p.dir)).find((x) => x.id === first.id).background, "Programuje v JavaScriptu a Pythonu; sítě nezná.");
  const added = (await call("persona_set", { name: "Nová", targetSuccess: [0.5, 0.8] })).json;
  assert.equal(added.persona.name, "Nová");
  assert.deepEqual(added.persona.targetSuccess, [0.5, 0.8]);
  assert.equal((await call("persona_set", { background: "bez jména" })).isError, true);
  assert.equal(heard, 2, "the window hears about each change");
  assert.ok(!WRITE_TOOLS.includes("persona_set"), "allowed in Plan mode, like the rules");
});


test("the agent draws a uuBml diagram from Mermaid into a text and reads it back", async () => {
  const { call, dir } = await setup();
  const key = `knowledgeCard/${OID.card1}`;
  const r = await call("diagram_set", { key, field: "solution", lang: "cs", mermaid: "flowchart LR\n  b[(Mosquitto broker)] -->|application/+/device/+/event/up| m[mqtt in]\n  m -->|msg.payload| d[debug]" });
  assert.equal(r.isError, undefined, JSON.stringify(r.json));
  assert.equal(r.json.diagram.nodes, 3);
  const sol = (await readModel(dir)).knowledgeCard[OID.card1].solution.cs;
  assert.match(sol, /^<uu5string\/>[\s\S]*<UuBml\.Draw\.Diagram simpleMode=true value="<uu5json\/>\{/); // simple mode: no toolbar, no download buttons
  const read = (await call("diagram_read", { key, field: "solution", lang: "cs" })).json;
  assert.equal(read.diagrams.length, 1);
  assert.match(read.diagrams[0].mermaid, /mqtt in[\s\S]*debug/);
  await call("diagram_set", { key, field: "solution", lang: "cs", mermaid: "flowchart TD\n  a[Senzor] --> g[Brána]", mode: "replace", index: 0 });
  const again = (await call("diagram_read", { key, field: "solution", lang: "cs" })).json.diagrams;
  assert.equal(again.length, 1);
  assert.match(again[0].mermaid, /Senzor[\s\S]*Brána/);
  assert.equal((await call("diagram_set", { key, field: "solution", mermaid: "flowchart TD\n a-->b", mode: "replace", index: 3 })).isError, true);
  // without mermaid: only the simple mode of the diagrams already there
  const off = await call("diagram_set", { key, field: "solution", lang: "cs", simpleMode: false });
  assert.equal(off.json.diagrams, 1);
  const plain = (await readModel(dir)).knowledgeCard[OID.card1].solution.cs;
  assert.doesNotMatch(plain, /simpleMode/);
  assert.match(plain, /mqtt in|Senzor/);
  await call("diagram_set", { key, field: "solution", lang: "cs", index: 0 });
  assert.match((await readModel(dir)).knowledgeCard[OID.card1].solution.cs, /<UuBml\.Draw\.Diagram simpleMode=true value=/);
  assert.equal((await call("diagram_set", { key, field: "task", lang: "cs" })).isError, true);
  assert.equal((await call("diagram_set", { key, field: "name", mermaid: "flowchart TD\n a-->b" })).isError, true);
});

test("the agent lists findings and closes many at once as not a problem, with a note", async () => {
  const { dir, call } = await setup();
  const { updateAudit, readAudit } = await import("../src/main/audit.mjs");
  await updateAudit(dir, (a) => { a.findings.push(
    { id: "f1", key: `question/${OID.q1}`, category: "bloom", severity: "info", origin: "persona", status: "open", claim: "A" },
    { id: "f2", key: `question/${OID.q1}`, category: "guessable", severity: "info", origin: "persona", status: "open", claim: "B" },
    { id: "f3", key: `question/${OID.q1}`, category: "bloom", severity: "info", origin: "persona", status: "accepted", claim: "C" }); });
  const l = (await call("findings_list", { category: "bloom" })).json;
  assert.deepEqual(l.findings.map((f) => f.id), ["f1"]);
  const r = (await call("finding_set_status", { ids: ["f1", "f2", "nope"], note: "Je to v pořádku." })).json;
  assert.deepEqual(r.changed, ["f1", "f2"]);
  assert.deepEqual(r.missing, ["nope"]);
  const a = await readAudit(dir);
  assert.deepEqual(a.findings.map((f) => f.status), ["rejected", "rejected", "accepted"]);
  assert.equal(a.comments.f1[0].text, "Je to v pořádku.");
  assert.equal(a.findings[0].statusBy.name, "Agent");
  assert.equal((await call("findings_list")).json.count, 0);
  await call("finding_set_status", { ids: ["f2"], status: "open" });
  assert.equal((await readAudit(dir)).findings[1].status, "open");
  assert.ok(WRITE_TOOLS.includes("finding_set_status"));
});

test("image_view shows the agent a topic's new picture and a picture sent in the chat", async () => {
  const { mkdir } = await import("node:fs/promises");
  const { saveChatImages } = await import("@uun/uustudio-core/attachments");
  const root = await mkdtemp(path.join(os.tmpdir(), "cktools-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  await pull({ dir: p.dir, client: fakeClient() });
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
  await mkdir(path.join(p.dir, "assets"), { recursive: true });
  await writeFile(path.join(p.dir, "assets", "ab12cd-t.png"), png);
  const { tools } = createCourseTools({ dir: p.dir });
  const run = (args) => tools.find((x) => x.name === "image_view").handler(args, {});
  const model = await readModel(p.dir), topicOid = Object.keys(model.topic)[0];
  await tools.find((x) => x.name === "entity_update").handler({ key: `topic/${topicOid}`, patch: { image: "assets/ab12cd-t.png" } }, {});
  const r = await run({ topicOid });
  assert.equal(r.content[0].type, "image");
  assert.equal(r.content[0].mimeType, "image/png");
  const [sent] = await saveChatImages(p.dir, [{ mime: "image/png", data: png.toString("base64") }]);
  assert.equal((await run({ path: sent })).content[0].type, "image");
  assert.equal((await run({ path: "../../etc/passwd" })).isError, true);
  // a picture of a text already published: by its src, downloaded once, then from the cache
  const fileOid = "e".repeat(24), asked = [];
  const remote = createCourseTools({ dir: p.dir, remoteImage: async (kind, oid, f) => { asked.push([kind, oid, f]); return { type: "image/png", data: png }; } }).tools.find((x) => x.name === "image_view");
  const src = `https://h/uu-coursekit-maing02/${"a".repeat(32)}/knowledgeCard/ebc/file/getDataByBidAndOid?bid=b&amp;oid=${"1".repeat(24)}&amp;uuEbcData.fileOid=${fileOid}`;
  assert.equal((await remote.handler({ path: src }, {})).content[0].type, "image");
  assert.equal((await remote.handler({ path: src }, {})).content[0].type, "image");
  assert.deepEqual(asked, [["knowledgeCard", "1".repeat(24), fileOid]]);
});

test("the changes of one request to the agent are one entry of the journal", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "cktoolsj-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  await pull({ dir: p.dir, client: fakeClient() });
  let heard = 0;
  const journal = { group: "agent:t1", label: "Přidej téma Geometrie", by: { name: "Autor", uuIdentity: "1-1", agent: "Claude" }, onRecord: () => heard++ };
  const { tools } = createCourseTools({ dir: p.dir, journal });
  const call = async (name, args) => JSON.parse((await tools.find((x) => x.name === name).handler(args, {})).content[0].text);
  const t = await call("structure_add", { kind: "topic", parentOid: OID.block, name: "Geometrie" });
  await call("structure_add", { kind: "lesson", parentOid: t.oid, name: "Úhly" });
  const { entries } = await readJournal(p.dir);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].source, "agent");
  assert.equal(entries[0].label, "Přidej téma Geometrie");
  assert.equal(entries[0].by.agent, "Claude");
  assert.ok(entries[0].items.some((i) => i.key === `topic/${t.oid}` && i.change === "added"));
  assert.ok(entries[0].items.some((i) => i.key.startsWith("lesson/") && i.change === "added"));
  assert.equal(heard, 2);
});

test("course_logo_set saves an edit of the logo; course_logo_get shows it as pending, without the image data", async () => {
  const { call } = await setup();
  const set = (await call("course_logo_set", { subtitle: { cs: "Praktický kurz" }, textBackground: "light" })).json;
  assert.deepEqual(set.pending.sort(), ["subtitle", "textBackground"]);
  const got = (await call("course_logo_get", {})).json;
  assert.equal(got.logo.subtitle.cs, "Praktický kurz");
  assert.equal("imageUrl" in got.logo, false);
  assert.deepEqual(got.editable, ["title", "subtitle", "textBackground", "background", "imageUri", "imagePlacement", "companyLogoUri"]);
});

test("course_logo_set tells the window (onLogo)", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "cktools-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  await pull({ dir: p.dir, client: fakeClient() });
  let heard = 0;
  const { tools } = createCourseTools({ dir: p.dir, onLogo: () => heard++ });
  await tools.find((x) => x.name === "course_logo_set").handler({ textBackground: "dark" }, {});
  assert.equal(heard, 1);
});

test("course_logo_set is a writing tool (not in Plan mode); it checks colours and a downloaded logo", async () => {
  assert.ok(WRITE_TOOLS.includes("course_logo_set"));
  assert.ok(writeToolNames().includes("mcp__course-studio__course_logo_set"));
  const { tools } = createCourseTools({ dir: path.join(os.tmpdir(), "no-such-course-dir") });
  const set = tools.find((x) => x.name === "course_logo_set");
  const r = await set.handler({ textBackground: "dark" }, {});
  assert.match(r.content[0].text, /download the course first/);
  const { z } = await import("zod");
  const schema = z.object(set.inputSchema);
  assert.equal(schema.safeParse({ background: { from: "#112233", to: "#445566" } }).success, true);
  assert.equal(schema.safeParse({ background: { from: "red" } }).success, false);
});

test("course_logo_set merges a title / background patch over the current logo; null removes a field or a language", async () => {
  const { call } = await setup();
  // the downloaded logo: title { cs }, background { from, to, direction }
  await call("course_logo_set", { title: { en: "Mathematics 6" } });
  let got = (await call("course_logo_get", {})).json.logo;
  assert.deepEqual(got.title, { cs: "Matematika 6", en: "Mathematics 6" }, "the other language stays");
  await call("course_logo_set", { title: { cs: "Matematika 6+" } });
  got = (await call("course_logo_get", {})).json.logo;
  assert.deepEqual(got.title, { cs: "Matematika 6+", en: "Mathematics 6" }, "an earlier edit of another language stays too");
  await call("course_logo_set", { background: { from: "#112233" } });
  got = (await call("course_logo_get", {})).json.logo;
  assert.deepEqual(got.background, { from: "#112233", to: "#0094dd", direction: "bottomRight" }, "to and direction stay");
  await call("course_logo_set", { title: { en: null } });
  assert.deepEqual((await call("course_logo_get", {})).json.logo.title, { cs: "Matematika 6+" });
  await call("course_logo_set", { subtitle: { cs: "Praktický kurz" } });
  const r = (await call("course_logo_set", { subtitle: null, background: null })).json;
  assert.equal(r.ok, true);
  got = (await call("course_logo_get", {})).json.logo;
  assert.ok(!got.subtitle?.cs, "the subtitle removed (the downloaded one is empty)");
  assert.equal("background" in got, false);
  assert.deepEqual(r.pending.sort(), ["background", "title"]);
});

test("course_logo_picture_generate: a writing tool that sets the logo picture and tells the window; course_logo_get shortens it", async () => {
  assert.ok(WRITE_TOOLS.includes("course_logo_picture_generate"));
  assert.ok(writeToolNames().includes("mcp__course-studio__course_logo_picture_generate"));
  const root = await mkdtemp(path.join(os.tmpdir(), "cktools-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  await pull({ dir: p.dir, client: fakeClient() });
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(2000, 1)]);
  const prompts = [];
  const images = { generate: async (dir, { prompt }) => { prompts.push(prompt); await writeFile(path.join(dir, "assets-logo.png"), png); return { file: "assets-logo.png" }; } };
  let heard = 0;
  const { tools } = createCourseTools({ dir: p.dir, images, onLogo: () => heard++ });
  const run = async (name, args) => JSON.parse((await tools.find((x) => x.name === name).handler(args, {})).content[0].text);
  const r = await run("course_logo_picture_generate", { extra: "a LoRa antenna" });
  assert.equal(r.ok, true, r.message);
  assert.deepEqual(r.pending, ["imageUri"]);
  assert.match(r.imageUri, /^data:image\/svg\+xml \(a picture generated here/);
  assert.equal(heard, 1);
  assert.match(prompts[0], /a LoRa antenna/);
  const got = await run("course_logo_get", {});
  assert.match(got.logo.imageUri, /^data:image\/svg\+xml \(a picture generated here, \d+ kB\)$/, "not the bytes");
  // course_logo_set does not take a data picture; without images the tool says why
  assert.match((await run("course_logo_set", { imageUri: "data:image/png;base64,AAAA" })).message ?? "", /course_logo_picture_generate/);
  assert.match((await run("course_logo_set", { imageUri: "  data:image/png;base64,AAAA" })).message ?? "", /course_logo_picture_generate/, "spaces before data: too");
  // the wish is capped, each call is a new prompt
  await run("course_logo_picture_generate", { extra: "z".repeat(2000) });
  assert.ok(!prompts[1].includes("z".repeat(301)) && prompts[1].includes("z".repeat(300)));
  assert.match(prompts[1], /Variant \S+/);
  const bare = createCourseTools({ dir: p.dir }).tools.find((x) => x.name === "course_logo_picture_generate");
  assert.match(JSON.parse((await bare.handler({}, {})).content[0].text).message, /not available/);
});

test("the agent translates by paths: only the target language is written, the language is added to the course, the status counts down", async () => {
  const { call, dir } = await setup();
  const before = (await call("translation_status", { to: "de" })).json;
  assert.ok(before.missingTexts > 0 && before.lessons.length && !before.done);
  const lesson = (await call("translation_status", { to: "de", lessonOid: OID.lesson1 })).json;
  const q = lesson.items.find((x) => x.key === `question/${OID.q1}`);
  assert.ok(q && q.paths.includes("task"));
  const cs = (await readModel(dir)).question[OID.q1];
  const r = (await call("entity_translate", { key: `question/${OID.q1}`, lang: "de", texts: Object.fromEntries(q.paths.map((p) => [p, `<uu5string/>DE ${p}`])) })).json;
  assert.deepEqual(r.stillMissing, []);
  assert.equal(r.languageAdded, "de");
  const m = await readModel(dir);
  assert.deepEqual(m.course.languages, ["cs", "en", "de"]);
  assert.equal(unwrap(m.question[OID.q1].task.cs) ?? m.question[OID.q1].task.cs, unwrap(cs.task.cs) ?? cs.task.cs, "the source language stays");
  assert.equal(unwrap(m.question[OID.q1].task.de), "<uu5string/>DE task");
  assert.equal((await call("translation_status", { to: "de" })).json.missingTexts, before.missingTexts - q.paths.length);
  assert.equal((await call("entity_translate", { key: `question/${OID.q1}`, lang: "de", texts: { "answerList.99": "x" } })).isError, true);
});
