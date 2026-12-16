// Runs the check of a course lesson by lesson with the agent (Claude or Codex), in the background, one run per course at a time:
//   fact     — the reviewer reads the lesson (and the study materials, the web when allowed) and records findings with proposals;
//   persona  — the persona answers the questions blind, before studying and after studying the cards; then an evaluator rates the
//              level and difficulty. The correctness of the answers is computed here (audit.mjs scoreAnswer), not by a model.
// Nothing in the course changes: the agent has no tools that write it. The author accepts proposals in the Check tab.
import path from "node:path";
import { readFile } from "node:fs/promises";
import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { ClaudeAgent, CodexAgent, studioMcpHttp, claudeEnv } from "@uun/uustudio-core";
import { readModel, readProject, RULES_FILE } from "./courseStore.mjs";
import { entityMap } from "./courseModel/normalize.mjs";
import { validateEntity } from "./courseModel/schemas.mjs";
import { lessonOrder } from "./courseModel/testCheck.mjs";
import { createCourseTools } from "./courseMcp.mjs";
import { providerOfModel } from "./agentSession.mjs";
import { factReviewPrompt, personaPrompt, naivePrompt, evaluatorPrompt, coveragePrompt, translationReviewPrompt } from "./auditPrompt.mjs";
import { lessonPairs, setTranslation } from "./courseModel/translation.mjs";
import { listSources, readSource, setCoverage } from "./sources.mjs";
import { materialSections, sectionKey, sectionList, staleCoverage } from "./coverage.mjs";
import { readAudit, updateAudit, makeFinding, newId, readPersonas, blindQuestion, scoreAnswer, correctLetters, personaFindings, beforeAnswer, afterCredit, guessChance, KNOWS, plainText, lsiOf, lessonFps, clearUnrepeated, BLOOM, CATEGORIES, CLUES } from "./audit.mjs";

export const AUDIT_SERVER = "course-audit";
const READ_TOOLS = ["course_outline", "entity_get", "lesson_get", "sources_list", "source_read", "sources_search"];
/** What a proposal may change: the content attributes of the kind (never the links and the order, which the structure owns). */
const PROPOSAL_FIELDS = {
  question: ["name", "instruction", "task", "answerList", "correctAnswerIndexList", "correctAnswer", "answersInOneColumn", "answerIsMandatory", "successFeedback", "errorFeedback", "resultFeedback", "timeLimit", "studyMaterial", "answerType", "labelAnswers", "horizontal", "groupAnswers"],
  knowledgeCard: ["name", "task", "solution", "studyMaterial"],
};
const text = (t) => ({ content: [{ type: "text", text: typeof t === "string" ? t : JSON.stringify(t) }] });
const fail = (t) => ({ content: [{ type: "text", text: t }], isError: true });

/** The lessons of a scope: "course" | "block/<oid>" | "topic/<oid>" | "lesson/<oid>", in the order of the course. */
export function lessonsOfScope(model, scope = "course") {
  const order = lessonOrder(model);
  if (String(scope).startsWith("item/")) { // one card or question: the first lesson it is in
    const [, kind, oid] = String(scope).split("/"), e = model[kind]?.[oid];
    const lo = kind === "question" ? (e?.usageList ?? []).find((u) => u.type === "lesson")?.oid : e?.lessonOidList?.[0];
    return lo && model.lesson[lo] ? [lo] : [];
  }
  const [kind, oid] = String(scope).split("/");
  if (kind === "block") return order.filter((l) => l.blockOid === oid).map((l) => l.oid);
  if (kind === "topic") return order.filter((l) => l.topicOid === oid).map((l) => l.oid);
  if (kind === "lesson") return order.filter((l) => l.oid === oid).map((l) => l.oid);
  return order.map((l) => l.oid);
}

export function createAuditRunner({ emit = () => {}, makeClaude = (o) => new ClaudeAgent(o), makeCodex = (o) => new CodexAgent(o), startHttp = studioMcpHttp.startBrowserMcpHttp, findClaude = () => claudeEnv.findClaude() }) {
  const running = new Map(); // dir -> { runId, agent, stopped, http }

  /** One request to the agent with the given tools; resolves when the agent is done. Reuses `ctx.agent` (to continue its session). */
  async function ask(dir, ctx, { model, instructions, tools, disallowed, prompt }) {
    const provider = providerOfModel(model);
    let error = null, usage = null;
    const onEvent = (ev) => {
      if (ev.type === "app_error") error = ev.message;
      if (ev.type === "result") { usage = ev.usage ?? usage; if (ev.isError) error = ev.text; }
      if (ev.type === "status" && ev.tool) ctx.progress.tool = String(ev.tool).replace(/^mcp__[^_]+__/, "");
      if (ev.type === "status" && ev.tool) emit("audit:progress", { dir, runId: ctx.runId, tool: String(ev.tool).replace(/^mcp__[^_]+__/, "") });
    };
    const turn = async () => {
      if (provider === "codex") {
        await ctx.http?.close().catch(() => {});
        ctx.http = await startHttp(tools);
        return { instructions, httpServers: { [AUDIT_SERVER]: ctx.http.url }, webSearch: !(disallowed ?? []).includes("WebSearch") };
      }
      return { instructions, mcpServers: { [AUDIT_SERVER]: createSdkMcpServer({ name: AUDIT_SERVER, version: "0.1.0", tools }) }, disallowed, verdict: () => ({ behavior: "allow" }) };
    };
    if (!ctx.agent || ctx.agentProvider !== provider) { ctx.agent = (provider === "codex" ? makeCodex : makeClaude)({ cwd: dir, onEvent, turn }); ctx.agentProvider = provider; }
    else { ctx.agent.onEvent = onEvent; ctx.agent.turn = turn; }
    await ctx.agent.send(prompt, provider === "codex" ? String(model).replace(/^codex:?/, "") || undefined : model || undefined, {});
    if (ctx.stopped) throw Object.assign(new Error("stopped"), { stopped: true });
    if (error) throw new Error(error);
    return usage;
  }

  const finish = (dir, runId, patch) => updateAudit(dir, (a) => { const r = a.runs.find((x) => x.id === runId); if (r) Object.assign(r, patch, { endedAt: new Date().toISOString() }); });

  // ---- fact review of one lesson ----
  async function factLesson(dir, ctx, { model, lang, lessonOid, rules, courseName, web, item = null, focus = "" }) {
    const findings = [];
    const course = createCourseTools({ dir, lang: () => lang }).tools.filter((t) => READ_TOOLS.includes(t.name));
    let done = false;
    const tools = [
      ...course,
      tool("audit_finding_add", `Record one problem of a card or question. category: ${CATEGORIES.slice(0, 8).join(" | ")}. proposal (optional): the top-level attributes of the entity with corrected content in its data shape; it is validated against the data model.`, {
        key: z.string().describe("knowledgeCard/<oid> or question/<oid>"), category: z.enum(CATEGORIES), severity: z.enum(["error", "warning", "info"]),
        claim: z.string(), explanation: z.string(), sources: z.array(z.object({ url: z.string(), title: z.string().optional() })).optional(), proposal: z.record(z.string(), z.any()).optional(),
        newCard: z.object({ name: z.string(), task: z.string().describe("front, uu5string"), solution: z.string().describe("back, uu5string") }).optional()
          .describe("a NEW knowledge card to add to the lesson right before the item, when the lesson does not teach what the item needs (instead of, or together with, a proposal)"),
      }, async (a) => {
        const model_ = await readModel(dir), e = entityMap(model_)[a.key];
        if (!e) return fail(`Not found: ${a.key}`);
        if (a.newCard) {
          for (const k of ["task", "solution"]) if (!/^\s*<uu5string\s*\/>/.test(a.newCard[k])) a.newCard[k] = `<uu5string/>${a.newCard[k]}`;
          const card = { oid: "local:check", name: { [lang]: a.newCard.name }, task: { [lang]: a.newCard.task }, solution: { [lang]: a.newCard.solution }, state: "underConstruction", lessonOidList: [lessonOid] };
          const v = validateEntity("knowledgeCard", card);
          if (!v.ok) return fail(`The new card does not match the data model: ${JSON.stringify(v.issues).slice(0, 800)}`);
          a.newCard = { ...a.newCard, lessonOid };
        }
        if (a.proposal && Object.keys(a.proposal).length) {
          const kind = a.key.split("/")[0], foreign = Object.keys(a.proposal).filter((k) => !PROPOSAL_FIELDS[kind]?.includes(k) && !(k in e));
          if (foreign.length) return fail(`The proposal may change only attributes of ${a.key} (a ${kind}: ${PROPOSAL_FIELDS[kind].join(", ")}); ${foreign.join(", ")} do not belong to it. To fix another item (e.g. the card that should teach it), record a separate finding for that item.`);
          const v = validateEntity(a.key.split("/")[0], { ...e, ...a.proposal });
          if (!v.ok) return fail(`The proposal does not match the data model; fix it and call again: ${JSON.stringify(v.issues).slice(0, 1500)}`);
        }
        const f = makeFinding(e, { ...a, runId: ctx.runId, origin: "fact", data: { lessonOid } });
        // fixing one item: one finding per item (a second call replaces the first, so the author gets one proposal to accept)
        const prev = item ? findings.find((x) => x.key === a.key) : null;
        if (prev) f.id = prev.id;
        await updateAudit(dir, (x) => { x.findings = prev ? x.findings.map((y) => (y.id === prev.id ? f : y)) : [...x.findings, f]; });
        if (prev) findings[findings.indexOf(prev)] = f; else findings.push(f);
        if (!ctx.created.includes(f.id)) ctx.created.push(f.id);
        if (!prev) ctx.progress.found++;
        emit("audit:progress", { dir, runId: ctx.runId, finding: { key: f.key, category: f.category, severity: f.severity } });
        return text({ ok: true, id: f.id });
      }),
      tool("audit_lesson_done", "The lesson is reviewed (call once at the end, also when nothing was found).", { summary: z.string() }, async ({ summary }) => { done = true; ctx.summary = String(summary ?? "").slice(0, 1500); return text({ ok: true }); }),
    ];
    const disallowed = ["Bash", "Write", "Edit", "MultiEdit", "NotebookEdit", "Read", "Glob", "Grep", "Task", "Agent", ...(web ? [] : ["WebSearch", "WebFetch"])];
    ctx.agent = null; // a fresh conversation per lesson keeps it short
    const usage = await ask(dir, ctx, { model, instructions: factReviewPrompt({ courseName, lang, rules, web }), tools, disallowed, prompt: item
      ? `Fix ONE item: ${item} (in the lesson ${lessonOid}; read the lesson with lesson_get for context). A check reported: "${focus}". Verify it; when it is a real problem, record ONE finding for ${item} with audit_finding_add with a proposal that fixes it (e.g. new distinct answers in the same data shape, keeping the correct answer where it is) — put every change of this item into that one proposal. When the fix belongs to another item (e.g. the card that should teach what the question asks), record one finding for that item with its proposal instead (or as well). When it is not a real problem (or it is already fixed, e.g. the card now teaches it), record nothing and say in the summary of audit_lesson_done, in the language of the course and in one or two sentences for the author, why. Then call audit_lesson_done.`
      : `Review the lesson ${lessonOid}: read it with lesson_get, check every card and question, record the problems with audit_finding_add, then call audit_lesson_done.` });
    return { findings: findings.length, done, usage };
  }

  // ---- review of the translation of one lesson: the source and the target text side by side, fixes as texts by path ----
  async function translationLesson(dir, ctx, { model, from, to, lessonOid, rules, courseName }) {
    const m = await readModel(dir), pairs = lessonPairs(m, lessonOid, { from, to });
    if (!pairs.length) return { findings: 0, done: true };
    let done = false, found = 0;
    const tools = [
      tool("translation_finding_add", "Record one problem of the translation of an entity of the lesson, with the corrected translation of the wrong texts by path.", {
        key: z.string().describe("an entity of the lesson: lesson/<oid>, knowledgeCard/<oid> or question/<oid>"), category: z.enum(["translation", "language"]), severity: z.enum(["error", "warning", "info"]),
        claim: z.string(), explanation: z.string(), texts: z.record(z.string(), z.string()).optional().describe(`the corrected ${to} texts by path, e.g. { "task": "<uu5string/>…" }`),
      }, async (a) => {
        if (!pairs.some((p) => p.key === a.key)) return fail(`${a.key} is not an entity of this lesson.`);
        const now = await readModel(dir), e = entityMap(now)[a.key];
        if (!e) return fail(`Not found: ${a.key}`);
        let proposal = null;
        if (a.texts && Object.keys(a.texts).length) {
          const { entity, fields, unknown } = setTranslation(a.key.split("/")[0], e, to, a.texts);
          if (unknown.length) return fail(`Not texts of ${a.key}: ${unknown.join(", ")}. Use the paths given in the lesson.`);
          const v = validateEntity(a.key.split("/")[0], entity);
          if (!v.ok) return fail(`The corrected texts break the data model; fix them and call again: ${JSON.stringify(v.issues).slice(0, 1500)}`);
          proposal = Object.fromEntries(fields.map((f) => [f, entity[f]]));
        }
        const f = makeFinding(e, { ...a, proposal, runId: ctx.runId, origin: "translation", data: { lessonOid, from, to } });
        await updateAudit(dir, (x) => { x.findings.push(f); });
        ctx.created.push(f.id); ctx.progress.found++; found++;
        emit("audit:progress", { dir, runId: ctx.runId, finding: { key: f.key, category: f.category, severity: f.severity } });
        return text({ ok: true, id: f.id });
      }),
      tool("audit_lesson_done", "The lesson is reviewed (call once at the end, also when nothing was found).", { summary: z.string() }, async ({ summary }) => { done = true; ctx.summary = String(summary ?? "").slice(0, 1500); return text({ ok: true }); }),
    ];
    const disallowed = ["Bash", "Write", "Edit", "MultiEdit", "NotebookEdit", "Read", "Glob", "Grep", "Task", "Agent", "WebSearch", "WebFetch"];
    ctx.agent = null;
    const body = pairs.map((p) => `### ${p.key}${p.type ? ` (${p.type})` : ""}\n${p.texts.map((t) => `[${t.path}]\n${from}: ${t.from ?? "(none)"}\n${to}: ${t.to ?? "(MISSING)"}`).join("\n")}`).join("\n\n");
    // the older open findings of this review for the entities of the lesson are settled: this run reports again what is still wrong
    await updateAudit(dir, (x) => { const keys = new Set(pairs.map((p) => p.key)); for (const f of x.findings) if (f.origin === "translation" && f.status === "open" && keys.has(f.key) && f.data?.to === to) Object.assign(f, { status: "cleared", clearedBy: ctx.runId, clearedAt: new Date().toISOString() }); });
    await ask(dir, ctx, { model, instructions: translationReviewPrompt({ courseName, from, to, rules }), tools, disallowed, prompt: `THE LESSON ${lessonOid}, source ${from} → translation ${to}:\n\n${body}\n\nRecord the problems with translation_finding_add, then call audit_lesson_done.` });
    return { findings: found, done };
  }

  // ---- coverage of one lesson by the study materials ----
  async function coverageLesson(dir, ctx, { model, lang, lessonOid, courseName, materials }) {
    const m = await readModel(dir), lesson = m.lesson[lessonOid];
    const items = (lesson.itemList ?? []).map((it) => ({ it, e: m[it.type]?.[it.oid] })).filter((x) => x.e && x.e.state !== "closed");
    const lessonText = items.map(({ it, e }, i) => it.type === "knowledgeCard"
      ? `Card ${i + 1}: ${plainText(lsiOf(e.name, lang))}\n${plainText(lsiOf(e.task, lang))}\n${plainText(lsiOf(e.solution, lang))}`
      : `Question ${i + 1}${e.hiddenQuestion ? " (hidden)" : ""}: ${plainText(lsiOf(e.name, lang))}\n${plainText(lsiOf(e.task, lang))}`).join("\n\n");
    const course = createCourseTools({ dir, lang: () => lang }).tools.filter((t) => ["sources_list", "source_read", "sources_search"].includes(t.name));
    let recorded = null;
    const tools = [
      ...course,
      tool("coverage_record", "Record which materials and which of their sections the lesson covers (once, at the end).", {
        sources: z.array(z.object({ sourceId: z.string(), sections: z.array(z.number().int()).describe("the numbers [n] of the sections the lesson teaches") })),
        note: z.string(),
      }, async ({ sources, note }) => {
        const bad = sources.filter((s) => !materials.some((x) => x.id === s.sourceId));
        if (bad.length) return fail(`Unknown material ${bad.map((s) => s.sourceId).join(", ")}; use the ids from the list.`);
        const keys = [];
        for (const s of sources) {
          const mat = materials.find((x) => x.id === s.sourceId);
          for (const n of s.sections) { const sec = mat.sections.find((x) => x.n === n); if (sec) keys.push(sectionKey(mat.id, sec)); }
        }
        recorded = { sourceIds: [...new Set(sources.map((s) => s.sourceId))], sections: [...new Set(keys)], note: String(note ?? "").slice(0, 600) };
        return text({ ok: true, sections: keys.length });
      }),
    ];
    const disallowed = ["Bash", "Write", "Edit", "MultiEdit", "NotebookEdit", "Read", "Glob", "Grep", "WebSearch", "WebFetch", "Task", "Agent"];
    ctx.agent = null;
    const list = materials.map((x) => `MATERIAL ${x.id} — ${x.title}\n${sectionList(x.sections)}`).join("\n\n");
    await ask(dir, ctx, { model, instructions: coveragePrompt({ courseName, lang }), tools, disallowed, prompt: `THE LESSON “${plainText(lsiOf(lesson.name, lang))}” (${lessonOid}):\n\n${lessonText || "(the lesson has no cards or questions)"}\n\n${list}\n\nRecord its coverage with coverage_record.` });
    if (!recorded) return { recorded: false };
    await setCoverage(dir, lessonOid, recorded.sourceIds);
    await updateAudit(dir, (a) => { a.coverage = { ...(a.coverage ?? {}), [lessonOid]: { ...recorded, runId: ctx.runId, at: new Date().toISOString() } }; });
    if (recorded.sourceIds.length) ctx.progress.found++;
    emit("audit:progress", { dir, runId: ctx.runId, coverage: { lessonOid, sources: recorded.sourceIds.length } });
    return { recorded: true };
  }

  // ---- persona of one lesson ----
  async function personaLesson(dir, ctx, { model, personaModel, lang, lessonOid, persona, answers }) {
    const m = await readModel(dir), lesson = m.lesson[lessonOid];
    const qs = (lesson.itemList ?? []).filter((it) => it.type === "question" && m.question[it.oid] && m.question[it.oid].state !== "closed").map((it, i) => ({ oid: it.oid, ...blindQuestion(m.question[it.oid], lang, `q${i + 1}`) }));
    if (!qs.length) return { questions: 0 };
    const byId = Object.fromEntries(qs.map((q) => [q.id, q]));
    const cards = (lesson.itemList ?? []).filter((it) => it.type === "knowledgeCard" && m.knowledgeCard[it.oid]).map((it) => m.knowledgeCard[it.oid]);
    const cardsText = cards.map((c, i) => `Card ${i + 1}: ${plainText(lsiOf(c.name, lang))}\nFront: ${plainText(lsiOf(c.task, lang))}\nBack: ${plainText(lsiOf(c.solution, lang))}`).join("\n\n");
    const qText = qs.map((q) => `[${q.id}] (answer: ${q.how})\n${q.text}`).join("\n\n");
    let phase = "naive";
    const answerTool = tool("persona_answer", "Your answer to one question as the student.", {
      id: z.string(), answer: z.string(), confidence: z.number().min(0).max(1), seconds: z.number().min(1).max(3600), reasoning: z.string(),
      clue: z.enum(CLUES).optional().describe("only in the control run without knowledge: the kind of hint the answer came from"),
      knows: z.enum(KNOWS).optional().describe("only before studying: does this student already know what the question asks – yes / partly / no"),
      likelihood: z.number().min(0).max(1).optional().describe("only after studying: the chance this student answers it right in a test a few days after studying the cards once"),
    }, async (a) => {
      const q = byId[a.id];
      if (!q) return fail(`Unknown question id ${a.id}.`);
      if (phase === "naive" && !a.clue) return fail("Give clue: the kind of hint the answer came from.");
      if (phase === "before" && !a.knows) return fail("Give knows: whether this student already knows what the question asks (yes / partly / no).");
      if (phase === "after" && a.likelihood == null) return fail("Give likelihood: the chance this student answers it right a few days after studying the cards once (0–1).");
      const r = { answer: a.answer, correct: scoreAnswer(q.key, a.answer), confidence: a.confidence, seconds: Math.round(a.seconds), reasoning: a.reasoning.slice(0, 600), ...(phase === "naive" ? { clue: a.clue } : {}), ...(phase === "before" ? { knows: a.knows } : {}), ...(phase === "after" ? { likelihood: a.likelihood } : {}) };
      // before studying, what the student does not know is a guess: the model's own knowledge does not count
      (answers[q.oid] ??= {})[phase] = phase === "before" ? beforeAnswer(r, answers[q.oid].naive) : r;
      if (phase === "after") r.credit = afterCredit(answers[q.oid], guessChance(m.question[q.oid]));
      return text({ ok: true });
    });
    const disallowed = ["Bash", "Write", "Edit", "MultiEdit", "NotebookEdit", "Read", "Glob", "Grep", "WebSearch", "WebFetch", "Task", "Agent"];
    // the control run without any knowledge of the subject, in its own session: what the wording alone gives away
    ctx.agent = null;
    await ask(dir, ctx, { model: personaModel || model, instructions: naivePrompt(lang), tools: [answerTool], disallowed, prompt: `ZERO KNOWLEDGE: answer these questions only from clues in their wording.\n\n${qText}` });
    // the persona before studying: without the name of the lesson, which could give the topic and the answers away
    phase = "before";
    const instructions = personaPrompt(persona, lang);
    ctx.agent = null;
    await ask(dir, ctx, { model: personaModel || model, instructions, tools: [answerTool], disallowed, prompt: `BEFORE STUDYING the lesson: answer these questions with what you know now.\n\nFor every question first decide knows, honestly for THIS student and their background only (not for you): yes – the background clearly covers the very term or fact asked; partly – the student knows the general area and could work part of it out; no – the term, technology, parameter or fact is new to them (the specific terms of this course's subject are "no" unless the background names them). With knows "no" or "partly" do not use your own knowledge of the subject: answer as this student would guess, with a low confidence, and say so in reasoning.\n\n${qText}` });
    phase = "after";
    await ask(dir, ctx, { model: personaModel || model, instructions, tools: [answerTool], disallowed, prompt: `Now you STUDIED the lesson: these are its knowledge cards.\n\n${cardsText || "(the lesson has no cards)"}\n\nAnswer the same questions again, as the student after studying (ids as before).\n\nFor every question also give likelihood: the chance (0–1) that THIS student, who studied these cards once, answers it right in a test a few days later – not you with the cards in front of you. Judge honestly: is the answer stated plainly on a card, or must it be inferred, combined or applied; how many similar terms, numbers or acronyms compete; how far it is from the student's background. As a guide: a plain fact stated on a card 0.8–0.95; a number, parameter or acronym to remember 0.55–0.8; to combine or apply 0.45–0.7; not on the cards 0.1–0.35.\n\n${qText}` });
    // the evaluator: level and difficulty for the persona
    const rateTool = tool("difficulty_rate", "The level and difficulty of one question.", { id: z.string(), bloom: z.enum(BLOOM), difficulty: z.number().int().min(1).max(5), note: z.string() }, async (a) => {
      const q = byId[a.id];
      if (!q) return fail(`Unknown question id ${a.id}.`);
      Object.assign((answers[q.oid] ??= {}), { bloom: a.bloom, difficulty: a.difficulty, note: a.note.slice(0, 600) });
      return text({ ok: true });
    });
    ctx.agent = null;
    await ask(dir, ctx, { model, instructions: evaluatorPrompt(persona, lang), tools: [rateTool], disallowed, prompt: `The lesson “${plainText(lsiOf(lesson.name, lang))}”.\n\nCARDS:\n${cardsText || "(none)"}\n\nQUESTIONS (with the correct answer):\n\n${qs.map((q) => `[${q.id}]${m.question[q.oid].hiddenQuestion ? " (hidden question: only in tests)" : ""} correct: ${correctLetters(q.key)}\n${q.text}`).join("\n\n")}` });
    return { questions: qs.length };
  }

  /** Starts a run in the background; returns { runId, total } at once. Progress: audit:progress, end: audit:progress { end }. */
  async function start(dir, { kind = "fact", scope = "course", model = "", personaModel = "", personaId = null, web = true, lang: wanted = null, sourceLang = null, focus = "", fromFinding = null, onlyNew = false } = {}) {
    if (running.has(dir)) throw new Error("The check of this course is already running.");
    const m = await readModel(dir);
    let lessons = lessonsOfScope(m, scope);
    // continue a coverage check: only the lessons of the scope that have no result yet (a stopped run, new lessons) or whose result is
    // older than a material (downloaded again since: its new sections were not offered to the lesson)
    if (kind === "coverage" && onlyNew) {
      const done = (await readAudit(dir)).coverage ?? {};
      const stale = new Set(staleCoverage(await listSources(dir), done).lessons);
      lessons = lessons.filter((lo) => !done[lo] || stale.has(lo));
    }
    if (!lessons.length) throw new Error(onlyNew ? "Every lesson of this scope is checked already." : "There are no lessons to check.");
    const lang = wanted || m.course?.primaryLanguage || m.course?.languages?.[0] || "cs";
    // the review of a translation: `lang` is the translation, `sourceLang` the source (the primary language by default)
    const source = kind === "translation" ? sourceLang || m.course?.primaryLanguage || m.course?.languages?.[0] || "cs" : null;
    if (kind === "translation" && (!wanted || wanted === source)) throw new Error("Choose the language of the translation (other than the source language).");
    // the coverage check: the materials with a text (an offline copy of a link counts), with their numbered sections
    const materials = kind === "coverage" ? (await Promise.all((await listSources(dir)).filter((s) => s.text).map(async (s) => ({ id: s.id, title: s.title, sections: materialSections((await readSource(dir, s.id, { limit: 5_000_000 })).text) })))).filter((x) => x.sections.length) : null;
    if (kind === "coverage" && !materials.length) throw new Error("No material has a text with headings to compare the lessons with (download the offline copy of a link first).");
    const persona = kind === "persona" ? (await readPersonas(dir)).find((p) => p.id === personaId) ?? (await readPersonas(dir))[0] : null;
    // Claude Code is found when the app lists the models; a run started before that finds it here
    if ([model, personaModel].some((x) => providerOfModel(x) === "claude")) await findClaude().catch(() => null);
    const runId = newId();
    await updateAudit(dir, (a) => { a.runs.push({ id: runId, kind, scope, model, personaModel: personaModel || null, personaId: persona?.id ?? null, web: kind === "fact" ? Boolean(web) : false, lang, ...(source ? { sourceLang: source } : {}), at: new Date().toISOString(), status: "running", total: lessons.length, done: [] }); });
    const ctx = { runId, agent: null, stopped: false, http: null, created: [], progress: { index: 0, total: lessons.length, lessonOid: lessons[0], found: 0, kind, scope } };
    running.set(dir, ctx);
    (async () => {
      const [rules, project] = await Promise.all([readFile(path.join(dir, RULES_FILE), "utf8").catch(() => ""), readProject(dir)]);
      const courseName = lsiOf(m.course?.name, lang) || project?.name || "";
      const answers = {};
      let status = "done", error = null;
      try {
        for (const [i, lessonOid] of lessons.entries()) {
          if (ctx.stopped) { status = "stopped"; break; }
          Object.assign(ctx.progress, { index: i, lessonOid });
          emit("audit:progress", { dir, runId, lessonOid, index: i, total: lessons.length });
          if (kind === "fact") {
            const item = String(scope).startsWith("item/") ? String(scope).slice(5) : null;
            const r = await factLesson(dir, ctx, { model, lang, lessonOid, rules, courseName, web, item, focus });
            // the whole lesson went through the review: remember what it saw, so the report knows what changed since
            // and older findings of its changed items that this review did not repeat are settled by the edit (see clearUnrepeated)
            if (!item && r.done) {
              const now = await readModel(dir), fps = lessonFps(now, lessonOid), entities = entityMap(now);
              await updateAudit(dir, (a) => { a.reviewed = { ...(a.reviewed ?? {}), [lessonOid]: { runId, at: new Date().toISOString(), fps } }; clearUnrepeated(a.findings, { runId, keys: Object.keys(fps), entities }); });
            }
          }
          else if (kind === "translation") await translationLesson(dir, ctx, { model, from: source, to: lang, lessonOid, rules, courseName });
          else if (kind === "coverage") await coverageLesson(dir, ctx, { model, lang, lessonOid, courseName, materials });
          else await personaLesson(dir, ctx, { model, personaModel, lang, lessonOid, persona, answers });
          await updateAudit(dir, (a) => { const r = a.runs.find((x) => x.id === runId); if (r) r.done.push(lessonOid); });
          emit("audit:progress", { dir, runId, lessonOid, index: i + 1, total: lessons.length });
        }
      } catch (e) { if (e.stopped) status = "stopped"; else { status = "failed"; error = String(e?.message ?? e); } }
      if (kind === "persona" && Object.keys(answers).length) {
        const now = await readModel(dir), entities = entityMap(now);
        await updateAudit(dir, (a) => {
          a.answers[persona.id] = { ...(a.answers[persona.id] ?? {}), ...Object.fromEntries(Object.entries(answers).map(([oid, r]) => [oid, { ...r, runId, at: new Date().toISOString() }])) };
          // findings of this persona for the questions answered now replace its older ones
          a.findings = a.findings.filter((f) => !(f.origin === "persona" && f.data?.personaId === persona.id && answers[f.key.split("/")[1]]));
          for (const f of personaFindings(answers, now, persona)) if (entities[f.key]) a.findings.push(makeFinding(entities[f.key], { ...f, runId }));
        });
      }
      // a fix asked for from a finding: the new proposals replace it (or it notes that the agent found nothing to fix)
      let outcome = null;
      if (fromFinding && status === "done") {
        outcome = ctx.created.length ? { replacedBy: ctx.created } : { nothing: true };
        await updateAudit(dir, (a) => {
          const src = a.findings.find((x) => x.id === fromFinding);
          if (src && ctx.created.length) Object.assign(src, { status: "replaced", replacedBy: ctx.created });
          else if (src) Object.assign(src, { agentNote: "noFix", agentReason: ctx.summary || null });
          else if (String(fromFinding).startsWith("auto:") && ctx.created.length) a.dismissed[fromFinding] = "replaced";
          // older open proposals for the same items (e.g. from a fix asked for twice) give way to the new one
          const made = a.findings.filter((x) => ctx.created.includes(x.id));
          for (const x of a.findings) if (x.status === "open" && x.origin === "fact" && !ctx.created.includes(x.id) && made.some((m) => m.key === x.key && m.category === x.category)) Object.assign(x, { status: "replaced", replacedBy: made.filter((m) => m.key === x.key).map((m) => m.id) });
        });
      }
      await finish(dir, runId, { status, ...(error ? { error } : {}), ...(outcome ? { outcome } : {}) });
      await ctx.http?.close().catch(() => {});
      running.delete(dir);
      emit("audit:progress", { dir, runId, end: true, status, error, created: ctx.created, fromFinding });
    })();
    return { runId, total: lessons.length };
  }

  return {
    start,
    stop: (dir) => { const c = running.get(dir); if (c) { c.stopped = true; c.progress.stopping = true; c.agent?.stop?.(); emit("audit:progress", { dir, runId: c.runId, stopping: true }); } return Boolean(c); },
    running: (dir) => running.get(dir)?.runId ?? null,
    /** Where a running check is now: { index, total, lessonOid, found, tool } (for a window that opens while it runs). */
    progress: (dir) => { const c = running.get(dir); return c ? { ...c.progress } : null; },
    async closeAll() { for (const c of running.values()) { c.stopped = true; c.agent?.stop?.(); await c.http?.close().catch(() => {}); } running.clear(); },
  };
}
