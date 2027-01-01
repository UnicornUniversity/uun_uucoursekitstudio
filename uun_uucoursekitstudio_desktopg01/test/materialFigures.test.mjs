import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { localImagesOf } from "@uun/uustudio-core/inlineImages";
import { createCourseTools, checkUu5String, WRITE_TOOLS } from "../src/main/courseMcp.mjs";
import { figureTag, withFigure, takeFigure } from "../src/main/materialFigure.mjs";
import { courseAgentPrompt } from "../src/main/agentPrompt.mjs";
import { applyLayout, plainText, unlayout } from "../src/main/courseModel/layout.mjs";
import { readModel } from "../src/main/courseStore.mjs";
import { readJournal } from "../src/main/journal.mjs";
import { createProject } from "../src/main/projects.mjs";
import { pull } from "../src/main/sync/pull.mjs";
import { fakeClient, OID, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");

async function setup() {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckmat-"));
  const { dir } = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  await pull({ dir, client: fakeClient() });
  await mkdir(path.join(dir, "sources"), { recursive: true });
  await writeFile(path.join(dir, "sources", "sources.json"), JSON.stringify([{ id: "s1", kind: "file", title: "Workshop 2.pptx", file: "files/w.pptx" }, { id: "s2", kind: "file", title: "a.md", file: "files/a.md" }]));
  const asked = [];
  const materialPages = {
    index: async () => ({ title: "Workshop 2.pptx", unit: "slide", pages: [{ page: 2, title: "IoT Ekosystém", shapes: 12, pictures: [{ box: { x: 26, y: 20, width: 49, height: 59 } }] }] }),
    look: async (_d, id, figure, { crop }) => { asked.push([id, figure, crop]); return { file: `/x/${figure}.jpg`, type: "image/jpeg", data: Buffer.from("jpg"), name: "IoT Ekosystém", missing: [] }; },
    take: async (_d, id, figure, { crop }) => { asked.push([id, figure, crop]); return { data: PNG, type: "image/png", page: 2, name: 'IoT "Ekosystém"', title: "Workshop 2.pptx", unit: "slide", missing: ["chart"] }; },
  };
  const { tools } = createCourseTools({ dir, materialPages, journal: { group: "agent:m1", label: "Převezmi schéma", by: { name: "A", agent: "Claude" } } });
  const call = async (name, args = {}) => { const r = await tools.find((t) => t.name === name).handler(args, {}); let json = null; try { json = JSON.parse(r.content[0].text); } catch { /* a plain text */ } return { ...r, text: r.content[0].text, json }; };
  return { dir, call, asked };
}

test("files of the materials can be seen: the list says so, source_pages and source_page_view show their slides", async () => {
  const { dir, call } = await setup();
  const list = (await call("sources_list")).json;
  assert.match(list[0].see, /source_page_view/);
  assert.equal(list[1].see, undefined);
  assert.match((await call("source_pages", { id: "s1" })).text, /p2 IoT Ekosystém \| pictures: p2\.1 .* \| drawn: 12 lines and shapes/);
  const seen = await call("source_page_view", { id: "s1", figures: ["p2"] });
  assert.deepEqual(seen.content.map((c) => c.type), ["text", "image"]); // the same MCP content goes to Claude and Codex
  // without the window for drawing (not in the app, in the check) the tools are not offered
  assert.ok(!createCourseTools({ dir }).tools.some((t) => /^source_(pages|page_view|figure_insert)$/.test(t.name)));
  assert.ok(WRITE_TOOLS.includes("source_figure_insert") && !WRITE_TOOLS.includes("source_page_view"));
});

test("source_figure_insert puts a part of a slide into a card: a picture of the course with its origin under it, one entry of the journal", async () => {
  const { dir, call, asked } = await setup();
  const card = (await call("card_add", { lessonOid: OID.lesson1, name: "Ekosystém", task: "<uu5string/>Co tvoří ekosystém IoT?", solution: "<uu5string/>Zařízení, síť a <strong>aplikace</strong>." })).json;
  const crop = { x: 25, y: 19, width: 50, height: 61 };
  const r = (await call("source_figure_insert", { id: "s1", figure: "p2", crop, key: card.key, field: "solution" })).json;
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(asked.at(-1), ["s1", "p2", crop]);
  assert.match(r.path, /^assets\/[0-9a-f]{6}-IoT-Ekosystem\.png$/);
  assert.equal(r.caption, "Zdroj: Workshop 2.pptx, snímek 2");
  assert.deepEqual(r.notShown, ["chart"]);
  assert.deepEqual(await readFile(path.join(dir, r.path)), PNG);
  const saved = (await readModel(dir)).knowledgeCard[card.oid];
  assert.deepEqual(localImagesOf(saved), [r.path]); // what the publish uploads
  assert.deepEqual(checkUu5String(saved.solution.cs), []);
  assert.equal(plainText(saved.solution.cs), "Zařízení, síť a aplikace . Zdroj: Workshop 2.pptx, snímek 2".replace(" .", "."));
  assert.match(unlayout(saved.solution.cs), /^<uu5string\/>Zařízení, síť a <strong>aplikace<\/strong>\.\s*<Uu5Bricks\.Section/); // inside the Section of the text, not next to it
  assert.deepEqual(applyLayout("knowledgeCard", saved), saved); // saving again keeps the picture and its caption together
  assert.equal((await readJournal(dir)).entries.filter((e) => e.source === "agent").length, 1);
  // a caption in the words of the rules, before the text
  const own = (await call("source_figure_insert", { id: "s1", figure: "p2.1", key: card.key, field: "task", mode: "prepend", caption: "Obrázek: J. Novák <Workshop 2>" })).json;
  const task = (await readModel(dir)).knowledgeCard[card.oid].task.cs;
  assert.ok(task.indexOf(own.path) < task.indexOf("Co tvoří"));
  assert.match(plainText(task), /Obrázek: J\. Novák <Workshop 2>/);
});

test("source_figure_insert: a picture of an answer of T04, a picture only kept, and targets that take none", async () => {
  const { dir, call, asked } = await setup();
  const q = (await call("question_add", { lessonOid: OID.lesson1, type: "T04" })).json;
  const a = (await call("source_figure_insert", { id: "s1", figure: "p2.1", key: q.key, field: "answerList", answerIndex: 0 })).json;
  assert.equal((await readModel(dir)).question[q.oid].answerList[0].imageFile.cs, a.path);
  assert.match(a.note, /Workshop 2\.pptx, snímek 2/);
  const kept = (await call("source_figure_insert", { id: "s1", figure: "p2", lang: "en", caption: "" })).json;
  assert.ok(kept.tag.includes(kept.path) && !kept.tag.includes("RichText"));
  const before = asked.length;
  const cloze = (await call("question_add", { lessonOid: OID.lesson1, type: "T01" })).json;
  assert.match((await call("source_figure_insert", { id: "s1", figure: "p2", key: cloze.key, field: "task" })).text, /instruction/);
  assert.ok((await call("source_figure_insert", { id: "s1", figure: "p2", key: "course", field: "desc" })).isError);
  assert.ok((await call("source_figure_insert", { id: "s1", figure: "p2", key: `lesson/${OID.lesson1}`, field: "name" })).isError);
  assert.ok((await call("source_figure_insert", { id: "s1", figure: "p2", key: q.key, field: "answerList", answerIndex: 9 })).isError);
  assert.equal(asked.length, before); // a wrong target is refused before a picture is made
});

test("a picture uuCourseKit does not take is drawn anew; a text with only a picture keeps its caption small", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "ckmat-")), crops = [];
  const materialPages = { take: async (_d, _i, _f, { crop }) => { crops.push(crop); return { data: PNG, type: crop ? "image/png" : "image/tiff", page: null, name: "", title: "a.docx", unit: "picture", missing: [] }; } };
  const f = await takeFigure(dir, materialPages, { id: "s", figure: "d1", lang: "cs" });
  assert.match(f.path, /-a-docx\.png$/);
  assert.equal(f.origin, "a.docx");
  assert.equal(crops.length, 2);
  const only = withFigure("", figureTag({ path: f.path, name: "x" }, "Zdroj: a.docx"));
  const saved = applyLayout("knowledgeCard", { solution: { cs: only } });
  assert.match(saved.solution.cs, /"fontSize":"12px"/);
  assert.deepEqual(applyLayout("knowledgeCard", saved), saved);
});

test("the prompt tells the agent it can see the files and how to take a picture over", () => {
  const p = courseAgentPrompt({ courseName: "K", languages: ["cs"], editingLanguage: "cs" });
  assert.match(p, /PICTURES OF FILES \(pdf, pptx, docx/);
  assert.match(p, /source_pages, source_page_view, source_figure_insert/);
});
