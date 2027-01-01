// The agent of a course: one Claude or Codex conversation at a time per project, the course tools, the chats in .studio/state.json.
import { L } from "@uun/uustudio-core/uiLang";
import path from "node:path";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { plansFromHistory } from "../renderer/src/coursePlan.js";
import { ClaudeAgent, CodexAgent, chats as Chats, studioMcpHttp, accessPolicy } from "@uun/uustudio-core";
import { readModel, readProject, writeJson, STUDIO_DIR, RULES_FILE } from "./courseStore.mjs";
import { listSources } from "./sources.mjs";
import { createCourseTools, writeToolNames, SERVER } from "./courseMcp.mjs";
import { courseAgentPrompt, courseAgentBrief } from "./agentPrompt.mjs";
import { readAudit } from "./audit.mjs";
import { turnFindings, changedEntities, rulesReviewPrompt, findingsPrompt, findingsNote, addUsage } from "./turnCheck.mjs";

const stateFile = (dir) => path.join(dir, STUDIO_DIR, "state.json");
export const writeState = (dir, s) => writeJson(stateFile(dir), s);
/** The chats of a project; a state that had to be completed (a first blank chat with its id) is saved at once, so ids stay stable. */
export async function readState(dir) {
  let raw = null;
  try { raw = await readFile(stateFile(dir), "utf8"); } catch { /* new project */ }
  const s = Chats.normalize(raw ? JSON.parse(raw) : {});
  if (JSON.stringify(s) !== (raw ? JSON.stringify(JSON.parse(raw)) : "")) await writeState(dir, s);
  return s;
}

/** Read – change – write of the state of a project, one after another (the chat saves while the agent records its session). */
const locks = new Map();
export function updateState(dir, fn) {
  const run = async () => { const st = await readState(dir); const r = await fn(st); await writeState(dir, st); return r; };
  const next = (locks.get(dir) ?? Promise.resolve()).then(run, run);
  locks.set(dir, next.catch(() => {}));
  return next;
}

/** The files of pictures sent in the chat (only .studio/attachments of the course), as absolute paths. */
export const chatPictures = (dir, list) => (Array.isArray(list) ? list : [])
  .filter((rel) => /^\.studio\/attachments\/[\w-]+\.(png|jpg|webp|gif)$/.test(String(rel)))
  .map((rel) => path.join(dir, rel));

/** "codex:<model>" runs Codex, anything else Claude (empty = the default model of Claude Code). */
export const providerOfModel = (model) => (/^codex(:|$)/.test(String(model ?? "")) ? "codex" : "claude");

export function createAgentSessions({ emit = () => {}, images = null, fetchLink = null, copyBackground = null, remoteImage = null, pictures = null, materialPages = null, makeClaude = (o) => new ClaudeAgent(o), makeCodex = (o) => new CodexAgent(o), startHttp = studioMcpHttp.startBrowserMcpHttp }) {
  const sessions = new Map(); // dir -> { agent, provider, chatId, busy, http }

  async function turnFor(dir, { context, lang, rulesOnly = false, journal = null }, provider) {
    return async ({ plan, economy }) => {
      // the rules of the course, and those of all courses (GLOBAL_RULES.md in the folder that holds the courses)
      const [model, rules, globalRules, sources, project] = await Promise.all([readModel(dir), readFile(path.join(dir, RULES_FILE), "utf8").catch(() => ""), readFile(path.join(path.dirname(dir), "GLOBAL_RULES.md"), "utf8").catch(() => ""), listSources(dir), readProject(dir)]);
      const editingLanguage = lang || model.course?.primaryLanguage || model.course?.languages?.[0] || "cs";
      const names = model.course?.name ?? {};
      const args = { courseName: names[editingLanguage] || Object.values(names).find(Boolean) || project?.name, languages: model.course?.languages ?? [], editingLanguage, rules, globalRules, sources, context, plan: plan && !rulesOnly, economy, rulesOnly };
      const instructions = courseAgentPrompt(args);
      const tools = createCourseTools({ dir, images, fetchLink: fetchLink ? (url, title) => fetchLink(dir, url, title) : null, copyBackground: copyBackground ? (url) => copyBackground(dir, url) : null, remoteImage: remoteImage ? (kind, oid, fileOid) => remoteImage(dir, kind, oid, fileOid) : null, pictures, materialPages, lang: () => editingLanguage, journal, onChange: (keys) => emit("course:changed", { dir, keys }), onRules: () => emit("rules:changed", { dir }), onPersonas: () => emit("personas:changed", { dir }), onLogo: () => emit("course:logoChanged", { dir }), onAudit: () => emit("audit:changed", { dir }) });
      if (provider === "codex") {
        const s = sessions.get(dir);
        await s?.http?.close().catch(() => {});
        const http = await startHttp(tools.tools);
        if (s) s.http = http;
        // a resumed conversation gets the brief while the stable part of the instructions (all but the mode and what is open) is the same
        const key = createHash("sha1").update(courseAgentPrompt({ ...args, context: "", plan: false, economy: false, rulesOnly: false })).digest("hex");
        return { instructions, brief: courseAgentBrief(args), key, httpServers: { [SERVER]: http.url } };
      }
      return {
        instructions,
        mcpServers: { [SERVER]: tools.server() },
        planDenied: rulesOnly ? [...writeToolNames(), `mcp__${SERVER}__rules_add`, `mcp__${SERVER}__rules_update`, `mcp__${SERVER}__persona_set`, `mcp__${SERVER}__source_add_link`] : writeToolNames(),
        // the project files are changed only through the tools; reading the sources folder is allowed
        disallowed: ["Bash", "Write", "Edit", "MultiEdit", "NotebookEdit"],
        verdict: (tool, input) => {
          if (String(tool).startsWith("mcp__")) return { behavior: "allow" };
          return accessPolicy({ cwd: dir, repoDir: null, tool, target: input?.file_path ?? input?.path ?? input?.notebook_path });
        },
      };
    };
  }

  async function send(dir, { chatId, prompt, model = "", effort = "", plan = false, economy = false, context = "", lang = null, rulesOnly = false, pictures = [], by = null }) {
    const provider = providerOfModel(model);
    let s = sessions.get(dir);
    if (s?.busy) throw new Error("The agent is still working on the previous request.");
    images?.reset(); // at most a few pictures per request of the author
    const state = await readState(dir);
    const chat = state.chats.find((c) => c.id === chatId) ?? Chats.current(state);
    const sessionId = provider === "codex" ? chat.codexSessionId : chat.sessionId;
    if (!s || s.provider !== provider || s.chatId !== chat.id) {
      s?.agent?.stop?.();
      s = { provider, chatId: chat.id, busy: false, http: s?.http ?? null };
      sessions.set(dir, s);
    }
    // In Agent mode the end of the request waits for the check of what it changed (turnCheck.mjs, as in uuBookKit Studio): the findings
    // of the checks without a model and a review of the rules go back to the agent once, in the same conversation, and the chat ends
    // only after that (one "result" at the very end, the usage of both)
    const checking = !plan && !rulesOnly;
    let held = null, carry = null, ended = false, fixing = false;
    // the session id is saved once when it changes, not for every event of the stream (each piece of text carries it, and each write was
    // the whole state.json); the events and the result are handled at once, in order (as uuBookKit Studio)
    let savedSession = sessionId ?? null, saving = Promise.resolve();
    const onEvent = (ev) => {
      if (ev.sessionId && ev.sessionId !== savedSession) {
        const id = (savedSession = ev.sessionId);
        saving = saving.then(() => updateState(dir, (st) => { Chats.setSession(st, chat.id, id, provider); })).catch(() => {});
      }
      if (ev.type === "result" && checking) { held = carry ? { ...ev, usage: addUsage(carry, ev.usage) } : ev; return; }
      if (ev.type === "stopped" || ev.type === "app_error") ended = true;
      emit("agent:event", { dir, chatId: chat.id, ev });
    };
    // the changes of this request are one entry of the journal of the course, named by the request
    const ask = String(prompt ?? "").split("\n").map((l) => l.trim()).find(Boolean) ?? "";
    const journal = { group: `agent:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, label: ask.length > 90 ? `${ask.slice(0, 89)}…` : ask || null, by: { ...(by ?? { name: null, uuIdentity: null }), agent: provider === "codex" ? "Codex" : "Claude" }, onRecord: () => { emit("journal:changed", { dir }); emit("agent:event", { dir, chatId: chat.id, ev: { type: "journal", group: journal.group } }); } };
    const turn = await turnFor(dir, { context, lang, rulesOnly, journal }, provider);
    const opts = { cwd: dir, onEvent, sessionId: sessionId ?? undefined, turn };
    s.agent = provider === "codex" ? makeCodex(opts) : makeClaude(opts);
    s.busy = true; s.stopped = false;
    // the mode stands at the head of the message itself: in a long conversation of plans the instructions alone did not stop the agent
    // from answering "in this mode I cannot change the course" when the author approved a plan
    const tagged = rulesOnly ? `[Mode: Rules — only read the guide and propose rules; change nothing.]\n\n${prompt}`
      : plan ? `[Mode: Plan — do not change the course now; answer with a plan.]\n\n${prompt}`
      : `[Mode: Agent — change the course now with the course-studio tools (find them with ToolSearch if needed); they are available for this message, whatever earlier messages said. Everything you change keeps ALL the rules of the course (APPLYING THE RULES); if this message corrects what you did, record the rule behind it (RECORDING RULES).]\n\n${prompt}`;
    prompt = tagged;
    // pictures pasted into the chat: Claude opens them with its Read tool (named in the prompt), Codex gets them attached to the prompt
    const attached = provider === "codex" ? chatPictures(dir, pictures) : [];
    const modelArg = provider === "codex" ? String(model).replace(/^codex:?/, "") || undefined : model || undefined;
    const before = checking ? await readModel(dir).catch(() => null) : null;
    try {
      await s.agent.send(prompt, modelArg, { plan: plan || rulesOnly, economy, effort, images: attached });
      if (held && !held.isError && before && !s.stopped) {
        const check = await checkTurn(dir, before, lang).catch(() => null);
        // the review of the rules: not in Economy, unless the checks without a model found something anyway (then both in one round)
        if (check && (check.found.length || (check.review && !economy)) && !s.stopped) {
          emit("agent:event", { dir, chatId: chat.id, ev: { type: "note", text: findingsNote(check.found, { fixing: true }) } });
          carry = held.usage ?? null; held = null; fixing = true;
          await s.agent.send(`[Mode: Agent — change the course now with the course-studio tools.]\n\n${[findingsPrompt(check.found), check.review].filter(Boolean).join("\n\n")}`, modelArg, { plan: false, economy, effort, images: [] });
          const left = await checkTurn(dir, before, lang).catch(() => null);
          if (left?.found.length) emit("agent:event", { dir, chatId: chat.id, ev: { type: "note", text: findingsNote(left.found, { fixing: false }) } });
        }
      }
    } finally {
      await saving; // the session id is on disk before the next request resumes it
      s.busy = false;
      // the end of the request for the chat: the result held back, or (the fix ended without one) a plain one with the first usage
      if (held) emit("agent:event", { dir, chatId: chat.id, ev: held });
      else if (fixing && !ended) emit("agent:event", { dir, chatId: chat.id, ev: { type: "result", isError: false, text: "", usage: carry } });
    }
    return { chatId: chat.id };
  }

  /**
   * What the request left against the rules: { found: the new findings of the checks without a model on what it changed, review: the
   * request to go through the changes rule by rule ("" when nothing of the content changed or the course has no rules) }.
   */
  async function checkTurn(dir, before, lang) {
    const [after, audit, rules, globalRules] = await Promise.all([readModel(dir), readAudit(dir).catch(() => ({ dismissed: {} })),
      readFile(path.join(dir, RULES_FILE), "utf8").catch(() => ""), readFile(path.join(path.dirname(dir), "GLOBAL_RULES.md"), "utf8").catch(() => "")]);
    const editing = lang || after.course?.primaryLanguage || after.course?.languages?.[0] || "cs";
    const found = turnFindings({ before, after, lang: editing, dismissed: audit?.dismissed ?? {} });
    const review = /- [RG]-\d+/.test(`${rules}\n${globalRules}`) ? rulesReviewPrompt(changedEntities(before, after, editing)) : "";
    return { found, review };
  }

  return {
    send,
    stop: (dir) => { const s = sessions.get(dir); if (s) s.stopped = true; s?.agent?.stop?.(); return true; },
    busy: (dir) => Boolean(sessions.get(dir)?.busy),
    async chats(dir) { const st = await readState(dir); return { list: Chats.list(st), current: Chats.current(st) }; },
    newChat: (dir) => updateState(dir, (st) => Chats.newChat(st).chat),
    switchChat: (dir, id) => updateState(dir, (st) => { Chats.switchChat(st, id); return Chats.current(st); }),
    deleteChat: (dir, id) => updateState(dir, (st) => { Chats.deleteChat(st, id); return Chats.current(st); }),
    /** All plans of the course, from every chat (the Plans menu): newest first. */
    async plans(dir) {
      const st = await readState(dir), out = [];
      for (const c of st.chats) {
        plansFromHistory(c.entries ?? []).forEach((e, index) => {
          if (e.kind !== "plan") return;
          const lessons = (e.plan?.blocks ?? []).reduce((n, b) => n + b.topics.reduce((m, t) => m + t.lessons.length, 0), 0);
          out.push({ chatId: c.id, chatTitle: c.title, index, title: e.title || L("Plán", "Plan"), state: e.state, lessons, questions: e.questions?.length ?? 0, updatedAt: c.updatedAt });
        });
      }
      return out.sort((a, b) => b.updatedAt - a.updatedAt || b.index - a.index);
    },
    saveEntries: (dir, id, entries) => updateState(dir, (st) => { Chats.saveEntries(st, id, entries); return true; }),
    async closeAll() { for (const s of sessions.values()) { s.agent?.stop?.(); await s.http?.close().catch(() => {}); } sessions.clear(); },
  };
}
