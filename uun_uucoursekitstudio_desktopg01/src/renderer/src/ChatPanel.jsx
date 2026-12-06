// The chat with the agent, built like the chat of uu5Mock Studio (#chat, #log, .msg, details.steps, #working, .inputbox, the mode
// menu, Eco, the model, the limits ring, the token line under an answer, the chat history).
import React from "react";
import { splitNextStep } from "./nextStep.js";
import { useState, useEffect, useRef, useCallback } from "uu5g05";
import { usageDelta, usageLabel, usageTitle, isBigRequest } from "@uun/uustudio-core/usage";
import { windowsFor, resetText, levelOf, providerOf } from "@uun/uustudio-core/limitsView";
import { call, on, useMenuAction } from "./api.js";
import { markdown } from "./markdown.js";
import { Ico, Confirm, useToast } from "./ui.jsx";
import { extractPlan, isPlanAnswer, countPlan, approvalMessage, answerMessage, revisionMessage, plansFromHistory, inheritStructure } from "./coursePlan.js";
import { markdownDoc } from "./markdown.js";
import PlanQuestions from "./PlanQuestions.jsx";
import LinkPreview from "./LinkPreview.jsx";
import { extractRulesProposal, bySection } from "./rulesProposal.js";
import { initialModel, useDefaultModel } from "./defaultModel.js";
import { useNotes, notesList, notesMessage, clearNotes } from "./structureNotes.js";
import { isItemDrag, itemAttachment } from "./dragItem.js";
import { t, plural, locale } from "./i18n.js";

const TOOL = {
  course_outline: t("Čtu strukturu kurzu", "Reading the course structure"), rules_get: t("Čtu pravidla kurzu", "Reading the course rules"), entity_get: t("Čtu položku kurzu", "Reading a course item"), lesson_get: t("Čtu lekci", "Reading a lesson"),
  structure_add: t("Přidávám do struktury", "Adding to the structure"), structure_move: t("Přesouvám ve struktuře", "Moving in the structure"), structure_remove: t("Mažu ze struktury", "Removing from the structure"), entity_update: t("Upravuji", "Updating"),
  card_add: t("Přidávám kartičku", "Adding a card"), question_add: t("Přidávám otázku", "Adding a question"), item_move: t("Přesouvám v lekci", "Moving in the lesson"), item_remove: t("Odebírám z lekce", "Removing from the lesson"),
  rules_add: t("Zapisuji pravidlo", "Writing a rule"), rules_update: t("Upravuji pravidlo", "Updating a rule"), persona_list: t("Čtu persony testu", "Reading the test personas"), persona_set: t("Upravuji personu", "Updating a persona"),
  source_add_link: t("Stahuji materiál z odkazu", "Downloading material from a link"), sources_list: t("Čtu seznam materiálů", "Reading the list of materials"), source_read: t("Čtu studijní materiál", "Reading study material"), sources_search: t("Hledám v materiálech", "Searching the materials"), coverage_set: t("Zapisuji pokrytí lekce", "Writing lesson coverage"), uu5string_check: t("Kontroluji uu5string", "Checking uu5string"),
  test_add: t("Přidávám test", "Adding a test"), test_update: t("Upravuji test", "Updating a test"), test_range_set: t("Nastavuji rozsah testu", "Setting a test range"), test_ranges_auto: t("Rozděluji test po tématech", "Splitting a test by topics"), test_remove: t("Mažu test", "Deleting a test"), test_check: t("Kontroluji test", "Checking a test"), question_set_hidden: t("Nastavuji skryté otázky", "Setting hidden questions"), findings_list: t("Čtu nálezy kontroly", "Reading the check findings"), finding_set_status: t("Uzavírám nálezy kontroly", "Closing check findings"),
};
const labelOf = (tool) => {
  const short = String(tool.name).replace(/^mcp__course-studio__/, "");
  if (TOOL[short]) return TOOL[short] + (tool.input?.name ? `: ${tool.input.name}` : tool.input?.key ? `: ${tool.input.key}` : tool.input?.type ? ` ${tool.input.type}` : "");
  if (/^mcp__.*bookkit/i.test(tool.name)) return t("Čtu knihu uuBookKit", "Reading a uuBookKit book");
  if (/^mcp__.*managementkit/i.test(tool.name)) return t("Čtu dokument uuManagementKit", "Reading a uuManagementKit document");
  if (tool.name === "Skill") return t(`Čtu skill ${tool.input?.skill ?? ""}`, `Reading skill ${tool.input?.skill ?? ""}`);
  if (tool.name === "Read") { const f = String(tool.input?.file_path ?? "").split("/").pop(); return t(`Čtu ${f}`, `Reading ${f}`); }
  return tool.name;
};
// the <next-step> line of an answer goes to the message field (the hint of the empty field, Tab or → puts it there), never into the bubble;
// while the answer streams in, a tag that has only started is hidden too
const splitNext = splitNextStep;
const sameDir = (a, b) => a && b && a.split(/[\\/]/).pop() === b.split(/[\\/]/).pop();

/** "Default (recommended)" → "Default": the footer of the chat is narrow. */
const shortModel = (label) => String(label ?? "").replace(/\s*\([^)]*\)\s*$/, "") || label;

const PLAN_STATE = { proposed: t("návrh", "proposal"), approved: t("schválený", "approved"), superseded: t("nahrazený novějším", "superseded"), discarded: t("zahozený", "discarded") };
export const planCounts = (plan) => {
  if (!plan) return "";
  const c = countPlan(plan), n = (k, cs, en) => (c[k] ? plural(c[k], cs, en) : null);
  return [n("blocks", ["blok", "bloky", "bloků"], ["block", "blocks"]), n("topics", ["téma", "témata", "témat"], ["topic", "topics"]), n("lessons", ["lekce", "lekce", "lekcí"], ["lesson", "lessons"]), n("cards", ["kartička", "kartičky", "kartiček"], ["card", "cards"]), n("questions", ["otázka", "otázky", "otázek"], ["question", "questions"]), n("hidden", ["skrytá", "skryté", "skrytých"], ["hidden", "hidden"]), n("tests", ["test", "testy", "testů"], ["test", "tests"])].filter(Boolean).join(" · ");
};

/**
 * `onPlan(handle | null)`: the plan open over the canvas — { entry, update(entry), approve(), answer(), discard(), close() } —
 * or null when none is open (CourseScreen shows it in place of the editors).
 */
// the chat as a docked panel or a floating window (as chatdock.js of uu5Mock Studio): position, size and minimized state remembered
const DOCK_KEY = "ckstudio.chatdock";
const HANDLED = new Set();
const NEWCHAT = new Set(); // requests that asked for a new conversation and got it // requests to send (sendRequest.n) already sent: a chat opened again does not send them twice
const readDock = () => { try { const d = JSON.parse(localStorage.getItem(DOCK_KEY)); if (d && typeof d === "object") return d; } catch { /* per viewer */ } return { mode: "dock" }; };
const KIND_LABEL_SRC = { file: t("Soubor", "File"), bookkit: "uuBookKit", managementkit: "uuManagementKit", web: "Web" };

export default function ChatPanel({ onRulesWritten, dir, context, lang, onClose, onPlan, openPlanRequest, onOpenSources, onOpenHistory, onPlansChanged, sendRequest, plansRequest }) {
  const notes = useNotes(dir);
  const noteList = notesList(notes);
  const [finds, setFinds] = useState([]); // findings of the check and parts of the course (dragged from the tree, item: true) attached to the next message: [{ label, text, item? }]
  const [plansMenu, setPlansMenu] = useState(null); // the plans of all chats of the course: [{ chatId, index, title, state, … }]
  const [dock, setDock] = useState(readDock);
  const [tab, setTab] = useState("agent"); // agent | sources
  const [srcList, setSrcList] = useState(null);
  const panel = useRef(null);
  useEffect(() => { try { localStorage.setItem(DOCK_KEY, JSON.stringify(dock)); } catch { /* per viewer */ } }, [dock]);
  const floating = dock.mode === "float";
  useEffect(() => { document.body.dataset.chat = floating ? "float" : "dock"; return () => { delete document.body.dataset.chat; }; }, [floating]);
  const fit = (d) => {
    const w = Math.min(Math.max(d.w ?? 400, 300), innerWidth - 20), h = Math.min(Math.max(d.h ?? Math.min(680, innerHeight - 120), 240), innerHeight - 20);
    return { ...d, w, h, x: Math.min(Math.max(d.x ?? innerWidth - w - 24, 8), innerWidth - w - 8), y: Math.min(Math.max(d.y ?? 70, 8), innerHeight - h - 8) };
  };
  const floatStyle = floating && !dock.collapsed ? (() => { const f = fit(dock); return { left: f.x, top: f.y, width: f.w, height: f.h }; })()
    : floating ? { left: 16, bottom: 16, top: "auto", right: "auto" } : undefined; // minimized: always bottom left, under the chat window
  /** Dragging the header moves the window; a handle resizes it (n, s, e, w and the corners). */
  function startMove(e) {
    if (!floating || dock.collapsed || e.button !== 0 || e.target.closest("button,select,input,textarea")) return;
    e.preventDefault();
    const f = fit(dock), sx = e.clientX, sy = e.clientY;
    const move = (ev) => setDock((d) => ({ ...d, ...f, x: f.x + ev.clientX - sx, y: f.y + ev.clientY - sy }));
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); setDock((d) => fit(d)); };
    addEventListener("pointermove", move); addEventListener("pointerup", up);
  }
  function startResize(e, dirs) {
    e.preventDefault(); e.stopPropagation();
    const f = fit(dock), sx = e.clientX, sy = e.clientY;
    const move = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy, n = { ...f };
      if (dirs.includes("e")) n.w = f.w + dx;
      if (dirs.includes("s")) n.h = f.h + dy;
      if (dirs.includes("w")) { n.w = f.w - dx; n.x = f.x + dx; }
      if (dirs.includes("n")) { n.h = f.h - dy; n.y = f.y + dy; }
      n.w = Math.max(300, n.w); n.h = Math.max(240, n.h);
      setDock((d) => ({ ...d, ...n }));
    };
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); setDock((d) => fit(d)); };
    addEventListener("pointermove", move); addEventListener("pointerup", up);
  }
  const toggleMode = () => setDock((d) => (d.mode === "float" ? { ...d, mode: "dock", collapsed: false } : fit({ ...d, mode: "float", collapsed: false })));
  const toggleMin = () => setDock((d) => ({ ...d, collapsed: !d.collapsed }));
  useEffect(() => { if (tab === "sources") call("sources:list", dir).then(setSrcList, () => setSrcList([])); }, [tab, dir]);
  const [entries, setEntries] = useState([]);
  const [chatId, setChatId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [work, setWork] = useState("");
  const [prompt, setPrompt] = useState("");
  const [suggestion, setSuggestion] = useState("");
  const [mode, setMode] = useState("agent");
  const [modeMenu, setModeMenu] = useState(false);
  const [eco, setEco] = useState(() => { try { return localStorage.getItem("ckstudio.eco") === "1"; } catch { return false; } });
  const [model, setModel] = useState(() => initialModel("ckstudio.model"));
  useDefaultModel(setModel);
  const [agents, setAgents] = useState(null);
  const [limits, setLimits] = useState(null);
  const [limOpen, setLimOpen] = useState(false);
  const [hist, setHist] = useState(null); // { list, top, left }
  const [confirmDel, setConfirmDel] = useState(null);
  const [atts, setAtts] = useState([]);
  picDir = dir;
  const [shots, setShots] = useState([]); // pictures pasted or dropped into the message (screenshots): [{ id, url, mime, data }]
  const [linkAsk, setLinkAsk] = useState(null); // a link in the message waiting for its pages to be picked: { url, text, plan } // study materials attached to the next message: [{ id, title, kind }]
  const [drag, setDrag] = useState(false);
  const [adding, setAdding] = useState(false);
  const [planIdx, setPlanIdx] = useState(null); // the plan entry open over the canvas
  const log = useRef(null), ref = useRef({ entries: [], chatId: null, ctx: 0 });
  const toast = useToast();
  ref.current.entries = entries; ref.current.chatId = chatId;

  const persist = useCallback((list) => { if (ref.current.chatId) call("agent:saveEntries", dir, ref.current.chatId, list).then(() => onPlansChanged?.(), () => {}); }, [dir, onPlansChanged]);
  const show = (chat) => { setChatId(chat.id); setPlanIdx(null); const list = rulesFromHistory(plansFromHistory(chat.entries ?? [])); setEntries(list); { /* the suggestion of this conversation, if its last word was the agent's */ const lastMsg = [...list].reverse().find((x) => ["user", "ai", "plan", "rules", "err"].includes(x.kind)); setSuggestion(lastMsg?.kind === "ai" ? lastMsg.next ?? "" : ""); } if (list !== chat.entries && chat.id) call("agent:saveEntries", dir, chat.id, list).catch(() => {}); };
  useMenuAction(async (id) => { if (id === "chat:new" && !busy) show(await call("agent:newChat", dir)); }, useRef, useEffect);
  useEffect(() => { call("agent:chats", dir).then((r) => show(r.current), (e) => toast(e.message, { err: true })); call("agent:models").then(setAgents, () => setAgents([])); }, [dir]);
  useEffect(() => { try { localStorage.setItem("ckstudio.eco", eco ? "1" : "0"); localStorage.setItem("ckstudio.model", model); } catch { /* per viewer */ } }, [eco, model]);
  useEffect(() => { log.current && (log.current.scrollTop = log.current.scrollHeight); }, [entries, work]);

  const refreshLimits = useCallback((force) => call("agent:limits", providerOf(model), force).then(setLimits, () => setLimits(null)), [model]);
  useEffect(() => { refreshLimits(false); const iv = setInterval(() => !document.hidden && refreshLimits(true), 5 * 60000); return () => clearInterval(iv); }, [refreshLimits]);

  // the events of the agent (see events.mjs of the core)
  useEffect(() => on("agent:event", ({ dir: d, chatId: c, ev }) => {
    if (!sameDir(d, dir) || c !== ref.current.chatId) return;
    setEntries((prev) => {
      const list = [...prev];
      const last = () => list[list.length - 1];
      if (ev.type === "status") setWork(ev.kind === "tool" ? t("Pracuji…", "Working…") : ev.kind === "thinking" ? t("Přemýšlím…", "Thinking…") : t("Píšu odpověď…", "Writing the answer…"));
      else if (ev.type === "text_delta") {
        setWork(t("Píšu odpověď…", "Writing the answer…"));
        let e = last(); if (e?.kind !== "ai" || e.done) { e = { kind: "ai", text: "" }; list.push(e); } else list[list.length - 1] = e = { ...e };
        e.text += ev.text;
      } else if (ev.type === "turn") {
        if (ev.ctx) ref.current.ctx = ev.ctx;
        const e = last(); if (e?.kind === "ai") list[list.length - 1] = { ...e, done: true };
        for (const tool of ev.tools ?? []) {
          let g = last(); if (g?.kind !== "steps") { g = { kind: "steps", steps: [] }; list.push(g); } else list[list.length - 1] = g = { ...g, steps: [...g.steps] };
          g.steps.push({ id: tool.id, label: labelOf(tool), status: "run" });
          setWork(labelOf(tool));
        }
      } else if (ev.type === "journal") {
        // the course changed in this request: its steps link to its entry of the change history (Changes / Undo)
        for (let i = list.length - 1; i >= 0; i--) if (list[i].kind === "steps") { list[i] = { ...list[i], journal: ev.group }; break; }
      } else if (ev.type === "tool_result") {
        for (let i = 0; i < list.length; i++) if (list[i].kind === "steps" && list[i].steps.some((s) => s.id === ev.id)) list[i] = { ...list[i], steps: list[i].steps.map((s) => (s.id === ev.id ? { ...s, status: ev.isError ? "bad" : "ok" } : s)) };
        setWork(t("Přemýšlím…", "Thinking…"));
      } else if (ev.type === "result" || ev.type === "stopped" || ev.type === "app_error") {
        for (let i = 0; i < list.length; i++) if (list[i].kind === "steps") list[i] = { ...list[i], steps: list[i].steps.map((s) => (s.status === "run" ? { ...s, status: ev.type === "result" ? "ok" : "bad" } : s)) };
        if (ev.type === "result") {
          const ai = last()?.kind === "ai" ? last() : null;
          if (ai) { const { body, next } = splitNext(ai.text); list[list.length - 1] = { ...ai, text: body, next: ev.isError ? null : next, done: true }; setSuggestion(ev.isError ? "" : next ?? ""); }
          if (ev.isError) list.push({ kind: "err", text: t(`Chyba: ${ev.text}`, `Error: ${ev.text}`) });
          if (ev.usage) {
            const prevE = [...list].reverse().find((e) => e.kind === "usage" && !e.perRequest);
            const u = ev.usage.perRequest ? { ...ev.usage, cum: ev.usage } : (() => { const d = usageDelta(ev.usage, prevE?.cum ?? null); return d ? { ...d, cum: ev.usage, ctx: ref.current.ctx || undefined } : null; })();
            if (u) list.push({ kind: "usage", ...u });
          }
          // an answer of Plan mode becomes a plan: the structure and the questions as data, opened over the canvas
          const userE = [...list].reverse().find((e) => e.kind === "user");
          const at = list.length - 1 - [...list].reverse().findIndex((e) => e.kind === "ai");
          // any answer with proposed rules becomes the card to pick them (a newer proposal replaces the one still waiting)
          const rp = !ev.isError && list[at]?.kind === "ai" ? extractRulesProposal(list[at].text) : null;
          if (rp) {
            for (let i = 0; i < list.length; i++) if (list[i].kind === "rules" && list[i].state === "proposed") list[i] = { ...list[i], state: "superseded" };
            list[at] = { kind: "rules", text: rp.text, scope: rp.scope, rules: rp.rules.map((r) => ({ ...r, on: true })), state: "proposed" };
          }
          else if (userE?.plan && !ev.isError && list[at]?.kind === "ai" && isPlanAnswer(list[at].text)) {
            const r = extractPlan(list[at].text);
            if (!r.plan) { const prev = [...list].reverse().find((e) => e.kind === "plan" && e.plan); if (prev) r.plan = inheritStructure(r.text, prev.plan); }
            for (let i = 0; i < list.length; i++) if (list[i].kind === "plan" && list[i].state === "proposed") list[i] = { ...list[i], state: "superseded" };
            list[at] = { kind: "plan", title: r.title, text: r.text, plan: r.plan, questions: r.questions, answers: {}, original: { text: r.text, plan: r.plan }, state: "proposed" };
            setTimeout(() => setPlanIdx(at));
          }
          setTimeout(() => refreshLimits(true), 1500);
        } else if (ev.type === "stopped") list.push({ kind: "note", text: t("Zastaveno", "Stopped") });
        else list.push({ kind: "err", text: ev.message });
        setBusy(false); setWork("");
        persist(list);
      }
      return list;
    });
  }), [dir, persist, refreshLimits]);

  function added(r) {
    if (r?.added?.length) setAtts((a) => [...a, ...r.added.map((s) => ({ id: s.id, title: s.title, kind: s.kind }))]);
    for (const f of r?.failed ?? []) toast(`${f.file.split(/[\\/]/).pop()}: ${f.error}`, { err: true, ms: 7000 });
  }
  async function attachPick() { setAdding(true); try { added(await call("sources:addFiles", dir)); } catch (e) { toast(e.message, { err: true }); } finally { setAdding(false); } }
  /** Pictures from the clipboard or a drop: kept with the message, saved for the agent when it is sent. */
  function addShots(files) {
    for (const f of files) {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type)) continue;
      if (f.size > 10 * 1024 * 1024) { toast(t("Obrázek je větší než 10 MB.", "The picture is larger than 10 MB."), { err: true }); continue; }
      const r = new FileReader();
      r.onload = () => { const url = String(r.result); setShots((x) => (x.length >= 8 ? x : [...x, { id: `${Date.now()}-${Math.random()}`, url, mime: f.type, data: url.split(",")[1] }])); };
      r.readAsDataURL(f);
    }
  }
  function onPaste(e) {
    const files = [...(e.clipboardData?.items ?? [])].filter((i) => i.kind === "file" && i.type.startsWith("image/")).map((i) => i.getAsFile()).filter(Boolean);
    if (!files.length) return; // text pastes as usual
    e.preventDefault(); addShots(files);
  }
  async function attachDrop(all) {
    const pics = [...all].filter((f) => /^image\/(png|jpeg|webp|gif)$/.test(f.type));
    if (pics.length) addShots(pics);
    const files = [...all].filter((f) => !pics.includes(f));
    const paths = files.map((f) => window.studio.pathOf?.(f)).filter(Boolean);
    if (!paths.length) return;
    setAdding(true);
    try { added(await call("sources:addPaths", dir, paths)); } catch (e) { toast(e.message, { err: true }); } finally { setAdding(false); }
  }

  async function send(text = prompt, { plan = mode === "plan", display, linksDone = false, extra = [], rulesOnly = false } = {}) {
    const txt = String(text).trim();
    const withNotes = !display && noteList.length > 0; // the comments on the structure go with the next message written by the author
    const withFinds = !display && finds.length > 0;
    if ((!txt && !atts.length && !shots.length && !withNotes && !withFinds) || busy) return;
    // a link to a uuBookKit book / uuManagementKit document in the message: pick its pages, the app downloads them (with the author's
    // sign-in) and attaches the material, then the message goes — the agent reads the downloaded text instead of fetching the link
    if (!display && !linksDone) {
      const link = /https:\/\/\S+\/uu-(?:bookkit|managementkit)-maing\d+\/(?:\d+-)?[0-9a-f]{32}\S*/i.exec(txt)?.[0]?.replace(/[).,;]+$/, "");
      if (link) {
        const known = await call("sources:list", dir).then((l) => l.find((x) => x.url === link && x.text), () => null);
        if (known) return send(text, { plan, linksDone: true, extra: [{ id: known.id, title: known.title, kind: known.kind }] });
        setLinkAsk({ url: link, text, plan });
        return;
      }
    }
    // while proposed rules wait in this conversation, what the author writes changes the proposal (rules mode), it does not touch the course
    if (!rulesOnly && !display && !plan) { const last = [...ref.current.entries].reverse().find((e) => e.kind === "rules" || e.kind === "plan"); if (last?.kind === "rules" && last.state === "proposed") rulesOnly = true; }
    const all = [...atts, ...extra.filter((x) => !atts.some((a) => a.id === x.id))];
    const shown = display ?? (txt || (withNotes ? (plan ? t("Naplánuj změny podle mých komentářů ke struktuře.", "Plan changes based on my comments on the structure.") : t("Uprav kurz podle mých komentářů ke struktuře.", "Update the course based on my comments on the structure.")) : t("Přečti přiložené materiály.", "Read the attached materials.")));
    const attList = all.map((a) => t(`„${a.title}“ [${a.id}]`, `“${a.title}” [${a.id}]`)).join(", ");
    let forAgent = display ? txt : all.length ? t(`${shown}\n\nPřiložené studijní materiály (už jsou mezi materiály kurzu; přečti je nástrojem source_read): ${attList}.`, `${shown}\n\nAttached study materials (already among the course materials; read them with the source_read tool): ${attList}.`) : shown;
    if (withNotes) forAgent += `\n\n${notesMessage(noteList)}`;
    const findsAsk = finds.every((f) => f.item) ? t("Podívej se na tyto části kurzu.", "Look at these parts of the course.") : t("Vyřeš tyto nálezy kontroly.", "Resolve these check findings.");
    if (withFinds) forAgent = `${txt ? forAgent : findsAsk}\n\n${finds.map((f) => f.text).join("\n\n")}`;
    // pasted screenshots: saved into the course folder, the agent opens them with its Read tool
    let pics = [];
    if (!display && shots.length) {
      try { pics = await call("chat:saveImages", dir, shots.map(({ mime, data }) => ({ mime, data }))); }
      catch (e) { toast(e.message, { err: true }); return; }
      if (!txt && !all.length && !withNotes) forAgent = t("Podívej se na přiložený obrázek.", "Look at the attached picture.");
      forAgent += t(`\n\nPřiložené obrázky od autora (snímek obrazovky, vzor…): ${pics.join(", ")}. Pokud je u zprávy nevidíš, otevři je nástrojem Read nebo image_view.`, `\n\nPictures attached by the author (a screenshot, a sample…): ${pics.join(", ")}. If you do not see them with this message, open them with the Read tool or image_view.`);
    }
    const shownText = withFinds ? `${txt || findsAsk}\n${finds.map((f) => `• ${f.label}`).join("\n")}` : !display && !txt && pics.length && !all.length && !withNotes ? t("Podívej se na přiložený obrázek.", "Look at the attached picture.") : shown;
    const list = [...ref.current.entries.filter((e) => e.kind !== "planAction"), { kind: "user", text: shownText, plan, ...(rulesOnly ? { rulesOnly: true } : {}), attachments: all, ...(pics.length ? { pictures: pics.length, pictureFiles: pics } : {}), ...(withNotes ? { notes: noteList } : {}) }];
    setEntries(list); persist(list); setPrompt(""); setAtts([]); setShots([]); if (withFinds) setFinds([]); setSuggestion(""); setBusy(true); setWork(t("Přemýšlím…", "Thinking…"));
    if (withNotes) clearNotes(dir, noteList.map((n) => n.key)); // only those sent: one written meanwhile stays
    try { await call("agent:send", dir, { chatId, prompt: forAgent, model, plan, economy: eco, context, lang, rulesOnly, pictures: pics }); }
    catch (e) { setBusy(false); setWork(""); setEntries((p) => [...p, { kind: "err", text: e.message }]); }
  }
  async function linkPicked(picked) {
    const ask = linkAsk; setLinkAsk(null);
    setAdding(true);
    try {
      const s = await call("sources:addLink", dir, ask.url, picked.title, picked.pages ?? undefined);
      if (s.error) throw new Error(s.error);
      await call("sources:refresh", dir, s.id);
      setAdding(false);
      await send(ask.text, { plan: ask.plan, linksDone: true, extra: [{ id: s.id, title: picked.title || s.title, kind: s.kind }] });
    } catch (e) { setAdding(false); toast(t(`Odkaz se nepodařilo stáhnout: ${e.message}`, `Could not download the link: ${e.message}`), { err: true, ms: 8000 }); }
  }
  /** The rules the author accepted from a proposal: written by the app (new ones added to their section, changed ones updated). */
  async function applyRules(i) {
    const e = ref.current.entries[i], picked = e.rules.filter((r) => r.on);
    let added = 0, changed = 0;
    try {
      for (const r of picked) {
        if (r.replaces) { await call("rules:update", dir, r.replaces, r.text); changed++; }
        else { await call("rules:add", dir, e.scope, r.text, r.section || null); added++; }
      }
      updateEntry(i, (x) => ({ ...x, state: "applied", added, changed }));
      toast(t(`Zapsáno ${added} nových a ${changed} upravených pravidel.`, `Recorded ${added} new and ${changed} changed rules.`));
      onRulesWritten?.();
    } catch (err) { toast(err.message, { err: true, ms: 8000 }); updateEntry(i, (x) => ({ ...x, state: added + changed ? "applied" : x.state, added, changed })); }
  }
  // the plan over the canvas: its entry and what can be done with it
  const updateEntry = (i, fn) => setEntries((prev) => { const list = prev.map((e, n) => (n === i ? fn(e) : e)); persist(list); return list; });
  const approvePlan = (i) => { const e = ref.current.entries[i]; updateEntry(i, (x) => ({ ...x, state: "approved" })); setPlanIdx(null); setMode("agent"); send(approvalMessage(e), { plan: false, display: t("Provést plán.", "Carry out the plan.") }); };
  const answerPlan = (i) => { const e = ref.current.entries[i]; setMode("plan"); send(answerMessage(e), { plan: true, display: t("Tady jsou moje odpovědi, uprav plán.", "Here are my answers, update the plan.") }); };
  useEffect(() => {
    const e = planIdx != null ? entries[planIdx] : null;
    if (!onPlan) return;
    if (!e || e.kind !== "plan") { onPlan(null); return; }
    onPlan({
      entry: e, busy,
      update: (next) => updateEntry(planIdx, () => next),
      approve: () => approvePlan(planIdx),
      answer: () => answerPlan(planIdx),
      revise: (note) => { const x = ref.current.entries[planIdx]; setMode("plan"); send(revisionMessage(x, note), { plan: true, display: t(`Přepracuj plán podle mých komentářů.${note?.trim() ? ` ${note.trim()}` : ""}`, `Revise the plan based on my comments.${note?.trim() ? ` ${note.trim()}` : ""}`) }); },
      discard: () => { updateEntry(planIdx, (x) => ({ ...x, state: "discarded" })); setPlanIdx(null); },
      close: () => setPlanIdx(null),
    });
  }, [entries, planIdx, busy]);
  useEffect(() => () => onPlan?.(null), []);
  // a plan picked in the Plans menu: switch to its chat when needed, then open it
  useEffect(() => {
    const r = openPlanRequest;
    if (!r) return;
    (async () => {
      if (r.chatId !== ref.current.chatId) show(await call("agent:switchChat", dir, r.chatId));
      setTimeout(() => setPlanIdx(r.index));
    })().catch((e) => toast(e.message, { err: true }));
  }, [openPlanRequest]);

  // the comments on the structure sent from its view: "Upravit podle komentářů" (Agent) or "Naplánovat změny" (Plan)
  useEffect(() => {
    if (!sendRequest || busy || !chatId || HANDLED.has(sendRequest.n)) return;
    // rules from a guide go to a conversation of their own, away from the plans and work of this one
    if (sendRequest.newChat && !NEWCHAT.has(sendRequest.n)) { NEWCHAT.add(sendRequest.n); call("agent:newChat", dir).then(show, (e) => toast(e.message, { err: true })); return; }
    HANDLED.add(sendRequest.n);
    if (sendRequest.attach) { // only attach: the author writes the message and sends it
      setFinds((x) => (x.some((y) => y.text === sendRequest.attach.text) ? x : [...x, sendRequest.attach]));
      setMode("agent");
      setTimeout(() => document.getElementById("prompt")?.focus(), 60);
      return;
    }
    if (!sendRequest.rulesOnly) setMode(sendRequest.plan ? "plan" : "agent");
    if (sendRequest.text) send(sendRequest.text, { plan: sendRequest.plan, display: sendRequest.display, rulesOnly: sendRequest.rulesOnly });
    else send(prompt, { plan: sendRequest.plan });
  }, [sendRequest, chatId]);
  async function togglePlans(e) {
    e?.stopPropagation();
    if (plansMenu) return setPlansMenu(null);
    try { setPlansMenu(await call("agent:plans", dir)); } catch (err) { toast(err.message, { err: true }); }
  }
  useEffect(() => { if (plansRequest) { setPlansMenu(null); togglePlans(); } }, [plansRequest]);
  async function pickPlan(p) {
    setPlansMenu(null);
    try { if (p.chatId !== ref.current.chatId) show(await call("agent:switchChat", dir, p.chatId)); setTimeout(() => setPlanIdx(p.index)); } catch (err) { toast(err.message, { err: true }); }
  }

  const keyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    else if (!prompt && suggestion && !e.isComposing && ((e.key === "Tab" && !e.shiftKey) || e.key === "ArrowRight") && !e.metaKey && !e.ctrlKey && !e.altKey) { // the suggested next step into the field, to edit or send
      e.preventDefault(); setPrompt(suggestion); const el = e.currentTarget; setTimeout(() => el.setSelectionRange(el.value.length, el.value.length));
    }
  };
  async function openHist(e) {
    e.stopPropagation();
    if (hist) return setHist(null);
    const r = e.currentTarget.getBoundingClientRect(), { list } = await call("agent:chats", dir);
    setHist({ list, top: r.bottom + 6, left: Math.max(8, Math.min(r.right - 330, innerWidth - 338)) });
  }
  useEffect(() => { if (!hist && !modeMenu && !limOpen && !plansMenu) return; const c = () => { setHist(null); setModeMenu(false); setLimOpen(false); setPlansMenu(null); }; const k = (e) => { if (e.key === "Escape") c(); }; addEventListener("click", c); addEventListener("keydown", k); return () => { removeEventListener("click", c); removeEventListener("keydown", k); }; }, [hist, modeMenu, limOpen, plansMenu]);

  const claude = agents?.find((a) => a.provider === "claude"), codex = agents?.find((a) => a.provider === "codex");
  const ws = windowsFor(limits, model);
  const top = ws.length ? ws.reduce((a, w) => (w.used > a.used ? w : a)) : null;

  // only Codex on this computer: a Claude model kept from before is not offered, the first Codex model is used
  useEffect(() => { if (agents && !claude && codex?.models?.length && !codex.models.some((m) => m.id === model)) setModel(codex.models[0].id); }, [agents]);
  // only the agents found on this computer (before their list arrives, the usual Claude models)
  const claudeModels = claude?.models ?? (agents ? [] : [{ id: "", label: "Default" }, { id: "opus", label: "Opus" }, { id: "sonnet", label: "Sonnet" }, { id: "haiku", label: "Haiku" }]);
  const modelTitle = [...claudeModels.map((m) => ({ ...m, p: "Claude" })), ...(codex?.models ?? []).map((m) => ({ ...m, p: "Codex" }))].filter((m) => m.id === model).map((m) => `${m.p} · ${m.label}`)[0] ?? model;
  // the change history of one request to the agent: open it, or undo everything it changed (after asking; later changes are not overwritten)
  const [undoAsk, setUndoAsk] = useState(null);
  const historyOf = (group, undo) => (undo ? setUndoAsk(group) : onOpenHistory(group));
  const undoRequest = async (group) => {
    setUndoAsk(null);
    try {
      const id = await call("journal:groupEntry", dir, group);
      if (!id) return toast(t("Tento požadavek už v historii není.", "This request is no longer in the history."), { err: true });
      const r = await call("journal:revert", dir, id, null, { which: "before" });
      if (r.conflicts?.length) { toast(t("Některé položky se od té doby změnily. Vraťte je v Historii změn.", "Some items have changed since. Undo them in the change history."), { err: true, ms: 7000 }); onOpenHistory(group); return; }
      toast(r.restored ? t(`Vráceno: ${plural(r.restored, ["položka", "položky", "položek"], [])}. Předchozí stav je v historii i ve verzích.`, `Undone: ${plural(r.restored, [], ["item", "items"])}. The previous state is in the history and among the versions.`) : t("Nebylo co vracet.", "There was nothing to undo."));
    } catch (e) { toast(e.message, { err: true }); }
  };

  return (
    <aside id="chat" ref={panel} className={`${floating ? "floating" : ""}${floating && dock.collapsed ? " collapsed" : ""}${tab === "sources" ? " tab-sources" : ""}`} style={floatStyle}
      onDragEnter={(e) => { if (isItemDrag(e)) { e.preventDefault(); setDrag("item"); } else if ([...e.dataTransfer.types].includes("Files")) { e.preventDefault(); setDrag("files"); } }}
      onDragOver={(e) => { if (isItemDrag(e)) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } else if ([...e.dataTransfer.types].includes("Files")) e.preventDefault(); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false); }}
      onDrop={(e) => {
        e.preventDefault(); setDrag(false);
        // a part of the course from the tree: attached to the next message (the author writes what to do with it)
        if (isItemDrag(e)) { const a = itemAttachment(e); if (a) setFinds((x) => (x.some((y) => y.text === a.text) ? x : [...x, a])); return; }
        attachDrop(e.dataTransfer.files);
      }}>
      {drag && <div id="drophint">{drag === "item" ? t("Pusťte: položka kurzu se připojí ke zprávě pro agenta", "Drop: the course item is attached to the message for the agent") : t("Pusťte soubory: přidají se ke studijním materiálům a ke zprávě", "Drop files: they are added to the study materials and to the message")}</div>}
      {floating && dock.collapsed && (
        // minimized: a round bubble; a click opens the window again
        <button id="chatbubble" type="button" aria-label={t("Otevřít chat", "Open chat")} title={t("Otevřít chat", "Open chat")} onClick={toggleMin}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>{busy && <i className="bub-busy" />}</button>
      )}
      {floating && !dock.collapsed && ["n", "s", "e", "w", "ne", "nw", "se", "sw"].map((d) => <div key={d} className={`crs crs-${d}`} onPointerDown={(e) => startResize(e, d)} />)}
      <header onPointerDown={startMove} onDoubleClick={(e) => { if (floating && !e.target.closest("button")) toggleMin(); }}>
        {busy && <span id="chatbusy" className="dots" role="status" aria-label={t("Agent pracuje", "Agent is working")}><i /><i /><i /></span>}
        <div className="tools">
          <button id="newchat" type="button" title={t("Nová konverzace (předchozí zůstane v historii)", "New conversation (the previous one stays in history)")} aria-label={t("Nová konverzace", "New conversation")} disabled={busy} onClick={async () => show(await call("agent:newChat", dir))}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z" /></svg></button>
          <button id="chathist" type="button" title={t("Historie konverzací", "Conversation history")} aria-label={t("Historie konverzací", "Conversation history")} disabled={busy} onClick={openHist}><Ico name="history" /></button>
          <button id="chatplans" type="button" className={plansMenu ? "on" : ""} title={t("Plány agenta: návrhy a starší plány všech konverzací (⌥⌘P)", "Agent plans: proposals and older plans of all conversations (⌥⌘P)")} aria-label={t("Plány agenta", "Agent plans")} aria-haspopup="menu" aria-expanded={Boolean(plansMenu)} onClick={togglePlans}>
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5" /><path d="M9 13h7M9 17h5" /></svg>
          </button>
          <span className="wsep" aria-hidden="true" />
          <button id="chatmode" type="button" title={floating ? t("Ukotvit chat jako panel", "Dock chat as a panel") : t("Přepnout chat na plovoucí okno", "Switch chat to a floating window")} aria-label={t("Plovoucí okno / ukotvený panel", "Floating window / docked panel")} aria-pressed={floating} onClick={toggleMode}>
            {floating
              ? <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" /><line x1="9" y1="3" x2="9" y2="21" /></svg>
              : <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 9V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4" /><rect x="12" y="13" width="10" height="7" rx="2" /></svg>}
          </button>
          {floating && <button id="chatmin" type="button" title={t("Minimalizovat chat", "Minimize chat")} aria-label={t("Minimalizovat chat", "Minimize chat")} onClick={toggleMin}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><line x1="5" y1="18" x2="19" y2="18" /></svg></button>}
        </div>
      </header>
      <nav id="ptabs" role="tablist" aria-label="Panel">
        <button type="button" role="tab" aria-selected={tab === "agent"} className={tab === "agent" ? "on" : ""} onClick={() => setTab("agent")}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>Agent</button>
        <button type="button" role="tab" aria-selected={tab === "sources"} className={tab === "sources" ? "on" : ""} onClick={() => setTab("sources")}><Ico name="book" />{t("Materiály", "Materials")}{atts.length ? <span className="pt-n">{atts.length}</span> : null}</button>
      </nav>
      {tab === "sources" && (
        // the study materials at hand: attach one to the next message (as Components in uu5Mock Studio)
        <div id="srcpane">
          {!srcList ? <p className="mute">{t("Načítám…", "Loading…")}</p> : srcList.length === 0 ? <p className="mute">{t("Zatím žádné materiály. Přetáhněte soubory do chatu nebo je přidejte v záložce Materiály kurzu.", "No materials yet. Drag files into the chat or add them in the course Materials tab.")}</p> : srcList.map((sr) => {
            const on = atts.some((a) => a.id === sr.id);
            return (
              <div key={sr.id} className={`sp-row${on ? " on" : ""}`}>
                <span className="sp-k">{sr.file ? (/\.(\w+)$/.exec(sr.file)?.[1] ?? "").toUpperCase() : KIND_LABEL_SRC[sr.kind] ?? sr.kind}</span>
                <span className="sp-t" title={sr.title}>{sr.title}</span>
                <button type="button" onClick={() => setAtts((a) => (on ? a.filter((x) => x.id !== sr.id) : [...a, { id: sr.id, title: sr.title, kind: sr.kind }]))}>{on ? t("Odebrat", "Remove") : t("Přiložit", "Attach")}</button>
              </div>
            );
          })}
          {onOpenSources && <button type="button" className="secondary sm sp-manage" onClick={onOpenSources}>{t("Spravovat materiály", "Manage materials")}</button>}
        </div>
      )}
      <div id="log" ref={log}>
        {entries.length === 0 && (
          <div className="msg note chat-hello">
            {t("Popište, co má agent udělat. Například:", "Describe what the agent should do. For example:")}<br />{t("„Navrhni strukturu kurzu podle studijních materiálů.“", "“Propose a course structure based on the study materials.”")}<br />{t("„Vytvoř obsah lekce: 3 kartičky a 6 otázek různých typů.“", "“Create lesson content: 3 cards and 6 questions of different types.”")}<br />{t("„Přelož vybranou lekci do angličtiny.“", "“Translate the selected lesson into Czech.”")}
          </div>
        )}
        {entries.map((e, i) => <Entry key={i} e={e} onHistory={onOpenHistory ? historyOf : null} open={planIdx === i} onRunPlan={() => { const at = entries.map((x, n) => (x.kind === "plan" && x.state === "proposed" ? n : -1)).filter((n) => n >= 0).at(-1); if (at != null) return approvePlan(at); setMode("agent"); send(t("Proveď tento plán.", "Carry out this plan."), { plan: false }); }}
          onOpenPlan={() => setPlanIdx(i)} onApprove={() => approvePlan(i)} onAnswers={(answers) => updateEntry(i, (x) => ({ ...x, answers }))} onAnswer={() => answerPlan(i)} busy={busy}
          onRules={(rules) => updateEntry(i, (x) => ({ ...x, rules }))} onApplyRules={() => applyRules(i)} onDropRules={() => updateEntry(i, (x) => ({ ...x, state: "discarded" }))} />)}
      </div>
      {busy && <div id="working" role="status" aria-live="polite"><span className="dots" aria-hidden="true"><i /><i /><i /></span><span id="work-label">{work || t("Pracuji…", "Working…")}</span></div>}
      <form id="form" onSubmit={(e) => { e.preventDefault(); send(); }}>
        {finds.map((f, i) => (
          <div key={i} className="findchip" title={f.text}>
            <span className="fc-i" aria-hidden="true">{f.item ? "📌" : "🔎"}</span>
            <span className="nc-t"><b>{f.item ? t("Část kurzu", "Part of the course") : t("Nález kontroly", "Check finding")}</b><small>{f.label}</small></span>
            <button type="button" aria-label={f.item ? t("Odebrat ze zprávy", "Remove from the message") : t("Odebrat nález", "Remove the finding")} onClick={() => setFinds((x) => x.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        {noteList.length > 0 && (
          <div id="notechip" title={noteList.map((n) => `${n.label}: ${n.note}`).join("\n")}>
            <span className="nc-i">💬</span><span className="nc-t"><b>{plural(noteList.length, ["komentář", "komentáře", "komentářů"], ["comment", "comments"])} {t("ke struktuře", "on the structure")}</b><small>{noteList.map((n) => n.note).join(" · ")}</small></span>
            <span className="nc-h mute">{t("pošle se se zprávou", "sent with the message")}</span>
          </div>
        )}
        {(atts.length > 0 || adding || shots.length > 0) && (
          <div id="attachments">
            {shots.map((p) => (
              <div key={p.id} className="att shot" title={t("Obrázek pro agenta", "Picture for the agent")}>
                <img src={p.url} alt="" />
                <button type="button" aria-label={t("Odebrat obrázek", "Remove picture")} onClick={() => setShots((x) => x.filter((y) => y.id !== p.id))}>✕</button>
              </div>
            ))}
            {atts.map((a) => (
              <div key={a.id} className="att doc ready" title={a.title}>
                <span className="doc-k">{t("Materiál", "Material")}</span><span className="doc-t">{a.title}</span>
                <button type="button" aria-label={t(`Odebrat ze zprávy ${a.title}`, `Remove from message ${a.title}`)} title={t("Odebrat ze zprávy (zůstane mezi materiály)", "Remove from the message (stays among the materials)")} onClick={() => setAtts((x) => x.filter((y) => y.id !== a.id))}>✕</button>
              </div>
            ))}
            {adding && <div className="att doc busy">{t("Přidávám…", "Adding…")}</div>}
          </div>
        )}
        <div className="inputbox">
          <button id="attach" type="button" className="icon" title={t("Přiložit soubory (md, docx, html, txt) – nebo je přetáhněte do chatu; snímek obrazovky vložte ⌘V", "Attach files (md, docx, html, txt) – or drag them into the chat; paste a screenshot with ⌘V")} aria-label={t("Přiložit soubory", "Attach files")} disabled={busy || adding} onClick={attachPick}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M21.4 11.1l-9.2 9.2a5 5 0 0 1-7.1-7.1l9.2-9.2a3.3 3.3 0 0 1 4.7 4.7l-9.2 9.2a1.7 1.7 0 0 1-2.4-2.4l8.5-8.5" /></svg></button>
          <textarea id="prompt" rows={3} placeholder={finds.length ? (finds.every((f) => f.item) ? t("Napište, co s tím udělat (např. „zkrať a přidej příklad“)…", "Write what to do with it (e.g. “shorten it and add an example”)…") : t("Napište, co s nálezem udělat (např. „přidej kartičku, otázku nech“)…", "Write what to do with the finding (e.g. “add a card, keep the question”)…")) : suggestion ? `${suggestion}   ⇥ Tab` : mode === "plan" ? t("Co má agent naplánovat? Nic se nezmění, dokud plán neschválíte.", "What should the agent plan? Nothing changes until you approve the plan.") : t("Co má agent udělat s kurzem…", "What should the agent do with the course…")} className={suggestion && !prompt ? "has-suggestion" : ""} value={prompt} onChange={(e) => setPrompt(e.target.value)} onKeyDown={keyDown} onPaste={onPaste} />
          {busy
            ? <button id="stop" type="button" title={t("Zastavit", "Stop")} onClick={() => call("agent:stop", dir)}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" /></svg><span className="lbl">{t("Zastavit", "Stop")}</span></button>
            : <button id="send" type="submit" title={t("Odeslat (Enter)", "Send (Enter)")} disabled={!prompt.trim() && !atts.length && !shots.length && !noteList.length && !finds.length}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><line x1="12" y1="19" x2="12" y2="5" /><polyline points="5 12 12 5 19 12" /></svg><span className="lbl">{t("Odeslat", "Send")}</span></button>}
        </div>
        <div className="row">
          <div id="modesw">
            <button id="modebtn" type="button" aria-haspopup="menu" aria-expanded={modeMenu} title={t("Co agent se zprávou udělá", "What the agent does with the message")} onClick={(e) => { e.stopPropagation(); setModeMenu(!modeMenu); }}>
              <span id="mode-label">{mode === "plan" ? t("Plán", "Plan") : "Agent"}</span><svg className="ico chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5" /></svg>
            </button>
            {modeMenu && (
              <div id="modemenu" role="menu" onClick={(e) => e.stopPropagation()}>
                <button type="button" role="menuitemradio" aria-checked={mode === "agent"} className={`mm-item${mode === "agent" ? " on" : ""}`} onClick={() => { setMode("agent"); setModeMenu(false); }}><b>Agent</b><small>{t("Rovnou vytváří a upravuje obsah kurzu", "Creates and edits the course content directly")}</small></button>
                <button type="button" role="menuitemradio" aria-checked={mode === "plan"} className={`mm-item${mode === "plan" ? " on" : ""}`} onClick={() => { setMode("plan"); setModeMenu(false); }}><b>{t("Plán", "Plan")}</b><small>{t("Nejdřív navrhne strukturu a obsah; nic nezmění, dokud plán neschválíte", "Proposes the structure and content first; changes nothing until you approve the plan")}</small></button>
              </div>
            )}
          </div>
          <span id="ecosw"><button id="ecobtn" type="button" className={eco ? "on" : ""} aria-pressed={eco} title={t("Eco: agent méně přemýšlí, mění jen to, oč žádáte, a odpovídá stručně (šetří tokeny)", "Eco: the agent thinks less, changes only what you ask for and answers briefly (saves tokens)")} onClick={() => setEco(!eco)}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10z" /><path d="M2 21c0-3 1.9-5.3 6-7" /></svg>Eco</button></span>
          <span className="grow" style={{ flex: 1 }} />
          {/* short labels ("Default", not "Claude · Default (recommended)"); the provider is the group, as in uu5Mock Studio */}
          <select id="model" title={t(`Model pro tento požadavek: ${modelTitle}`, `Model for this request: ${modelTitle}`)} value={model} onChange={(e) => setModel(e.target.value)}>
            {codex ? (
              <>
                {claudeModels.length > 0 && <optgroup label="Claude">{claudeModels.map((m) => <option key={`c${m.id}`} value={m.id} title={m.label}>{shortModel(m.label)}</option>)}</optgroup>}
                <optgroup label="Codex">{codex.models?.map((m) => <option key={m.id} value={m.id} title={m.label}>{shortModel(m.label)}</option>)}</optgroup>
              </>
            ) : claudeModels.map((m) => <option key={`c${m.id}`} value={m.id} title={m.label}>{shortModel(m.label)}</option>)}
          </select>
          {top && (
            <span id="limsw" onClick={(e) => e.stopPropagation()}>
              <button id="limbtn" type="button" className={`lvl-${levelOf(top.used)}`} aria-haspopup="dialog" aria-expanded={limOpen} title={t(`Limit předplatného: ${top.label} ${Math.round(top.used)} %`, `Subscription limit: ${top.label} ${Math.round(top.used)}%`)} onClick={() => setLimOpen(!limOpen)}>
                <svg viewBox="0 0 20 20" aria-hidden="true"><circle className="lim-track" cx="10" cy="10" r="7.5" /><circle className="lim-fill" cx="10" cy="10" r="7.5" pathLength="100" strokeDasharray={`${Math.max(top.used > 0 ? 2 : 0, top.used)} 100`} /></svg>
              </button>
              {limOpen && (
                <div id="limtip" role="dialog" aria-label={t("Limity předplatného", "Subscription limits")}>
                  <b>{limits?.provider === "codex" ? "Codex" : "Claude"}{limits?.plan ? ` · ${limits.plan}` : ""}</b>
                  {ws.map((w) => (
                    <div key={w.label} className={`lim-row lvl-${levelOf(w.used)}`}>
                      <span>{w.label}</span><span className="lim-p">{Math.round(w.used)} %</span><i style={{ "--u": `${w.used}%` }} /><small>{resetText(w.resetsAt) ? t(`Obnoví se ${resetText(w.resetsAt)}`, `Resets ${resetText(w.resetsAt)}`) : ""}</small>
                    </div>
                  ))}
                  <p>{t("Využití vašeho předplatného, jako /usage v Claude Code. Aktualizuje se po každém požadavku.", "Usage of your subscription, like /usage in Claude Code. Updated after every request.")}</p>
                </div>
              )}
            </span>
          )}
        </div>
      </form>
      {plansMenu && (
        <div id="plansmenu" className="chat-plans" role="menu" onClick={(e) => e.stopPropagation()}>
          {plansMenu.length === 0 && <div className="pm-empty">{t("Zatím žádné plány. Přepněte agenta do režimu Plán a popište, co navrhnout.", "No plans yet. Switch the agent to Plan mode and describe what to propose.")}</div>}
          {[[t("Čeká na vás", "Waiting for you"), plansMenu.filter((p) => p.state === "proposed")], [t("Historie plánů", "Plan history"), plansMenu.filter((p) => p.state !== "proposed")]].map(([sec, items]) => items.length > 0 && (
            <React.Fragment key={sec}>
              <div className="pm-sec">{sec}</div>
              {items.map((p) => (
                <button key={`${p.chatId}:${p.index}`} type="button" role="menuitem" className={`pm-item${p.state === "proposed" ? " wait" : ""}${p.chatId === chatId && p.index === planIdx ? " cur" : ""}`} onClick={() => pickPlan(p)} title={t(`${p.title} · konverzace ${p.chatTitle}`, `${p.title} · conversation ${p.chatTitle}`)}>
                  <span className="pm-title">{p.title}</span>
                  <span className="pm-meta"><span className={`plan-state ${p.state}`}>{{ proposed: t("návrh", "proposal"), approved: t("schválený", "approved"), superseded: t("nahrazený", "superseded"), discarded: t("zahozený", "discarded") }[p.state]}</span>{p.lessons ? `${plural(p.lessons, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])} · ` : ""}{new Date(p.updatedAt).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" })}{p.chatId !== chatId ? ` · ${p.chatTitle === "New chat" ? t("jiná konverzace", "another conversation") : p.chatTitle}` : ""}</span>
                </button>
              ))}
            </React.Fragment>
          ))}
        </div>
      )}
      {hist && (
        <div id="histmenu" style={{ top: hist.top, left: hist.left }} onClick={(e) => e.stopPropagation()}>
          <h4>{t("Historie konverzací", "Conversation history")}</h4>
          {hist.list.map((c) => (
            <div key={c.id} className={`row${c.id === chatId ? " cur" : ""}`}>
              <button type="button" className="open" onClick={async () => { setHist(null); show(await call("agent:switchChat", dir, c.id)); }}><b>{c.title === "New chat" ? t("Nová konverzace", "New conversation") : c.title}</b><small>{new Date(c.updatedAt).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" })} · {plural(c.messages, ["zpráva", "zprávy", "zpráv"], ["message", "messages"])}</small></button>
              <button type="button" className="del" title={t("Smazat konverzaci", "Delete conversation")} aria-label={t("Smazat konverzaci", "Delete conversation")} onClick={() => { setHist(null); setConfirmDel(c); }}><Ico name="cross" /></button>
            </div>
          ))}
        </div>
      )}
      {linkAsk && <LinkPreview url={linkAsk.url} onCancel={() => setLinkAsk(null)} onAdd={linkPicked} />}
      {undoAsk && <Confirm title={t("Vrátit změny tohoto požadavku?", "Undo the changes of this request?")} detail={t("Kurz se vrátí do stavu před tímto požadavkem na agenta. Aktuální stav se předtím uloží jako verze a zůstane v historii.", "The course goes back to how it was before this request to the agent. The current state is saved as a version first and stays in the history.")} okText={t("Vrátit", "Undo")} onOk={() => undoRequest(undoAsk)} onCancel={() => setUndoAsk(null)} />}
      {confirmDel && <Confirm danger title={t(`Smazat konverzaci „${confirmDel.title}“?`, `Delete conversation “${confirmDel.title}”?`)} detail={t("Konverzace se odstraní. Obsah kurzu zůstane beze změny.", "The conversation will be removed. The course content stays unchanged.")} okText={t("Smazat", "Delete")} onCancel={() => setConfirmDel(null)} onOk={async () => { const c = confirmDel; setConfirmDel(null); show(await call("agent:deleteChat", dir, c.id)); }} />}
    </aside>
  );
}

function PlanCard({ e, open, onOpenPlan, onApprove, onAnswers, onAnswer, busy }) {
  const proposed = e.state === "proposed";
  return (
    <div className={`msg plan ${e.state}`}>
      <div className="plan-head"><b>{e.title || t("Plán", "Plan")}</b><span className={`plan-state ${e.state}`}>{PLAN_STATE[e.state]}</span></div>
      {e.plan && <div className="plan-count mute">{planCounts(e.plan)}</div>}
      {e.text && <div className="plan-peek md" role="button" tabIndex={0} title={t("Otevřít celý plán", "Open the full plan")} onClick={onOpenPlan} dangerouslySetInnerHTML={{ __html: markdownDoc(e.text) }} />}
      {proposed && !open && e.questions?.length > 0 && <PlanQuestions questions={e.questions} answers={e.answers} onChange={onAnswers} onSend={onAnswer} busy={busy} compact />}
      <div className="plan-actions">
        <button type="button" className={`plan-open${open ? " ghost" : ""}`} onClick={onOpenPlan}><Ico name="open" />{open ? t("Plán je otevřený", "Plan is open") : t("Otevřít celý plán", "Open the full plan")}</button>
        {proposed && <button type="button" className="primary" disabled={busy} onClick={onApprove}>{t("Provést plán", "Carry out plan")}</button>}
      </div>
    </div>
  );
}

/** Rules the agent proposed from a guide: tick the ones to record; the app writes them into the rules. */
function RulesCard({ e, onRules, onApply, onDrop }) {
  const on = e.rules.filter((r) => r.on).length, proposed = e.state === "proposed";
  const set = (i, v) => onRules(e.rules.map((r, n) => (n === i ? { ...r, on: v } : r)));
  return (
    <div className={`msg plan rulescard ${e.state}`}>
      <div className="plan-head"><b>{t("Návrh pravidel", "Proposed rules")} · {e.scope === "global" ? t("všechny kurzy", "all courses") : t("tento kurz", "this course")}</b>
        <span className={`plan-state ${proposed ? "proposed" : e.state === "applied" ? "approved" : e.state === "superseded" ? "superseded" : "discarded"}`}>{proposed ? t("čeká na potvrzení", "waiting for you") : e.state === "applied" ? t(`zapsáno ${e.added ?? 0} + ${e.changed ?? 0}`, `recorded ${e.added ?? 0} + ${e.changed ?? 0}`) : e.state === "superseded" ? t("nahrazený novějším", "replaced by a newer one") : t("zahozený", "discarded")}</span></div>
      {proposed && <p className="rc-wait">{t(`Zatím nic není zapsané. Odškrtněte, co nechcete, a klikněte na „Zapsat pravidla“. Změny návrhu můžete napsat do chatu.`, `Nothing is recorded yet. Untick what you do not want and click “Record rules”. Ask for changes to the proposal in the chat.`)}</p>}
      {e.text && <div className="md rc-sum" dangerouslySetInnerHTML={{ __html: markdown(e.text) }} />}
      <div className="rc-list">
        {bySection(e.rules).map(([sec, list]) => (
          <div key={sec} className="rc-sec">
            <div className="rc-sh">{sec || t("Obecné", "General")}</div>
            {list.map((r) => (
              <label key={r.i} className={`rc-rule${r.on ? " on" : ""}`}>
                <input type="checkbox" checked={r.on} disabled={!proposed} onChange={(ev) => set(r.i, ev.target.checked)} />
                <span>{r.replaces && <b className="rc-rep">{t(`mění ${r.replaces}`, `changes ${r.replaces}`)}</b>}{r.text}</span>
              </label>
            ))}
          </div>
        ))}
      </div>
      {proposed && (
        <div className="plan-actions">
          <button type="button" className="primary" disabled={!on} onClick={onApply}>{t(`Zapsat pravidla (${on})`, `Record rules (${on})`)}</button>
          <button type="button" onClick={() => onRules(e.rules.map((r) => ({ ...r, on: on !== e.rules.length })))}>{on === e.rules.length ? t("Odznačit vše", "Select none") : t("Vybrat vše", "Select all")}</button>
          <button type="button" className="quiet" onClick={onDrop}>{t("Zahodit", "Discard")}</button>
        </div>
      )}
    </div>
  );
}

/** The text without ```course-plan / course-questions / course-rules blocks (also the one still being written) and a label for each. */
/** Answers of older versions with proposed rules in their text become the cards to pick them (the last one waits, older ones are replaced). */
function rulesFromHistory(entries) {
  let changed = false;
  const out = entries.map((e) => {
    if (e.kind !== "ai") return e;
    const rp = extractRulesProposal(e.text);
    if (!rp) return e;
    changed = true;
    return { kind: "rules", text: rp.text, scope: rp.scope, rules: rp.rules.map((r) => ({ ...r, on: true })), state: "proposed" };
  });
  if (!changed) return entries;
  let seen = false;
  for (let i = out.length - 1; i >= 0; i--) if (out[i].kind === "rules" && out[i].state === "proposed") { if (seen) out[i] = { ...out[i], state: "superseded" }; seen = true; }
  return out;
}

function hideDataBlocks(text) {
  const blocks = [];
  const label = (kind, inner) => {
    const n = (inner.match(/"text"\s*:/g) ?? []).length, l = (inner.match(/"name"\s*:/g) ?? []).length;
    if (kind === "rules") return t(`Připravuji návrh pravidel… ${n ? `(${n})` : ""}`, `Preparing the proposed rules… ${n ? `(${n})` : ""}`).trim();
    if (kind === "questions") return t("Připravuji otázky k plánu…", "Preparing questions about the plan…");
    return t(`Připravuji plán… ${l ? `(${l} položek)` : ""}`, `Preparing the plan… ${l ? `(${l} items)` : ""}`).trim();
  };
  const body = String(text ?? "").replace(/```course-(plan|questions|rules)\s*\n?([\s\S]*?)(```|$)/g, (_, kind, inner) => { blocks.push(label(kind, inner)); return ""; }).replace(/\n{3,}/g, "\n\n").trim();
  return { body, blocks };
}

let picDir = null; // the course of the chat, for the thumbnails of the pictures sent in it
/** A picture sent with a message: its thumbnail; a click shows it large. */
function SentPicture({ file }) {
  const [url, setUrl] = useState(null);
  const [big, setBig] = useState(false);
  useEffect(() => { let live = true; call("chat:readImage", picDir, file).then((u) => live && setUrl(u), () => {}); return () => { live = false; }; }, [file]);
  if (!url) return <span className="sent-pic none">🖼</span>;
  return (
    <>
      <button type="button" className="sent-pic" title={t("Zobrazit obrázek", "Show the picture")} onClick={() => setBig(true)}><img src={url} alt="" /></button>
      {big && <div className="pic-zoom" role="dialog" aria-label={t("Obrázek", "Picture")} onClick={() => setBig(false)} onKeyDown={(ev) => ev.key === "Escape" && setBig(false)} tabIndex={-1} ref={(el) => el?.focus()}><img src={url} alt="" /></div>}
    </>
  );
}

function Entry({ e, onRunPlan, open, onOpenPlan, onApprove, onAnswers, onAnswer, busy, onRules, onApplyRules, onDropRules, onHistory }) {
  if (e.kind === "rules") return <RulesCard e={e} onRules={onRules} onApply={onApplyRules} onDrop={onDropRules} />;
  if (e.kind === "plan") return <PlanCard e={e} open={open} onOpenPlan={onOpenPlan} onApprove={onApprove} onAnswers={onAnswers} onAnswer={onAnswer} busy={busy} />;
  if (e.kind === "steps") {
    const running = e.steps.find((s) => s.status === "run");
    const details = (
      <details className="steps">
        <summary><span className={`st ${running ? "run" : "ok"}`} />{running ? running.label : plural(e.steps.length, ["krok", "kroky", "kroků"], ["step", "steps"])}</summary>
        <ul>{e.steps.map((s, i) => <li key={i}><span className={`st ${s.status}`} /> {s.label}</li>)}</ul>
      </details>
    );
    if (!e.journal || running || !onHistory) return details;
    return (
      <div className="steps-wrap">
        {details}
        <span className="steps-hist">
          <button type="button" className="link" onClick={() => onHistory(e.journal, false)} title={t("Co tento požadavek v kurzu změnil (Historie změn)", "What this request changed in the course (Change history)")}>{t("Změny", "Changes")}</button>
          <button type="button" className="link" disabled={busy} onClick={() => onHistory(e.journal, true)} title={t("Vrátit vše, co tento požadavek v kurzu změnil", "Undo everything this request changed in the course")}>{t("Vrátit", "Undo")}</button>
        </span>
      </div>
    );
  }
  if (e.kind === "usage") return <div className={isBigRequest(e) ? "usage big" : "usage"} title={usageTitle(e)}>{t(usageLabel(e).replace("tokens", "tokenů").replace("so far", "dosud").replace("context", "kontext"), usageLabel(e))}</div>;
  if (e.kind === "planAction") return <div className="plan-actions"><button type="button" className="primary" onClick={onRunPlan}>{t("Provést plán", "Carry out plan")}</button><span className="mute">{t("nebo napište, co v plánu změnit", "or write what to change in the plan")}</span></div>;
  if (e.kind === "ai") {
    // the data blocks for the app (a plan, its questions, proposed rules) are never shown as JSON: a short line says what is being prepared
    const { body, blocks } = hideDataBlocks(splitNext(e.text).body);
    return (
      <div className="msg ai">
        {body && <div dangerouslySetInnerHTML={{ __html: markdown(body) }} />}
        {blocks.map((b, i) => <div key={i} className="data-chip"><span className="dots" aria-hidden="true"><i /><i /><i /></span>{b}</div>)}
      </div>
    );
  }
  if (e.kind === "user") return <div className="msg user">{e.plan && <span className="sent-plan" title={t("Odesláno v režimu Plán", "Sent in Plan mode")}>{t("Plán", "Plan")}</span>}{e.text}{e.attachments?.length > 0 && <div className="atts docs">{e.attachments.map((a) => <span key={a.id} className="docchip">📄 {a.title}</span>)}</div>}{e.pictureFiles?.length > 0 ? <div className="sent-pics">{e.pictureFiles.map((f) => <SentPicture key={f} file={f} />)}</div> : e.pictures > 0 && <div className="atts docs"><span className="docchip">🖼 {plural(e.pictures, ["obrázek", "obrázky", "obrázků"], ["picture", "pictures"])}</span></div>}{e.notes?.length > 0 && <ol className="sent-notes">{e.notes.map((n) => <li key={n.key}><small>{n.label}</small>{n.note}</li>)}</ol>}</div>;
  return <div className={`msg ${e.kind}`}>{e.text}</div>;
}
