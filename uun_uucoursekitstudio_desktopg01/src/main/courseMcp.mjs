// The tools of the agent for the course (MCP server "course-studio"): reading the course and its sources, and changing it through the
// same operations and validation as the editors (courseModel/edit.mjs). Everything stays local until the author publishes.
// `tool()` objects serve Claude in-process (createSdkMcpServer) and Codex over HTTP (studioMcpHttp of the core).
import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { readModel, writeEntity, deleteEntity, RULES_FILE } from "./courseStore.mjs";
import { courseTree, entityMap, hashOf } from "./courseModel/normalize.mjs";
import { validateEntity, QUESTION_TYPES } from "./courseModel/schemas.mjs";
import * as Edit from "./courseModel/edit.mjs";
import { listSources, readSource, searchSources, setCoverage } from "./sources.mjs";

export const SERVER = "course-studio";
const text = (t) => ({ content: [{ type: "text", text: typeof t === "string" ? t : JSON.stringify(t, null, 2) }] });
const fail = (t) => ({ content: [{ type: "text", text: t }], isError: true });
const lsi = (v, lang) => (v && typeof v === "object" ? v[lang] ?? Object.values(v).find(Boolean) ?? "" : v ?? "");

/** Tools that change the course: taken away in Plan mode. */
export const WRITE_TOOLS = ["structure_add", "structure_move", "structure_remove", "entity_update", "card_add", "question_add", "item_move", "item_remove", "coverage_set"];
export const writeToolNames = () => WRITE_TOOLS.map((t) => `mcp__${SERVER}__${t}`);

/** A light check of uu5string: the prefix and balanced tags. Returns [] or a list of problems. */
export function checkUu5String(t) {
  const s = String(t ?? "");
  if (!s.trim()) return [];
  const problems = [];
  if (!/^\s*<uu5string\s*\/>/.test(s)) problems.push("uu5string content must start with <uu5string/> (plain text without it is shown as text)");
  const body = s.replace(/^\s*<uu5string\s*\/>/, "").replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""');
  const stack = [];
  for (const m of body.matchAll(/<(\/?)([A-Za-z][\w.]*)[^<>]*?(\/?)>/g)) {
    const [, close, name, self] = m;
    if (self || /^(br|hr|img|input)$/i.test(name)) continue;
    if (!close) stack.push(name);
    else if (stack.pop() !== name) { problems.push(`closing tag </${name}> does not match`); break; }
  }
  if (stack.length) problems.push(`unclosed tag <${stack.at(-1)}>`);
  return problems;
}

/** uu5string problems in the texts of an entity: { "task.cs": [...] }. */
function uu5Problems(entity) {
  const out = {};
  const visit = (v, p) => {
    if (typeof v === "string") { if (/^\s*<uu5string\s*\/>/.test(v) || /<Uu5\w+\./.test(v)) { const pr = checkUu5String(v); if (pr.length) out[p] = pr; } }
    else if (Array.isArray(v)) v.forEach((x, i) => visit(x, `${p}[${i}]`));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) visit(x, p ? `${p}.${k}` : k);
  };
  visit(entity, "");
  return out;
}

/**
 * The tools for one course folder. `onChange(keys)` tells the window what changed.
 */
export function createCourseTools({ dir, onChange = () => {}, lang: langOf = () => "cs" }) {
  async function change(op, ...args) {
    const model = await readModel(dir);
    const before = Object.fromEntries(Object.entries(entityMap(model)).map(([k, e]) => [k, hashOf(e)]));
    const result = Edit[op](model, ...args);
    const after = entityMap(model);
    const changed = Object.keys(after).filter((k) => before[k] !== hashOf(after[k]));
    const removed = Object.keys(before).filter((k) => !(k in after));
    for (const k of changed) await writeEntity(dir, k.split("/")[0], after[k]);
    for (const k of removed) { const [kind, oid] = k.split("/"); await deleteEntity(dir, kind, oid); }
    if (changed.length || removed.length) onChange([...changed, ...removed]);
    const problems = {};
    for (const k of changed) {
      const v = validateEntity(k.split("/")[0], after[k]);
      const u = uu5Problems(after[k]);
      if (!v.ok || Object.keys(u).length) problems[k] = { schema: v.ok ? [] : v.issues, uu5string: u };
    }
    return { result, changed, removed, problems };
  }
  const report = (r, what) => text({ ok: !Object.keys(r.problems).length, ...what, changed: r.changed, removed: r.removed, ...(Object.keys(r.problems).length ? { problems: r.problems, hint: "Saved, but fix the problems (call entity_update with corrected data)." } : {}) });
  const guard = (fn) => async (args) => { try { return await fn(args); } catch (e) { return fail(String(e?.message ?? e)); } };
  const ref = z.string().describe("oid of the entity (24 hex chars) or a local id like local:ab12cd34ef56");

  const tools = [
    tool("course_outline", "The course: its settings (name, languages, structure type), and the tree of blocks → topics → lessons with oids and the number of cards and questions in each lesson, plus the tests. Start here.", {},
      guard(async () => {
        const model = await readModel(dir), tree = courseTree(model), lang = langOf();
        const items = (l) => (l.itemList ?? []).reduce((a, i) => ((a[i.type] = (a[i.type] ?? 0) + 1), a), {});
        return text({
          course: { name: model.course?.name, languages: model.course?.languages, primaryLanguage: model.course?.primaryLanguage, publishedLanguages: model.course?.publishedLanguages, structureType: model.course?.structureType, editingLanguage: lang },
          blocks: tree.blocks.map((b) => ({ oid: b.oid, name: lsi(b.name, lang), topics: b.topics.map((t) => ({ oid: t.oid, name: lsi(t.name, lang), lessons: t.lessons.map((l) => ({ oid: l.oid, name: lsi(l.name, lang), cards: items(l).knowledgeCard ?? 0, questions: items(l).question ?? 0 })) })) })),
          tests: Object.values(model.test).map((t) => ({ oid: t.oid, name: lsi(t.name, lang), category: t.category })),
        });
      })),
    tool("rules_get", "The rules of this course written by the author (target group, language, tone, length of lessons, preferred question types …). Follow them.", {},
      guard(async () => text(await readFile(path.join(dir, RULES_FILE), "utf8").catch(() => "(no rules)")))),
    tool("entity_get", "One entity of the course as JSON: key is 'course' or '<kind>/<oid>' with kind block | topic | lesson | knowledgeCard | question | test.", { key: z.string() },
      guard(async ({ key }) => { const e = entityMap(await readModel(dir))[key]; return e ? text({ key, data: e, validation: validateEntity(key.split("/")[0], e) }) : fail(`Not found: ${key}`); })),
    tool("lesson_get", "A lesson with all its cards and questions in order (full data of each).", { lessonOid: ref },
      guard(async ({ lessonOid }) => {
        const model = await readModel(dir), l = model.lesson[lessonOid];
        if (!l) return fail(`Lesson ${lessonOid} does not exist.`);
        return text({ lesson: l, items: (l.itemList ?? []).map((i) => ({ type: i.type, data: model[i.type]?.[i.oid] ?? null })) });
      })),
    tool("structure_add", "Add a block (to the course), a topic (to a block, parentOid) or a lesson (to a topic, parentOid). Returns the new oid.", {
      kind: z.enum(["block", "topic", "lesson"]), parentOid: ref.optional(), name: z.string().describe("name in the editing language"), lang: z.string().optional(),
    }, guard(async ({ kind, parentOid, name, lang }) => {
      const l = lang || langOf();
      const op = { block: () => change("addBlock", { name, lang: l }), topic: () => change("addTopic", parentOid, { name, lang: l }), lesson: () => change("addLesson", parentOid, { name, lang: l }) }[kind];
      if (kind !== "block" && !parentOid) return fail("parentOid is required for a topic or a lesson.");
      const r = await op();
      return report(r, { oid: r.result, kind });
    })),
    tool("structure_move", "Move a block, topic or lesson by delta places within its parent (negative = up).", { kind: z.enum(["block", "topic", "lesson"]), oid: ref, delta: z.number().int() },
      guard(async ({ kind, oid, delta }) => report(await change("move", kind, oid, delta), { index: undefined }))),
    tool("structure_remove", "Delete a block, topic or lesson with everything under it (cards and questions used only there too). Ask the user before deleting what they did not ask to delete.", { kind: z.enum(["block", "topic", "lesson"]), oid: ref },
      guard(async ({ kind, oid }) => report(await change("removeStructure", kind, oid), {}))),
    tool("entity_update", "Change an entity. Give `patch` (top-level attributes to replace, e.g. { name: { cs: '…' } } or { answerList: [...] }) — LSI texts replace the whole map, so include every language you keep. Order of children changes only with the move tools. Returns schema and uu5string problems to fix.", {
      key: z.string().describe("'course' or '<kind>/<oid>'"), patch: z.record(z.string(), z.any()),
    }, guard(async ({ key, patch }) => {
      const cur = entityMap(await readModel(dir))[key];
      if (!cur) return fail(`Not found: ${key}`);
      return report(await change("updateEntity", key, { ...cur, ...patch }), { key });
    })),
    tool("card_add", "Add a knowledge card to a lesson. task = the front (a question or a term), solution = the back (the explanation). Both uu5string in the editing language.", {
      lessonOid: ref, name: z.string(), task: z.string(), solution: z.string(), index: z.number().int().optional().describe("position in the lesson, default the end"), lang: z.string().optional(),
    }, guard(async ({ lessonOid, name, task, solution, index, lang }) => { const r = await change("addCard", lessonOid, { name, task, solution, index, lang: lang || langOf() }); return report(r, { oid: r.result, key: `knowledgeCard/${r.result}` }); })),
    tool("question_add", `Add a question to a lesson. type: ${Object.entries(QUESTION_TYPES).map(([t, d]) => `${t} ${d}`).join("; ")}. data = the attributes of the question (name, instruction, task, answerList, correctAnswerIndexList, correctAnswer …) as LSI maps in the editing language, see the reference in the instructions. Missing attributes come from a template.`, {
      lessonOid: ref, type: z.enum(Object.keys(QUESTION_TYPES)), data: z.record(z.string(), z.any()).optional(), index: z.number().int().optional(), lang: z.string().optional(),
    }, guard(async ({ lessonOid, type, data, index, lang }) => {
      const l = lang || langOf();
      const r = await change("addQuestion", lessonOid, type, { lang: l, index });
      const key = `question/${r.result}`;
      if (data && Object.keys(data).length) {
        const cur = entityMap(await readModel(dir))[key];
        const r2 = await change("updateEntity", key, { ...cur, ...data, type });
        return report({ ...r2, changed: [...new Set([...r.changed, ...r2.changed])] }, { oid: r.result, key });
      }
      return report(r, { oid: r.result, key });
    })),
    tool("item_move", "Move a card or question within a lesson by delta places.", { lessonOid: ref, oid: ref, delta: z.number().int() },
      guard(async ({ lessonOid, oid, delta }) => {
        const model = await readModel(dir), it = model.lesson[lessonOid]?.itemList?.find((i) => i.oid === oid);
        if (!it) return fail("The item is not in the lesson.");
        return report(await change("move", it.type, oid, delta, { lessonOid }), {});
      })),
    tool("item_remove", "Take a card or question out of a lesson (deleted when no other lesson or test uses it).", { lessonOid: ref, oid: ref },
      guard(async ({ lessonOid, oid }) => report(await change("unlinkItem", lessonOid, oid), {}))),
    tool("sources_list", "The study materials of the course: files (with text you can read) and links to uuBookKit / uuManagementKit documents (read them with your uuBookKit / uuManagementKit tools) and web pages; with the lessons each covers.", {},
      guard(async () => text((await listSources(dir)).map(({ id, kind, title, url, chars, lessonOids, error }) => ({ id, kind, title, url, chars, lessonOids, error }))))),
    tool("source_read", "Read the text of a study material (part by part for long ones: offset, limit in characters).", { id: z.string(), offset: z.number().int().optional(), limit: z.number().int().optional() },
      guard(async ({ id, offset, limit }) => text(await readSource(dir, id, { offset, limit })))),
    tool("sources_search", "Find lines in the texts of the study materials that contain all the given words.", { query: z.string() },
      guard(async ({ query }) => text(await searchSources(dir, query)))),
    tool("coverage_set", "Record which study materials a lesson is based on (the coverage of lessons by materials the author sees).", { lessonOid: ref, sourceIds: z.array(z.string()) },
      guard(async ({ lessonOid, sourceIds }) => { const r = await setCoverage(dir, lessonOid, sourceIds); onChange([`lesson/${lessonOid}`]); return text({ ok: true, lessonOid, sources: r }); })),
    tool("uu5string_check", "Check uu5string content before saving it: the <uu5string/> prefix and balanced tags.", { text: z.string() },
      guard(async ({ text: t }) => { const p = checkUu5String(t); return text(p.length ? { ok: false, problems: p } : { ok: true }); })),
  ];
  return { tools, server: () => createSdkMcpServer({ name: SERVER, version: "0.1.0", tools }) };
}
