// What the window may ask the main process for (exposed through preload.cjs as window.studio). Kept free of Electron so it can be tested.
// Every project path the window sends is checked to lie inside the projects folder.
import { L } from "./uiLang.mjs";
import { reviewState, setReviewed } from "./review.mjs";
import { readLogo } from "./courseLogo.mjs";
import { realpath } from "node:fs/promises";
import { listProjects, createProject, projectsRoot } from "./projects.mjs";
import { parseCourseUri } from "./courseUri.mjs";
import { importImage, readAsset, toDataUrl, cachedImage } from "./assets.mjs";
import path from "node:path";
import { readFile, writeFile, stat, mkdir } from "node:fs/promises";
import { readModel, readProject, readRemote, writeEntity, deleteEntity, RULES_FILE } from "./courseStore.mjs";
import * as Edit from "./courseModel/edit.mjs";
import { hashOf } from "./courseModel/normalize.mjs";
import { courseTree, entityMap } from "./courseModel/normalize.mjs";
import { validateEntity } from "./courseModel/schemas.mjs";
import { listSnapshots, createSnapshot, readSnapshotModel, diffModels, restoreEntities } from "./snapshots.mjs";
import { pull, localChanges } from "./sync/pull.mjs";
import { previewPublish, publishCourse } from "./sync/publish.mjs";
import { createCourseKitClient } from "./courseKitClient.mjs";
import { linkKind, listSources, addFileSource, addLinkSource, removeSource, setCoverage, readSource, refreshLinkSource, sourceFile, saveSourceText } from "./sources.mjs";
import { bookBase, downloadBook, previewBook, mkTarget, downloadMkDocument, previewMkDocument } from "./bookDownload.mjs";
import { createAgentSessions } from "./agentSession.mjs";
import { createHistory } from "./history.mjs";
import { topicPrompt, styleRules } from "./imagePrompt.mjs";
import { saveChatImages, readChatImage } from "./attachments.mjs";
import { packRules, readRulesPackage, mergeRules, renumber } from "./rulesShare.mjs";
import { readRules, writeRules, readGlobalRules, writeGlobalRules, appendRule, appendGlobalRule, TEMPLATE as RULES_TEMPLATE, GLOBAL_TEMPLATE } from "./rules.mjs";
import { parseRules, editItem } from "../renderer/src/rulesDoc.js";
import { listAgents, readLimits } from "@uun/uustudio-core";

/**
 * auth: { status(), login(), logout(), tokenFor(uri, { interactive }) } (plus4uAuth of the core)
 * emit(channel, payload): sends an event to the window (pull progress)
 */
const MUTATIONS = new Set(["setStates", "addBlock", "addTopic", "addLesson", "addCard", "addQuestion", "linkItem", "unlinkItem", "move", "reparent", "removeStructure", "updateEntity"]);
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
    default: return L("Změna", "Change");
  }
}

/** GET of a uuCmd of any Plus4U application with the user's token. */
/** Set by createApi: the agent adds a link (uuBookKit, uuManagementKit, web) and the app downloads it with the author's sign-in. */
let linkFetcher = null;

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

export function createApi({ photoDir = null, auth, emit = () => {}, reveal = () => {}, appInfo = () => ({}), checkUpdate = async () => ({ status: "off" }), openRelease = () => false, openPath = async () => "", openUrl = () => false, setup = null, pickFiles = async () => [], pickImage = async () => null, pickRulesFile = async () => null, saveFile = async () => null, agents = createAgentSessions({ emit, images: setup?.images ?? null, fetchLink: (...a) => linkFetcher?.(...a) }), agentList = listAgents, limits = readLimits, root = projectsRoot(), clientFor = (baseUri) => createCourseKitClient({ baseUri, token: async () => { const t = await auth.tokenFor(baseUri, { interactive: true }); return typeof t === "string" ? t : t.access; } }) }) {
  const uuAppGet = uuAppGetter(auth, emit);
  /** Downloads a linked material (web page, uuBookKit book, uuManagementKit document) into the sources of the course. */
  async function refreshSource(dir, id) {
    const src = (await listSources(dir)).find((s) => s.id === id);
    if (!src) throw new Error("The material does not exist.");
    if (src.kind === "web") return refreshLinkSource(dir, id);
    const onProgress = (p) => emit("sources:progress", { dir, id, ...p });
    let r;
    if (src.kind === "managementkit") {
      const t = mkTarget(src.url);
      if (!t) throw new Error("Not an address of a uuManagementKit document.");
      r = await downloadMkDocument(uuAppGet(t.base), { oid: t.oid, onProgress, only: src.pages });
    } else {
      const base = bookBase(src.url);
      if (!base) throw new Error("Not an address of a uuBookKit book.");
      r = await downloadBook(uuAppGet(base), { onProgress, only: src.pages });
    }
    if (!r.pages) throw new Error(r.failed[0]?.error ?? "The book has no pages that could be read.");
    const keepTitle = src.title && src.title !== src.url;
    const saved = await saveSourceText(dir, id, r.text, { title: keepTitle ? src.title : r.title, pages: r.pages, failedPages: r.failed.length, truncated: r.truncated || undefined });
    emit("course:changed", { dir, keys: [] });
    return saved;
  }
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

  async function openCourse(dir) {
    dir = await inRoot(dir);
    const [project, model, remote] = await Promise.all([readProject(dir), readModel(dir), readRemote(dir)]);
    const tree = courseTree(model);
    const counts = Object.fromEntries(Object.entries(model).filter(([k]) => k !== "course").map(([k, v]) => [k, Object.keys(v).length]));
    const invalid = Object.entries(entityMap(model)).filter(([k, e]) => !validateEntity(k.split("/")[0], e).ok).map(([k]) => k);
    const tests = Object.values(model.test).map((t) => ({ oid: t.oid, name: t.name, category: t.category ?? null, state: t.state ?? null }));
    const states = Edit.stateSummary(model);
    const lessons = tree.blocks.flatMap((b) => b.topics.flatMap((t) => t.lessons.map((l) => ({ oid: l.oid, name: l.name }))));
    return { dir, project, course: model.course, tree, tests, lessons, counts, states, remote: remote ? { pulledAt: remote.pulledAt, bid: remote.bid, branch: remote.branch, courseName: remote.courseName } : null, localChanges: remote ? localChanges(model, remote) : [], invalid };
  }

  const api = {
    "app:info": async () => ({ root, ...appInfo() }),
    /** A newer release on GitHub: { status: "available", version, url, asset } | { status: "current" | "off" | "error" }. */
    "app:checkUpdate": () => checkUpdate(),
    /** Opens a page or an installer of the GitHub repository of the app in the browser (nothing else). */
    "app:openRelease": (url) => openRelease(url),
    "account:status": () => auth.status(),
    "account:login": () => auth.login(),
    "account:logout": () => auth.logout(),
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
    /** The name of a course and its branch from its address (for the name of a new project). */
    "projects:peek": async (courseUrl) => {
      const c = parseCourseUri(courseUrl);
      const r = await clientFor(c.baseUri).loadBranch(c.bid);
      const d = r?.data ?? {}, cfg = d.branchConfig?.data ?? {};
      const lang = cfg.primaryLanguage ?? cfg.languages?.[0] ?? "cs";
      const pick = (v) => (v && typeof v === "object" ? v[lang] || Object.values(v).find(Boolean) || "" : v || "");
      return { courseName: pick(cfg.name), branchName: pick(d.name), branchCode: d.code ?? null, primaryLanguage: lang };
    },
    "projects:create": ({ name, courseUrl }) => createProject({ root, name, courseUrl }),
    "course:open": (dir) => openCourse(dir),
    /** The review: { [key]: "ok" | "changed" } of what the author marked as reviewed. */
    "review:get": async (dir) => { dir = await inRoot(dir); return reviewState(dir, entityMap(await readModel(dir))); },
    "review:set": async (dir, key, ok) => {
      dir = await inRoot(dir);
      const e = entityMap(await readModel(dir))[key];
      if (!e) throw new Error(`Not found: ${key}`);
      await setReviewed(dir, key, e, Boolean(ok));
      return reviewState(dir, entityMap(await readModel(dir)));
    },
    "course:logo": async (dir) => readLogo(await inRoot(dir)).catch(() => null),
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
      const after = entityMap(model);
      const changed = Object.keys(after).filter((k) => before[k] !== hashOf(after[k]));
      const removed = Object.keys(before).filter((k) => !(k in after));
      const prev = entityMap(await readModel(dir)); // the entities as they were (the model above was changed in place)
      for (const k of changed) { const [kind] = k.split("/"); await writeEntity(dir, kind, after[k]); }
      for (const k of removed) { const [kind, oid] = k.split("/"); await deleteEntity(dir, kind, oid); }
      const touched = [...changed, ...removed];
      history.record(dir, changeLabel(op, args), Object.fromEntries(touched.map((k) => [k, prev[k] ?? null])), Object.fromEntries(touched.map((k) => [k, after[k] ?? null])));
      const issues = Object.fromEntries(changed.map((k) => [k, validateEntity(k.split("/")[0], after[k])]).filter(([, v]) => !v.ok).map(([k, v]) => [k, v.issues]));
      return { result, changed, removed, issues };
    },
    "course:undo": (dir) => travel(dir, "undo"),
    "course:redo": (dir) => travel(dir, "redo"),
    "course:history": async (dir) => history.state(await inRoot(dir)),
    // ---- the agent ----
    /** Screenshots pasted into the chat: saved for the agent, which opens them with Read. */
    "chat:saveImages": async (dir, items) => saveChatImages(await inRoot(dir), items),
    "chat:readImage": async (dir, rel) => readChatImage(await inRoot(dir), rel),
    "agent:models": (refresh) => agentList({ refresh: Boolean(refresh) }),
    "agent:limits": (provider, refresh) => limits(provider === "codex" ? "codex" : "claude", { refresh: Boolean(refresh) }),
    "agent:chats": async (dir) => agents.chats(await inRoot(dir)),
    "agent:newChat": async (dir) => agents.newChat(await inRoot(dir)),
    "agent:switchChat": async (dir, id) => agents.switchChat(await inRoot(dir), id),
    "agent:plans": async (dir) => agents.plans(await inRoot(dir)),
    "agent:deleteChat": async (dir, id) => agents.deleteChat(await inRoot(dir), id),
    "agent:saveEntries": async (dir, id, entries) => agents.saveEntries(await inRoot(dir), id, entries),
    /** Runs the request; the answer comes as agent:event events. Resolves when the agent has finished. */
    "agent:send": async (dir, req) => agents.send(await inRoot(dir), req ?? {}),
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
      const client = clientFor(project.course.baseUri);
      return toDataUrl(await cachedImage(dir, fileOid, () => client.getEntityFile(kind, project.course.bid, oid, fileOid)));
    },
    // ---- study materials ----
    "sources:list": async (dir) => listSources(await inRoot(dir)),
    "sources:addFiles": async (dir) => {
      dir = await inRoot(dir);
      const files = await pickFiles();
      const added = [], failed = [];
      for (const f of files) { try { added.push(await addFileSource(dir, f)); } catch (e) { failed.push({ file: f, error: e.message }); } }
      return { added, failed };
    },
    /** Files dropped into the window (the chat): added as study materials like the picked ones. */
    "sources:addPaths": async (dir, paths) => {
      dir = await inRoot(dir);
      const added = [], failed = [];
      for (const f of (Array.isArray(paths) ? paths : []).filter((x) => typeof x === "string" && path.isAbsolute(x)).slice(0, 20)) {
        try { added.push(await addFileSource(dir, f)); } catch (e) { failed.push({ file: f, error: e.message }); }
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
    "sources:remove": async (dir, id) => removeSource(await inRoot(dir), id),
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
    "publish:preview": async (dir, resolutions) => {
      dir = await inRoot(dir);
      const project = await readProject(dir);
      const r = await previewPublish({ dir, client: clientFor(project.course.baseUri), resolutions: resolutions ?? {}, onProgress: (p) => emit("publish:progress", { dir, ...p }) });
      return { changes: r.changes, ops: r.ops, blocked: r.blocked, warnings: r.warnings, target: project.course };
    },
    "publish:run": async (dir, resolutions) => {
      dir = await inRoot(dir);
      const project = await readProject(dir);
      const r = await publishCourse({ dir, client: clientFor(project.course.baseUri), resolutions: resolutions ?? {}, onProgress: (p) => emit("publish:progress", { dir, ...p }) });
      emit("course:changed", { dir, keys: [] });
      return r;
    },
    "course:pull": async (dir) => {
      dir = await inRoot(dir);
      const project = await readProject(dir);
      return pull({ dir, client: clientFor(project.course.baseUri), onProgress: (p) => emit("pull:progress", { dir, ...p }) });
    },
    "snapshots:list": async (dir) => listSnapshots(await inRoot(dir)),
    "snapshots:create": async (dir, label) => createSnapshot(await inRoot(dir), { label, kind: "manual" }),
    /** Diff of snapshot `from` to `to` (a snapshot id, or "working" for the current state). */
    "snapshots:diff": async (dir, from, to = "working") => {
      dir = await inRoot(dir);
      const load = (id) => (id === "working" ? readModel(dir) : readSnapshotModel(dir, id));
      return diffModels(await load(from), await load(to));
    },
    "snapshots:restore": async (dir, id, keys) => restoreEntities(await inRoot(dir), id, keys),
  };
  return api;
}
