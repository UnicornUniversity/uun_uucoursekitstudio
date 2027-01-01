// The tools of the agent for the course (MCP server "course-studio"): reading the course and its sources, and changing it through the
// same operations and validation as the editors (courseModel/edit.mjs). Everything stays local until the author publishes.
// `tool()` objects serve Claude in-process (createSdkMcpServer) and Codex over HTTP (studioMcpHttp of the core).
import { randomUUID } from "node:crypto";
import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { readModel, writeEntity, deleteEntity, RULES_FILE } from "./courseStore.mjs";
import { recordChange } from "./journal.mjs";
import { courseTree, entityMap, hashOf } from "./courseModel/normalize.mjs";
import { validateEntity, QUESTION_TYPES } from "./courseModel/schemas.mjs";
import * as Edit from "./courseModel/edit.mjs";
import { layoutOf, unlayout } from "./courseModel/layout.mjs";
import { testKindOf, blockOfTest } from "./courseModel/testKinds.mjs";
import { checkTest, checkTests, testRanges, hiddenShortfall } from "./courseModel/testCheck.mjs";
import { topicPrompt, styleRules, backgroundRules, logoRules } from "./imagePrompt.mjs";
import { generateLogoPicture, shortImageUri, LOGO_WISH_MAX } from "./logoPicture.mjs";
import { readLogo, setLogoLocal, EDITABLE } from "./courseLogo.mjs";
import { readAsset, cachedImage, saveAsset } from "./assets.mjs";
import { sniff } from "@uun/uustudio-core/attachments";
import { backgroundSummary, cleanColorConfig, makeBackground, withBackground, withoutBackground } from "./courseBackground.mjs";
import { listSources, readSource, searchSources, setCoverage } from "./sources.mjs";
import { takeFigure, figureTag, withFigure } from "./materialFigure.mjs";
import { materialViewTools, cropArg, seeNote } from "@uun/uustudio-core/materialTools";
import { IMAGE_KINDS } from "./inlineImages.mjs";
import { readPersonas, writePersonas, BLOOM, readAudit, setFindingStatus } from "./audit.mjs";
import { textSlots, missingIn, setTranslation, missingTranslations } from "./courseModel/translation.mjs";
import { diagramFromMermaid, withDiagram, withDiagramsSimpleMode, readDiagrams, diagramIcons, iconRegister } from "@uun/uustudio-core/uubmlDiagram";

/** The icons of the things the course already draws: every text of the model with a diagram (iconRegister of the core). */
function courseIcons(model) {
  const out = [];
  const walk = (v) => { if (typeof v === "string") { if (v.includes("UuBml.Draw.Diagram")) out.push(...diagramIcons(v)); } else if (v && typeof v === "object") for (const x of Object.values(v)) walk(x); };
  walk(model);
  return iconRegister(out);
}

export const SERVER = "course-studio";
const text = (t) => ({ content: [{ type: "text", text: typeof t === "string" ? t : JSON.stringify(t, null, 2) }] });
const fail = (t) => ({ content: [{ type: "text", text: t }], isError: true });
const lsi = (v, lang) => (v && typeof v === "object" ? v[lang] ?? Object.values(v).find(Boolean) ?? "" : v ?? "");

import { readRules, writeRules, readGlobalRules, writeGlobalRules, appendRule, appendGlobalRule } from "./rules.mjs";
import { parseRules, editItem } from "@uun/uustudio-core/rulesDoc";

/** Tools that change the course: taken away in Plan mode (the rules tools stay). */
export const WRITE_TOOLS = ["image_generate", "topic_image_generate", "diagram_set", "source_figure_insert", "structure_add", "structure_move", "structure_remove", "entity_update", "entity_translate", "card_add", "question_add", "item_move", "item_remove", "coverage_set", "state_set", "test_add", "test_update", "test_range_set", "test_ranges_auto", "test_remove", "question_set_hidden", "finding_set_status", "course_background_generate", "course_background_copy", "course_background_colors_set", "course_background_remove", "course_logo_set", "course_logo_picture_generate"];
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

/** The check of one test for the agent (English messages, no names of lessons needed: oids). */
function testCheckOf(model, oid) {
  return {
    kind: testKindOf(model, oid), blockOid: blockOfTest(model, oid),
    ranges: testRanges(model, oid).map((r) => ({ index: r.index, startPoint: r.range.startPoint, endPoint: r.range.endPoint, priority: r.range.priority, hiddenQuestionsShare: r.range.hiddenQuestionsShare ?? 0, lessons: r.lessons.length, takes: r.need, available: r.pool })),
    problems: checkTest(model, oid).map((x) => `${x.severity}: ${x.message.en}`),
    missingHidden: hiddenShortfall(model, oid),
  };
}

/**
 * The tools for one course folder. `onChange(keys)` tells the window what changed.
 */
/** A patch of course_logo_set merged over the logo shown: an LSI (title, subtitle) and the background change only in the given keys (null removes one). */
export function mergeLogoPatch(logo, patch) {
  const out = { ...(patch ?? {}) };
  const over = (cur, p) => {
    const m = { ...(cur && typeof cur === "object" ? cur : {}) };
    for (const [k, v] of Object.entries(p)) { if (v == null || v === "") delete m[k]; else m[k] = v; }
    return Object.keys(m).length ? m : null;
  };
  for (const k of ["title", "subtitle", "background"]) if (out[k] && typeof out[k] === "object") out[k] = over(logo?.[k], out[k]);
  return out;
}

export function createCourseTools({ dir, journal = null, onChange = () => {}, onRules = () => {}, onPersonas = () => {}, onLogo = () => {}, onAudit = () => {}, images = null, fetchLink = null, copyBackground = null, remoteImage = null, pictures = null, materialPages = null, lang: langOf = () => "cs" }) {
  async function change(op, ...args) {
    const model = await readModel(dir);
    const prev = journal ? structuredClone(entityMap(model)) : {}; // the entities as they were (the model is changed in place)
    const before = Object.fromEntries(Object.entries(entityMap(model)).map(([k, e]) => [k, hashOf(e)]));
    const result = Edit[op](model, ...args);
    Edit.orderRanges(model); // lessons moved: the ranges of tests keep their start before their end
    Edit.numberCheckpoints(model); // "1. kontrolní bod", "2. kontrolní bod" … by the order of the blocks
    const after = entityMap(model);
    const changed = Object.keys(after).filter((k) => before[k] !== hashOf(after[k]));
    const removed = Object.keys(before).filter((k) => !(k in after));
    for (const k of changed) await writeEntity(dir, k.split("/")[0], after[k]);
    for (const k of removed) { const [kind, oid] = k.split("/"); await deleteEntity(dir, kind, oid); }
    if (changed.length || removed.length) {
      // the journal of the course: one entry per request to the agent (journal.group); a failure there never fails the change
      if (journal) {
        const touched = [...changed, ...removed];
        await recordChange(dir, { source: "agent", label: journal.label, by: journal.by, group: journal.group, before: Object.fromEntries(touched.map((k) => [k, prev[k] ?? null])), after: Object.fromEntries(touched.map((k) => [k, after[k] ?? null])) }).then((e) => e && journal.onRecord?.(), (e) => console.warn("journal:", e?.message ?? e));
      }
      onChange([...changed, ...removed]);
    }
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
  /** A patch that changes one uu5string text of an entity by `edit`: a field, or an answer of answerList (answerIndex). Throws on what is no such text. */
  function textPatch(cur, { key, field, lang: l, answerIndex }, edit) {
    if (field === "answerList") {
      const list = Array.isArray(cur.answerList) ? structuredClone(cur.answerList) : [];
      const a = list[answerIndex ?? -1];
      if (!a || typeof a !== "object" || Array.isArray(a)) throw new Error("answerIndex must point to a text answer (an LSI map) of T02 / T03 / T07.");
      a[l] = edit(a[l]);
      return { answerList: list };
    }
    if (["name", "oid", "type", "state"].includes(field)) throw new Error(`${field} is not a uu5string text.`);
    const v = cur[field];
    if (v != null && (typeof v !== "object" || Array.isArray(v))) throw new Error(`${field} is not a text (LSI map) of ${key}.`);
    return { [field]: { ...(v ?? {}), [l]: edit(v?.[l]) } };
  }
  const ref = z.string().describe("oid of the entity (24 hex chars) or a local id like local:ab12cd34ef56");

  const tools = [
    tool("course_outline", "The course: its settings (name, languages, structure type), and the tree of blocks → topics → lessons with oids and the number of cards and questions in each lesson, plus the tests. Start here.", {},
      guard(async () => {
        const model = await readModel(dir), tree = courseTree(model), lang = langOf();
        const items = (l) => (l.itemList ?? []).reduce((a, i) => { const k = i.type === "question" && model.question[i.oid]?.hiddenQuestion ? "hidden" : i.type; a[k] = (a[k] ?? 0) + 1; return a; }, {});
        return text({
          course: { name: model.course?.name, languages: model.course?.languages, primaryLanguage: model.course?.primaryLanguage, publishedLanguages: model.course?.publishedLanguages, structureType: model.course?.structureType, editingLanguage: lang },
          states: Edit.stateSummary(model),
          blocks: tree.blocks.map((b) => ({ oid: b.oid, name: lsi(b.name, lang), state: b.state ?? "initial", topics: b.topics.map((t) => ({ oid: t.oid, name: lsi(t.name, lang), state: t.state ?? "initial", lessons: t.lessons.map((l) => ({ oid: l.oid, name: lsi(l.name, lang), state: l.state ?? "initial", cards: items(l).knowledgeCard ?? 0, questions: items(l).question ?? 0, hiddenQuestions: items(l).hidden ?? 0 })) })), checkpointOid: b.testOid ?? null })),
          tests: Object.values(model.test).map((t) => ({ oid: t.oid, name: lsi(t.name, lang), kind: testKindOf(model, t.oid), blockOid: blockOfTest(model, t.oid), state: t.state ?? "initial", limitType: t.limitType, maxQuestionNumber: t.maxQuestionNumber, maxDuration: t.maxDuration, hideTest: Boolean(t.hideTest), ranges: (t.priorityRanges ?? []).length, problems: checkTest(model, t.oid).filter((x) => x.severity !== "info").map((x) => x.message.en) })),
          testProblems: checkTests(model).course.map((x) => x.message.en),
        });
      })),
    tool("rules_get", "The rules the author keeps: of this course (scope 'course': target group, language, tone, length of lessons, preferred question types …) or of all courses (scope 'global'). Follow them.", { scope: z.enum(["course", "global"]).optional() },
      guard(async ({ scope }) => text((scope === "global" ? await readGlobalRules(path.dirname(dir)) : await readRules(dir)) || "(no rules)"))),
    // allowed in Plan mode too: rules are what the author decided, not course content (the plan is still built only after approval)
    tool("rules_add", "Record a rule yourself, without asking: one the author stated or confirmed (an answer to your question, a decision, a requirement: e.g. 'Cílová skupina: studenti VŠ, základy sítí a Linuxu'), the general rule behind a correction of the author (what you did wrong or forgot), or a convention your work settled (end it with \"(odvozeno)\"); rules_get first, rules_update instead of a duplicate. scope 'course' = this course (default), 'global' = all courses (only when the author says it holds always). section e.g. 'Obecné' (default), 'Struktura kurzu', 'Kartičky', 'Otázky', 'Jazyk a styl', 'Lekce: <name>'. Write it in the language of the author, one rule per call. Returns its id (R-001 / G-001).", { text: z.string(), scope: z.enum(["course", "global"]).optional(), section: z.string().optional() },
      guard(async ({ text: t, scope, section }) => { const r = scope === "global" ? await appendGlobalRule(path.dirname(dir), t, section) : await appendRule(dir, t, section); onRules(); return text({ ok: true, id: r.id }); })),
    tool("image_generate", "Generate a picture with the image model the author picked, OpenAI or Google (only when the author has it on in Settings) and save it into assets/ of the course. Returns its path (\"assets/…\"): put it into an answer of a T04 / T05 question as imageFile: { <lang>: path }, or into any uu5string text (card, question, answer, description) as <Uu5ImagingBricks.Image src=\"assets/…\" …/> with entity_update (it is uploaded on publish). For the picture of a topic use topic_image_generate instead. Write the prompt in English, concrete (subject, style, background); for answers of one question keep the same style. At most 4 per request; the same prompt is never paid twice.", {
      prompt: z.string(), name: z.string().optional(), size: z.enum(["1024x1024", "1536x1024", "1024x1536"]).optional(), quality: z.enum(["low", "medium", "high"]).optional(), transparent: z.boolean().optional(),
    }, guard(async (a) => {
      if (!images) return text({ ok: false, message: "Picture generation is not available in this app." });
      const r = await images.generate(dir, a);
      return text(r.file ? { ok: true, path: r.file, reused: Boolean(r.reused) } : { ok: false, message: r.message });
    })),
    tool("diagram_set", "Draw a uuBml diagram (UuBml.Draw.Diagram, as uuCourseKit shows it) into a uu5string text: write it as Mermaid and the app lays it out and puts it into the text itself (no Node.js or script of yours is needed; never write the diagram JSON yourself). Use it for flows, architectures, processes, data paths (e.g. a Node-RED flow: broker → mqtt in → debug), state machines, ER models. Mermaid kinds: flowchart/graph (TD | LR), stateDiagram-v2, classDiagram, erDiagram, C4Context/C4Container, mindmap, timeline (no sequenceDiagram). Node shapes pick icons: [text] box, [(text)] database, ((text)) circle, {text} decision, [[text]] subroutine; edge labels -->|label|; subgraph = a group. `overlay` sets what Mermaid cannot: { nodes: { <mermaid id>: { importance: 'objective'|'high'|'normal'|'low'|'problem', type, badge } }, edges: { … } }. Labels in the editing language. Target: `field` of the entity (task, solution, instruction, desc, startDesc, successFeedback…) in `lang`, or an answer of answerList (answerIndex) of T02 / T03 / T07; mode append (default: after the text), prepend (before it), replace (the diagram number `index` of the text; read it first with diagram_read). ICONS: one thing has one icon in the whole course — a node with no icon of its own gets by itself the icon its thing (by its caption) has in the other diagrams of the course (report icons.sameAsElsewhere); another icon only on purpose, in `overlay`: { \"nodes\": { \"<node id>\": { \"type\": … } } } with a key (server, notebook, router…), \"stencil/icon\" or { \"stencil\", \"icon\" } as diagram_read gives it in its overlay. Returns the layout report: fix warnings or layoutIssues by simplifying the Mermaid; icons.differentFromElsewhere = a node whose icon differs from the same thing elsewhere. A diagram is in simple mode (simpleMode, default true: shown as a picture, without its name, toolbar and download buttons). Without `mermaid` the tool only sets simpleMode of the diagrams already in the text (the one number `index`, or all of them) and keeps them as they are — use that to turn simple mode on or off for an existing diagram.", {
      key: z.string().describe("'<kind>/<oid>' of a card, question, lesson, topic, block or test"), field: z.string(), lang: z.string().optional(), answerIndex: z.number().int().min(0).optional(),
      mermaid: z.string().optional().describe("The diagram as Mermaid; leave out to only set simpleMode of the diagrams in the text"),
      direction: z.enum(["TD", "LR", "BT", "RL"]).optional(), overlay: z.record(z.string(), z.any()).optional(),
      mode: z.enum(["append", "prepend", "replace"]).optional(), index: z.number().int().min(0).optional(),
      simpleMode: z.boolean().optional().describe("Simple mode of the diagram (default true): no name, toolbar or download buttons"),
    }, guard(async ({ key, field, lang, answerIndex, mermaid, direction, overlay, mode, index, simpleMode = true }) => {
      const model = await readModel(dir);
      const cur = entityMap(model)[key];
      if (!cur) return fail(`Not found: ${key}`);
      const l = lang || langOf();
      let edit, rep, count = 0;
      if (mermaid?.trim()) {
        let tag;
        try { ({ tag, report: rep } = diagramFromMermaid(mermaid, { direction, overlay, simpleMode, icons: courseIcons(model) })); } catch (e) { return fail(`The Mermaid could not be turned into a diagram: ${e?.message ?? e}`); }
        edit = (t) => withDiagram(t, tag, { mode, index });
      } else {
        edit = (t) => { const r = withDiagramsSimpleMode(t, simpleMode, index); count = r.count; return r.text; };
      }
      const patch = textPatch(cur, { key, field, lang: l, answerIndex }, edit);
      if (!mermaid?.trim() && !count) return fail("The text has no uuBml diagram to set simpleMode of (draw one with mermaid).");
      return report(await change("updateEntity", key, { ...cur, ...patch }), { key, field, lang: l, ...(rep ? { diagram: rep } : { simpleMode, diagrams: count }) });
    })),
    tool("diagram_read", "The uuBml diagrams of a text as Mermaid (with a short summary of icons and positions): to check a diagram, or to change it — edit the Mermaid and write it back with diagram_set mode 'replace', its index and its `overlay` (the icons of its nodes; use its types to draw another diagram with the same icons).", {
      key: z.string(), field: z.string(), lang: z.string().optional(), answerIndex: z.number().int().min(0).optional(),
    }, guard(async ({ key, field, lang, answerIndex }) => {
      const cur = entityMap(await readModel(dir))[key];
      if (!cur) return fail(`Not found: ${key}`);
      const l = lang || langOf();
      const v = field === "answerList" ? cur.answerList?.[answerIndex ?? -1] : cur[field];
      const diagrams = readDiagrams(lsi(v, l));
      return text(diagrams.length ? { key, field, lang: l, diagrams } : { key, field, lang: l, diagrams: [], message: "No uuBml diagram in this text." });
    })),
    tool("topic_image_generate", "Generate the picture of a topic (shown on its tile in the course) in the style of the course: the prompt is built from the rules about pictures and from the topic (name, description, lessons); `extra` adds a wish of the author (in English). The picture is set as the topic's new image and uploaded when the author publishes. For many topics call it once per topic. Only when the author has picture generation on in Settings.", {
      topicOid: ref, extra: z.string().optional(),
    }, guard(async ({ topicOid, extra }) => {
      if (!images) return text({ ok: false, message: "Picture generation is not available in this app." });
      const model = await readModel(dir);
      const prompt = topicPrompt(model, topicOid, { style: await styleRules(dir), extra, lang: langOf() });
      const r = images.topicPicture ? await images.topicPicture(dir, { prompt, name: lsi(model.topic[topicOid].name, langOf()) || "tema" }) : await images.generate(dir, { prompt, name: "tema", size: "1536x1024", quality: "medium", transparent: true });
      if (!r.file) return text({ ok: false, message: r.message });
      const cur = entityMap(await readModel(dir))[`topic/${topicOid}`];
      await change("updateEntity", `topic/${topicOid}`, { ...cur, image: r.file });
      return text({ ok: true, topicOid, path: r.file, reused: Boolean(r.reused) });
    })),
    ...(pictures ? [
      tool("pictures_find", "The pictures of a page elsewhere, to take one into the course: a web page (e.g. the product page of a device, documentation), a page of a uuBookKit book (…/book/page?code=…) or a uuManagementKit document (…?oid=…, its page with pageOid), read with the author's sign-in. → the addresses of its pictures (src) with their alt texts (and width/height when the page gives them), in the order of the page; the first ones of a web page are often its main picture (meta). Then picture_download the one you want.", { url: z.string().describe("the address of the page") },
        async ({ url }) => { try { return text(await pictures.find(url)); } catch (e) { return fail(String(e?.message ?? e)); } }),
      tool("picture_download", "Download a picture by its address (a picture on the web, …/getBinaryData?code=… of a uuBookKit book or a picture of a uuManagementKit document, with the author's sign-in) into assets/ of the course. Returns its path (\"assets/…\"): look at it with image_view (is it the right thing, sharp enough?), then put it into a uu5string text as <Uu5ImagingBricks.Image src=\"assets/…\" …/> with entity_update, or into an answer of a T04 / T05 question as imageFile (uploaded on publish). Write where it comes from next to it (\"Zdroj: …\").", { url: z.string().describe("the address of the picture (from pictures_find, or one you know)"), name: z.string().optional().describe("a short name of the file (e.g. chester-push)") },
        async ({ url, name }) => { try { const p = await pictures.picture(url); const file = await saveAsset(dir, { type: p.type, data: p.data }, name || "picture"); return text({ ok: true, file, type: p.type, bytes: p.bytes, url: p.url }); } catch (e) { return fail(String(e?.message ?? e)); } }),
    ] : []),
    tool("image_view", "Look at a picture: the picture of a topic (topicOid: its new one in assets/, else the one in uuCourseKit), or a file of the course by path — a picture in assets/ (\"assets/…\"), a picture of a text already published to uuCourseKit (path = its src, \"…/ebc/file/getDataByBidAndOid?…\") or one the author sent in the chat (\".studio/attachments/…\"). Use it before regenerating pictures to keep their motifs, and to see a sample the author sent.", {
      topicOid: ref.optional(), path: z.string().optional(),
    }, guard(async ({ topicOid, path: rel }) => {
      let img;
      if (topicOid) {
        const tp = (await readModel(dir)).topic?.[topicOid];
        if (!tp) return fail(`topic ${topicOid} does not exist.`);
        if (typeof tp.image === "string" && tp.image) img = await readAsset(dir, tp.image);
        else if (tp.imageOid) img = await cachedImage(dir, tp.imageOid, async () => { throw new Error("The picture of this topic in uuCourseKit is not downloaded yet: open the tab Grafika once, then try again."); });
        else return text({ ok: false, message: "The topic has no picture." });
      } else if (/^\.studio\/attachments\/[\w-]+\.(png|jpg|webp|gif)$/.test(String(rel ?? ""))) {
        const data = await readFile(path.join(dir, rel)), type = sniff(data);
        if (!type) return fail("Not a picture.");
        img = { type, data };
      } else if (/\/ebc\/file\/getData\w*\?/.test(String(rel ?? ""))) {
        // a picture of a text in uuCourseKit (its src after publish): from the cache, else downloaded once
        const m = /\/(\w+)\/ebc\/file\/getData\w*\?(.*)$/.exec(String(rel).replace(/&amp;/g, "&")), q = new URLSearchParams(m[2]), fileOid = q.get("uuEbcData.fileOid");
        if (!fileOid) return fail("This address names no file.");
        img = await cachedImage(dir, fileOid, async () => {
          if (!remoteImage) throw new Error("The picture is not downloaded yet and cannot be downloaded here.");
          return remoteImage(m[1], q.get("oid"), fileOid);
        });
      } else if (rel) img = await readAsset(dir, rel);
      else return fail("Give topicOid or path.");
      if (!/^image\/(png|jpeg|webp|gif)$/.test(img.type)) return text({ ok: false, message: `This picture (${img.type}) cannot be shown.` });
      return { content: [{ type: "image", data: Buffer.from(img.data).toString("base64"), mimeType: img.type }] };
    })),
    tool("course_background_get", "The background of the course as uuStudyEngine shows it: variant 'full' around the course (menu, topics), 'dimmed' while the student studies (lessons, tests). For each: image (none | remote = in uuCourseKit | new = waits for publish | removed), the colour config (mainColor, textTone light|dark = the colour of the text over it, gradient) and the look uuStudyEngine resolves (without a config the colours of the course logo). Also the rules for the background (section 'Pozadí kurzu' of the rules, colours in 'Grafika').", {},
      guard(async () => {
        const model = await readModel(dir), logo = await readLogo(dir).catch(() => null);
        return text({ ...backgroundSummary(model.course, logo), logoColors: logo ? { primaryColor: logo.primaryColor ?? null, background: logo.background ?? null } : null, rules: await backgroundRules(dir) });
      })),
    tool("course_background_generate", "Make a new background of the course (both variants, sizes m/l/xl; uploaded when the author publishes). mode 'model': a picture by the image model of the settings built from the background rules, the course and `extra` (a wish in English; only when picture generation is on in Settings). mode 'pattern': drawn by code — a calm gradient of two colours with soft shapes (no model, free); colours `first`/`second` (#rrggbb) or the course colours. The colour configs (fallback colour, text tone) are set to match. dimmed 'soft' (default): the dimmed variant is a quieter picture of its own (blurred and darker); 'same': the full picture is used while studying too (fits a light, calm picture, e.g. light grey with a drawing in a corner; use it when the rules ask for one picture). Before: read the rules (course_background_get); if there are none and the author did not say what they want, ask or propose rules for the section 'Pozadí kurzu' first.", {
      mode: z.enum(["model", "pattern"]), dimmed: z.enum(["soft", "same"]).optional(), extra: z.string().optional(), first: z.string().optional(), second: z.string().optional(), direction: z.enum(["bottomRight", "topRight"]).optional(),
    }, guard(async ({ mode, dimmed, extra, first, second, direction }) => {
      const model = await readModel(dir), logo = await readLogo(dir).catch(() => null);
      if (mode === "model" && !images) return text({ ok: false, message: "Picture generation is not available in this app." });
      const r = await makeBackground({ dir, model, logo, images, mode, extra, colors: { first, second, direction }, rules: mode === "model" ? await backgroundRules(dir) : [], lang: langOf(), dimmed: dimmed ?? "soft" });
      if (!r.files) return text({ ok: false, message: r.message });
      const ch = await change("updateEntity", "course", withBackground((await readModel(dir)).course, r));
      return report(ch, { mode, files: r.files, colorConfigs: r.configs, reused: Boolean(r.reused) });
    })),
    tool("course_background_copy", "Take over the background of another uuCourseKit course: its pictures (both variants, all sizes) and its colour configs, set on this course and uploaded on publish. courseUrl = the address of that course in uuCourseKit with ?bid= (e.g. https://uuapp.plus4u.net/uu-coursekit-maing02/<awid>/courseMenu?bid=<bid>); an address of uuStudyEngine does not work — ask the author for the uuCourseKit one.", {
      courseUrl: z.string(),
    }, guard(async ({ courseUrl }) => {
      if (!copyBackground) return text({ ok: false, message: "Taking over a background is not available here." });
      const r = await copyBackground(courseUrl);
      onChange(["course"]);
      return text({ ok: true, source: r.source });
    })),
    tool("course_background_colors_set", "Set the colour config of a background variant ('full', 'dimmed' or 'both'): mainColor (#rrggbb, shown when there is no picture and while it loads), textTone ('light' text on a dark background, 'dark' on a light one; derived from mainColor when left out), gradient { firstColor, secondColor, direction bottomRight|topRight } (shown instead of the main colour when there is no picture). A picture, when there is one, is shown over these.", {
      variant: z.enum(["full", "dimmed", "both"]), mainColor: z.string().optional(), textTone: z.enum(["light", "dark"]).optional(),
      gradient: z.object({ firstColor: z.string(), secondColor: z.string(), direction: z.enum(["bottomRight", "topRight"]).optional() }).optional(),
    }, guard(async ({ variant, mainColor, textTone, gradient }) => {
      const cur = (await readModel(dir)).course, next = { ...cur };
      for (const v of variant === "both" ? ["full", "dimmed"] : [variant]) {
        const c = cleanColorConfig({ ...(cur[`${v}BackgroundColorConfig`] ?? {}), ...(mainColor ? { mainColor } : {}), ...(textTone ? { textTone } : {}), ...(gradient ? { gradient } : {}) });
        if (!c) return fail("mainColor is missing or not a #rrggbb colour.");
        next[`${v}BackgroundColorConfig`] = c;
      }
      return report(await change("updateEntity", "course", next), {});
    })),
    tool("course_background_remove", "Remove the background picture of a variant ('full', 'dimmed' or 'both') from the course on publish (uuStudyEngine then shows the gradient or the main colour). undo: true takes back a new picture or a removal that was not published yet.", {
      variant: z.enum(["full", "dimmed", "both"]), undo: z.boolean().optional(),
    }, guard(async ({ variant, undo }) => report(await change("updateEntity", "course", withoutBackground((await readModel(dir)).course, variant, { undo: Boolean(undo) })), {}))),
    tool("course_logo_get", "The logo of the course (Visual settings in uuCourseKit: the tile in Plus4U, the picture for sharing and the icon are made from it): title and subtitle (per language), textBackground ('dark' = light text on a dark background, 'light' = dark text), background { from, to, direction bottomRight|topRight }, imageUri (the picture; the uuCourseKit default is <course address>/public/assets/default-logo.svg), imagePlacement upFront|watermark, companyLogoUri (footer); a picture generated here (course_logo_picture_generate) shows as 'data:image/svg+xml (…)'. `pending` = fields changed here and not published yet. Also the rules of the section 'Grafika'.", {},
      guard(async () => {
        const logo = await readLogo(dir);
        if (!logo) return text({ ok: false, message: "The logo is not downloaded yet: download the course first." });
        const { imageUrl, pending, ...fields } = logo; // eslint-disable-line no-unused-vars
        if (fields.imageUri) fields.imageUri = shortImageUri(fields.imageUri); // a generated picture: its type and size, not its bytes
        return text({ logo: fields, pending, editable: EDITABLE, rules: await backgroundRules(dir) });
      })),
    tool("course_logo_set", "Change the logo of the course: only the given fields, each merged over the current logo (title and subtitle as { cs, en, … }: only the given languages change, a language null removes it; background: only the given keys of { from, to, direction } change; textBackground; imageUri (null = no picture); imagePlacement; companyLogoUri). A field null removes it. Saved here and uploaded to uuCourseKit when the author publishes, with the pictures generated from it. Read course_logo_get first and say what you change.", {
      title: z.record(z.string(), z.string().nullable()).nullable().optional(), subtitle: z.record(z.string(), z.string().nullable()).nullable().optional(), textBackground: z.enum(["dark", "light"]).optional(),
      background: z.object({ from: z.string().regex(/^#[0-9a-fA-F]{6}$/, "#rrggbb").optional(), to: z.string().regex(/^#[0-9a-fA-F]{6}$/, "#rrggbb").nullable().optional(), direction: z.enum(["bottomRight", "topRight"]).optional() }).nullable().optional(),
      imageUri: z.string().url().nullable().optional(), imagePlacement: z.enum(["upFront", "watermark"]).optional(), companyLogoUri: z.string().url().nullable().optional(),
    }, guard(async (patch) => {
      const now = await readLogo(dir);
      if (!now) return text({ ok: false, message: "The logo is not downloaded yet: download the course first." });
      if (/^data:/i.test(String(patch.imageUri ?? "").trim())) return text({ ok: false, message: "A picture is not given as data: use course_logo_picture_generate to make one, or give its https address." });
      const l = await setLogoLocal(dir, mergeLogoPatch(now, patch));
      onLogo();
      return text({ ok: true, pending: l.pending });
    })),
    tool("course_logo_picture_generate", "Generate the picture of the course logo (the illustration in the logo instead of uuCourseKit's default monitor; the icon and the picture for sharing are drawn from the logo when publishing) with the image model of the settings: one simple emblem of the subject, square, on a transparent background, readable even at 32 px. The prompt is built from the graphics rules of the course, the course and the colours of the logo; `extra` adds a wish (in English, e.g. 'a LoRa antenna with IoT nodes'). Saved as a change of the logo here (imageUri) and uploaded when the author publishes; the author can take it back. Only when the author has picture generation on in Settings.", {
      extra: z.string().optional(),
    }, guard(async ({ extra }) => {
      if (!images) return text({ ok: false, message: "Picture generation is not available in this app." });
      // the wish capped; a new variation each call, so a repeated call gives a new picture
      const r = await generateLogoPicture(dir, { extra: String(extra ?? "").slice(0, LOGO_WISH_MAX), rules: await logoRules(dir), lang: langOf(), images, variation: randomUUID().slice(0, 8) });
      if (!r.ok) return text({ ok: false, message: r.message });
      onLogo();
      return text({ ok: true, pending: r.logo.pending, imageUri: shortImageUri(r.logo.imageUri), reused: r.reused });
    })),
    // the personas of the persona test (Check › Persona test): model students the course is tested with. Not the target group
    // of the rules – the test reads only these. Allowed in Plan mode too: like rules, they describe the students, not the content.
    tool("persona_list", "The personas of the persona test (Check › Persona test): model students who answer the questions of the course before and after studying. Each: id, name, background (what the student knows and does not know), goal, targetBloom, targetSuccess [from, to] (0–1). They are separate from the target group in the rules: the test reads only these.", {},
      guard(async () => text(await readPersonas(dir)))),
    tool("persona_set", "Create or change a persona of the persona test. With the id of an existing persona, only the given fields change; without id (or with a new one) a new persona is added. background = what the student knows and does NOT know, concretely (terms, technologies, skills), since the persona answers only from it. Use it whenever the author asks to change the persona or the model student; when the target group in the rules changes, offer to change the persona too.", {
      id: z.string().optional(), name: z.string().optional(), background: z.string().optional(), goal: z.string().optional(),
      targetBloom: z.array(z.enum(BLOOM)).optional(), targetSuccess: z.array(z.number().min(0).max(1)).length(2).optional(),
    }, guard(async ({ id, ...patch }) => {
      const list = await readPersonas(dir);
      const i = id ? list.findIndex((p) => p.id === id) : -1;
      const fields = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
      if (i < 0 && !fields.name) throw new Error("A new persona needs a name.");
      const next = i >= 0 ? list.map((p, j) => (j === i ? { ...p, ...fields } : p)) : [...list, { id: id || `p${Date.now().toString(36)}`, background: "", goal: "", targetBloom: ["understand", "apply"], targetSuccess: [0.6, 0.85], ...fields }];
      const saved = await writePersonas(dir, next);
      onPersonas();
      return text({ ok: true, persona: saved.find((p) => p.id === (i >= 0 ? list[i].id : next.at(-1).id)) });
    })),
    tool("rules_update", "Change or delete a rule by its id (R-001 / G-001): new text, or empty text to delete it. Use when the author changes a decision.", { id: z.string().regex(/^[RG]-\d+$/), text: z.string() },
      guard(async ({ id, text: t }) => {
        const global = id.startsWith("G"), root = path.dirname(dir);
        const md = global ? await readGlobalRules(root) : await readRules(dir);
        const line = parseRules(md).find((l) => l.kind === "item" && l.id === id);
        if (!line) throw new Error(`Rule ${id} does not exist.`);
        const next = editItem(md, line.i, t);
        if (global) await writeGlobalRules(root, next); else await writeRules(dir, next);
        onRules();
        return text({ ok: true, id, deleted: !t.trim() });
      })),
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
    tool("translation_status", "What a language of the course still lacks: the texts the source language has and the target has not, for the course, blocks, topics and tests (structure) and per lesson (the lesson with its cards and questions). `to` the language to translate into, `from` the source (default: the primary language). With lessonOid: the paths of the missing texts of that lesson's entities. Use it before and after translating.", {
      to: z.string().describe("e.g. 'en'"), from: z.string().optional(), lessonOid: ref.optional(),
    }, guard(async ({ to, from, lessonOid }) => {
      const model = await readModel(dir), src = from || model.course?.primaryLanguage || model.course?.languages?.[0] || "cs";
      if (src === to) return fail("The source and the target language are the same.");
      const r = missingTranslations(model, { from: src, to });
      if (lessonOid) {
        const l = model.lesson[lessonOid];
        if (!l) return fail(`Lesson ${lessonOid} does not exist.`);
        const keys = new Set([`lesson/${lessonOid}`, ...(l.itemList ?? []).map((it) => `${it.type}/${it.oid}`)]);
        return text({ from: src, to, items: r.items.filter((x) => keys.has(x.key)) });
      }
      return text({ from: src, to, courseLanguages: model.course?.languages ?? [], missingTexts: r.total, structure: r.structure, lessons: r.lessons, done: r.total === 0 });
    })),
    tool("entity_translate", "Write the texts of ONE language of an entity by path, the other languages stay: texts = { 'name': '…', 'task': '<uu5string/>…', 'answerList.0': '…', 'answerList.1.0': '…' (T06 / T09 rows), 'answerList.0.desc': '…' (T04 / T05) }. The paths are those of translation_status (or the LSI attributes of the entity). Keep the uu5string markup, the components, pictures and diagrams of the source text, translate only the words; the answers keep their order (the correct one stays where it is). Adds the language to the course when it is not there yet. Returns the paths of the entity still missing in that language.", {
      key: z.string().describe("'course' or '<kind>/<oid>'"), lang: z.string(), texts: z.record(z.string(), z.string()), from: z.string().optional(),
    }, guard(async ({ key, lang, texts, from }) => {
      const model = await readModel(dir), cur = entityMap(model)[key];
      if (!cur) return fail(`Not found: ${key}`);
      const kind = key === "course" ? "course" : key.split("/")[0];
      const { entity, fields, unknown } = setTranslation(kind, cur, lang, texts);
      if (unknown.length) return fail(`Not texts of ${key}: ${unknown.join(", ")}. Its texts: ${textSlots(kind, cur).map((s) => s.path).join(", ")}.`);
      if (!fields.length) return fail("No texts given.");
      const r = await change("updateEntity", key, entity);
      const langs = (await readModel(dir)).course?.languages ?? [];
      let added = null;
      if (!langs.includes(lang)) { const c = (await readModel(dir)).course; await change("updateEntity", "course", { ...c, languages: [...langs, lang] }); added = lang; }
      const src = from || model.course?.primaryLanguage || model.course?.languages?.[0] || "cs";
      return report(r, { key, fields, ...(added ? { languageAdded: added } : {}), stillMissing: missingIn(kind, entity, src, lang) });
    })),
    tool("state_set", "Set the state of many entities at once (the author's workflow: underConstruction = in preparation → onReview = in review → published; passive = hidden). keys: 'course' (everything in it) or '<kind>/<oid>' of blocks, topics, lessons, cards, questions, tests. withContent: also everything under each key (block → topics → lessons → their cards and questions). kinds: change only these kinds (e.g. ['lesson'] = only the lessons of a block). from: change only entities now in one of these states (e.g. from ['onReview'] to published = publish what passed the review). Returns the keys that changed. The states go to uuCourseKit when the author publishes.", {
      keys: z.array(z.string()).min(1), state: z.enum(Edit.SETTABLE_STATES), withContent: z.boolean().optional(),
      kinds: z.array(z.enum(["block", "topic", "lesson", "knowledgeCard", "question", "test"])).optional(),
      from: z.array(z.enum(["initial", "underConstruction", "onReview", "published", "passive"])).optional(),
    }, guard(async ({ keys, state, withContent, kinds, from }) => {
      const r = await change("setStates", keys, state, { withContent: Boolean(withContent), kinds, from });
      return text({ ok: true, state, count: r.result.length, changed: r.result.length > 40 ? [...r.result.slice(0, 40), `… and ${r.result.length - 40} more`] : r.result });
    })),
    tool("card_add", "Add a knowledge card to a lesson. task = the front (a question or a term), solution = the back (the explanation). Both uu5string in the editing language.", {
      lessonOid: ref, name: z.string(), task: z.string(), solution: z.string(), index: z.number().int().optional().describe("position in the lesson, default the end"), lang: z.string().optional(),
    }, guard(async ({ lessonOid, name, task, solution, index, lang }) => { const r = await change("addCard", lessonOid, { name, task, solution, index, lang: lang || langOf() }); return report(r, { oid: r.result, key: `knowledgeCard/${r.result}` }); })),
    tool("question_add", `Add a question to a lesson. type: ${Object.entries(QUESTION_TYPES).map(([t, d]) => `${t} ${d}`).join("; ")}. data = the attributes of the question (name, instruction, task, answerList, correctAnswerIndexList, correctAnswer …) as LSI maps in the editing language, see the reference in the instructions. Missing attributes come from a template.`, {
      lessonOid: ref, type: z.enum(Object.keys(QUESTION_TYPES)), data: z.record(z.string(), z.any()).optional(), index: z.number().int().optional(), lang: z.string().optional(),
      hidden: z.boolean().optional().describe("true = a hidden question: only in tests with a share of hidden questions, never shown in the lesson"),
    }, guard(async ({ lessonOid, type, data, index, lang, hidden }) => {
      const l = lang || langOf();
      const r = await change("addQuestion", lessonOid, type, { lang: l, index });
      const key = `question/${r.result}`;
      if (hidden) data = { ...(data ?? {}), hiddenQuestion: true, isForCompetition: false };
      if (data && Object.keys(data).length) {
        const cur = entityMap(await readModel(dir))[key];
        const r2 = await change("updateEntity", key, { ...cur, ...data, type });
        return report({ ...r2, changed: [...new Set([...r.changed, ...r2.changed])] }, { oid: r.result, key });
      }
      return report(r, { oid: r.result, key });
    })),
    tool("test_add", "Add a test. kind: checkpoint (the test of a block, blockOid required; replaces its checkpoint), finalTest (the final test of the course), trialTest (a practice test among the trial tests), exam (a test with one time limit for the whole test, 'Limit na test'; starts hidden, reached by its link, 30 % hidden questions). It gets the settings of its kind and ranges by topics (shares by the number of questions); change them with test_update / test_range_set. Returns the oid and the check of the test.", {
      kind: z.enum(["checkpoint", "finalTest", "trialTest", "exam"]), blockOid: ref.optional(), name: z.string().optional(), lang: z.string().optional(),
      settings: z.record(z.string(), z.any()).optional().describe("attributes to set right away, e.g. { maxQuestionNumber: 25, maxDuration: 1800 }"),
    }, guard(async ({ kind, blockOid, name, lang, settings }) => {
      if (kind === "checkpoint" && !blockOid) return fail("blockOid is required for a checkpoint.");
      const r = await change("addTest", { kind, blockOid, name, lang: lang || langOf(), settings });
      return report(r, { oid: r.result, key: `test/${r.result}`, check: testCheckOf(await readModel(dir), r.result) });
    })),
    tool("test_update", "Change the settings of a test: patch of name, desc, limitType (testLimit = 'Limit na test': one time limit for the whole test, the default | questionLimit = 'Limit na otázku': each question has its own time limit), maxQuestionNumber (1–100), maxDuration (seconds, 60–18000), wrongAnswersShare, minScoreToPass, minScoreToFullStar, hideTest, displayActivityLog, shuffleRanges, evaluateRanges, priorityRanges (whole list). kind moves the test to another kind (checkpoint needs blockOid). Returns the check of the test (shares summing to 100 %, enough visible and hidden questions in each range …).", {
      oid: ref, patch: z.record(z.string(), z.any()).optional(), kind: z.enum(["checkpoint", "finalTest", "trialTest", "exam"]).optional(), blockOid: ref.optional(),
    }, guard(async ({ oid, patch, kind, blockOid }) => {
      let r = { changed: [], removed: [], problems: {} };
      if (kind) r = await change("setTestKind", oid, kind, { blockOid });
      if (patch && Object.keys(patch).length) {
        const cur = entityMap(await readModel(dir))[`test/${oid}`];
        if (!cur) return fail(`Not found: test/${oid}`);
        const r2 = await change("updateEntity", `test/${oid}`, { ...cur, ...patch });
        r = { ...r2, changed: [...new Set([...r.changed, ...r2.changed])], problems: { ...r.problems, ...r2.problems } };
      }
      return report(r, { key: `test/${oid}`, check: testCheckOf(await readModel(dir), oid) });
    })),
    tool("test_range_set", "Set one range of a test (index from 0; index = the number of ranges adds a new one, at most 10). data: startPoint / endPoint (lesson oids, in the order of the course), priority (% of the test's questions from this range; all ranges sum to 100), hiddenQuestionsShare (% of the range's questions that are hidden questions), mandatoryQuestionList / questionList (at most 10 question oids each), shuffleQuestions, label, minScoreToPass / minScoreToFullStar (with evaluateRanges). remove: true deletes the range.", {
      oid: ref, index: z.number().int().min(0).max(9), data: z.record(z.string(), z.any()).optional(), remove: z.boolean().optional(),
    }, guard(async ({ oid, index, data, remove }) => {
      const r = remove ? await change("removeTestRange", oid, index) : await change("setTestRange", oid, index, data ?? {});
      return report(r, { key: `test/${oid}`, check: testCheckOf(await readModel(dir), oid) });
    })),
    tool("test_ranges_auto", "Split the lessons of a test into ranges by topics (at most 10) with shares by the number of questions; keeps the hidden share of the first range. lessonOids limits the lessons (default: the block of a checkpoint, else the whole course).", {
      oid: ref, lessonOids: z.array(ref).optional(),
    }, guard(async ({ oid, lessonOids }) => report(await change("autoRanges", oid, { lessons: lessonOids }), { key: `test/${oid}`, check: testCheckOf(await readModel(dir), oid) }))),
    tool("test_remove", "Delete a test and its links (block checkpoint, final test, trial tests). Ask the author first.", { oid: ref },
      guard(async ({ oid }) => report(await change("removeTest", oid), {}))),
    tool("test_check", "The check of a test: its kind, each range with its lessons, how many visible / hidden questions the test takes from it and how many there are, problems, and the hidden questions missing per lesson. Without oid: the problems of the tests of the whole course.", { oid: ref.optional() },
      guard(async ({ oid }) => { const model = await readModel(dir); return text(oid ? testCheckOf(model, oid) : checkTests(model)); })),
    tool("question_set_hidden", "Make questions hidden (hidden: true — students never see them in the lesson; only tests with a share of hidden questions show them) or visible again. A hidden question stays in its lesson so it belongs to the ranges of tests. A hidden question cannot be a competition question.", {
      oids: z.array(ref).min(1), hidden: z.boolean().optional(),
    }, guard(async ({ oids, hidden }) => report(await change("setHidden", oids, hidden !== false), {}))),
    tool("findings_list", "The findings of the Check tab (fact review, persona test): id, item key, category, severity, claim, origin, status. Default: the open ones. Use it to find findings the author speaks about (e.g. all 'bloom' findings of a lesson) before closing them with finding_set_status.", {
      status: z.enum(["open", "rejected", "all"]).optional(), category: z.string().optional(), key: z.string().optional(),
    }, guard(async ({ status = "open", category, key }) => {
      const a = await readAudit(dir);
      const want = (f) => (status === "all" || (status === "open" ? f.status === "open" || f.status === "stale" : f.status === status)) && (!category || f.category === category) && (!key || f.key === key);
      const list = a.findings.filter(want);
      return text({ count: list.length, findings: list.slice(0, 300).map((f) => ({ id: f.id, key: f.key, category: f.category, severity: f.severity, origin: f.origin, status: f.status, claim: f.claim })) });
    })),
    tool("finding_set_status", "Close findings of the Check tab as 'not a problem' (status 'rejected') or reopen them ('open'), many at once by their ids (the id stands in each finding the author attaches: 'Check finding <id> on …', or comes from findings_list). Use it when the author says a finding is fine, not an error, or not to be solved — do not change the course for it then. `note` (optional) is added to each finding as a comment: why it is not a problem.", {
      ids: z.array(z.string()).min(1), status: z.enum(["rejected", "open"]).optional(), note: z.string().optional(),
    }, guard(async ({ ids, status = "rejected", note }) => {
      const r = await setFindingStatus(dir, ids, status, { name: "Agent", uuIdentity: null }, note);
      if (r.changed.length) onAudit();
      return text({ ok: !r.missing.length, ...r, ...(r.missing.length ? { hint: "Unknown ids: take them from findings_list." } : {}) });
    })),
    tool("item_move", "Move a card or question within a lesson by delta places.", { lessonOid: ref, oid: ref, delta: z.number().int() },
      guard(async ({ lessonOid, oid, delta }) => {
        const model = await readModel(dir), it = model.lesson[lessonOid]?.itemList?.find((i) => i.oid === oid);
        if (!it) return fail("The item is not in the lesson.");
        return report(await change("move", it.type, oid, delta, { lessonOid }), {});
      })),
    tool("item_remove", "Take a card or question out of a lesson (deleted when no other lesson or test uses it).", { lessonOid: ref, oid: ref },
      guard(async ({ lessonOid, oid }) => report(await change("unlinkItem", lessonOid, oid), {}))),
    tool("sources_list", "The study materials of the course: files (with text you can read; a file with `see` — pdf, pptx, docx — can be SEEN too, not only read: source_pages says where its pictures and schemes are, source_page_view shows them) and links to uuBookKit / uuManagementKit documents (read them with your uuBookKit / uuManagementKit tools) and web pages; with the lessons each covers.", {},
      guard(async () => text((await listSources(dir)).map(({ id, kind, file, title, url, chars, lessonOids, error }) => ({ id, kind, title, url, chars, lessonOids, error, see: materialPages ? seeNote({ kind, file }) : undefined }))))),
    ...(fetchLink ? [tool("source_add_link", "Add a link the author gives (a uuBookKit book, a uuManagementKit document, a web page) to the study materials: the app downloads it with the author's Plus4U sign-in (a whole book with all its pages). Returns its id; then read it with source_read. Use this for such links instead of the uuBookKit / uuManagementKit MCP tools.", { url: z.string().url(), title: z.string().optional() },
      guard(async ({ url, title }) => { const s = await fetchLink(url, title); return text({ ok: true, id: s.id, title: s.title, kind: s.kind, chars: s.chars ?? null, pages: s.pageCount ?? null, bookPages: s.bookPages ?? null, failedPages: s.failedList ?? null }); }))] : []),
    tool("source_read", "Read the text of a study material (part by part for long ones: offset, limit in characters).", { id: z.string(), offset: z.number().int().optional(), limit: z.number().int().optional() },
      guard(async ({ id, offset, limit }) => { const r = await readSource(dir, id, { offset, limit }); return text(materialPages ? { ...r, see: seeNote(r.source) } : r); })),
    ...(materialPages ? [
      ...materialViewTools({ dir, materialPages, project: "course" }),
      tool("source_figure_insert", "Put a picture of a file of the study materials (pdf, pptx, docx) into the course as it is there, with its caption: `id` of the material, `figure` from source_pages: p20 = the whole slide or page, p20.1 = a picture on it, d3 = a picture of a Word document; `crop` = only a part in %. Look at it with source_page_view first, and for a scheme on a slide crop away the title and the footer. The picture is kept in assets/ of the course and uploaded on publish. Target: `key` with `field` (solution, task, instruction, desc … in `lang`; mode append, the default, or prepend) or an answer of answerList (answerIndex): a text answer of T02 / T03 / T07, or the picture of an answer of T04 / T05. Under a picture in a text goes its caption: by default its origin (\"Zdroj: <file>, snímek 5\"); give `caption` when the rules of the course want another wording or the slide itself names the author of the picture (always keep the origin in it), \"\" only when a rule says pictures have no caption. Without `key` the picture is only kept: the answer gives its path and a ready `tag` for card_add or entity_update (rows of T06). Never into feedback when a rule forbids pictures there.", {
        id: z.string(), figure: z.string(), crop: cropArg,
        key: z.string().optional().describe("'<kind>/<oid>' of a card, question, lesson, topic, block or test"), field: z.string().optional(), lang: z.string().optional(), answerIndex: z.number().int().min(0).optional(),
        mode: z.enum(["append", "prepend"]).optional(), alt: z.string().optional().describe("what the picture shows, in the language of the text"), caption: z.string().optional(),
        height: z.number().int().min(80).max(600).optional().describe("height in px (default 240; it opens large on a click)"),
      }, guard(async ({ id, figure, crop, key, field, lang, answerIndex, mode, alt, caption, height }) => {
        const l = lang || langOf();
        let cur = null, imageAnswer = false;
        if (key) { // the target is checked before the picture is made
          const kind = key.split("/")[0];
          cur = entityMap(await readModel(dir))[key];
          if (!cur) return fail(`Not found: ${key}`);
          if (!IMAGE_KINDS.includes(kind)) return fail(`The texts of ${key} cannot hold pictures (uuCourseKit has no attachments there).`);
          if (!field) return fail("field is missing: which text of the entity gets the picture (solution, task, answerList with answerIndex …).");
          if (field === "task" && (cur.type === "T01" || cur.type === "T09")) return fail(`The task of ${cur.type} is plain text with gaps: put the picture into its instruction.`);
          imageAnswer = field === "answerList" && (cur.type === "T04" || cur.type === "T05");
          if (imageAnswer) { if (!cur.answerList?.[answerIndex ?? -1]) return fail("answerIndex must point to an answer of the question."); }
          else textPatch(cur, { key, field, lang: l, answerIndex }, (t) => t);
        }
        const f = await takeFigure(dir, materialPages, { id, figure, crop, lang: l });
        const info = { figure, path: f.path, origin: f.origin, notShown: f.notShown };
        if (imageAnswer) {
          const list = structuredClone(cur.answerList), a = list[answerIndex];
          a.imageFile = { ...(a.imageFile ?? {}), [l]: f.path };
          return report(await change("updateEntity", key, { ...cur, answerList: list }), { key, field, answerIndex, lang: l, ...info, note: `An answer shows no caption: put the origin (${f.origin}) among the sources of the course (course.sources) if it is not there.` });
        }
        const label = { cs: "Zdroj", sk: "Zdroj" }[l] ?? "Source";
        const text_ = caption ?? `${label}: ${f.origin}`, tag = figureTag({ path: f.path, name: alt ?? f.name, height }, text_);
        if (!key) return text({ ok: true, ...info, caption: text_, tag });
        // into the Section the app puts around the text, not next to it (the change lays the text out again)
        const laidOut = layoutOf(key.split("/")[0], field === "answerList" ? "answer" : field, cur.type);
        const others = Object.keys((field === "answerList" ? cur.answerList[answerIndex] : cur[field]) ?? {}).filter((x) => x !== l);
        return report(await change("updateEntity", key, { ...cur, ...textPatch(cur, { key, field, lang: l, answerIndex }, (t) => withFigure(laidOut ? unlayout(t) : t, tag, mode)) }), { key, field, lang: l, ...info, caption: text_, ...(others.length ? { note: `The text is also in ${others.join(", ")}: the picture is now only in ${l}; put it there too (lang) so that the languages stay the same.` } : {}) });
      })),
    ] : []),
    tool("sources_search", "Find lines in the texts of the study materials that contain all the given words.", { query: z.string() },
      guard(async ({ query }) => text(await searchSources(dir, query)))),
    tool("coverage_set", "Record which study materials a lesson is based on (the coverage of lessons by materials the author sees).", { lessonOid: ref, sourceIds: z.array(z.string()) },
      guard(async ({ lessonOid, sourceIds }) => { const r = await setCoverage(dir, lessonOid, sourceIds); onChange([`lesson/${lessonOid}`]); return text({ ok: true, lessonOid, sources: r }); })),
    tool("uu5string_check", "Check uu5string content before saving it: the <uu5string/> prefix and balanced tags.", { text: z.string() },
      guard(async ({ text: t }) => { const p = checkUu5String(t); return text(p.length ? { ok: false, problems: p } : { ok: true }); })),
  ];
  return { tools, server: () => createSdkMcpServer({ name: SERVER, version: "0.1.0", tools }) };
}
