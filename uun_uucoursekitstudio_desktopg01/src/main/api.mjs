// What the window may ask the main process for (exposed through preload.cjs as window.studio). Kept free of Electron so it can be tested.
// Every project path the window sends is checked to lie inside the projects folder.
import { randomUUID } from "node:crypto";
import { L } from "@uun/uustudio-core/uiLang";
import { reviewState, setReviewed, readMarks, fpMatches } from "./review.mjs";
import { changesFor, INCOMING_FILE, markIncomingSeen } from "./changes.mjs";
import { packChanges, readPack, planTake, applyPack, readPacks, writePacks, markPublished, packKey, packCount } from "./changePack.mjs";
import { readLogo, setLogoLocal, discardLogoLocal, readServerLogo, logoChanges } from "./courseLogo.mjs";
import { uploadLogoImages } from "./sync/publishLogo.mjs";
import { realpath } from "node:fs/promises";
import { listProjects, createProject, projectsRoot, setProjectOrder, removeProject, linkedCourse } from "./projects.mjs";
import { parseCourseUri } from "./courseUri.mjs";
import { importImage, readAsset, toDataUrl, cachedImage } from "./assets.mjs";
import path from "node:path";
import { readFile, writeFile, stat, mkdir } from "node:fs/promises";
import { readModel, readProject, readRemote, writeEntity, deleteEntity, RULES_FILE } from "./courseStore.mjs";
import * as Edit from "./courseModel/edit.mjs";
import { hashOf } from "./courseModel/normalize.mjs";
import { courseTree, entityMap } from "./courseModel/normalize.mjs";
import { repairOrphanIds } from "./idRemap.mjs";
import { validateEntity } from "./courseModel/schemas.mjs";
import { testKindOf, blockOfTest, compareTests } from "./courseModel/testKinds.mjs";
import { courseStats, drawTest } from "./courseModel/stats.mjs";
import { searchCourse } from "./courseModel/search.mjs";
import { sectionCoverage, staleCoverage } from "./coverage.mjs";
import { branchEbc, shareState, uploadShared, downloadShared, dismissShared, autoTakeShared } from "./branchShare.mjs";
import { readAudit, updateAudit, setFindingStatus, withStatus, readPersonas, writePersonas, personaSuccess, supersede, retireOldGuessable, lsiOf, newId } from "./audit.mjs";
import { heuristicFindings } from "./auditHeuristics.mjs";
import { createAuditRunner } from "./auditRunner.mjs";
import { buildReport } from "./reviewReport.mjs";
import { readNotesFile, setNoteFile, clearNotesFile, importNotes } from "./notes.mjs";
import { checkTest, checkTests, testRanges, hiddenShortfall, lessonOrder } from "./courseModel/testCheck.mjs";
import { linkProject } from "./courseLink.mjs";
import { exportBackup, readBackup, backupSummary, restoreAsProject, replaceProject, importAsSnapshot, importContent, remoteImages, isCached, backupFileName, BACKUP_EXT } from "./backup.mjs";
import { listSnapshots, createSnapshot, readSnapshotModel, diffModels, restoreEntities } from "./snapshots.mjs";
import { pull, localChanges } from "./sync/pull.mjs";
import { remoteStatus, pullKeepingLocal } from "./sync/sync.mjs";
import { previewPublish, publishCourse } from "./sync/publish.mjs";
import { createCourseKitClient } from "./courseKitClient.mjs";
import { linkKind, listSources, addFileSource, addLinkSource, removeSource, setCoverage, readSource, refreshLinkSource, sourceFile, saveSourceText } from "./sources.mjs";
import { bookBase, downloadBook, previewBook, mkTarget, downloadMkDocument, previewMkDocument } from "@uun/uustudio-core/bookDownload";
import { createAgentSessions } from "./agentSession.mjs";
import { isPdf, addPdfSource, pdfjs } from "./pdfSource.mjs";
import { createMaterialPages, removeMaterialPages } from "@uun/uustudio-core/materialPages";
import { createPictureFetcher } from "@uun/uustudio-core/webPictures";
import { createHistory } from "@uun/uustudio-core/history";
import { recordChange, recordPublish, readJournal, journalEntry, objectOf, pruneJournal, MERGE_WITHIN } from "./journal.mjs";
import { topicPrompt, styleRules, backgroundRules, backgroundPrompt, logoRules } from "./imagePrompt.mjs";
import { generateLogoPicture, logoPictureMessage, LOGO_WISH_MAX } from "./logoPicture.mjs";
import { VARIANTS as BG_VARIANTS, imageOf, backgroundSummary, cleanColorConfig, makeBackground, withBackground, withoutBackground, patternColors, configsFor, sameDimmed, copyBackground } from "./courseBackground.mjs";
import { saveChatImages, readChatImage } from "@uun/uustudio-core/attachments";
import { packRules, readRulesPackage, mergeRules, renumber } from "./rulesShare.mjs";
import { readRules, writeRules, readGlobalRules, writeGlobalRules, appendRule, appendGlobalRule, TEMPLATE as RULES_TEMPLATE, GLOBAL_TEMPLATE } from "./rules.mjs";
import { parseRules, editItem } from "@uun/uustudio-core/rulesDoc";
import { listAgents, readLimits } from "@uun/uustudio-core";

/**
 * auth: { status(), login(), logout(), tokenFor(uri, { interactive }) } (plus4uAuth of the core)
 * emit(channel, payload): sends an event to the window (pull progress)
 */
const MUTATIONS = new Set(["setStates", "applyLayoutAll", "addBlock", "addTopic", "addLesson", "addCard", "addQuestion", "linkItem", "unlinkItem", "move", "reparent", "removeStructure", "updateEntity", "addTest", "removeTest", "setTestKind", "setTrialTests", "setTestRange", "removeTestRange", "autoRanges", "setHidden"]);
const KIND_CS = { course: "kurzu", block: "bloku", topic: "tématu", lesson: "lekce", knowledgeCard: "kartičky", question: "otázky", test: "testu" };
const KIND_EN = { course: "course", block: "block", topic: "topic", lesson: "lesson", knowledgeCard: "card", question: "question", test: "test" };
const kindOf = (kind) => L(KIND_CS[kind] ?? "položky", KIND_EN[kind] ?? "item");
/** The name of a change for Undo / Redo ("Smazání lekce", "Úprava otázky"). */
function changeLabel(op, args) {
  const kind = op === "updateEntity" ? String(args[0]).split("/")[0] : op === "move" || op === "reparent" || op === "removeStructure" ? args[0] : null;
  switch (op) {
    case "addBlock": return L("Přidání bloku", "Add block");
    case "addTopic": return L("Přidání tématu", "Add topic");
    case "addLesson": return L("Přidání lekce", "Add lesson");
    case "addCard": return L("Přidání kartičky", "Add card");
    case "addQuestion": return L(`Přidání otázky ${args[1] ?? ""}`, `Add question ${args[1] ?? ""}`).trim();
    case "linkItem": return L("Přidání položky do lekce", "Add item to lesson");
    case "unlinkItem": return L("Odebrání položky z lekce", "Remove item from lesson");
    case "move": return L(`Přesun ${kindOf(kind)}`, `Move ${kindOf(kind)}`);
    case "reparent": return L(`Přesun ${kindOf(kind)}`, `Move ${kindOf(kind)}`);
    case "removeStructure": return L(`Smazání ${kindOf(kind)}`, `Delete ${kindOf(kind)}`);
    case "updateEntity": return L(`Úprava ${kindOf(kind)}`, `Edit ${kindOf(kind)}`);
    case "setStates": return L("Změna stavu", "Change of state");
    case "applyLayoutAll": return L("Sjednocení vzhledu kartiček a otázek", "Unified look of cards and questions");
    case "addTest": return L("Přidání testu", "Add test");
    case "removeTest": return L("Smazání testu", "Delete test");
    case "setTestKind": return L("Změna druhu testu", "Change kind of test");
    case "setTrialTests": return L("Pořadí zkušebních testů", "Order of trial tests");
    case "setTestRange": case "removeTestRange": case "autoRanges": return L("Úprava rozsahů testu", "Edit test ranges");
    case "setHidden": return args[1] === false ? L("Zviditelnění otázek", "Make questions visible") : L("Skrytí otázek", "Hide questions");
    default: return L("Změna", "Change");
  }
}

/** GET of a uuCmd of any Plus4U application with the user's token. */
/** Set by createApi: the agent adds a link (uuBookKit, uuManagementKit, web) and the app downloads it with the author's sign-in. */
let linkFetcher = null;
// pictures the agent takes from the web, from a page of a uuBookKit book or from a uuManagementKit document (as uuBookKit Studio):
// the addresses of Plus4U with the author's sign-in
let pictureTokenOf = null, pictureGet = null;
const absPictures = (list, base) => (list ?? []).filter((f) => f.kind === "image").map((f) => {
  let src = f.src;
  try { src = new URL(/^[\w.-]+$/.test(src) ? `getBinaryData?code=${src}` : src, `${base}/`).toString(); } catch { /* keep it */ }
  return { src, alt: f.alt ?? "", ...(f.page ? { page: f.page } : {}) };
});
const pictureFetcher = createPictureFetcher({
  tokenOf: async (base) => { if (!pictureTokenOf) throw new Error("Not signed in."); return pictureTokenOf(base); },
  bookPictures: async (url) => {
    const base = bookBase(url), code = new URL(url).searchParams.get("code");
    if (!base || !code) throw new Error("Give a link to a page of the book (…/book/page?code=…).");
    const r = await downloadBook(pictureGet(base), { only: [code] });
    return { title: r.title, pictures: absPictures(r.figures, base) };
  },
  mkPictures: async (url) => {
    const t = mkTarget(url);
    if (!t?.oid) throw new Error("Not an address of a uuManagementKit document (…?oid=…).");
    const r = await downloadMkDocument(pictureGet(t.base), { oid: t.oid, only: t.pageOid ? [t.pageOid] : null });
    return { title: r.title, pictures: absPictures(r.figures, t.base) };
  },
});
let remoteImageReader = null; // (dir, kind, oid, fileOid) → a picture of a text in uuCourseKit
let backgroundCopier = null; // the agent takes over the background of another course through the same channel as the window

/** Plus4U People: the search of people for the authors of a course. */
const PEOPLE_BASE = "https://uuapp.plus4u.net/uu-plus4upeople-maing01/56ac93ddb0034de8b8e4f4b829ff7d0f";

function uuAppGetter(auth, emit = () => {}) {
  return (base) => async (cmd, params = {}) => {
    // no token for this uuApp yet: the sign-in may show a window (and MFA, when the user has it on) — the window says so meanwhile
    const signing = !(await auth.peekToken?.(base).catch(() => null));
    if (signing) emit("auth:signing", { base, on: true });
    let t;
    try { t = await auth.tokenFor(base, { interactive: true }); } finally { if (signing) emit("auth:signing", { base, on: false }); }
    const res = await fetch(`${base}/${cmd}?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`, { headers: { Authorization: `Bearer ${typeof t === "string" ? t : t.access}`, Accept: "application/json" }, signal: AbortSignal.timeout(30000) });
    let body = {};
    try { body = await res.json(); } catch { /* no JSON */ }
    const err = Object.entries(body.uuAppErrorMap ?? {}).find(([, e]) => !e?.type || e.type === "error");
    if (!res.ok || err) throw new Error(`${cmd}: ${err?.[1]?.message ?? err?.[0] ?? `HTTP ${res.status}`}`);
    return body;
  };
}

export function createApi({ photoDir = null, renderLogo = null, auth, emit = () => {}, reveal = () => {}, trash = null, appInfo = () => ({}), openPath = async () => "", openUrl = () => false, setup = null, pickFiles = async () => [], pickImage = async () => null, pickRulesFile = async () => null, pickBackup = async () => null, materialRender = null, saveFile = async () => null, printPdf = async () => { throw new Error("PDF export is not available."); }, onAgents = () => {}, agents = createAgentSessions({ emit, images: setup?.images ?? null, fetchLink: (...a) => linkFetcher?.(...a), copyBackground: (...a) => backgroundCopier?.(...a), remoteImage: (...a) => remoteImageReader?.(...a), pictures: pictureFetcher, materialPages: createMaterialPages({ render: materialRender, pdfjs }) }), audits = createAuditRunner({ emit }), agentList = listAgents, limits = readLimits, root = projectsRoot(), clientFor = (baseUri) => createCourseKitClient({ baseUri, token: async () => { const t = await auth.tokenFor(baseUri, { interactive: true }); return typeof t === "string" ? t : t.access; } }), ebcFor = (baseUri, bid) => branchEbc({ baseUri, bid, token: async () => { const t = await auth.tokenFor(baseUri, { interactive: true }); return typeof t === "string" ? t : t.access; } }) }) {
  const uuAppGet = uuAppGetter(auth, emit);
  pictureGet = uuAppGet;
  pictureTokenOf = async (base) => { const t = await auth.tokenFor(base, { interactive: true }); return typeof t === "string" ? t : t.access; };
  /** The branch the course is linked to; a course not linked yet (restored from a backup without its link) has none. */
  const linkOf = (project) => {
    if (!project?.course?.bid) throw new Error(L("Kurz zatím není propojený s uuCourseKit. Propojte ho s adresou kurzu (Propojit s uuCourseKit).", "The course is not linked to uuCourseKit yet. Link it with the address of a course (Link with uuCourseKit)."));
    return project.course;
  };
  /** Downloads a linked material (web page, uuBookKit book, uuManagementKit document) into the sources of the course. */
  async function refreshSource(dir, id) {
    const src = (await listSources(dir)).find((s) => s.id === id);
    if (!src) throw new Error("The material does not exist.");
    if (src.kind === "web") return refreshLinkSource(dir, id);
    const onProgress = (p) => emit("sources:progress", { dir, id, ...p });
    // src.pages: the page codes the author picked in the preview (older copies kept the number of downloaded pages there instead)
    const only = Array.isArray(src.pages) ? src.pages : null;
    let r;
    if (src.kind === "managementkit") {
      const t = mkTarget(src.url);
      if (!t) throw new Error("Not an address of a uuManagementKit document.");
      r = await downloadMkDocument(uuAppGet(t.base), { oid: t.oid, onProgress, only });
    } else {
      const base = bookBase(src.url);
      if (!base) throw new Error("Not an address of a uuBookKit book.");
      r = await downloadBook(uuAppGet(base), { onProgress, only });
    }
    if (!r.pages) throw new Error(r.failed[0]?.error ?? "The book has no pages that could be read.");
    const keepTitle = src.title && src.title !== src.url;
    const saved = await saveSourceText(dir, id, r.text, {
      title: keepTitle ? src.title : r.title, pages: only ?? undefined, pageCount: r.pages, bookPages: r.total, pickedPages: r.picked,
      failedPages: r.failed.length, failedList: r.failed.length ? r.failed.slice(0, 50).map(({ code, title, error }) => ({ code, title, error })) : undefined, truncated: r.truncated || undefined,
    });
    emit("course:changed", { dir, keys: [] });
    return saved;
  }
  backgroundCopier = (dir, url) => api["course:backgroundCopy"](dir, url);
  // the agent looks at a picture of a text already in uuCourseKit: downloaded with the author's sign-in
  remoteImageReader = async (dir, kind, oid, fileOid) => { const project = await readProject(dir); return clientFor(linkOf(project).baseUri).getEntityFile(kind, linkOf(project).bid, oid, fileOid); };
  linkFetcher = async (dir, url, title) => {
    const known = (await listSources(dir)).find((x) => x.url === url);
    const src = known ?? await addLinkSource(dir, url, { title });
    if (src.error) throw new Error(src.error);
    if (src.kind !== "web" || !src.text) await refreshSource(dir, src.id);
    else emit("course:changed", { dir, keys: [] });
    return (await listSources(dir)).find((x) => x.id === src.id);
  };
  const history = createHistory();
  /** Undo / redo: writes the entities of the change back, after checking nobody else changed them. */
  async function travel(dir, which) {
    dir = await inRoot(dir);
    const map = entityMap(await readModel(dir));
    const { entry, write } = history.take(dir, which, (k) => map[k] ?? null);
    for (const [k, e] of Object.entries(write)) {
      const [kind, oid] = k.split("/");
      if (e) await writeEntity(dir, kind, e); else if (kind !== "course") await deleteEntity(dir, kind, oid);
    }
    await journal(dir, { source: which, label: which === "undo" ? L(`Zpět: ${entry.label}`, `Undo: ${entry.label}`) : L(`Znovu: ${entry.label}`, `Redo: ${entry.label}`), before: Object.fromEntries(Object.keys(write).map((k) => [k, map[k] ?? null])), after: write });
    emit("course:changed", { dir, keys: Object.keys(write) });
    return { label: entry.label, keys: Object.keys(write), ...history.state(dir) };
  }
  async function inRoot(dir) {
    if (typeof dir !== "string" || !dir) throw new Error("No project folder.");
    const [r, d] = await Promise.all([realpath(root).catch(() => path.resolve(root)), realpath(dir).catch(() => path.resolve(dir))]);
    const rel = path.relative(r, d);
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) throw new Error("The folder is not a project of uuCourseKit Studio.");
    return d;
  }

  /** Per lesson: open findings of the review and the success of the persona (filled in by the audit). */
  async function lessonExtrasOf(dir, model) {
    const a = await readAudit(dir), entities = entityMap(model), out = {};
    const lessonsOf = (key) => { const [kind, oid] = key.split("/"); const e = model[kind]?.[oid]; return kind === "question" ? (e?.usageList ?? []).filter((u) => u.type === "lesson").map((u) => u.oid) : e?.lessonOidList ?? []; };
    const open = [...withStatus(a.findings, entities).filter((f) => f.status === "open"), ...heuristicFindings(model, model.course?.primaryLanguage ?? "cs").filter((f) => f.severity !== "info" && !a.dismissed[f.id])];
    for (const f of open) for (const lo of lessonsOf(f.key)) (out[lo] ??= {}).findings = (out[lo].findings ?? 0) + 1;
    if (a.runs.length || Object.keys(a.answers).length) for (const lo of Object.keys(model.lesson)) (out[lo] ??= {}).findings ??= 0;
    const persona = latestPersona(a);
    if (persona) for (const [lo, v] of Object.entries(personaSuccess(a.answers[persona], model))) if (v.after != null) (out[lo] ??= {}).success = v.after;
    return out;
  }
  /** Whether any agent (Claude Code or Codex) can be used now: { any, claude, codex }; the main process greys the menu by it. */
  async function agentAvailability(refresh = false) {
    const list = await agentList({ refresh: Boolean(refresh) }).catch(() => []);
    const r = { any: list.length > 0, claude: list.some((p) => p.provider === "claude"), codex: list.some((p) => p.provider === "codex") };
    onAgents(r);
    return r;
  }
  async function requireAgent() {
    if (!(await agentAvailability()).any) throw Object.assign(new Error(L("Agent není k dispozici: nainstalujte a přihlaste Claude Code nebo Codex (Nastavení…).", "No agent is available: install and sign in to Claude Code or Codex (Settings…).")), { code: "noAgent" });
  }
  /** Who does it (comments, accepted / rejected by): the signed-in Plus4U person, or nobody named. */
  async function whoAmI() {
    const s = await Promise.resolve(auth?.status?.()).catch(() => null);
    return s?.uuIdentity ? { name: s.name ?? null, uuIdentity: s.uuIdentity } : { name: null, uuIdentity: null };
  }
  /** Records a change in the journal of the course (journal.mjs) as the signed-in author; a failure there never fails the change. */
  async function journal(dir, change) {
    try {
      const e = await recordChange(dir, { ...change, by: change.by ?? await whoAmI() });
      if (e) emit("journal:changed", { dir });
      return e;
    } catch (err) { console.warn("journal:", err?.message ?? err); return null; }
  }
  /** Runs `fn` (a pull, a take-over, a restore) and records what it changed in the course; `label` may be a function of its result. */
  async function journaled(dir, source, label, fn) {
    const before = entityMap(await readModel(dir));
    const r = await fn();
    const after = entityMap(await readModel(dir));
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => (before[k] ? hashOf(before[k]) : null) !== (after[k] ? hashOf(after[k]) : null));
    if (keys.length) await journal(dir, { source, label: typeof label === "function" ? label(r) : label, before: Object.fromEntries(keys.map((k) => [k, before[k] ?? null])), after: Object.fromEntries(keys.map((k) => [k, after[k] ?? null])) });
    return r;
  }
  const itemNames = (entities) => Object.fromEntries(Object.entries(entities).filter(([k]) => /^(question|knowledgeCard)\//.test(k)).map(([k, e]) => [k, { name: e.name, type: e.type ?? null, hidden: Boolean(e.hiddenQuestion), lessons: k.startsWith("question/") ? (e.usageList ?? []).filter((u) => u.type === "lesson").map((u) => u.oid) : e.lessonOidList ?? [] }]));
  /** After a publish: the pack this project took over (still the one in the branch) is marked as published. */
  async function closeTakenPack(dir) {
    const c = linkOf(await readProject(dir)), ebc = ebcFor(c.baseUri, c.bid), kept = await readPacks(dir);
    const f = (await ebc.files()).get(packKey(c.bid));
    if (!f || !kept.taken || kept.taken !== f.binaryCode) return null;
    const m = await markPublished((await ebc.getData(f.oid)).data, { by: await whoAmI() });
    await ebc.update({ fileOid: f.oid, name: "changes.zip" }, { data: m.buf, name: "changes.zip", type: "application/zip" });
    const now = (await ebc.files()).get(packKey(c.bid));
    await writePacks(dir, { ...kept, taken: now?.binaryCode ?? null, cache: now ? { binaryCode: now.binaryCode, manifest: m.manifest } : null });
    return { published: true };
  }
  const latestPersona = (a) => [...a.runs].reverse().find((r) => r.kind === "persona" && a.answers[r.personaId])?.personaId ?? Object.keys(a.answers)[0] ?? null;

  const publishing = new Map(), lastPublish = new Map(); // dir → { progress } of a running publish; dir → the result of the last one
  /** A publish and what goes with it (the shared data, the taken pack); `onProgress` gets its steps. */
  async function publishRun(dir, resolutions, onProgress, { full = false, only = null } = {}) {
    const project = await readProject(dir);
    const r = await publishCourse({ dir, client: clientFor(linkOf(project).baseUri), resolutions: resolutions ?? {}, onProgress, full, only, renderLogo });
    emit("course:changed", { dir, keys: [] });
    if (r.logo) emit("course:logoChanged", { dir }); // the published edits are gone and the logo was downloaded again
    // the shared data (rules, materials, check) go to the attachments of the branch too; a failure there never fails the publication
    if (r.ok && r.keys?.length) {
      const now = entityMap(await readModel(dir));
      try { const e = await recordPublish(dir, { label: L("Publikace do uuCourseKitu", "Publish to uuCourseKit"), by: await whoAmI(), entities: Object.fromEntries(r.keys.map((k) => [k, now[k] ?? null])) }); if (e) emit("journal:changed", { dir }); } catch (err) { console.warn("journal:", err?.message ?? err); }
    }
    if (r.ok) {
      onProgress({ step: "share" });
      try { r.share = await api["share:upload"](dir); } catch (e) { r.share = { error: String(e?.message ?? e) }; }
      // the changes taken over from another author are published now: the pack in the branch says so (the sender sees it)
      try { r.pack = await closeTakenPack(dir); } catch (e) { r.pack = { error: String(e?.message ?? e) }; }
    }
    return r;
  }

  async function openCourse(dir) {
    dir = await inRoot(dir);
    // side data left on local ids by a publish of an older version: moved to the oids the entities got
    await repairOrphanIds(dir).catch(() => null);
    pruneJournal(dir).catch(() => null); // old entries of the journal, at most once a day; the course opens meanwhile
    const [project, model, remote] = await Promise.all([readProject(dir), readModel(dir), readRemote(dir)]);
    const tree = courseTree(model);
    const counts = Object.fromEntries(Object.entries(model).filter(([k]) => k !== "course").map(([k, v]) => [k, Object.keys(v).length]));
    const invalid = Object.entries(entityMap(model)).filter(([k, e]) => !validateEntity(k.split("/")[0], e).ok).map(([k]) => k);
    const tests = Object.values(model.test).map((t) => ({ oid: t.oid, name: t.name, category: t.category ?? null, state: t.state ?? null, kind: testKindOf(model, t.oid), blockOid: blockOfTest(model, t.oid), hideTest: Boolean(t.hideTest),
      limitType: t.limitType ?? null, maxQuestionNumber: t.maxQuestionNumber ?? null, maxDuration: t.maxDuration ?? null, minScoreToPass: t.minScoreToPass ?? null, minScoreToFullStar: t.minScoreToFullStar ?? null,
      hiddenShare: (t.priorityRanges ?? []).reduce((a, r) => a + ((r.priority ?? 0) * (r.hiddenQuestionsShare ?? 0)) / 100, 0) }));
    tests.sort((a, b) => compareTests(model, a, b));
    const testIssues = checkTests(model);
    const states = Edit.stateSummary(model);
    const lessons = tree.blocks.flatMap((b) => b.topics.flatMap((t) => t.lessons.map((l) => ({ oid: l.oid, name: l.name }))));
    // what the last download brought from uuCourseKit (changes.mjs "incoming"): only that of the download the working state comes from
    const inc = remote ? await readFile(path.join(dir, INCOMING_FILE), "utf8").then(JSON.parse, () => null) : null;
    const incCount = inc?.keys?.length && inc.at === remote.pulledAt && !inc.seenAt ? (await changesFor(dir, "incoming").catch(() => null))?.changes.length ?? 0 : 0;
    const incoming = incCount ? { count: incCount, at: inc.at } : null; // counted again: changes in fields that are not content are left out
    return { dir, project, incoming, course: model.course, tree, tests, lessons, counts, states, remote: remote ? { pulledAt: remote.pulledAt, bid: remote.bid, branch: remote.branch, courseName: remote.courseName } : null, localChanges: remote ? localChanges(model, remote) : [], invalid, testIssues };
  }

  /** Refuses a second course linked with the branch `course`: both would publish into it and overwrite each other. */
  const notLinkedYet = async (course, except = null) => {
    const p = await linkedCourse(root, course, except);
    if (p) throw new Error(L(`S tímto kurzem v uuCourseKit už je propojený kurz „${p.name}“. Dva kurzy propojené se stejným kurzem by se při publikaci navzájem přepisovaly: pracujte v „${p.name}“, zálohu importujte do něj.`, `The course “${p.name}” is already linked with this course in uuCourseKit. Two courses linked with one course would overwrite each other on publish: work in “${p.name}”, import the backup into it.`));
  };
  const api = {
    "app:info": async () => ({ root, ...appInfo() }),
    "account:status": () => auth.status(),
    "account:login": async () => { await auth.login(); return auth.status(); }, // login() gives the tokens; the toast needs { name }
    "account:logout": () => auth.logout(),
    "account:cancelLogin": () => auth.cancel?.() ?? false,
    "account:reopenLogin": () => auth.reopen?.() ?? false,
    "account:photo": () => auth.photo?.() ?? null,
    /** People of Plus4U by name (Plus4U People findPerson): [{ name, uuIdentity }] and whether there were more than shown. */
    "people:find": async (name) => {
      const q = String(name ?? "").trim();
      if (q.length < 2) return { items: [], more: false };
      const r = await uuAppGet(PEOPLE_BASE)("people/findPerson", { private: "false", name: q });
      const items = (r.itemList ?? []).filter((p) => p?.uuIdentity).map((p) => ({ name: String(p.name ?? "").replace(/\s+/g, " ").trim(), uuIdentity: p.uuIdentity }));
      const more = Boolean(r.uuAppErrorMap?.["uu-plus4upeople-main/people/findPerson/tooManyResults"]);
      return { items: items.slice(0, 40), more: more || items.length > 40, total: r.uuAppErrorMap?.["uu-plus4upeople-main/people/findPerson/tooManyResults"]?.paramMap?.total ?? items.length };
    },
    /** The photo of a person (as Plus4U5Elements.PersonPhoto shows it) as a data URL, or null. */
    "people:photo": async (uuIdentity) => {
      const id = String(uuIdentity ?? "");
      if (!/^[0-9]+(-[0-9]+)+$/.test(id)) return null;
      // kept on disk (userData/photos), so the authors keep their photos offline; a person without a photo is remembered for a week
      const file = photoDir ? path.join(photoDir, `${id}.txt`) : null;
      if (file) {
        try {
          const [txt, st] = await Promise.all([readFile(file, "utf8"), stat(file)]);
          if (txt || Date.now() - st.mtimeMs < 7 * 864e5) return txt || null;
        } catch { /* not cached yet */ }
      }
      const url = await auth.photo?.(id).catch?.(() => null) ?? null;
      if (file && (url || (await auth.status?.())?.signedIn)) { await mkdir(photoDir, { recursive: true }); await writeFile(file, url ?? "", "utf8"); }
      return url;
    },
    "projects:reveal": async (dir) => { reveal(dir ? await inRoot(dir) : root); return true; },
    "projects:list": () => listProjects(root),
    /** What removing a course would leave behind: its unpublished changes (null when they cannot be told) and whether something runs. */
    "projects:removeInfo": async (dir) => {
      dir = await inRoot(dir);
      const unpublished = await changesFor(dir, "unpublished").then((x) => x.changes.length, () => null);
      return { unpublished, busy: publishing.has(dir) || agents.busy(dir) || Boolean(audits.running(dir)) };
    },
    /** Removes a linked course from Studio: its folder goes to the trash (it can be put back from there); uuCourseKit is not touched. */
    "projects:remove": async (dir) => {
      dir = await inRoot(dir);
      if (!trash) throw new Error(L("Odebrání kurzu tu není k dispozici.", "Removing a course is not available here."));
      if (publishing.has(dir)) throw new Error(L("Probíhá publikace: počkejte, až skončí.", "Publishing is running: wait until it ends."));
      if (agents.busy(dir)) throw new Error(L("Agent na kurzu pracuje: nejdřív ho zastavte.", "The agent is working on the course: stop it first."));
      if (audits.running(dir)) throw new Error(L("Probíhá kontrola kurzu: počkejte, až skončí.", "A check of the course is running: wait until it ends."));
      await removeProject(await realpath(root).catch(() => path.resolve(root)), dir, { trash });
      history.clear?.(dir);
      return true;
    },
    "projects:order": (dirs) => setProjectOrder(root, dirs), // the order of the courses on the dashboard (dragged)
    /** The name of a course and its branch from its address (for the name of a new project). */
    "projects:peek": async (courseUrl, { except = null } = {}) => {
      const c = parseCourseUri(courseUrl);
      // a course of the app already linked with it: the dialog says so and does not link a second one
      const linkedIn = await linkedCourse(root, c, except ? await inRoot(except) : null);
      const client = clientFor(c.baseUri);
      const r = await client.loadBranch(c.bid);
      const d = r?.data ?? {}, cfg = d.branchConfig?.data ?? {};
      const lang = cfg.primaryLanguage ?? cfg.languages?.[0] ?? "cs";
      const pick = (v) => (v && typeof v === "object" ? v[lang] || Object.values(v).find(Boolean) || "" : v || "");
      // a course whose branch config has no name (branchConfig.name null): the name is the title of the course as its logo shows it
      let courseName = pick(cfg.name);
      if (!courseName && client.getLogo) courseName = pick((await client.getLogo().catch(() => null))?.title);
      // linking a course with content to a branch that has some: the publish replaces it (the window says so first)
      const hasContent = (cfg.blockOidList ?? []).length > 0;
      return { courseName, branchName: pick(d.name), branchCode: d.code ?? null, primaryLanguage: lang, hasContent, linkedIn };
    },
    "projects:create": async ({ name, courseUrl }) => {
      let c = null;
      try { c = parseCourseUri(courseUrl); } catch { /* createProject says what is wrong with the address */ }
      if (c) await notLinkedYet(c);
      return createProject({ root, name, courseUrl });
    },
    /**
     * Links a course not linked yet (restored from a backup without its link) with the branch of `courseUrl` (courseLink.mjs): the same
     * branch it came from gets its link back; another one is downloaded and gets the content of the course. → { dir, name, mode, … }.
     */
    "projects:link": async (dir, { courseUrl, name = "" } = {}) => {
      dir = await inRoot(dir);
      if (agents.busy?.(dir)) throw new Error(L("Agent v tomto kurzu právě pracuje: počkejte, až skončí, nebo ho zastavte.", "The agent is working in this course: wait until it ends or stop it."));
      if (audits.running?.(dir)) throw new Error(L("V kurzu běží kontrola: počkejte, až skončí, nebo ji zastavte.", "A check of the course is running: wait until it ends or stop it."));
      let c;
      try { c = parseCourseUri(courseUrl); } catch { throw new Error(L("Vložte adresu kurzu v uuCourseKit (…/uu-coursekit-maing02/…?bid=…).", "Paste the address of a course in uuCourseKit (…/uu-coursekit-maing02/…?bid=…).")); }
      await notLinkedYet(c, dir);
      const r = await linkProject({ root, dir, courseUrl, name, client: clientFor(c.baseUri), appVersion: appInfo().version ?? "", onProgress: (p) => emit("pull:progress", { dir, ...p }) });
      history.clear?.(dir); // undo would bring back the content of the course before it was linked
      emit("course:changed", { dir, keys: [] }); emit("rules:changed", { dir }); emit("notes:changed", { dir }); emit("journal:changed", { dir });
      return r;
    },
    "course:open": (dir) => openCourse(dir),
    /** The review: { [key]: "ok" | "changed" } of what the author marked as reviewed. */
    "review:get": async (dir) => { dir = await inRoot(dir); return reviewState(dir, entityMap(await readModel(dir))); },
    "review:set": async (dir, key, ok) => {
      dir = await inRoot(dir);
      const e = entityMap(await readModel(dir))[key];
      // a removed item of the review of changes: its removal is what is marked (the fingerprint of nothing)
      const by = await whoAmI();
      if (!e) { await setReviewed(dir, key, null, Boolean(ok), by); return reviewState(dir, entityMap(await readModel(dir))); }
      await setReviewed(dir, key, e, Boolean(ok), by);
      return reviewState(dir, entityMap(await readModel(dir)));
    },
    "course:logo": async (dir) => readLogo(await inRoot(dir)).catch(() => null),
    /** An edit of the logo (the editable fields of Visual settings), uploaded on publish. */
    "course:logoSet": async (dir, patch) => { dir = await inRoot(dir); const l = await setLogoLocal(dir, patch ?? {}); emit("course:logoChanged", { dir }); return l; },
    "course:logoDiscard": async (dir) => { dir = await inRoot(dir); await discardLogoLocal(dir); emit("course:logoChanged", { dir }); return readLogo(dir); },
    /**
     * Generates the picture of the logo by the graphics rules and the course (+ the wish `extra`): a local edit of the logo (imageUri
     * = a data URL, uploaded with the logo on publish). { ok, message?, logo }; without an image model { ok: false, message }.
     */
    "course:logoGenerate": async (dir, opts) => {
      dir = await inRoot(dir);
      const { extra = "", lang } = opts ?? {};
      setup?.images?.reset?.();
      let r;
      try {
        // a new variation each time: "Generate" again means a new picture, not the cached one
        r = await generateLogoPicture(dir, { extra: String(extra ?? "").slice(0, LOGO_WISH_MAX), rules: await logoRules(dir), lang, images: setup?.images ?? null, variation: randomUUID().slice(0, 8) });
      } catch (e) { r = { ok: false, message: String(e?.message ?? e) }; }
      if (r.ok) emit("course:logoChanged", { dir });
      return { ok: r.ok, ...(r.ok ? { reused: Boolean(r.reused) } : { message: logoPictureMessage(r) }), logo: r.logo ?? (await readLogo(dir).catch(() => null)) };
    },
    /** Draws and uploads the generated pictures of the logo as uuCourseKit has it (e.g. after a failed upload). */
    "course:logoRefreshImages": async (dir) => {
      dir = await inRoot(dir);
      const project = await readProject(dir), logo = await readServerLogo(dir);
      if (!logo) throw new Error(L("Logo kurzu ještě není stažené.", "The course logo is not downloaded yet."));
      return uploadLogoImages({ client: clientFor(linkOf(project).baseUri), renderLogo, logo });
    },
    "course:entity": async (dir, key) => {
      dir = await inRoot(dir);
      const model = await readModel(dir);
      const e = entityMap(model)[key];
      if (!e) throw new Error(`Not found: ${key}`);
      return { key, data: e, validation: validateEntity(key.split("/")[0], e) };
    },
    /** Content of a lesson for its editor: the lesson and its cards and questions in order, each with its validation. */
    "course:lesson": async (dir, oid) => {
      dir = await inRoot(dir);
      const model = await readModel(dir);
      const lesson = model.lesson[oid];
      if (!lesson) throw new Error(`Lesson ${oid} does not exist.`);
      const items = (lesson.itemList ?? []).map((it) => {
        const data = model[it.type]?.[it.oid] ?? null;
        return { ...it, data, shared: data ? (it.type === "knowledgeCard" ? (data.lessonOidList ?? []).length : (data.usageList ?? []).length) > 1 : false, validation: data ? validateEntity(it.type, data) : { ok: false, issues: [{ path: "", message: "missing" }] } };
      });
      return { lesson, items, languages: Edit.languagesOf(model), validation: validateEntity("lesson", lesson) };
    },
    /**
     * One change of the model (see courseModel/edit.mjs): op is the name of an edit function, args its arguments after the model.
     * Only the files of entities that changed are written. Returns { result, changed, removed, issues }.
     */
    "course:mutate": async (dir, op, ...args) => {
      dir = await inRoot(dir);
      if (!MUTATIONS.has(op)) throw new Error(`Unknown change: ${op}`);
      const model = await readModel(dir);
      const before = Object.fromEntries(Object.entries(entityMap(model)).map(([k, e]) => [k, hashOf(e)]));
      const result = Edit[op](model, ...args);
      Edit.orderRanges(model); // lessons moved: the ranges of tests keep their start before their end
      Edit.numberCheckpoints(model); // "1. kontrolní bod", "2. kontrolní bod" … by the order of the blocks
      const after = entityMap(model);
      const changed = Object.keys(after).filter((k) => before[k] !== hashOf(after[k]));
      const removed = Object.keys(before).filter((k) => !(k in after));
      const prev = entityMap(await readModel(dir)); // the entities as they were (the model above was changed in place)
      for (const k of changed) { const [kind] = k.split("/"); await writeEntity(dir, kind, after[k]); }
      for (const k of removed) { const [kind, oid] = k.split("/"); await deleteEntity(dir, kind, oid); }
      const touched = [...changed, ...removed];
      const label = changeLabel(op, args), was = Object.fromEntries(touched.map((k) => [k, prev[k] ?? null])), now = Object.fromEntries(touched.map((k) => [k, after[k] ?? null]));
      history.record(dir, label, was, now);
      // typing in an editor saves often: the same author editing the same items within two minutes is one entry of the journal
      if (touched.length) { const me = await whoAmI(); await journal(dir, { source: "edit", label, by: me, before: was, after: now, group: `edit:${me.uuIdentity ?? "-"}:${[...touched].sort().join(",")}`, mergeWithin: MERGE_WITHIN }); }
      const issues = Object.fromEntries(changed.map((k) => [k, validateEntity(k.split("/")[0], after[k])]).filter(([, v]) => !v.ok).map(([k, v]) => [k, v.issues]));
      return { result, changed, removed, issues };
    },
    /**
     * A test as the editor needs it: its kind, block, ranges with their lessons, pools and needs, and its problems. `draft` (the test
     * being edited, not saved yet) is checked in place of the saved one.
     */
    "course:testInfo": async (dir, oid, draft) => {
      const model = await readModel(await inRoot(dir));
      if (draft) model.test[oid] = { ...draft, oid };
      if (!model.test[oid]) throw new Error(L("Test neexistuje.", "The test does not exist."));
      const order = lessonOrder(model);
      const pools = Object.fromEntries(order.map((l) => {
        const items = (model.lesson[l.oid].itemList ?? []).filter((it) => it.type === "question" && model.question[it.oid] && model.question[it.oid].state !== "closed").map((it) => model.question[it.oid]);
        return [l.oid, { visible: items.filter((q) => !q.hiddenQuestion).length, hidden: items.filter((q) => q.hiddenQuestion).length }];
      }));
      const questions = Object.fromEntries(Object.values(model.question).map((q) => [q.oid, { name: q.name, type: q.type, hidden: Boolean(q.hiddenQuestion), lessons: (q.usageList ?? []).filter((u) => u.type === "lesson").map((u) => u.oid) }]));
      return { kind: testKindOf(model, oid), blockOid: blockOfTest(model, oid), blocks: (model.course.blockOidList ?? []).map((b) => ({ oid: b, name: model.block[b]?.name, testOid: model.block[b]?.testOid ?? null })),
        order: order.map((l) => ({ ...l, name: model.lesson[l.oid].name, topicName: model.topic[l.topicOid]?.name })), pools, questions,
        ranges: testRanges(model, oid, order).map(({ range, ...r }) => r), issues: checkTest(model, oid, order), shortfall: hiddenShortfall(model, oid) };
    },
    /**
     * A run of a test for the author to try in the preview: the test's limits and the questions drawn by its rules (drawTest), each with
     * its data so the preview can show it as the student sees it.
     */
    "course:drawTest": async (dir, oid) => {
      const model = await readModel(await inRoot(dir)), t = model.test?.[oid];
      if (!t) throw new Error(L("Test neexistuje.", "The test does not exist."));
      const { questions, short } = drawTest(model, oid);
      return {
        oid, name: t.name, kind: testKindOf(model, oid), limitType: t.limitType ?? null, maxDuration: t.maxDuration ?? null, maxQuestionNumber: t.maxQuestionNumber ?? null,
        minScoreToPass: t.minScoreToPass ?? null, minScoreToFullStar: t.minScoreToFullStar ?? null, short,
        questions: questions.map((q) => ({ ...q, data: model.question[q.oid] })),
      };
    },
    /** The numbers of the course for the overview: content per topic, types, states, hidden questions, coverage by tests and materials. */
    /** Upkeep the check offers when there is some: the cards and questions not in the unified look yet ({ knowledgeCard, question }). */
    "course:upkeep": async (dir) => { dir = await inRoot(dir); return { layout: Edit.layoutPending(await readModel(dir)) }; },
    "course:stats": async (dir) => {
      dir = await inRoot(dir);
      const model = await readModel(dir);
      const [sources, review, extras] = await Promise.all([listSources(dir).catch(() => []), reviewState(dir, entityMap(model)).catch(() => ({})), lessonExtrasOf(dir, model)]);
      const audit = await readAudit(dir), persona = latestPersona(audit);
      return { ...courseStats(model, { sources: sources.map(({ id, title, kind, lessonOids }) => ({ id, title, kind, lessonOids })), review, lessonExtras: extras, answers: persona ? audit.answers[persona] : null }), persona };
    },
    // ---- the check of the course (fact review, persona test) ----
    "audit:get": async (dir) => {
      dir = await inRoot(dir);
      // a run the runner no longer knows (the app was closed while it ran) is over: it cannot be stopped any more
      const live = audits.running(dir);
      await updateAudit(dir, (x) => {
        for (const r of x.runs) if (r.status === "running" && r.id !== live) Object.assign(r, { status: "interrupted", endedAt: r.endedAt ?? new Date().toISOString() });
        if (!live) supersede(x.findings); // one open proposal per item and problem (also tidies what older versions left)
        retireOldGuessable(x.findings); // "guessable" of the first control run counted reasoning as a clue
      });
      const [model, a, personas] = await Promise.all([readModel(dir), readAudit(dir), readPersonas(dir)]);
      const entities = entityMap(model), lang = model.course?.primaryLanguage ?? "cs";
      const auto = heuristicFindings(model, lang).map((f) => (a.dismissed[f.id] ? { ...f, status: a.dismissed[f.id] === "replaced" ? "replaced" : "rejected" } : f));
      const names = itemNames(entities);
      const success = Object.fromEntries(Object.keys(a.answers).map((p) => [p, personaSuccess(a.answers[p], model)]));
      // a card of the lesson fixed after a "not covered" finding was made: the finding may be solved already (the author or the agent checks it)
      const lessonsOfKey = (key) => names[key]?.lessons ?? [];
      const cardFixes = a.findings.filter((f) => f.status === "accepted" && f.acceptedAt && (f.result?.createdCard || String(f.result?.updated ?? "").startsWith("knowledgeCard/")))
        .map((f) => ({ at: f.acceptedAt, card: f.result.createdCard ?? f.result.updated, lessons: [f.result.lessonOid, ...lessonsOfKey(f.result.createdCard ?? f.result.updated)].filter(Boolean) }));
      const findings = withStatus(a.findings, entities).map((f) => {
        if (f.status !== "open" && f.status !== "stale") return f;
        if (f.category !== "notCovered" || !f.key.startsWith("question/")) return f;
        const fix = cardFixes.filter((c) => c.at > f.at && c.lessons.some((lo) => lessonsOfKey(f.key).includes(lo))).at(-1);
        return fix ? { ...f, cardFixed: { key: fix.card, name: names[fix.card]?.name ?? null, at: fix.at } } : f;
      });
      const comments = a.comments ?? {}, withComments = (f) => (comments[f.id]?.length ? { ...f, comments: comments[f.id] } : f);
      return { runs: a.runs.slice(-30), findings: [...findings, ...auto].map(withComments), personas, answers: a.answers, success, names, running: audits.running(dir), progress: audits.progress?.(dir) ?? null };
    },
    // ---- the comments of the authors on the course (preview, Structure tab): shared with the branch, part of the review report ----
    "notes:get": async (dir) => (await readNotesFile(await inRoot(dir))).notes,
    "notes:set": async (dir, key, text, meta) => { dir = await inRoot(dir); const r = await setNoteFile(dir, String(key), text, meta, await whoAmI()); emit("notes:changed", { dir }); return r; },
    "notes:clear": async (dir, keys) => { dir = await inRoot(dir); const r = await clearNotesFile(dir, Array.isArray(keys) ? keys.map(String) : null); emit("notes:changed", { dir }); return r; },
    "notes:import": async (dir, notes) => { dir = await inRoot(dir); const r = await importNotes(dir, notes); emit("notes:changed", { dir }); return r; },
    "audit:run": async (dir, opts = {}) => { dir = await inRoot(dir); await requireAgent(); return audits.start(dir, opts); },
    /** The review report: how far each lesson is reviewed (agent, author) and the findings left; see reviewReport.mjs. */
    "audit:report": async (dir) => {
      dir = await inRoot(dir);
      const model = await readModel(dir), entities = entityMap(model);
      const [a, marks, notes] = await Promise.all([readAudit(dir), reviewState(dir, entities).catch(() => ({})), readNotesFile(dir)]);
      const comments = a.comments ?? {};
      const r = buildReport(model, { ...a, findings: a.findings.map((f) => (comments[f.id] ? { ...f, comments: comments[f.id] } : f)) }, marks, heuristicFindings(model, model.course?.primaryLanguage ?? "cs").map((f) => (comments[f.id] ? { ...f, comments: comments[f.id] } : f)), notes.notes);
      return { ...r, names: itemNames(entities), courseName: lsiOf(model.course?.name, model.course?.primaryLanguage ?? "cs") || null, at: new Date().toISOString() };
    },
    /** Saves the report (Markdown made by the window) where the author picks: the path or null. */
    "audit:reportSave": async (dir, text) => {
      dir = await inRoot(dir);
      const dest = await saveFile({ title: L("Uložit report revize", "Save the review report"), defaultPath: `${L("revize", "review")}-${path.basename(dir)}-${new Date().toISOString().slice(0, 10)}.md`, filters: [{ name: "Markdown", extensions: ["md"] }] });
      if (!dest) return null;
      await writeFile(dest, String(text ?? ""), "utf8");
      return dest;
    },
    /** Saves the report as PDF (the printable page made by the window, printed by the app) where the author picks: the path or null. */
    "audit:reportPdf": async (dir, html) => {
      dir = await inRoot(dir);
      const dest = await saveFile({ title: L("Exportovat report revize do PDF", "Export the review report to PDF"), defaultPath: `${L("revize", "review")}-${path.basename(dir)}-${new Date().toISOString().slice(0, 10)}.pdf`, filters: [{ name: "PDF", extensions: ["pdf"] }] });
      if (!dest) return null;
      await writeFile(dest, await printPdf(String(html ?? "")));
      return dest;
    },
    /** Changes the proposed fix of an open finding before it is accepted (checked against the data model; the first proposal is kept). */
    "audit:editProposal": async (dir, id, { proposal, newCard } = {}) => {
      dir = await inRoot(dir);
      const model = await readModel(dir), entities = entityMap(model), by = await whoAmI();
      return updateAudit(dir, (a) => {
        const f = a.findings.find((x) => x.id === id);
        if (!f) throw new Error(L("Nález neexistuje.", "The finding does not exist."));
        if (proposal !== undefined) {
          const cur = entities[f.key];
          if (proposal && Object.keys(proposal).length) {
            if (!cur) throw new Error(L("Položka už v kurzu není.", "The item is no longer in the course."));
            const v = validateEntity(f.key.split("/")[0], { ...cur, ...proposal });
            if (!v.ok) throw new Error(L(`Návrh neodpovídá datovému modelu: ${JSON.stringify(v.issues).slice(0, 400)}`, `The proposal does not match the data model: ${JSON.stringify(v.issues).slice(0, 400)}`));
          }
          if (!("originalProposal" in f)) f.originalProposal = f.proposal ?? null;
          f.proposal = proposal && Object.keys(proposal).length ? proposal : null;
        }
        if (newCard !== undefined && f.newCard) {
          if (!("originalNewCard" in f)) f.originalNewCard = f.newCard;
          f.newCard = newCard ? { ...f.newCard, name: String(newCard.name ?? f.newCard.name), task: String(newCard.task ?? f.newCard.task), solution: String(newCard.solution ?? f.newCard.solution) } : null;
        }
        Object.assign(f, { editedAt: new Date().toISOString(), editedBy: by });
        return f;
      });
    },
    /** A comment on a finding (also on a check without a model): kept by the id of the finding, shared with the data of the branch. */
    "audit:comment": async (dir, id, text) => {
      dir = await inRoot(dir);
      const body = String(text ?? "").trim().slice(0, 4000);
      if (!body) throw new Error(L("Komentář je prázdný.", "The comment is empty."));
      const by = await whoAmI();
      return updateAudit(dir, (a) => {
        if (!String(id).startsWith("auto:") && !a.findings.some((x) => x.id === id)) throw new Error(L("Nález neexistuje.", "The finding does not exist."));
        a.comments = a.comments ?? {};
        const c = { id: newId(), at: new Date().toISOString(), by, text: body };
        (a.comments[id] ??= []).push(c);
        return c;
      });
    },
    /** Removes a comment: only one of this person (or one written without a Plus4U sign-in on this computer). */
    "audit:commentDelete": async (dir, id, commentId) => {
      dir = await inRoot(dir);
      const by = await whoAmI();
      return updateAudit(dir, (a) => {
        const list = a.comments?.[id] ?? [], c = list.find((x) => x.id === commentId);
        if (!c) return false;
        if (c.by?.uuIdentity && c.by.uuIdentity !== by.uuIdentity) throw new Error(L("Smazat lze jen vlastní komentář.", "Only your own comment can be removed."));
        a.comments[id] = list.filter((x) => x.id !== commentId);
        if (!a.comments[id].length) delete a.comments[id];
        return true;
      });
    },
    /** The coverage of the materials by the lessons (the last coverage check): which sections no lesson covers, the note per lesson. */
    "sources:coverage": async (dir) => {
      dir = await inRoot(dir);
      const [model, a, list] = await Promise.all([readModel(dir), readAudit(dir), listSources(dir)]);
      const materials = await Promise.all(list.filter((s) => s.text).map(async (s) => ({ id: s.id, title: s.title, text: (await readSource(dir, s.id, { limit: 5_000_000 })).text ?? "" })));
      const lessons = lessonOrder(model).map((l) => l.oid);
      const runs = a.runs.filter((r) => r.kind === "coverage");
      const live = audits.running(dir), run = live && a.runs.find((r) => r.id === live);
      return { materials: sectionCoverage(materials, a.coverage ?? {}, lessons), lessons: a.coverage ?? {}, stale: staleCoverage(list, a.coverage ?? {}, lessons), lastRun: runs.at(-1) ?? null, running: run ? { kind: run.kind, ...(audits.progress?.(dir) ?? {}) } : null };
    },
    "audit:stop": async (dir) => audits.stop(await inRoot(dir)),
    /** Rejects or reopens a finding, or many at once (`id` an array: the bulk "Not a problem"); status rejected | open. */
    "audit:setStatus": async (dir, id, status) => {
      dir = await inRoot(dir);
      const r = await setFindingStatus(dir, id, status, await whoAmI());
      if (!Array.isArray(id) && r.missing.length) throw new Error(L("Nález neexistuje.", "The finding does not exist."));
      return Array.isArray(id) ? r : true;
    },
    /** Applies the proposal of a finding to its entity (an undoable change of the course) and marks the finding accepted. */
    "audit:accept": async (dir, id, edited, choice = "all") => { // choice: "proposal" | "newCard" | "all" (a finding may offer both)
      const d = await inRoot(dir);
      const f = (await readAudit(d)).findings.find((x) => x.id === id);
      if (!f?.proposal && !f?.newCard && !edited) throw new Error(L("Nález nemá návrh opravy.", "The finding has no proposed fix."));
      const model = await readModel(d), cur = entityMap(model)[f.key];
      if (!cur && !f.newCard) throw new Error(L("Položka už v kurzu není.", "The item is no longer in the course."));
      const result = {}, keys = [];
      const useCard = f.newCard && choice !== "proposal", useEdit = (edited ?? f.proposal) && choice !== "newCard";
      if (useCard) { // a new card right before the item it should teach
        const lo = model.lesson[f.newCard.lessonOid] ? f.newCard.lessonOid : f.data?.lessonOid;
        if (!model.lesson[lo]) throw new Error(L("Lekce pro novou kartičku už v kurzu není.", "The lesson of the new card is no longer in the course."));
        const at = (model.lesson[lo].itemList ?? []).findIndex((it) => `${it.type}/${it.oid}` === f.key);
        const lang = model.course?.primaryLanguage ?? model.course?.languages?.[0] ?? "cs";
        const r = await api["course:mutate"](dir, "addCard", lo, { lang, name: f.newCard.name, task: f.newCard.task, solution: f.newCard.solution, index: at < 0 ? undefined : at });
        result.createdCard = `knowledgeCard/${r.result}`; result.lessonOid = lo; keys.push(result.createdCard);
      }
      if (useEdit && cur) {
        await api["course:mutate"](dir, "updateEntity", f.key, { ...cur, ...(edited ?? f.proposal) });
        result.updated = f.key; result.fields = Object.keys(edited ?? f.proposal); keys.push(f.key);
      }
      const by = await whoAmI(), now = new Date().toISOString();
      await updateAudit(d, (a) => { const x = a.findings.find((y) => y.id === id); if (x) Object.assign(x, { status: "accepted", acceptedAt: now, statusAt: now, statusBy: by, result }); });
      emit("course:changed", { dir, keys });
      return result;
    },
    "audit:clear": async (dir, { origin } = {}) => updateAudit(await inRoot(dir), (a) => { a.findings = origin ? a.findings.filter((f) => f.origin !== origin) : []; if (!origin || origin === "persona") a.answers = {}; return true; }),
    "audit:personas": async (dir) => readPersonas(await inRoot(dir)),
    "audit:setPersonas": async (dir, list) => writePersonas(await inRoot(dir), list),
    /** Questions with the full data for browsing, filtered: { type: "T09", hidden: true|false, state } — in the order of the course. */
    "course:questions": async (dir, filter = {}) => {
      const model = await readModel(await inRoot(dir));
      const out = [], seen = new Set();
      for (const l of lessonOrder(model)) for (const it of model.lesson[l.oid].itemList ?? []) {
        const q = model.question[it.oid];
        if (it.type !== "question" || !q || seen.has(it.oid) || q.state === "closed") continue;
        if (filter.type && q.type !== filter.type) continue;
        if (filter.hidden != null && Boolean(q.hiddenQuestion) !== Boolean(filter.hidden)) continue;
        if (filter.state && (q.state ?? "initial") !== filter.state) continue;
        seen.add(it.oid);
        out.push({ data: q, lessonOid: l.oid, lessonName: model.lesson[l.oid].name, topicName: model.topic[l.topicOid]?.name ?? null });
      }
      return out;
    },
    /** A text search across the whole course (names and texts of all entities); see courseModel/search.mjs. */
    /** The parts of the course for "@" in the chat: blocks, topics, lessons and tests in the order of the course, with where they are. */
    "course:parts": async (dir) => {
      const model = await readModel(await inRoot(dir)), out = [];
      for (const b of courseTree(model).blocks) {
        out.push({ key: `block/${b.oid}`, kind: "block", name: b.name ?? null });
        for (const t of b.topics) {
          out.push({ key: `topic/${t.oid}`, kind: "topic", name: t.name ?? null, where: { block: b.name ?? null } });
          for (const l of t.lessons) out.push({ key: `lesson/${l.oid}`, kind: "lesson", name: l.name ?? null, where: { block: b.name ?? null, topic: t.name ?? null } });
        }
      }
      for (const te of Object.values(model.test)) { const bo = blockOfTest(model, te.oid); out.push({ key: `test/${te.oid}`, kind: "test", name: te.name ?? null, where: bo ? { block: model.block[bo]?.name ?? null } : null }); }
      return out;
    },
    "course:search": async (dir, query, lang) => searchCourse(await readModel(await inRoot(dir)), String(query ?? "").slice(0, 200), { lang: lang || "cs" }),
    "course:undo": (dir) => travel(dir, "undo"),
    "course:redo": (dir) => travel(dir, "redo"),
    "course:history": async (dir) => history.state(await inRoot(dir)),
    // ---- the agent ----
    /** Screenshots pasted into the chat: saved for the agent, which opens them with Read. */
    "chat:saveImages": async (dir, items) => saveChatImages(await inRoot(dir), items),
    "chat:readImage": async (dir, rel) => readChatImage(await inRoot(dir), rel),
    "agent:models": async (refresh) => { const list = await agentList({ refresh: Boolean(refresh) }); onAgents({ any: list.length > 0, claude: list.some((p) => p.provider === "claude"), codex: list.some((p) => p.provider === "codex") }); return list; },
    "agent:available": (refresh) => agentAvailability(refresh),
    "agent:limits": (provider, refresh) => limits(provider === "codex" ? "codex" : "claude", { refresh: Boolean(refresh) }),
    "agent:chats": async (dir) => agents.chats(await inRoot(dir)),
    "agent:newChat": async (dir) => agents.newChat(await inRoot(dir)),
    "agent:switchChat": async (dir, id) => agents.switchChat(await inRoot(dir), id),
    "agent:plans": async (dir) => agents.plans(await inRoot(dir)),
    "agent:deleteChat": async (dir, id) => agents.deleteChat(await inRoot(dir), id),
    "agent:saveEntries": async (dir, id, entries) => agents.saveEntries(await inRoot(dir), id, entries),
    /** Runs the request; the answer comes as agent:event events. Resolves when the agent has finished. */
    "agent:send": async (dir, req) => { dir = await inRoot(dir); await requireAgent(); return agents.send(dir, { ...(req ?? {}), by: await whoAmI() }); },
    "agent:stop": async (dir) => agents.stop(await inRoot(dir)),
    // ---- pictures of the content ----
    /** Asks for a picture and copies it into assets/ of the course: { path, dataUrl } or null. */
    "assets:pickImage": async (dir) => {
      dir = await inRoot(dir);
      const file = await pickImage();
      if (!file) return null;
      const rel = await importImage(dir, file);
      return { path: rel, dataUrl: toDataUrl(await readAsset(dir, rel)) };
    },
    /** A picture generated from a description (the "Vygenerovat" of an answer of T04 / T05): { path } or an error with the reason. */
    "assets:generate": async (dir, prompt) => {
      dir = await inRoot(dir);
      if (!setup?.images) throw new Error(L("Generování obrázků není k dispozici.", "Picture generation is not available."));
      setup.images.reset();
      const r = await setup.images.generate(dir, { prompt: String(prompt ?? ""), size: "1024x1024", quality: "medium" });
      if (!r.file) throw new Error(r.message);
      return { path: r.file, url: toDataUrl(await readAsset(dir, r.file)) };
    },
    ...(setup?.channels ?? {}),
    /** The prompt of the picture of a topic, in the style of the course (shown to the author before generating). */
    "assets:styleRules": async (dir) => styleRules(await inRoot(dir)),
    "assets:topicPrompt": async (dir, oid, lang, extra) => { dir = await inRoot(dir); return topicPrompt(await readModel(dir), oid, { style: await styleRules(dir), lang, extra: String(extra ?? "").trim() }); },
    /** Sets a new picture of a topic (a file in assets/) without touching anything else of it; null drops the new picture. */
    "assets:topicSet": async (dir, oid, file) => {
      dir = await inRoot(dir);
      if (file && setup?.images?.fitTopic && !/^assets\/[^/]+$/.test(String(file))) throw new Error("Not a picture of the course.");
      const model = await readModel(dir), cur = model.topic?.[oid];
      if (!cur) throw new Error(`topic ${oid} does not exist.`);
      const { image, ...rest } = cur; // eslint-disable-line no-unused-vars
      return api["course:mutate"](dir, "updateEntity", `topic/${oid}`, file ? { ...rest, image: file } : rest);
    },
    /** Generates the picture of a topic from the prompt and sets it as the topic's new image (uploaded on publish). */
    "assets:topicGenerate": async (dir, oid, prompt) => {
      dir = await inRoot(dir);
      if (!setup?.images) throw new Error(L("Generování obrázků není k dispozici.", "Picture generation is not available."));
      setup.images.reset();
      const model = await readModel(dir), name = Object.values(model.topic?.[oid]?.name ?? {}).find(Boolean) || "tema";
      const r = await setup.images.topicPicture(dir, { prompt: String(prompt ?? ""), name });
      if (!r.file) throw new Error(r.message);
      return { path: r.file, url: toDataUrl(await readAsset(dir, r.file)) };
    },
    /** The new picture of a topic made fit for the tile: its plain background transparent, cut to the drawing in the tile's shape. */
    /** The same for a picture in assets/ without saving the topic (the editor keeps it in its draft): the new path. */
    "assets:topicFit": async (dir, rel) => {
      dir = await inRoot(dir);
      if (!/^assets\/[^/]+$/.test(String(rel))) throw new Error("Not a picture of the course.");
      if (!setup?.images?.fitTopic) throw new Error(L("Úprava obrázků není k dispozici.", "Picture editing is not available."));
      return setup.images.fitTopic(dir, rel, { cover: true });
    },
    "assets:topicTidy": async (dir, oid) => {
      dir = await inRoot(dir);
      const cur = (await readModel(dir)).topic?.[oid];
      if (!cur?.image) throw new Error(L("Téma nemá nový obrázek.", "The topic has no new picture."));
      if (!setup?.images?.fitTopic) throw new Error(L("Úprava obrázků není k dispozici.", "Picture editing is not available."));
      const rel = await setup.images.fitTopic(dir, cur.image, { cover: true });
      return api["assets:topicSet"](dir, oid, rel);
    },
    /** A picture the author chose for a topic: made smaller to fit the tile (176 × 96, twice for sharpness), nothing cut off. */
    "assets:pickTopicImage": async (dir) => {
      dir = await inRoot(dir);
      const file = await pickImage();
      if (!file) return null;
      let rel = await importImage(dir, file);
      if (setup?.images?.fitTopic && !/\.svg$/i.test(rel)) rel = await setup.images.fitTopic(dir, rel, { cover: false });
      return { path: rel, dataUrl: toDataUrl(await readAsset(dir, rel)) };
    },
    "assets:read": async (dir, rel) => toDataUrl(await readAsset(await inRoot(dir), rel)),
    /** A picture already in uuCourseKit (an answer of T04 / T05): downloaded once, then from the cache. */
    "assets:remote": async (dir, kind, oid, fileOid) => {
      dir = await inRoot(dir);
      const project = await readProject(dir);
      const client = clientFor(linkOf(project).baseUri);
      return toDataUrl(await cachedImage(dir, fileOid, () => client.getEntityFile(kind, linkOf(project).bid, oid, fileOid)));
    },
    // ---- the background of the course (uuStudyEngine: full around the course, dimmed while studying) ----
    /** Both variants as uuStudyEngine resolves them, with the picture of size l as a data URL (a new one first, else the one in uuCourseKit). */
    "course:background": async (dir) => {
      dir = await inRoot(dir);
      const [model, logo] = await Promise.all([readModel(dir), readLogo(dir).catch(() => null)]);
      const out = backgroundSummary(model.course, logo);
      for (const v of BG_VARIANTS) {
        const img = imageOf(model.course, v, "any");
        out[v].url = null;
        try {
          if (img.kind === "new") out[v].url = toDataUrl(await readAsset(dir, img.file));
          // a picture in uuCourseKit: from the cache only (kept by the pull); else the window asks for it (course:backgroundImage)
          else if (img.kind === "remote") out[v].url = toDataUrl(await cachedImage(dir, img.fileOid, async () => { throw Object.assign(new Error("not cached"), { notCached: true }); }));
        } catch (e) { if (e?.notCached) out[v].download = true; else out[v].error = L("Obrázek pozadí se nepodařilo načíst.", "The background picture could not be loaded."); }
      }
      out.rules = await backgroundRules(dir);
      return out;
    },
    /** The picture of `variant` in uuCourseKit, downloaded once (then from the cache): a data URL, or null when there is none. */
    "course:backgroundImage": async (dir, variant) => {
      dir = await inRoot(dir);
      const img = imageOf((await readModel(dir)).course, variant, "any");
      if (img.kind !== "remote") return null;
      const project = await readProject(dir);
      return toDataUrl(await cachedImage(dir, img.fileOid, () => clientFor(linkOf(project).baseUri).getBranchFile(linkOf(project).bid, img.fileOid)));
    },
    /** Sets the colour config of `variant` (full | dimmed): { mainColor, textTone, gradient? }. */
    "course:backgroundColors": async (dir, variant, config) => {
      dir = await inRoot(dir);
      if (!BG_VARIANTS.includes(variant)) throw new Error(`Unknown variant: ${variant}`);
      const c = cleanColorConfig(config);
      if (!c) throw new Error(L("Neplatná barva (zadejte ji jako #rrggbb).", "Invalid colour (enter it as #rrggbb)."));
      const cur = (await readModel(dir)).course;
      return api["course:mutate"](dir, "updateEntity", "course", { ...cur, [`${variant}BackgroundColorConfig`]: c });
    },
    /** A new background of both variants: mode "pattern" (drawn from the colours) or "model" (the image model by the rules + `extra`). */
    "course:backgroundGenerate": async (dir, { mode = "pattern", extra = "", colors = {}, lang, dimmed = "soft" } = {}) => {
      dir = await inRoot(dir);
      const [model, logo] = await Promise.all([readModel(dir), readLogo(dir).catch(() => null)]);
      if (mode === "model") {
        if (!setup?.images) throw new Error(L("Generování obrázků není k dispozici.", "Picture generation is not available."));
        setup.images.reset();
      }
      const r = await makeBackground({ dir, model, logo, images: setup?.images ?? null, mode, extra, colors, rules: mode === "model" ? await backgroundRules(dir) : [], lang, dimmed });
      if (!r.files) throw new Error(r.message);
      await api["course:mutate"](dir, "updateEntity", "course", withBackground((await readModel(dir)).course, r));
      return { ok: true, prompt: r.prompt ?? null, reused: Boolean(r.reused) };
    },
    /** The prompt the model would get (to show it before generating). */
    "course:backgroundPrompt": async (dir, extra, lang) => {
      dir = await inRoot(dir);
      const [model, logo] = await Promise.all([readModel(dir), readLogo(dir).catch(() => null)]);
      return backgroundPrompt(model, { rules: await backgroundRules(dir), colors: patternColors(model.course, logo), extra: String(extra ?? "").trim(), lang });
    },
    /** A background from a picture the author chooses: both variants made from it (`dimmed` "same": the picture itself). Null when nothing was chosen. */
    "course:backgroundPick": async (dir, { dimmed = "soft", variant = null } = {}) => {
      dir = await inRoot(dir);
      const file = await pickImage();
      if (!file) return null;
      if (!setup?.images?.backgroundFrom) throw new Error(L("Úprava obrázků není k dispozici.", "Picture editing is not available."));
      if (/\.svg$/i.test(file)) throw new Error(L("Pozadí musí být bitmapový obrázek (PNG, JPEG, WebP).", "The background must be a bitmap (PNG, JPEG, WebP)."));
      const rel = await importImage(dir, file);
      // one variant only (the author has a picture for it): taken as it is, the other variant stays
      if (variant === "full" || variant === "dimmed") {
        const r = await setup.images.backgroundFrom(dir, rel, { variants: [variant], soften: false });
        const cur = (await readModel(dir)).course;
        const color = r.colors[variant] ?? r.colors.full;
        const old = cleanColorConfig(cur?.[`${variant}BackgroundColorConfig`]);
        await api["course:mutate"](dir, "updateEntity", "course", withBackground(cur, { files: r.files, configs: { [variant]: configsFor({ fullColor: color, gradient: old?.gradient ?? null }).full } }));
        return { ok: true };
      }
      const r = await setup.images.backgroundFrom(dir, rel, { variants: dimmed === "same" ? ["full"] : undefined });
      const g = cleanColorConfig((await readModel(dir)).course?.fullBackgroundColorConfig)?.gradient ?? null;
      await api["course:mutate"](dir, "updateEntity", "course", withBackground((await readModel(dir)).course, sameDimmed({ files: r.files, configs: configsFor({ fullColor: r.colors.full, dimmedColor: r.colors.dimmed, gradient: g }) }, dimmed)));
      return { ok: true };
    },
    /** Takes over the background (pictures and colours) of another uuCourseKit course given by its address with ?bid=. */
    "course:backgroundCopy": async (dir, url) => {
      dir = await inRoot(dir);
      let src;
      try { src = parseCourseUri(url); } catch { throw new Error(L("Vložte adresu kurzu v uuCourseKit (…/uu-coursekit-maing02/…?bid=…).", "Paste the address of a course in uuCourseKit (…/uu-coursekit-maing02/…?bid=…).")); }
      if (!src.bid) throw new Error(L("Adresa kurzu musí obsahovat větev (?bid=…).", "The course address must name the branch (?bid=…)."));
      const r = await copyBackground(dir, { client: clientFor(src.baseUri), bid: src.bid });
      if (!r.files && !r.configs) throw new Error(L("Kurz nemá vlastní pozadí (obrázky ani barvy).", "The course has no background of its own (no pictures, no colours)."));
      await api["course:mutate"](dir, "updateEntity", "course", withBackground((await readModel(dir)).course, r));
      return { ok: true, source: r.source };
    },
    /** Removes the picture of `variant` (full | dimmed | both) on publish; with `undo` takes a new (or removed) one back. */
    "course:backgroundRemove": async (dir, variant = "both", undo = false) => {
      dir = await inRoot(dir);
      const cur = (await readModel(dir)).course;
      return api["course:mutate"](dir, "updateEntity", "course", withoutBackground(cur, variant, { undo: Boolean(undo) }));
    },
    // ---- study materials ----
    "sources:list": async (dir) => listSources(await inRoot(dir)),
    "sources:addFiles": async (dir) => {
      dir = await inRoot(dir);
      const files = await pickFiles();
      const added = [], failed = [];
      for (const f of files) { try { added.push(await (isPdf(f) ? addPdfSource : addFileSource)(dir, f)); } catch (e) { failed.push({ file: f, error: e.message }); } }
      return { added, failed };
    },
    /** Files dropped into the window (the chat): added as study materials like the picked ones. */
    "sources:addPaths": async (dir, paths) => {
      dir = await inRoot(dir);
      const added = [], failed = [];
      for (const f of (Array.isArray(paths) ? paths : []).filter((x) => typeof x === "string" && path.isAbsolute(x)).slice(0, 20)) {
        try { added.push(await (isPdf(f) ? addPdfSource : addFileSource)(dir, f)); } catch (e) { failed.push({ file: f, error: e.message }); }
      }
      if (added.length) emit("course:changed", { dir, keys: [] });
      return { added, failed };
    },
    /** The text of a material for the viewer (the whole extracted text, up to 2 MB). */
    "sources:read": async (dir, id) => readSource(await inRoot(dir), id, { limit: 2_000_000 }),
    /** Downloads a linked document again: a web page, or a uuBookKit book as an offline copy of its text (with the user's Plus4U sign-in). */
    "sources:refresh": async (dir, id) => refreshSource(await inRoot(dir), id),
    /** Opens the original: a file in its default app, a link in the browser. */
    "sources:open": async (dir, id) => {
      dir = await inRoot(dir);
      const src = (await listSources(dir)).find((s) => s.id === id);
      if (!src) throw new Error("The material does not exist.");
      if (src.url) return openUrl(src.url);
      const err = await openPath(sourceFile(dir, src));
      if (err) throw new Error(err);
      return true;
    },
    "sources:reveal": async (dir, id) => {
      dir = await inRoot(dir);
      const src = (await listSources(dir)).find((s) => s.id === id);
      reveal(src?.file ? sourceFile(dir, src) : path.join(dir, "sources"));
      return true;
    },
    "sources:addLink": async (dir, url, title, pages) => addLinkSource(await inRoot(dir), String(url ?? "").trim(), { title, pages: Array.isArray(pages) && pages.length ? pages.map(String).slice(0, 2000) : undefined }),
    /** What a link to a book or a document holds, before adding it: { kind, title, pages: [{ code, title, indent }] } (pages to pick). */
    "sources:preview": async (url) => {
      const u = String(url ?? "").trim(), kind = linkKind(u);
      if (kind === "bookkit") { const base = bookBase(u); if (!base) throw new Error(L("Neplatná adresa knihy uuBookKit.", "Not an address of a uuBookKit book.")); return { kind, ...(await previewBook(uuAppGet(base))) }; }
      if (kind === "managementkit") { const t = mkTarget(u); if (!t) throw new Error(L("Neplatná adresa dokumentu uuManagementKit.", "Not an address of a uuManagementKit document.")); return { kind, ...(await previewMkDocument(uuAppGet(t.base), { oid: t.oid })) }; }
      return { kind, title: u, pages: [] };
    },
    "sources:remove": async (dir, id) => { const d = await inRoot(dir), r = await removeSource(d, id); await removeMaterialPages(d, id).catch(() => { /* only pictures the agent looked at */ }); return r; },
    "sources:setCoverage": async (dir, lessonOid, ids) => { const r = await setCoverage(await inRoot(dir), lessonOid, ids); emit("course:changed", { dir, keys: [`lesson/${lessonOid}`] }); return r; },
    "course:rules": async (dir) => readFile(path.join(await inRoot(dir), RULES_FILE), "utf8").catch(() => ""),
    "course:setRules": async (dir, text) => { await writeFile(path.join(await inRoot(dir), RULES_FILE), String(text ?? ""), "utf8"); return true; },
    /** Rules of the course (scope "course", rules.md) or of all courses (scope "global", GLOBAL_RULES.md in the folder of the courses). */
    "rules:get": async (dir, scope) => (scope === "global" ? (await readGlobalRules(root)) || GLOBAL_TEMPLATE : (await readRules(await inRoot(dir))) || RULES_TEMPLATE),
    "rules:set": async (dir, scope, text) => { if (scope === "global") await writeGlobalRules(root, text); else await writeRules(await inRoot(dir), text); return true; },
    /** Changes (or, with empty text, deletes) a rule by its id: R-… of the course, G-… of all courses. */
    "rules:update": async (dir, id, text) => {
      const global = String(id).startsWith("G"), d = global ? null : await inRoot(dir);
      const md = global ? await readGlobalRules(root) : await readRules(d);
      const line = parseRules(md).find((l) => l.kind === "item" && l.id === id);
      if (!line) throw new Error(L(`Pravidlo ${id} neexistuje.`, `Rule ${id} does not exist.`));
      const next = editItem(md, line.i, String(text ?? ""));
      if (global) await writeGlobalRules(root, next); else await writeRules(d, next);
      return { id, content: next };
    },
    // sharing rules: a zip to send to another author, and importing such a zip (or an .md with rules)
    "rules:export": async (dir, scope, title) => {
      const text = scope === "global" ? await readGlobalRules(root) : await readRules(await inRoot(dir));
      const count = (text.match(/^\s*[-*]\s+\S/gm) ?? []).length;
      if (!count) throw new Error(L("Nejsou žádná pravidla k exportu.", "There are no rules to export."));
      const slug = String(title || (scope === "global" ? "vsechny-kurzy" : "kurz")).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 40);
      const dest = await saveFile({ title: L("Exportovat pravidla", "Export rules"), defaultPath: `${L("pravidla", "rules")}-${slug}-${new Date().toISOString().slice(0, 10)}.zip`, filters: [{ name: "ZIP", extensions: ["zip"] }] });
      if (!dest) return null;
      await writeFile(dest, await packRules({ scope, text, title, appVersion: appInfo().version ?? "" }));
      return { path: dest, count };
    },
    "rules:importRead": async (file) => {
      const f = file || await pickRulesFile();
      if (!f) return null;
      const info = await stat(f);
      if (info.size > 5 * 1024 * 1024) throw new Error(L("Soubor je na pravidla příliš velký.", "The file is too large for rules."));
      return { ...(await readRulesPackage(await readFile(f), path.basename(f))), name: path.basename(f) };
    },
    "rules:importApply": async (dir, { text, target, mode }) => {
      const global = target === "global", prefix = global ? "G" : "R";
      const d = global ? null : await inRoot(dir);
      const cur = global ? await readGlobalRules(root) : await readRules(d);
      let out, added, skipped = 0;
      if (mode === "replace") { out = renumber(text, prefix); added = (out.match(new RegExp(`\\b${prefix}-\\d+`, "g")) ?? []).length; }
      else ({ out, added, skipped } = mergeRules(cur || (global ? GLOBAL_TEMPLATE : RULES_TEMPLATE), text, prefix));
      if (global) await writeGlobalRules(root, out); else await writeRules(d, out);
      emit("rules:changed", { dir: d });
      return { added, skipped };
    },
    "rules:add": async (dir, scope, text, section) => (scope === "global" ? appendGlobalRule(root, text, section) : appendRule(await inRoot(dir), text, section)),
    /** What publishing would send now: { changes, ops, blocked }. Reads the branch, writes nothing. */
    "publish:preview": async (dir, resolutions, { full = false, only = null } = {}) => {
      dir = await inRoot(dir);
      if (publishing.has(dir)) throw new Error("Publishing is running: wait until it ends.");
      const project = await readProject(dir);
      const r = await previewPublish({ dir, client: clientFor(linkOf(project).baseUri), resolutions: resolutions ?? {}, full, only: Array.isArray(only) ? only.map(String) : null, onProgress: (p) => emit("publish:progress", { dir, ...p }) });
      return { changes: r.changes, ops: r.ops, blocked: r.blocked, warnings: r.warnings, target: project.course, tree: r.tree, selected: r.selected ?? null, added: r.added ?? [] };
    },
    /** Whether a publish of the course runs (the panel may have been left and opened again): { running, progress, last }. */
    "publish:status": async (dir) => { dir = await inRoot(dir); const p = publishing.get(dir); return { running: Boolean(p), progress: p?.progress ?? null, last: lastPublish.get(dir) ?? null }; },
    "publish:run": async (dir, resolutions, { full = false, only = null } = {}) => {
      dir = await inRoot(dir);
      // one publish of a course at a time: a second one would send the same operations again
      if (publishing.has(dir)) throw new Error("Publishing of this course is already running.");
      const state = { progress: null };
      publishing.set(dir, state);
      try {
        const r = await publishRun(dir, resolutions, (p) => { state.progress = p; emit("publish:progress", { dir, ...p }); }, { full: Boolean(full), only: Array.isArray(only) ? only.map(String) : null });
        lastPublish.set(dir, r);
        emit("publish:done", { dir, result: r });
        return r;
      } catch (e) {
        emit("publish:done", { dir, error: String(e?.message ?? e) });
        throw e;
      } finally { publishing.delete(dir); }
    },
    // ---- unpublished changes handed to another author through the attachments of the branch (changePack.mjs) ----
    /** The pack of changes in the branch: { remote, manifest, mine, taken, dismissed, local } (manifest without the content). */
    "changes:packState": async (dir) => {
      dir = await inRoot(dir);
      const c = linkOf(await readProject(dir)), ebc = ebcFor(c.baseUri, c.bid);
      const f = (await ebc.files()).get(packKey(c.bid)) ?? null, kept = await readPacks(dir);
      const logo = Boolean(await logoChanges(dir).catch(() => null)); // the logo is handed over too
      const local = await changesFor(dir, "unpublished").then((x) => x.changes.length + (logo ? 1 : 0), () => null);
      if (!f) return { remote: null, local, logo };
      let manifest = kept.cache?.binaryCode === f.binaryCode ? kept.cache.manifest : null;
      if (!manifest) { manifest = (await readPack((await ebc.getData(f.oid)).data)).manifest; await writePacks(dir, { ...kept, cache: { binaryCode: f.binaryCode, manifest } }); }
      const { items = [], ...m } = manifest; // eslint-disable-line no-unused-vars
      return { remote: { mts: f.binaryMts ?? f.sys?.mts ?? null }, manifest: { ...m, count: packCount(manifest) }, mine: kept.uploaded === f.binaryCode, taken: kept.taken === f.binaryCode, dismissed: kept.dismissed === f.binaryCode, local, logo };
    },
    /** Uploads the unpublished changes as a pack for another author (with a note), and the shared data (comments, review marks). */
    "changes:packUpload": async (dir, { note = "" } = {}) => {
      dir = await inRoot(dir);
      const c = linkOf(await readProject(dir)), ebc = ebcFor(c.baseUri, c.bid);
      const p = await packChanges(dir, { from: await whoAmI(), note });
      if (!p) throw new Error(L("Kurz nemá žádné nepublikované změny.", "The course has no unpublished changes."));
      const f = (await ebc.files()).get(packKey(c.bid)), binary = { data: p.buf, name: "changes.zip", type: "application/zip" };
      if (f) await ebc.update({ fileOid: f.oid, name: "changes.zip" }, binary); else await ebc.create({ searchKey: packKey(c.bid), name: "changes.zip" }, binary);
      const now = (await ebc.files()).get(packKey(c.bid));
      await writePacks(dir, { ...(await readPacks(dir)), uploaded: now?.binaryCode ?? null, cache: now ? { binaryCode: now.binaryCode, manifest: p.manifest } : null });
      let share = null;
      try { share = await api["share:upload"](dir); } catch (e) { share = { error: String(e?.message ?? e) }; }
      return { items: packCount(p.manifest), share };
    },
    /** What taking the pack over would do: the items with the action (apply | same | conflict) and both versions for the conflicts. */
    "changes:packPlan": async (dir) => {
      dir = await inRoot(dir);
      const c = linkOf(await readProject(dir)), ebc = ebcFor(c.baseUri, c.bid), f = (await ebc.files()).get(packKey(c.bid));
      if (!f) throw new Error(L("Ve větvi nejsou žádné předané změny.", "The branch has no handed-over changes."));
      const pack = await readPack((await ebc.getData(f.oid)).data);
      const remote = await readRemote(dir);
      return { manifest: { ...pack.manifest, items: undefined, count: packCount(pack.manifest) }, newerBase: Boolean(remote?.pulledAt && pack.manifest.basePulledAt && remote.pulledAt < pack.manifest.basePulledAt), items: (await planTake(dir, pack)).map((x) => (x.action === "conflict" ? x : { ...x, mine: undefined, theirs: undefined })) };
    },
    /** Takes the pack over (resolutions { key: "mine" | "theirs" } for the conflicts). */
    "changes:packTake": async (dir, resolutions = {}) => {
      dir = await inRoot(dir);
      const c = linkOf(await readProject(dir)), ebc = ebcFor(c.baseUri, c.bid), f = (await ebc.files()).get(packKey(c.bid));
      if (!f) throw new Error(L("Ve větvi nejsou žádné předané změny.", "The branch has no handed-over changes."));
      const pack = await readPack((await ebc.getData(f.oid)).data), from = pack.manifest?.from?.name;
      const r = await journaled(dir, "take", from ? L(`Převzetí změn od ${from}`, `Changes taken over from ${from}`) : L("Převzetí předaných změn", "Handed-over changes taken over"), () => applyPack(dir, pack, resolutions));
      await writePacks(dir, { ...(await readPacks(dir)), taken: f.binaryCode });
      history.clear?.(dir);
      emit("course:changed", { dir, keys: [] });
      return r;
    },
    "changes:packDismiss": async (dir) => {
      dir = await inRoot(dir);
      const c = linkOf(await readProject(dir)), f = (await ebcFor(c.baseUri, c.bid).files()).get(packKey(c.bid));
      if (f) await writePacks(dir, { ...(await readPacks(dir)), dismissed: f.binaryCode });
      return true;
    },
    // ---- the studio data shared through the attachments of the course branch (branchShare.mjs) ----
    "share:state": async (dir) => { dir = await inRoot(dir); const p = await readProject(dir); if (!p?.course?.bid) return null; const c = p.course; return shareState(dir, ebcFor(c.baseUri, c.bid), c.bid); },
    "share:upload": async (dir, { force = false } = {}) => {
      dir = await inRoot(dir);
      const c = linkOf(await readProject(dir)), model = await readModel(dir);
      const lang = model.course?.primaryLanguage ?? "cs";
      return uploadShared(dir, ebcFor(c.baseUri, c.bid), { bid: c.bid, force, courseName: lsiOf(model.course?.name, lang) || path.basename(dir) });
    },
    "share:download": async (dir, { force = false } = {}) => {
      dir = await inRoot(dir);
      const c = linkOf(await readProject(dir));
      const r = await downloadShared(dir, ebcFor(c.baseUri, c.bid), { bid: c.bid, force });
      if (r.ok) { emit("course:changed", { dir, keys: [] }); emit("rules:changed", { dir }); emit("notes:changed", { dir }); }
      return r;
    },
    /** After a download of the course: takes the shared data of the branch when nothing local is lost (branchShare.mjs autoTakeShared). */
    "share:auto": async (dir) => {
      dir = await inRoot(dir);
      const p = await readProject(dir);
      if (!p?.course?.bid) return null;
      const c = p.course;
      const r = await autoTakeShared(dir, ebcFor(c.baseUri, c.bid), c.bid);
      if (r.taken) { emit("course:changed", { dir, keys: [] }); emit("rules:changed", { dir }); emit("notes:changed", { dir }); }
      return r;
    },
    "share:dismiss": async (dir) => { dir = await inRoot(dir); const p = await readProject(dir); if (!p?.course?.bid) return null; const c = p.course; return dismissShared(dir, ebcFor(c.baseUri, c.bid), c.bid); },
    /**
     * Downloads the branch. { keepLocal: true, resolutions } keeps the local changes on top of it (sync.mjs): while a conflict is undecided
     * it returns { ok: false, blocked, changes } and writes nothing. Without keepLocal the working state becomes the branch.
     */
    "course:pull": async (dir, { keepLocal = false, resolutions = {} } = {}) => {
      dir = await inRoot(dir);
      if (publishing.has(dir)) throw new Error(L("Probíhá publikace: počkejte, až skončí.", "Publishing is running: wait until it ends."));
      const project = await readProject(dir), client = clientFor(linkOf(project).baseUri), onProgress = (p) => emit("pull:progress", { dir, ...p });
      const r = await journaled(dir, "pull", L("Stažení z uuCourseKitu", "Download from uuCourseKit"), () => (keepLocal ? pullKeepingLocal({ dir, client, resolutions: resolutions ?? {}, onProgress }) : pull({ dir, client, onProgress })));
      emit("course:logoChanged", { dir }); // the download refreshes the logo (and prunes its edits): the card and the switcher read it again
      return r;
    },
    /** What changed in uuCourseKit since the last download (sync.mjs remoteStatus): reads the branch, writes nothing. */
    "course:remoteStatus": async (dir) => {
      dir = await inRoot(dir);
      if (publishing.has(dir)) return null; // the publish downloads the branch itself
      const project = await readProject(dir);
      if (!project?.course?.bid || !(await readRemote(dir))) return null;
      return remoteStatus({ dir, client: clientFor(linkOf(project).baseUri) });
    },
    // ---- the journal of the course (journal.mjs): who changed what and when ----
    /**
     * Entries newest first ({ keys, source, by, until, limit }), each item with the lessons it is in now; with the names of the lessons and
     * the snapshots (milestones of the history) and who is asking (me).
     */
    "journal:list": async (dir, filter = {}) => {
      dir = await inRoot(dir);
      const [r, model, snapshots, me] = await Promise.all([readJournal(dir, filter ?? {}), readModel(dir), filter?.keys ? [] : listSnapshots(dir), whoAmI()]);
      const lessonsOf = (key) => { const [kind, oid] = key.split("/"), e = model[kind]?.[oid]; if (kind === "lesson") return [oid]; if (kind === "question") return (e?.usageList ?? []).filter((u) => u.type === "lesson").map((u) => u.oid); if (kind === "knowledgeCard") return e?.lessonOidList ?? []; return []; };
      const all = entityMap(model), hashes = new Map();
      const hashNow = (k) => { if (!hashes.has(k)) hashes.set(k, all[k] ? hashOf(all[k]) : null); return hashes.get(k); };
      // current: the item is now as this entry left it (nothing changed it since)
      const entries = r.entries.map((e) => ({ ...e, items: e.items.map((it) => ({ ...it, lessons: lessonsOf(it.key), exists: Boolean(all[it.key]), current: hashNow(it.key) === it.after })) }));
      const lessons = Object.fromEntries(Object.values(model.lesson).map((l) => [l.oid, l.name]));
      // the names of the parts of the course for the links in a diff ("<kind>/<oid>" and oid → { name }), as ChangeDiff takes them
      const names = {};
      for (const [k, e] of Object.entries(entityMap(model))) if (k !== "course") names[k] = names[k.split("/")[1]] = { name: e.name ?? null };
      return { entries, more: r.more, lessons, names, me, snapshots: snapshots.map(({ id, label, kind, createdAt }) => ({ id, label, kind, createdAt })) };
    },
    /** The id of the entry of a group (the changes of one request to the agent), or null. */
    "journal:groupEntry": async (dir, group) => {
      dir = await inRoot(dir);
      const r = await readJournal(dir, { limit: 5000 });
      return r.entries.find((e) => e.group === group)?.id ?? null;
    },
    /** The content of one item of an entry before and after it (for ChangeDiff), with the item now. */
    "journal:entry": async (dir, id, key) => {
      dir = await inRoot(dir);
      const e = await journalEntry(dir, id), it = e?.items.find((x) => x.key === key);
      if (!it) throw new Error(L("Záznam historie neexistuje.", "The history entry does not exist."));
      const [before, after] = await Promise.all([objectOf(dir, it.before), objectOf(dir, it.after)]);
      return { entry: { ...e, items: undefined }, item: it, before, after, now: entityMap(await readModel(dir))[key] ?? null };
    },
    /**
     * Puts items back as an entry had them: `which` "before" (undoes the change) or "after" (restores that version). Items changed since the
     * entry are not overwritten unless `force`: → { conflicts: [key] } with nothing written. A snapshot of the current state is made first
     * and the journal records the restore.
     */
    "journal:revert": async (dir, id, keys = null, { which = "before", force = false } = {}) => {
      dir = await inRoot(dir);
      const e = await journalEntry(dir, id);
      if (!e) throw new Error(L("Záznam historie neexistuje.", "The history entry does not exist."));
      const items = e.items.filter((it) => !keys || keys.includes(it.key));
      const map = entityMap(await readModel(dir)), hashNow = (k) => (map[k] ? hashOf(map[k]) : null);
      // the state the entry left: whatever differs now was changed later (by anybody)
      const conflicts = items.filter((it) => hashNow(it.key) !== it.after).map((it) => it.key);
      if (conflicts.length && !force && which === "before") return { conflicts, restored: 0 };
      const write = {};
      for (const it of items) {
        const h = which === "after" ? it.after : it.before, body = await objectOf(dir, h);
        if (h && !body) throw new Error(L("Obsah této verze už historie nemá (byl uklizen).", "The history no longer has the content of this version (it was pruned)."));
        if (hashNow(it.key) !== h) write[it.key] = body;
      }
      if (!Object.keys(write).length) return { conflicts: [], restored: 0 };
      await createSnapshot(dir, { kind: "before-restore", label: `before restore from history ${e.at.slice(0, 16)}` });
      const when = new Date(e.at).toLocaleString(L("cs-CZ", "en-GB"), { dateStyle: "short", timeStyle: "short" });
      const what = e.label ? (which === "after" ? L(`Obnova verze z ${when} (${e.label})`, `Restore of the version of ${when} (${e.label})`) : L(`Vrácení změny „${e.label}“ (${when})`, `Change “${e.label}” undone (${when})`)) : L(`Obnova z historie (${when})`, `Restore from history (${when})`);
      const before = {};
      for (const [k, body] of Object.entries(write)) {
        const [kind, oid] = k.split("/");
        before[k] = map[k] ?? null;
        if (body) await writeEntity(dir, kind, body); else if (kind !== "course") await deleteEntity(dir, kind, oid);
      }
      await journal(dir, { source: "restore", label: what, before, after: write });
      history.clear?.(dir); // undo would not know these writes
      emit("course:changed", { dir, keys: Object.keys(write) });
      return { conflicts: [], restored: Object.keys(write).length };
    },
    "snapshots:list": async (dir) => listSnapshots(await inRoot(dir)),
    "snapshots:create": async (dir, label) => createSnapshot(await inRoot(dir), { label, kind: "manual" }),
    /** Diff of snapshot `from` to `to` (a snapshot id, or "working" for the current state). */
    /**
     * The changes of a scope with the content before and after (changes.mjs), in the order of the course: each with the lessons it is in
     * and whether it is reviewed (a review mark of this very content; for a removed item, a mark of its removal).
     */
    "changes:list": async (dir, scope = "unpublished") => {
      dir = await inRoot(dir);
      const r = await changesFor(dir, scope), model = await readModel(dir), marks = await readMarks(dir), me = await whoAmI();
      // reviewed by this person (also a mark made without a sign-in on this computer) or by a colleague
      const mine = (by) => (by?.uuIdentity ? by.uuIdentity === me.uuIdentity : !me.uuIdentity || !by);
      const order = new Map(lessonOrder(model).map((l, i) => [l.oid, i]));
      const lessonsOf = (c) => { const e = c.after ?? c.before; if (c.kind === "lesson") return [c.oid]; if (c.kind === "question") return (e?.usageList ?? []).filter((u) => u.type === "lesson").map((u) => u.oid); if (c.kind === "knowledgeCard") return e?.lessonOidList ?? []; return []; };
      const RANK = { course: 0, block: 1, topic: 2, lesson: 3, knowledgeCard: 4, question: 4, test: 9 };
      const changes = r.changes.map((c) => {
        const lessons = lessonsOf(c), m = marks[c.key];
        const reviewed = Boolean(m && fpMatches(m.fp, c.after ?? null));
        const pos = c.after && c.kind !== "lesson" && lessons[0] ? (model.lesson[lessons[0]]?.itemList ?? []).findIndex((it) => it.oid === c.oid) : -1;
        return { ...c, lessons, reviewed, ...(reviewed ? { reviewedAt: m.at ?? null, reviewedBy: m.by ?? null, reviewedByMe: mine(m.by) } : {}), sort: [order.get(lessons[0]) ?? 1e6, RANK[c.kind] ?? 5, pos] };
      }).sort((a, b) => a.sort[0] - b.sort[0] || a.sort[1] - b.sort[1] || a.sort[2] - b.sort[2]).map(({ sort, ...c }) => c);
      const count = (ch) => changes.filter((c) => c.change === ch).length;
      // the logo of the course is no entity: its unpublished edit goes apart, uuCourseKit's logo before, the edited one after
      const lc = scope === "unpublished" ? await logoChanges(dir).catch(() => null) : null;
      const server = lc ? await readServerLogo(dir) : null;
      const logo = lc ? { fields: lc.fields, before: { ...server, imageUrl: server?.imageUri ?? null }, after: await readLogo(dir) } : null;
      return { ...r, changes, logo, counts: { total: changes.length, added: count("added"), removed: count("removed"), changed: count("changed"), reviewed: changes.filter((c) => c.reviewed).length, reviewedByMe: changes.filter((c) => c.reviewed && c.reviewedByMe).length, reviewedByOthers: changes.filter((c) => c.reviewed && !c.reviewedByMe).length } };
    },
    /** What the last download brought is gone through: no longer offered in the branch line and the Report. */
    "changes:incomingSeen": async (dir) => { dir = await inRoot(dir); const r = await markIncomingSeen(dir); emit("course:changed", { dir, keys: [] }); return { seenAt: r?.seenAt ?? null }; },
    "snapshots:diff": async (dir, from, to = "working") => {
      dir = await inRoot(dir);
      const load = (id) => (id === "working" ? readModel(dir) : readSnapshotModel(dir, id));
      return diffModels(await load(from), await load(to));
    },
    "snapshots:restore": async (dir, id, keys) => {
      dir = await inRoot(dir);
      const s = (await listSnapshots(dir)).find((x) => x.id === id);
      const when = s ? new Date(s.createdAt).toLocaleString(L("cs-CZ", "en-GB"), { dateStyle: "short", timeStyle: "short" }) : id.slice(0, 16);
      return journaled(dir, "restore", L(`Obnova z verze ${s?.label ? `„${s.label}“ ` : ""}(${when})`, `Restore from version ${s?.label ? `“${s.label}” ` : ""}(${when})`), () => restoreEntities(dir, id, keys));
    },
    // ---- an offline backup of the whole course (backup.mjs): content, pictures, sources, versions, history, chats ----
    /**
     * Exports the course into a file the author picks. First the pictures of uuCourseKit that were never looked at are downloaded
     * (download: false skips it; offline or signed out, the export goes on and says what is missing). → null when cancelled.
     */
    "backup:export": async (dir, { download = true } = {}) => {
      dir = await inRoot(dir);
      const project = await readProject(dir), model = await readModel(dir);
      const dest = await saveFile({ title: L("Exportovat zálohu kurzu", "Export a backup of the course"), defaultPath: backupFileName(project.name || path.basename(dir)), filters: [{ name: L("Záloha kurzu", "Course backup"), extensions: [BACKUP_EXT] }] });
      if (!dest) return null;
      const progress = (p) => emit("backup:progress", { dir, ...p });
      const refs = remoteImages(model), missing = [];
      for (const r of refs) if (!(await isCached(dir, r.fileOid))) missing.push(r);
      const failed = [];
      if (missing.length && download && project.course?.bid) {
        const client = clientFor(linkOf(project).baseUri), bid = linkOf(project).bid;
        const get = (r) => cachedImage(dir, r.fileOid, () => (r.scope === "branch" ? client.getBranchFile(bid, r.fileOid) : client.getEntityFile(r.kind, bid, r.oid, r.fileOid)));
        let done = 0;
        progress({ step: "images", done, total: missing.length });
        // the first one alone: offline or without a sign-in all would fail the same way
        try { await get(missing[0]); } catch (e) { failed.push(...missing.map((r) => ({ ...r, error: String(e?.message ?? e) }))); }
        if (!failed.length) {
          progress({ step: "images", done: ++done, total: missing.length });
          const queue = missing.slice(1);
          await Promise.all(Array.from({ length: 4 }, async () => {
            for (let r = queue.shift(); r; r = queue.shift()) {
              try { await get(r); } catch (e) { failed.push({ ...r, error: String(e?.message ?? e) }); }
              progress({ step: "images", done: ++done, total: missing.length });
            }
          }));
        }
      } else failed.push(...missing.map((r) => ({ ...r, error: project.course?.bid ? "not downloaded" : L("kurz není propojený s uuCourseKit", "the course is not linked to uuCourseKit") })));
      const r = await exportBackup(dir, dest, { appVersion: appInfo().version ?? "", missingImages: failed, onProgress: progress });
      progress({ step: "done" });
      return { path: dest, ...r, images: refs.length, downloaded: missing.length - failed.length };
    },
    /** Shows an exported backup in Finder / Explorer. */
    "backup:reveal": async (file) => { if (typeof file !== "string" || !file.endsWith(`.${BACKUP_EXT}`)) throw new Error("Not a backup file."); reveal(file); return true; },
    /** A backup to restore: picked by the author (or `file`), with what it holds and the courses linked to the same branch. */
    "backup:inspect": async (file) => {
      const f = typeof file === "string" && file ? file : await pickBackup();
      if (!f) return null;
      const b = await readBackup(f);
      const list = await listProjects(root), link = b.manifest.course;
      const same = link?.bid ? list.filter((p) => p.course?.bid === link.bid && p.course?.awid === link.awid) : [];
      // every course with a download (linked, or restored without its link): the content of the backup can go into any of them (mode "content")
      const all = list.filter((p) => p.course?.bid || p.pulledAt);
      return { file: f, ...backupSummary(b), matches: same.map((p) => ({ dir: p.dir, name: p.name })), projects: all.map((p) => ({ dir: p.dir, name: p.name, linked: Boolean(p.course?.bid) })) };
    },
    /**
     * Restores a backup. mode "new": a new course project (name); "replace": the whole course `dir` of the same branch (its current
     * state is backed up into <root>/.backups first); "content": the content of the backup into any course `dir` with a download;
     * "version": into any course `dir` as a version the Versions tab compares and restores item by item (a backup of another course
     * with new local ids). → { mode, dir, name, … }.
     */
    "backup:restore": async (file, { mode = "new", dir = null, name = "", link = "same", courseUrl = "" } = {}) => {
      if (typeof file !== "string" || !file) throw new Error(L("Není vybraný soubor zálohy.", "No backup file is chosen."));
      if (mode === "replace") {
        dir = await inRoot(dir);
        if (agents.busy?.(dir)) throw new Error(L("Agent v tomto kurzu právě pracuje: počkejte, až skončí, nebo ho zastavte.", "The agent is working in this course: wait until it ends or stop it."));
        if (audits.running?.(dir)) throw new Error(L("V kurzu běží kontrola: počkejte, až skončí, nebo ji zastavte.", "A check of the course is running: wait until it ends or stop it."));
        if (publishing.has(dir)) throw new Error(L("Kurz se právě publikuje: počkejte, až publikace skončí.", "The course is being published: wait until publishing ends."));
        const r = await replaceProject({ root, dir, file, appVersion: appInfo().version ?? "" });
        history.clear?.(dir); // undo would write the replaced content back
        emit("course:changed", { dir, keys: [] }); emit("rules:changed", { dir }); emit("notes:changed", { dir }); emit("journal:changed", { dir });
        return { mode, ...r };
      }
      if (mode === "content") {
        // the content of a backup of any course into this course (its link and name stay): the next publish creates it in the branch
        dir = await inRoot(dir);
        if (agents.busy?.(dir)) throw new Error(L("Agent v tomto kurzu právě pracuje: počkejte, až skončí, nebo ho zastavte.", "The agent is working in this course: wait until it ends or stop it."));
        if (audits.running?.(dir)) throw new Error(L("V kurzu běží kontrola: počkejte, až skončí, nebo ji zastavte.", "A check of the course is running: wait until it ends or stop it."));
        if (publishing.has(dir)) throw new Error(L("Kurz se právě publikuje: počkejte, až publikace skončí.", "The course is being published: wait until publishing ends."));
        const r = await importContent({ root, dir, file, appVersion: appInfo().version ?? "" });
        history.clear?.(dir); // undo would mix the two courses: the previous state is the version "before restore" and the safety backup
        emit("course:changed", { dir, keys: [] }); emit("rules:changed", { dir }); emit("journal:changed", { dir });
        return { mode, ...r };
      }
      if (mode === "version") {
        dir = await inRoot(dir);
        const snap = await importAsSnapshot(dir, file);
        emit("course:changed", { dir, keys: [] });
        return { mode, dir, name: (await readProject(dir))?.name ?? path.basename(dir), snapshot: snap };
      }
      // link "same": the branch of the backup; "none": not linked (the author links it later); "other": linked with `courseUrl` right away
      // (never a second course linked with a branch the app has a course of: checked before anything is restored)
      if (link === "same") await notLinkedYet((await readBackup(file)).manifest.course);
      if (link === "other") { let c = null; try { c = parseCourseUri(courseUrl); } catch { /* projects:link says so */ } if (c) await notLinkedYet(c); }
      const r = await restoreAsProject({ root, file, name, linked: link === "same" });
      if (link !== "other") return { mode: "new", ...r };
      try {
        const l = await api["projects:link"](r.dir, { courseUrl, name });
        return { ...r, ...l, mode: "new", linkMode: l.mode, warnings: [...r.warnings, ...(l.warnings ?? [])] };
      } catch (e) {
        return { mode: "new", ...r, linkError: e.message, warnings: [...r.warnings, L(`Kurz je vytvořený, ale propojení se nepodařilo (${e.message}). Propojte ho později (Propojit s uuCourseKit).`, `The course is created, but linking failed (${e.message}). Link it later (Link with uuCourseKit).`)] };
      }
    },
  };
  return api;
}
