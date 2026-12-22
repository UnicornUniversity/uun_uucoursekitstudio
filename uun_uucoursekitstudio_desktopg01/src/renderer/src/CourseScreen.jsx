// A course: the layout of the dashboard of uu5Mock Studio — the sidebar holds the course tree, the pane the header (pull, account)
// and the content (overview, detail of the selected item, versions).
import React from "react";
import { useState, useEffect, useCallback, useRef } from "uu5g05";
import { call, on, lsiText, formatTs, KIND_LABEL, useMenuAction } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import AccountButton from "@uun/uustudio-ui/AccountButton.jsx";
import CourseTree, { matchesFilter } from "./CourseTree.jsx";
import CourseSearch from "./CourseSearch.jsx";
import OverviewDashboard from "./OverviewDashboard.jsx";
import AuditView from "./AuditView.jsx";
import TestsView from "./TestsView.jsx";
import { CourseEditor, StructureEditor, LessonEditor, CardEditor, QuestionEditor, TestEditor, EditorCrumbs } from "./editors.jsx";
import SnapshotsPanel from "./SnapshotsPanel.jsx";
import { ExportBackupDialog, RestoreBackupDialog } from "./BackupDialogs.jsx";
import { LinkCourseDialog } from "./CourseLink.jsx";
import HistoryView from "./HistoryView.jsx";
import RulesDialog from "./RulesDialog.jsx";
import PlanCanvas from "@uun/uustudio-ui/PlanCanvas.jsx";
import { flushPendingEdits } from "@uun/uustudio-ui/pendingEdits.js";
import ChatPanel from "@uun/uustudio-ui/ChatPanel.jsx";
import { courseChatProfile } from "./chatProfile.js";
import { coursePlanModel } from "./CoursePlanStructure.jsx";
import SourcesPanel from "./SourcesPanel.jsx";
import { ShareOffer } from "./ShareData.jsx";
import { TakeOffer } from "./ChangePack.jsx";
import PublishPanel from "./PublishPanel.jsx";
import { SyncDialog } from "./SyncDialog.jsx";
import StructureView from "./StructureView.jsx";
import StatesView from "./StatesView.jsx";
import GraphicsView from "./GraphicsView.jsx";
import { logoFieldLabels } from "./LogoCard.jsx";
import { iconProps } from "./logoProps.js";
import { stateLabel } from "@uun/uustudio-ui/states.jsx";
import CoursePreview, { reviewPlaceKey } from "./CoursePreview.jsx";
import ChangeReview from "./ChangeReview.jsx";
import { useNotes } from "./structureNotes.js";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import { useAgentAvailable } from "@uun/uustudio-ui/agentAvailability.js";
import UpdateStrips from "@uun/uustudio-ui/UpdateStrips.jsx";
import { ProjectDirContext } from "@uun/uustudio-ui/inlineImage.js";

/** What the agent is asked to do with a guide the author gave for the rules. */
const guideMessage = (id, title, scope) => t(
  `Přečti celou příručku „${title}“ (studijní materiál ${id}; nástrojem source_read po částech, dokud nepřečteš vše) a navrhni z ní pravidla pro tvorbu kurzů se scope '${scope}' (blok course-rules). Nic nezapisuj ani neměň; pravidla zapíše aplikace podle mého výběru.`,
  `Read the whole guide “${title}” (study material ${id}; with source_read, part by part, until you have read all of it) and propose rules for creating courses from it with scope '${scope}' (a course-rules block). Do not record or change anything; the app records the rules I pick.`,
);

const STEP_LABEL = { branch: t("Načítám větev", "Loading branch"), structure: t("Načítám strukturu", "Loading structure"), lessons: t("Načítám lekce", "Loading lessons"), tests: t("Načítám testy", "Loading tests"), logo: t("Načítám logo", "Loading the logo"), images: t("Stahuji obrázky", "Downloading pictures"), write: t("Ukládám", "Saving"), done: t("Hotovo", "Done") };

export default function CourseScreen({ project, account, onAccountChange, onSettings, onBack, onOpenProject, onNewProject, onReplaced }) {
  const { dir } = project;
  const [course, setCourse] = useState(null);
  const [selected, setSelected] = useState(null); // course | rules | block/… | topic/… | lesson/… | test/…
  const [item, setItem] = useState(null); // a card or question opened from a lesson: { key, lessonOid }
  const [tab, setTabNow] = useState(project.openTab ?? "overview");
  // leaving an editor: what its section editor (uuEcc) still holds is given out first, so the draft saves it (pendingEdits.js)
  const setTab = (v) => { flushPendingEdits().then(() => setTabNow(v)); };
  useEffect(() => { if (project.openTab) setTab(project.openTab); }, [project]); // a backup restored as a version opens Versions
  const [backup, setBackup] = useState(null); // "export" | "import" (a backup of this branch as a version)
  const [linking, setLinking] = useState(false); // Propojit s uuCourseKit… of a course not linked
  const [histFocus, setHistFocus] = useState(null); // the history opened at something: { unpublished } | { group } (an agent's request)
  const openHistory = (focus = null) => { setHistFocus({ ...(focus ?? {}), n: Date.now() }); setTab("history"); };
  const [lang, setLang] = useState(null);
  const [planHandle, setPlanHandle] = useState(null); // the plan of the agent open over the canvas (ChatPanel owns it)
  const [projMenu, setProjMenu] = useState(null); // the course switcher: list of the courses
  const [courseMenu, setCourseMenu] = useState(false); // Kurz ▾: settings, rules, materials, versions, uuCourseKit
  useEffect(() => {
    if (!projMenu && !courseMenu) return;
    const close = (e) => { if (!e.target.closest?.("#projpick,#projinfow")) { setProjMenu(null); setCourseMenu(false); } };
    const esc = (e) => { if (e.key === "Escape") { setProjMenu(null); setCourseMenu(false); } };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [projMenu, courseMenu]);
  const [srcCount, setSrcCount] = useState(null);
  const toggleProj = async () => {
    if (projMenu) return setProjMenu(null);
    call("sources:list", dir).then((l) => setSrcCount(l.length), () => {});
    setProjMenu(await call("projects:list").catch(() => []));
  };
  /** An item of the course menu: the plan and the preview over the canvas step aside so what it opens is seen. */
  const courseDo = (fn) => () => { setProjMenu(null); planHandle?.close(); setPreviewOpen(false); fn(); };
  const menuDo = (fn) => () => { setCourseMenu(false); fn(); };
  const narrow = () => (document.getElementById("dash-pane")?.offsetWidth ?? 9999) < 820; // the tree floats over the content there
  const [planReq, setPlanReq] = useState(null); // open this plan: { chatId, index }
  const [waiting, setWaiting] = useState(null); // the newest proposed plan of the course (of any chat)
  const refreshPlans = useCallback(() => call("agent:plans", dir).then((l) => setWaiting(l.find((p) => p.state === "proposed") ?? null), () => {}), [dir]);
  useEffect(() => { refreshPlans(); }, [refreshPlans]);
  const openPlan = (p) => { setChatOpen(true); setPlanReq({ chatId: p.chatId, index: p.index, n: Date.now() }); };
  const [previewOpen, setPreviewOpen] = useState(false); // the preview and review of the course over the window
  const [changeReview, setChangeReview] = useState(null); // the review of changes over the window: { scope }
  const reviewChanges = (scope = "unpublished") => { planHandle?.close(); setPreviewOpen(false); setChangeReview({ scope, n: Date.now() }); };
  const [plansReq, setPlansReq] = useState(null); // open the list of plans in the chat (menu Agent ▸ Plány)
  const [sendReq, setSendReq] = useState(null); // send the comments on the structure: { plan, n }
  const notes = useNotes(dir);
  const [rulesCount, setRulesCount] = useState(null);
  const [rulesRev, setRulesRev] = useState(0); // the agent recorded a rule: the dialog loads again
  const [revision, setRevision] = useState(0); // grows when the agent changes the course: the tree and the open editor load again
  const [tabCounts, setTabCounts] = useState({}); // the badges of the views: { sources, findings }
  const agentsNow = useAgentAvailable(); // null while not known yet
  const hasAgent = Boolean(agentsNow?.any); // without an agent the course is still edited, checked without a model, published, shared
  const [chatOpen, setChatOpen] = useState(() => { try { return localStorage.getItem("ckstudio.chat") !== "0"; } catch { return true; } });
  // the structure panel: pinned next to the content, or folded to a rail on the left edge that slides it out on hover / click
  // what the structure shows (CourseTree): all | cards | graphics; the arrows of a card or question go through what it shows
  const [treeFilter, setTreeFilter] = useState(() => { try { return localStorage.getItem("ckstudio.treeFilter") ?? "all"; } catch { return "all"; } });
  useEffect(() => { try { localStorage.setItem("ckstudio.treeFilter", treeFilter); } catch { /* per viewer */ } }, [treeFilter]);
  const [treePinned, setTreePinned] = useState(() => { try { return localStorage.getItem("ckstudio.tree") !== "0"; } catch { return true; } });
  useEffect(() => { try { localStorage.setItem("ckstudio.tree", treePinned ? "1" : "0"); } catch { /* per viewer */ } }, [treePinned]);
  const [peek, setPeek] = useState(false);
  const [narrowPane, setNarrowPane] = useState(false);
  const peekTimer = useRef(null);
  const showPeek = () => { clearTimeout(peekTimer.current); setPeek(true); };
  const hidePeek = (ms = 350) => { clearTimeout(peekTimer.current); peekTimer.current = setTimeout(() => setPeek(false), ms); };
  useEffect(() => {
    const pane = document.getElementById("dash-pane");
    if (!pane) return;
    const ro = new ResizeObserver(() => setNarrowPane(pane.offsetWidth < 820));
    ro.observe(pane);
    return () => ro.disconnect();
  }, []);
  const docked = treePinned && !narrowPane;
  const treeOpen = docked || peek;
  const setTreeOpen = (v) => (docked ? setTreePinned(v) : setPeek(v)); // a pick in the slid-out panel folds it away
  const [pulling, setPulling] = useState(null);
  const [lastPull, setLastPull] = useState(null);
  const [logo, setLogo] = useState(null); // the course logo: its icon in the switcher
  useEffect(() => { const l = () => call("course:logo", dir).then(setLogo, () => setLogo(null)); l(); return on("course:logoChanged", (e) => { if (!e?.dir || sameCourse(e.dir)) l(); }); }, [dir, lastPull]);
  const toast = useToast();
  const sameCourse = (d) => d?.split(/[\\/]/).pop() === dir.split(/[\\/]/).pop();

  const load = useCallback(() => call("course:open", dir).then(setCourse, (e) => toast(e.message, { err: true })), [dir, toast]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => on("pull:progress", (p) => setPulling(p)), []);
  useEffect(() => on("audit:changed", (p) => { if (p.dir?.split(/[\\/]/).pop() === dir.split(/[\\/]/).pop()) setRevision((r) => r + 1); }), [dir]); // the agent closed findings
  useEffect(() => on("course:changed", (p) => { if (p.dir?.split(/[\\/]/).pop() === dir.split(/[\\/]/).pop()) { setRevision((r) => r + 1); load(); } }), [dir, load]);
  useEffect(() => { try { localStorage.setItem("ckstudio.chat", chatOpen ? "1" : "0"); } catch { /* per viewer */ } }, [chatOpen]);

  // what changed in uuCourseKit since the last download (sync.mjs remoteStatus): checked when the course opens, after every download
  // and every 15 minutes; a failure only leaves the last answer
  const [remoteNews, setRemoteNews] = useState(null);
  const [syncAsk, setSyncAsk] = useState(false);
  // a check is applied only when it is the latest one and compared with the download the window shows: one that started before a
  // download and ends after it would bring back the changes the download has just taken
  const checkSeq = useRef(0), shownPull = useRef(null);
  const checkRemote = useCallback(async () => {
    const seq = ++checkSeq.current;
    try {
      const r = await call("course:remoteStatus", dir);
      if (r && seq === checkSeq.current && r.pulledAt === shownPull.current) setRemoteNews(r);
    } catch { /* offline, signed out: try again later */ }
  }, [dir]);
  async function doPull(opts = {}) {
    setPulling({ step: "branch" });
    try {
      const r = await call("course:pull", dir, opts);
      if (r?.ok === false) return r; // undecided conflicts: nothing written, the dialog asks
      setLastPull(r); checkSeq.current++; setRemoteNews(null);
      if (r.incoming) setTimeout(() => toast(<>{t(`Ze serveru ${r.incoming === 1 ? "přišla" : r.incoming < 5 ? "přišly" : "přišlo"} ${plural(r.incoming, ["změna", "změny", "změn"], ["change", "changes"])}.`, `${plural(r.incoming, [], ["change", "changes"])} came from the server.`)} <button type="button" className="link" onClick={() => reviewChanges("incoming")}>{t("Projít změny", "Review them")}</button></>, { ms: 10000 }), 6200);
      if (r.merged) toast(t(`Staženo z uuCourseKit. Vaše změny (${r.keptLocal}) zůstaly zachované a čekají na publikaci.`, `Downloaded from uuCourseKit. Your changes (${r.keptLocal}) were kept and wait to be published.`), { ms: 6000 });
      else toast(t(`Kurz stažen: ${r.counts.lesson} lekcí, ${r.counts.knowledgeCard} kartiček, ${r.counts.question} otázek, ${r.counts.test} testů.${r.localChangesKept ? ` Lokální změny (${r.localChangesKept}) jsou ve verzi „Před stažením“.` : ""}`,
        `Course downloaded: ${r.counts.lesson} lessons, ${r.counts.knowledgeCard} cards, ${r.counts.question} questions, ${r.counts.test} tests.${r.localChangesKept ? ` Local changes (${r.localChangesKept}) are kept in the version “Before download”.` : ""}`), { ms: 6000 });
      if (r.images?.failed) setTimeout(() => toast(t(`${r.images.failed === r.images.total ? "Obrázky kurzu" : `Některé obrázky kurzu (${r.images.failed})`} se nepodařilo stáhnout. Stáhnou se, až je otevřete.`, `${r.images.failed === r.images.total ? "The pictures of the course" : `Some pictures of the course (${r.images.failed})`} could not be downloaded. They are downloaded when you open them.`), { ms: 8000 }), 6200);
      if (r.logoConflict?.length) setTimeout(() => toast(t(`Logo se mezitím změnilo i v uuCourseKit. Platí vaše úprava, při publikaci přepíše: ${logoFieldLabels(r.logoConflict)}.`, `The logo changed in uuCourseKit meanwhile too. Your edit stays and overwrites it on publish: ${logoFieldLabels(r.logoConflict)}.`), { ms: 10000 }), 6400);
      // the shared data of the branch (rules, materials, check) come with the download when nothing local is lost; otherwise the strip asks
      try {
        const sh = await call("share:auto", dir);
        if (sh?.taken) setTimeout(() => toast(t(`Načtena sdílená data z větve: pravidla, materiály a výsledky kontroly.${sh.taken.merged?.length ? " Nálezy, komentáře a značky revize se sloučily s vašimi." : ""}`, `Shared data loaded from the branch: rules, materials and check results.${sh.taken.merged?.length ? " Findings, comments and review marks were merged with yours." : ""}`), { ms: 6000 }), 3000);
      } catch { /* offline or no access to the attachments: the strip offers it later */ }
      await load();
      return r;
    } catch (e) { toast(t(`Stažení se nepodařilo: ${e.message}`, `Download failed: ${e.message}`), { err: true }); throw e; }
    finally { setPulling(null); }
  }
  // every way of downloading (button, ⇧⌘R, the course menu, "downloaded …"): local changes are never overwritten without asking
  function requestPull() {
    if (!linked) { setLinking(true); return; }
    if (pulling || !account?.signedIn) return;
    if (course?.remote && course?.localChanges?.length) setSyncAsk(true);
    else doPull().catch(() => {});
  }

  const languages = course?.course?.languages?.length ? course.course.languages : ["cs"];
  const editLang = lang && languages.includes(lang) ? lang : course?.course?.primaryLanguage ?? languages[0];
  const name = lsiText(course?.course?.name, editLang) || project.name;
  const pulled = Boolean(course?.remote);
  // a course restored from a backup without its link: worked on offline, linked with an address later (Propojit s uuCourseKit)
  const linked = !course || Boolean(course.project?.course?.bid);
  // a course just added from uuCourseKit (Přidat kurz) is downloaded right away, once: signed in, linked and not downloaded yet
  const autoPulled = useRef(false);
  useEffect(() => {
    if (!project.autoPull || autoPulled.current || !course || course.remote || !linked || pulling || !account?.signedIn) return;
    autoPulled.current = true;
    doPull().catch(() => {});
  }, [project.autoPull, course, linked, account?.signedIn]);
  const pulledAt = course?.remote?.pulledAt;
  shownPull.current = pulledAt ?? null;
  useEffect(() => {
    if (!pulledAt || !account?.signedIn || !linked) return undefined;
    checkRemote();
    const id = setInterval(checkRemote, 15 * 60 * 1000);
    return () => clearInterval(id);
  }, [pulledAt, account?.signedIn, linked, checkRemote]);
  const syncTitle = !account?.signedIn ? t("Pro stažení se přihlaste do Plus4U", "Sign in to Plus4U to download")
    : remoteNews?.total ? t(`V uuCourseKit ${remoteNews.total === 1 ? "je" : remoteNews.total < 5 ? "jsou" : "je"} ${plural(remoteNews.total, ["nová změna", "nové změny", "nových změn"], [])} od posledního stažení (${formatTs(pulledAt)}). Stáhnout (⇧⌘R)`, `uuCourseKit has ${plural(remoteNews.total, [], ["new change", "new changes"])} since the last download (${formatTs(pulledAt)}). Download (⇧⌘R)`)
    : t(`Stáhnout aktuální stav z uuCourseKit (⇧⌘R) · staženo ${formatTs(pulledAt)}`, `Download the current state from uuCourseKit (⇧⌘R) · downloaded ${formatTs(pulledAt)}`);
  // the course with its branch in uuCourseKit (the address it was linked with, ?bid=)
  const kitUrl = (() => { const c = course?.project?.course; if (!c?.baseUri || !c?.bid) return null; return c.url || `${c.baseUri}/home?bid=${c.bid}`; })();
  // Undo / Redo of course changes (deletes, moves, saves): ⌘Z / ⇧⌘Z outside a text field, or Edit ▸ Undo / Redo
  const editable = (el) => Boolean(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)));
  async function travel(which) {
    try {
      const r = await call(which === "undo" ? "course:undo" : "course:redo", dir);
      toast(`${which === "undo" ? t("Vráceno", "Undone") : t("Zopakováno", "Redone")}: ${r.label}${which === "undo" && r.redo ? t(" (⇧⌘Z zopakuje)", " (⇧⌘Z to redo)") : ""}`);
      setRevision((n) => n + 1); load();
    } catch (e) { toast(e.message, { err: !/Není co|Nothing to/.test(e.message) }); }
  }
  useEffect(() => {
    const k = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z" || e.altKey) return;
      if (editable(e.target) || document.querySelector("[aria-modal=true]")) return; // the text field / dialog undoes itself
      e.preventDefault();
      travel(e.shiftKey ? "redo" : "undo");
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  });
  // ⌘F: the search across the whole course above the tree (slides the tree out when it is not pinned)
  const findRef = useRef(null);
  useEffect(() => {
    const k = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "f" || e.altKey || e.shiftKey || document.querySelector("[aria-modal=true]")) return;
      e.preventDefault(); showPeek(); setTimeout(() => findRef.current?.(), 0);
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  });
  const pickHit = (h) => {
    if ((h.kind === "knowledgeCard" || h.kind === "question") && h.lessonOid) openItem(h.lessonOid, h.key); else select(h.key);
    if (narrow()) setTreeOpen(false);
  };
  const lessonNameOf = (oid) => { for (const b of course?.tree?.blocks ?? []) for (const tp of b.topics) for (const l of tp.lessons) if (l.oid === oid) return lsiText(l.name, editLang); return ""; };
  useMenuAction((id) => {
    if (id === "edit:undo" || id === "edit:redo") {
      if (editable(document.activeElement)) document.execCommand(id === "edit:undo" ? "undo" : "redo");
      else travel(id === "edit:undo" ? "undo" : "redo");
      return;
    }
    const aside = () => { planHandle?.close(); setPreviewOpen(false); };
    if (id === "course:settings") { aside(); select("course"); }
    else if (id === "course:rules" || id === "rules:global") openRules();
    else if (id === "course:sources") { aside(); setTab("sources"); }
    else if (id === "course:versions") { aside(); setTab("versions"); }
    else if (id === "course:backup") setBackup("export");
    else if (id === "course:importBackup") setBackup("import");
    else if (id === "course:link") { if (!linked) setLinking(true); else toast(t("Kurz už je propojený s uuCourseKit.", "The course is already linked with uuCourseKit.")); }
    else if (id === "course:changeHistory") { aside(); openHistory(); }
    else if (id === "course:publish") { if (!linked) setLinking(true); else { aside(); setTab("publish"); } }
    else if (id === "course:pull") requestPull();
    else if (id === "course:openRemote") { if (course?.project?.course?.url) window.open(course.project.course.url, "_blank"); }
    else if (id === "chat:toggle") { if (hasAgent) setChatOpen((o) => !o); }
    else if (id === "chat:new") { if (hasAgent) setChatOpen(true); }
    else if (id === "course:preview") { if (pulled) { if (previewOpen) setPreviewOpen(false); else openPreview(); } }
    else if (id === "agent:plans") { if (hasAgent) { setChatOpen(true); setPlansReq(Date.now()); } }
  }, useRef, useEffect);
  useEffect(() => {
    const count = () => call("rules:get", dir, "course").then((t) => setRulesCount((t.match(/^\s*[-*]\s+R-\d+/gm) ?? []).length), () => {});
    count();
    return on("rules:changed", (p) => { if (sameCourse(p.dir)) { count(); setRulesRev((n) => n + 1); } });
  }, [dir]);
  const select = (key) => { flushPendingEdits().then(() => { setItem(null); setSelected(key); setTabNow(key ? "entity" : lastView.current); }); };
  const openRules = () => { planHandle?.close(); setPreviewOpen(false); select("rules"); };
  const openItem = (lessonOid, key) => { flushPendingEdits().then(() => { setSelected(`lesson/${lessonOid}`); setItem({ key, lessonOid }); setTabNow("entity"); }); };
  const lessonOf = (oid) => course?.tree?.blocks.flatMap((b) => b.topics.flatMap((t) => t.lessons)).find((l) => l.oid === oid);
  // Navigation (reviewed for UX): the tab bar switches the VIEWS of the whole course (always the same, in the same order). What is
  // opened on its own — an item picked in the tree, Versions, Publishing — is a PAGE: no view is highlighted then, and a breadcrumb
  // above the page says where it is in the course (each step opens that item) with "← <view>" to go back to the view it came from.
  // The order follows the work on a course: overview and the structure (what the course is), the inputs (materials), the rest of
  // the content (tests, graphics), then the check and the states before Publish in the header. Before the course is pulled there is
  // no structure yet: Materials are second then.
  // A badge says what it counts: 💬 comments for the agent, a plain number of items, a warning number of open findings.
  useEffect(() => {
    let off = false;
    call("sources:list", dir).then((l) => { if (!off) setTabCounts((c) => ({ ...c, sources: l.length })); }, () => {});
    if (pulled) call("audit:report", dir).then((r) => { if (!off) setTabCounts((c) => ({ ...c, findings: r?.totals?.open ?? 0 })); }, () => {});
    return () => { off = true; };
  }, [dir, pulled, revision, tab]);
  const noteCount = Object.values(notes).filter((n) => n?.note).length;
  const views = [
    ["overview", t("Přehled", "Overview")],
    ...(pulled ? [
      ["structure", t("Struktura", "Structure"), noteCount ? { n: noteCount, note: true, title: `${plural(noteCount, ["komentář", "komentáře", "komentářů"], ["comment", "comments"])} ${t("pro agenta", "for the agent")}` } : null],
    ] : []),
    ["sources", t("Materiály", "Materials"), tabCounts.sources ? { n: tabCounts.sources, title: plural(tabCounts.sources, ["materiál", "materiály", "materiálů"], ["material", "materials"]) } : null],
    ...(pulled ? [
      ["tests", t("Testy", "Tests"), course?.tests?.length ? { n: course.tests.length, title: plural(course.tests.length, ["test", "testy", "testů"], ["test", "tests"]) } : null],
      ["graphics", t("Grafika", "Graphics")],
      ["audit", t("Kontrola", "Check"), tabCounts.findings ? { n: tabCounts.findings, warn: true, title: plural(tabCounts.findings, ["otevřený nález", "otevřené nálezy", "otevřených nálezů"], ["open finding", "open findings"]) } : null],
      ["states", t("Stavy", "States")],
    ] : []),
    ["history", t("Historie", "History"), course?.localChanges?.length ? { n: course.localChanges.length, title: t(`nepublikované změny: ${course.localChanges.length}`, `unpublished changes: ${course.localChanges.length}`) } : null],
  ];
  const lastView = useRef("overview");
  if (views.some(([id]) => id === tab)) lastView.current = tab;
  const viewLabel = (id) => views.find(([v]) => v === id)?.[1] ?? t("Přehled", "Overview");
  /** The way to an item in the course: [{ key, kind, name }] from the block down (a checkpoint starts at its block). */
  const crumbsOf = (key) => {
    const [kind, oid] = String(key ?? "").split("/"), nm = (x) => lsiText(x?.name, editLang) || t("(bez názvu)", "(untitled)");
    const out = [];
    for (const b of course?.tree?.blocks ?? []) {
      const bc = { key: `block/${b.oid}`, kind: "block", name: nm(b) };
      if (kind === "block" && b.oid === oid) return [bc];
      if (kind === "test") { const te = course.tests?.find((x) => x.oid === oid); if (te?.blockOid === b.oid) return [bc, { key, kind, name: nm(te) }]; }
      for (const tp of b.topics) {
        const tc = { key: `topic/${tp.oid}`, kind: "topic", name: nm(tp) };
        if (kind === "topic" && tp.oid === oid) return [bc, tc];
        for (const l of tp.lessons) {
          const lc = { key: `lesson/${l.oid}`, kind: "lesson", name: nm(l) };
          if (kind === "lesson" && l.oid === oid) return item ? [bc, tc, lc, { key: item.key, kind: item.key.split("/")[0], name: nm((l.items ?? []).find((it) => `${it.type}/${it.oid}` === item.key)) }] : [bc, tc, lc];
        }
      }
    }
    if (kind === "test") { const te = course?.tests?.find((x) => x.oid === oid); return [{ key: "tests", kind: "view", name: viewLabel("tests") }, { key, kind, name: nm(te) }]; }
    return out;
  };
  // the path only where there is one (an item in the course). Publishing, course settings and rules have their own heading, the header
  // button or the tree shows them as open, and the tabs above lead back: a row with "‹ <view> · <page>" only repeated that
  const page = tab !== "entity" || !selected || selected === "rules" || (selected === "course" && !item) ? null : crumbsOf(selected);
  // the path is the first row of the head of the editor (editors.jsx, Frame)
  const crumbsNode = page && (
            <nav className="cv-crumbs" aria-label={t("Kde jste", "Where you are")}>
              <ol>
                {page.map((c, i) => (
                  <li key={c.key}>
                    {i < page.length - 1 && c.kind ? <button type="button" title={c.kind !== "view" ? `${KIND_LABEL[c.kind]}: ${c.name}` : c.name} onClick={() => (c.kind === "view" ? setTab(c.key) : c.kind === "lesson" && item ? select(c.key) : select(c.key))}>{c.name}</button>
                      : <b aria-current="page">{c.name}</b>}
                  </li>
                ))}
              </ol>
            </nav>
  );
  // a tab bar that scrolls keeps the open tab in view
  useEffect(() => { document.querySelector(".cs .cv-tabs > .on")?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [tab, selected]);
  // what the author has open, for the agent ("this lesson", "the selected question")
  const context = (() => {
    if (item) return `${KIND_LABEL[item.key.split("/")[0]]} ${item.key} in lesson/${item.lessonOid}`;
    if (!selected || selected === "rules") return selected === "rules" ? "the rules of the course" : "";
    if (selected === "course") return "the settings of the course";
    const [kind, oid] = selected.split("/");
    const l = kind === "lesson" ? course?.lessons?.find((x) => x.oid === oid) : null;
    return `${KIND_LABEL[kind]} ${selected}${l ? ` „${lsiText(l.name, editLang)}“` : ""}`;
  })();
  /** Where the preview opens: at what the author has selected (a card or question, a lesson, a topic), else on the course page. */
  const previewStart = () => {
    const topics = course?.tree?.blocks.flatMap((b) => b.topics) ?? [];
    const [kind, oid] = (selected ?? "").split("/");
    const topicOfLesson = (l) => topics.find((t) => t.lessons.some((x) => x.oid === l));
    if (item) {
      const t = topicOfLesson(item.lessonOid), l = t?.lessons.find((x) => x.oid === item.lessonOid);
      const index = Math.max(0, (l?.items ?? []).findIndex((it) => `${it.type}/${it.oid}` === item.key));
      if (t) return { view: "lesson", topicOid: t.oid, lessonOid: item.lessonOid, index };
    }
    if (tab === "entity" && kind === "lesson") { const t = topicOfLesson(oid); if (t) return { view: "lesson", topicOid: t.oid, lessonOid: oid, index: 0 }; }
    if (tab === "entity" && kind === "topic" && topics.some((t) => t.oid === oid)) return { view: "topic", topicOid: oid };
    return { view: "home" };
  };
  const [previewAt, setPreviewAt] = useState(null);
  const [previewMode, setPreviewMode] = useState(null); // null: the mode last used; "review" when opened to continue the review
  const openPreview = () => { setPreviewAt(previewStart()); setPreviewMode(null); setPreviewOpen(true); };
  // the review marks for the tree (✓ / ⚠, reviewed/all); read again when the preview closes, where the marks are set
  const [review, setReview] = useState({});
  useEffect(() => { if (pulled && !previewOpen) call("review:get", dir).then(setReview, () => {}); }, [dir, pulled, course, previewOpen]);
  /** Continue review: the preview in Review mode at the first item not reviewed (or changed since) from where the author stopped, in course order. */
  const resumeReview = async () => {
    const marks = await call("review:get", dir).catch(() => review);
    const seq = (course?.tree?.blocks ?? []).flatMap((b) => b.topics.flatMap((tp) => tp.lessons.flatMap((l) => (l.items ?? []).map((it, index) => ({ topicOid: tp.oid, lessonOid: l.oid, index, key: `${it.type}/${it.oid}` })))));
    let from = 0;
    try { const p = JSON.parse(localStorage.getItem(reviewPlaceKey(dir))); const i = p ? seq.findIndex((x) => x.lessonOid === p.lessonOid && x.index === p.index) : -1; if (i >= 0) from = i; } catch { /* no place yet */ }
    const order = [...seq.slice(from), ...seq.slice(0, from)];
    const next = order.find((x) => marks[x.key] !== "ok");
    setReview(marks);
    setPreviewAt(next ? { view: "lesson", topicOid: next.topicOid, lessonOid: next.lessonOid, index: next.index } : { view: "home" });
    setPreviewMode("review");
    setPreviewOpen(true);
    if (!next) toast(t("Všechny kartičky a otázky jsou zrevidované.", "All cards and questions are reviewed."));
  };
  const changed = () => load();
  /** The state of many entities at once (the tree menu, the tab States): local, undone with ⌘Z. Returns true when it went through. */
  async function setStates(keys, state, opts = {}) {
    try {
      const r = await call("course:mutate", dir, "setStates", keys, state, opts);
      const n = r.result?.length ?? 0;
      toast(n ? t(`${stateLabel(state)}: ${n} ${n === 1 ? "položka" : n < 5 ? "položky" : "položek"}. Vrátit lze ⌘Z, do uuCourseKit se dostane publikací.`, `${stateLabel(state)}: ${n} item${n === 1 ? "" : "s"}. Undo with ⌘Z; it reaches uuCourseKit when you publish.`) : t("Stav už všechny vybrané položky mají.", "The selected items already have this state."));
      setRevision((x) => x + 1); await load();
      return true;
    } catch (e) { toast(e.message, { err: true }); return false; }
  }
  async function addBlock() {
    try { const r = await call("course:mutate", dir, "addBlock", { lang: editLang }); await load(); select(`block/${r.result}`); } catch (e) { toast(e.message, { err: true }); }
  }
  async function addTest(kind, blockOid, custom = null) {
    try { const r = await call("course:mutate", dir, "addTest", { kind, blockOid, lang: editLang, ...(custom ? { custom, name: custom.name } : {}) }); await load(); select(`test/${r.result}`); } catch (e) { toast(e.message, { err: true }); }
  }
  function editor() {
    const common = { dir, lang: editLang, onChanged: changed };
    if (item) {
      const [kind, oid] = item.key.split("/");
      const back = () => { flushPendingEdits().then(() => setItem(null)); };
      const lesson = lessonOf(item.lessonOid);
      // with a filter in the tree the arrows go through what it shows across the whole course (an item in several lessons once, in the
      // first one); without one through the items of the lesson
      const seen = new Set();
      const courseItems = (course?.tree?.blocks ?? []).flatMap((b) => b.topics.flatMap((tp) => tp.lessons.flatMap((l) => (l.items ?? []).map((it) => ({ ...it, lessonOid: l.oid, lessonName: lsiText(l.name, editLang) })))))
        .filter((it) => { const k = `${it.type}/${it.oid}`; if (seen.has(k)) return false; seen.add(k); return true; });
      const nav = lesson && { lessonName: lsiText(lesson.name, editLang), filter: treeFilter, items: treeFilter === "all" ? lesson.items ?? [] : courseItems.filter((it) => matchesFilter(treeFilter, it)), courseItems, current: item.key, go: (key, lessonOid = item.lessonOid) => (lessonOid === item.lessonOid ? setItem({ key, lessonOid }) : openItem(lessonOid, key)), back };
      return kind === "knowledgeCard" ? <CardEditor key={`${item.key}#${revision}`} {...common} oid={oid} onBack={back} nav={nav} /> : <QuestionEditor key={`${item.key}#${revision}`} {...common} oid={oid} onBack={back} nav={nav} />;
    }
    if (selected === "rules") return <RulesDialog embedded courseName={lsiText(course?.course?.name, editLang)} key={`rules#${rulesRev}`} onImport={pulled && hasAgent ? ({ id, title, scope }) => {
        setChatOpen(true);
        setSendReq({ n: Date.now(), plan: false, rulesOnly: true, newChat: true, display: scope === "global" ? t(`Vytvoř pravidla pro všechny kurzy z příručky „${title}“.`, `Create rules for all courses from the guide “${title}”.`) : t(`Vytvoř pravidla kurzu z příručky „${title}“.`, `Create course rules from the guide “${title}”.`), text: guideMessage(id, title, scope) });
      } : undefined} dir={dir} lessons={course?.lessons ?? []} lang={editLang} onCount={setRulesCount} onClose={() => select(null)} />;
    const testsOf = { course, onAddTest: addTest, onOpenTest: select };
    if (selected === "course") return <CourseEditor key={`course#${revision}`} {...common} {...testsOf} />;
    const [kind, oid] = selected.split("/");
    if (kind === "block" || kind === "topic") return <StructureEditor key={`${selected}#${revision}`} {...common} {...testsOf} entityKey={selected} onSelect={select} />;
    if (kind === "lesson") return <LessonEditor key={`${selected}#${revision}`} {...common} oid={oid} onSelect={select} onOpenItem={(key) => setItem({ key, lessonOid: oid })} />;
    if (kind === "test") return <TestEditor key={`${selected}#${revision}`} {...common} oid={oid} onSelect={select} />;
    return null;
  }

  return (
    <ProjectDirContext.Provider value={dir}>
    <div id="dash" className={`cs${chatOpen && pulled && hasAgent ? " with-chat" : ""}${docked ? " with-tree" : ""}`}>
      {/* as uu5Mock Studio: the agent docked on the left, the work on the right */}
      {chatOpen && pulled && hasAgent && <ChatPanel profile={courseChatProfile} onRulesWritten={() => { setRulesRev((n) => n + 1); call("rules:get", dir, "course").then((x) => setRulesCount((x.match(/^\s*[-*]\s+R-\d+/gm) ?? []).length), () => {}); }} onPlan={setPlanHandle} onPlansChanged={refreshPlans} sendRequest={sendReq} plansRequest={plansReq} openPlanRequest={planReq} dir={dir} context={context} lang={editLang} onClose={() => setChatOpen(false)} onOpenSources={() => { planHandle?.close(); setTab("sources"); }} onOpenHistory={(group) => { planHandle?.close(); openHistory({ group }); }} />}
      <section id="dash-pane">
        <header id="dash-top" className="drag">
          <span className="grow" />
          <div className="dash-tools">
            {/* the header of uu5Mock Studio: the switcher, the view switch, the course menu, the account — groups of buttons (.tbgroup) */}
            <div id="projpick" className="tbgroup" role="group" aria-label={t("Kurz", "Course")}>
              <button id="projbtn" type="button" aria-haspopup="menu" aria-expanded={Boolean(projMenu)} title={t(`Kurz: ${name}`, `Course: ${name}`)} onClick={toggleProj}>
                {logo ? <span className="ctile-icon proj-logo" aria-hidden="true" style={{ background: iconProps(logo).cssBackground }} /> : <Ico name="folder" />}<span id="projname">{name}</span><svg className="zcar" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
              </button>
              {projMenu && (
                // one menu for the course: what to do with this course, then the other courses
                <div id="projmenu" role="menu" aria-label={t("Kurz", "Course")}>
                  {/* the open course: its name in full and where it comes from */}
                  <div className="pm-course">
                    <span className="pm-av" aria-hidden="true">{(name || "?").trim()[0]?.toUpperCase()}</span>
                    <span className="pm-cn"><b title={name}>{name}</b><small>{pulled ? t(`staženo ${formatTs(course?.remote?.pulledAt)}`, `downloaded ${formatTs(course?.remote?.pulledAt)}`) : t("zatím nestaženo", "not downloaded yet")}{course?.localChanges?.length ? t(` · ${course.localChanges.length} změn`, ` · ${course.localChanges.length} changes`) : ""}</small></span>
                  </div>
                  <div className="pm-grp">
                    <button type="button" role="menuitem" onClick={courseDo(() => select("course"))}><Ico name="settings" /><span>{t("Nastavení kurzu", "Course settings")}</span></button>
                    <button type="button" role="menuitem" onClick={() => { setProjMenu(null); openRules(); }}><Ico name="book" /><span>{t("Pravidla kurzu", "Course rules")}</span>{rulesCount ? <b className="pm-n">{rulesCount}</b> : <small>{t("žádná", "none")}</small>}</button>
                    <button type="button" role="menuitem" onClick={courseDo(() => setTab("sources"))}><Ico name="layers" /><span>{t("Studijní materiály", "Study materials")}</span>{srcCount ? <b className="pm-n">{srcCount}</b> : srcCount === 0 ? <small>{t("žádné", "none")}</small> : null}</button>
                    <button type="button" role="menuitem" onClick={courseDo(() => setTab("history"))}><Ico name="history" /><span>{t("Historie změn", "Change history")}</span></button>
                    <button type="button" role="menuitem" onClick={courseDo(() => setTab("versions"))}><Ico name="clock" /><span>{t("Verze", "Versions")}</span></button>
                    <button type="button" role="menuitem" onClick={() => { setProjMenu(null); setBackup("export"); }}><Ico name="download" /><span>{t("Exportovat zálohu…", "Export a backup…")}</span></button>
                    <button type="button" role="menuitem" onClick={() => { setProjMenu(null); setBackup("import"); }}><Ico name="upload" /><span>{t("Importovat zálohu…", "Import a backup…")}</span></button>
                  </div>
                  <div className="pm-grp">
                    <div className="pm-h">uuCourseKit</div>
                    {linked
                      ? <button type="button" role="menuitem" disabled={Boolean(pulling) || !account?.signedIn} onClick={() => { setProjMenu(null); requestPull(); }}><Ico name="cloudDown" /><span>{pulled ? t("Stáhnout znovu", "Download again") : t("Stáhnout kurz", "Download course")}</span><kbd>⇧⌘R</kbd></button>
                      : <button type="button" role="menuitem" onClick={() => { setProjMenu(null); setLinking(true); }}><Ico name="cloudUp" /><span>{t("Propojit s uuCourseKit…", "Link with uuCourseKit…")}</span></button>}
                    {course?.project?.course?.url && <button type="button" role="menuitem" onClick={() => { setProjMenu(null); window.open(course.project.course.url, "_blank"); }}><Ico name="open" /><span>{t("Otevřít v uuCourseKit", "Open in uuCourseKit")}</span></button>}
                  </div>
                  <div className="pm-grp">
                    <div className="pm-h">{t("Přepnout kurz", "Switch course")}</div>
                    {projMenu.filter((p) => p.dir !== dir).map((p) => <button key={p.dir} type="button" role="menuitem" onClick={() => { setProjMenu(null); onOpenProject?.(p); }}><span className="pm-av sm" aria-hidden="true">{(lsiText(p.courseName) || p.name || "?").trim()[0]?.toUpperCase()}</span><span>{lsiText(p.courseName) || p.name}</span></button>)}
                    {projMenu.length <= 1 && <p className="pm-none">{t("Jiný kurz zatím nemáte propojený.", "You have no other course linked yet.")}</p>}
                  </div>
                  <div className="pm-grp pm-foot">
                    <button type="button" role="menuitem" onClick={() => { setProjMenu(null); onBack(); }}><Ico name="grid" /><span>{t("Všechny kurzy", "All courses")}</span><kbd>⇧⌘D</kbd></button>
                    <button type="button" role="menuitem" onClick={() => { setProjMenu(null); onNewProject?.(); }}><Ico name="plus" /><span>{t("Přidat kurz", "Add a course")}</span></button>
                  </div>
                </div>
              )}
            </div>
            {waiting && !planHandle && !previewOpen && (
              // a plan of the agent waits for the author: one click opens it (all plans are in the chat, button Plány)
              <button id="planwait" type="button" title={t(`Agent navrhl plán a čeká na vaše schválení: ${waiting.title}`, `The agent proposed a plan and is waiting for your approval: ${waiting.title}`)} onClick={() => openPlan(waiting)}>
                <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5" /><path d="M9 13h7M9 17h5" /></svg><span>{t("Plán ke schválení", "Plan to approve")}</span>
              </button>
            )}
            {/* the two things done with the course as a whole: look at it as a student, send it to uuCourseKit */}
            <div id="projsw" className="tbgroup" role="group" aria-label={t("Kurz", "Course")}>
              {!(chatOpen && hasAgent) && agentsNow && <button type="button" disabled={!hasAgent} title={hasAgent ? t("Zobrazit agenta (⇧⌘L)", "Show agent (⇧⌘L)") : t("Agent není k dispozici: nainstalujte a přihlaste Claude Code nebo Codex (Nastavení…)", "No agent available: install and sign in to Claude Code or Codex (Settings…)")} onClick={() => setChatOpen(true)}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg><span>Agent</span></button>}
              {pulled && <button id="previewbtn" type="button" className={previewOpen ? "on" : ""} aria-pressed={previewOpen} title={t("Náhled a revize: kurz očima studenta, projít lekce, označit a okomentovat (⌥⌘V)", "Preview and review: see the course as a student, go through lessons, mark and comment (⌥⌘V)")} onClick={() => (previewOpen ? setPreviewOpen(false) : openPreview())}><Ico name="eye" /><span>{t("Náhled", "Preview")}</span></button>}
              {pulled && linked && (
                <button id="syncbtn" type="button" className={`${pulling ? "spin" : ""}${remoteNews?.total ? " news" : ""}`} disabled={Boolean(pulling) || !account?.signedIn} title={syncTitle} aria-label={syncTitle} onClick={requestPull}>
                  <Ico name={pulling ? "sync" : "cloudDown"} /><span>{t("Stáhnout", "Download")}</span>{remoteNews?.total ? <span className="pubcount">{remoteNews.total}</span> : null}
                </button>
              )}
              {!course ? null : !linked
                ? <button type="button" className="pubbtn has" title={t("Kurz zatím není propojený s uuCourseKit: vložte adresu kurzu, do kterého ho chcete publikovat", "The course is not linked with uuCourseKit yet: paste the address of the course to publish it to")} onClick={() => setLinking(true)}><Ico name="cloudUp" /><span>{t("Propojit s uuCourseKit", "Link with uuCourseKit")}</span></button>
                : pulled
                ? <button type="button" className={`pubbtn${course?.localChanges?.length ? " has" : ""}${tab === "publish" ? " cur" : ""}`} aria-current={tab === "publish" ? "page" : undefined} title={account?.signedIn ? t("Zkontrolovat a publikovat změny do uuCourseKit (⇧⌘P)", "Review and publish changes to uuCourseKit (⇧⌘P)") : t("Pro publikaci se přihlaste do Plus4U – klikněte (⇧⌘P)", "Sign in to Plus4U to publish – click (⇧⌘P)")} onClick={() => { planHandle?.close(); setTab("publish"); }}><Ico name="cloudUp" /><span>{t("Publikovat", "Publish")}</span>{course?.localChanges?.length ? <span className="pubcount">{course.localChanges.length}</span> : null}</button>
                : <button type="button" className="pubbtn has" disabled={Boolean(pulling) || !account?.signedIn} title={account?.signedIn ? t("Načíst aktuální stav větve z uuCourseKit", "Load the current state of the branch from uuCourseKit") : t("Nejdřív se přihlaste do Plus4U", "Sign in to Plus4U first")} onClick={() => requestPull()}><Ico name={pulling ? "sync" : "cloudDown"} /><span>{t("Stáhnout kurz", "Download course")}</span></button>}
            </div>
            <div id="acctgrp">
            <AccountButton account={account} onChange={onAccountChange} />
            </div>
          </div>
        </header>
        {/* as uu5Mock Studio: the update offers in the main window under its top bar, never in the chat */}
        <div id="updates"><UpdateStrips /></div>
        <div className="cs-body">
        {planHandle && <PlanCanvas handle={planHandle} model={coursePlanModel} />}
        {!docked && course && (
          // folded: a rail on the left edge; hovering or clicking it slides the panel out over the content
          <nav className={`cs-rail${peek ? " on" : ""}`} aria-label={t("Kurz", "Course")}>
            <button type="button" className={selected === "course" && !item ? "cur" : ""} title={t("Nastavení kurzu", "Course settings")} aria-label={t("Nastavení kurzu", "Course settings")} onClick={() => { setPeek(false); select("course"); }}><Ico name="settings" /></button>
            <button type="button" title={t("Pravidla kurzu (⌥⌘R)", "Course rules (⌥⌘R)")} aria-label={t("Pravidla kurzu", "Course rules")} onClick={() => { setPeek(false); openRules(); }}><Ico name="book" />{rulesCount ? <span className="rbadge">{rulesCount}</span> : null}</button>
            <span className="cs-rail-sep" />
            <button type="button" className={peek ? "cur" : ""} title={t("Struktura kurzu (najeďte myší nebo klikněte)", "Course structure (hover or click)")} aria-label={t("Struktura kurzu", "Course structure")} aria-expanded={peek}
              onMouseEnter={() => { clearTimeout(peekTimer.current); peekTimer.current = setTimeout(() => setPeek(true), 150); }} onMouseLeave={() => hidePeek(500)} onClick={() => (peek ? setPeek(false) : showPeek())}>
              <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="6" height="5" rx="1" /><rect x="11" y="10" width="10" height="4" rx="1" /><rect x="11" y="17" width="10" height="4" rx="1" /><path d="M6 8v11h5M6 12h5" /></svg>
            </button>
            {pulled && <button type="button" title={t("Přidat blok", "Add block")} aria-label={t("Přidat blok", "Add block")} onClick={() => { setPeek(false); addBlock(); }}><Ico name="plus" /></button>}
          </nav>
        )}
        {course && (
          <aside className={`cs-tree${docked ? "" : ` drawer${peek ? " open" : ""}`}`} aria-label={t("Struktura kurzu", "Course structure")} onMouseEnter={docked ? undefined : showPeek} onMouseLeave={docked ? undefined : () => hidePeek()}>
            <div className="cs-tree-head">
              <span className="ct-head">{t("Struktura kurzu", "Course structure")}</span>
              <button type="button" className={`icon cs-pin${treePinned ? " on" : ""}`} title={treePinned ? t("Odepnout: schovat k okraji, vyjede po najetí myší", "Unpin: hide at the edge, slides out on hover") : t("Připnout vedle obsahu", "Pin next to the content")} aria-label={treePinned ? t("Odepnout strukturu", "Unpin structure") : t("Připnout strukturu", "Pin structure")} aria-pressed={treePinned} onClick={() => { setTreePinned(!treePinned); setPeek(false); }}>
                <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l-1 6 3 3v2H7v-2l3-3z" /><line x1="12" y1="15" x2="12" y2="21" /></svg>
              </button>
            </div>
            <div id="course-tree">
              {course && pulled ? <CourseSearch dir={dir} lang={editLang} revision={revision} lessonName={lessonNameOf} onPick={pickHit} focusRef={findRef}><CourseTree filter={treeFilter} onFilter={setTreeFilter} notes={notes} review={review} onResumeReview={resumeReview} course={course} tree={course.tree} tests={course.tests} testIssues={course.testIssues} onAddTest={addTest} onOpenTests={() => { setItem(null); setTab("tests"); }} onOpenStructure={() => { setItem(null); setTab("structure"); }} selected={selected} item={item?.key} onSelect={(k) => { select(k); if (narrow()) setTreeOpen(false); }} onSelectItem={(l, k) => { openItem(l, k); if (narrow()) setTreeOpen(false); }} lang={editLang} onAddBlock={addBlock} onSetState={setStates} /></CourseSearch> : <p className="mute" style={{ padding: "4px 10px", margin: 0 }}>{course ? t("Strom se zobrazí po stažení kurzu.", "The tree appears once the course is downloaded.") : t("Načítám…", "Loading…")}</p>}
            </div>
          </aside>
        )}
        <div id="dash-scroll"><div className="cv-main">
          {course && <ShareOffer key={`${dir}:${course.remote?.pulledAt ?? ""}`} dir={dir} signedIn={Boolean(account?.signedIn)} pulled={pulled} />}
          {course && <TakeOffer key={`take:${dir}:${course.remote?.pulledAt ?? ""}`} dir={dir} signedIn={Boolean(account?.signedIn)} pulled={pulled} onReview={reviewChanges} onTaken={() => { setRevision((r) => r + 1); load(); }} />}
          {course && (
            <div className="cv-sub cv-row">
              <span className="grow">
              {!linked ? <><span className="warn-t">{t("nepropojeno s uuCourseKit", "not linked with uuCourseKit")}</span> · <button type="button" className="link" onClick={() => setLinking(true)}>{t("propojit…", "link…")}</button></> : <>
              {t("větev", "branch")} {course.project?.course?.bid}{kitUrl && <> · <a className="link" href={kitUrl} target="_blank" rel="noreferrer" title={t("Otevřít kurz s touto větví v uuCourseKit (v prohlížeči)", "Open the course with this branch in uuCourseKit (in the browser)")}>{t("otevřít v uuCourseKit ↗", "open in uuCourseKit ↗")}</a></>} · {pulled
                ? <button type="button" className="link" disabled={Boolean(pulling) || !account?.signedIn} onClick={requestPull} title={syncTitle}>{t(`staženo ${formatTs(course.remote.pulledAt)}`, `downloaded ${formatTs(course.remote.pulledAt)}`)}</button>
                : t("zatím nestaženo", "not downloaded yet")}
              </>}
              {remoteNews?.total > 0 && <> · <button type="button" className="link sync-news" disabled={Boolean(pulling) || !account?.signedIn} onClick={requestPull} title={syncTitle}>{t(`v uuCourseKit ${plural(remoteNews.total, ["nová změna", "nové změny", "nových změn"], [])}`, `${plural(remoteNews.total, [], ["new change", "new changes"])} in uuCourseKit`)}</button></>}
              {course.incoming && !remoteNews?.total && <> · <button type="button" className="link" onClick={() => reviewChanges("incoming")} title={t("Projít, co poslední stažení přineslo z uuCourseKit, s obsahem před a po", "Review what the last download brought from uuCourseKit, with the content before and after")}>{t(`ze serveru ${plural(course.incoming.count, ["změna", "změny", "změn"], [])}`, `from the server: ${plural(course.incoming.count, [], ["change", "changes"])}`)}</button></>}
              {course.localChanges.length > 0 && <> · <button type="button" className="link" onClick={() => reviewChanges("unpublished")} title={t("Projít nepublikované změny s obsahem před a po", "Review the unpublished changes with the content before and after")}>{t(`lokální změny: ${course.localChanges.length}`, `local changes: ${course.localChanges.length}`)}</button> <button type="button" className="link" onClick={() => openHistory({ unpublished: true })} title={t("Kdo a kdy změny od poslední publikace udělal (Historie změn)", "Who made the changes since the last publish and when (Change history)")}>{t("(historie)", "(history)")}</button></>}
              </span>
              {languages.length > 1 && (
                <span className="ef-seg" role="radiogroup" aria-label={t("Jazyk úprav", "Editing language")} title={t("Jazyk, ve kterém upravujete texty", "The language in which you edit texts")}>
                  {languages.map((l) => <button key={l} type="button" role="radio" aria-checked={editLang === l} onClick={() => setLang(l)}>{l}</button>)}
                </span>
              )}
            </div>
          )}
          {pulling && <div className="cv-progress"><span className="st run" />{STEP_LABEL[pulling.step] ?? pulling.step}{pulling.total ? ` ${pulling.done}/${pulling.total}` : ""}…</div>}
          {/* the views stay at hand on a long page: a strip with the background of the window sticks to the top */}
          {course && <div className="cv-tabsbar">
          <div className="cv-tabs" role="tablist" aria-label={t("Pohledy na kurz", "Views of the course")}>
              {views.map(([id, label, badge]) => <button key={id} type="button" role="tab" aria-selected={tab === id || (id === "history" && tab === "versions")} className={tab === id || (id === "history" && tab === "versions") ? "on" : ""} onClick={() => setTab(id)}>{label}{badge && <span className={`cv-tab-n${badge.warn ? " warn" : ""}${badge.note ? " note" : ""}`} title={badge.title} aria-label={badge.title}>{badge.note && <span aria-hidden="true">💬</span>}{badge.n}</span>}</button>)}
            </div>
          </div>}
          {!course ? <div className="cs-loading" role="status"><span className="cs-spin" aria-hidden="true" /><span>{t("Otevírám kurz…", "Opening the course…")}</span></div> : tab === "overview" ? <>{pulled && <OverviewDashboard dir={dir} course={course} lang={editLang} revision={revision} onOpen={select} onOpenItem={openItem} onOpenTests={() => setTab("tests")} onOpenReview={() => setTab("audit")} />}<Overview course={course} lastPull={lastPull} /></> : tab === "structure" && pulled ? <StructureView dir={dir} tree={course.tree} tests={course.tests} testIssues={course.testIssues} onAddTest={addTest} lang={editLang} notes={notes} onOpen={select} onOpenItem={openItem} canSend={hasAgent} onSend={(plan) => { setChatOpen(true); setSendReq({ plan, n: Date.now() }); }} /> : tab === "graphics" && pulled ? <GraphicsView dir={dir} tree={course.tree} kit={course.project?.course} courseName={lsiText(course.course?.name, editLang)} lang={editLang} revision={revision} onOpen={select} onOpenItem={openItem} onChanged={() => { setRevision((r) => r + 1); load(); }} onRules={openRules} onAsk={hasAgent ? (text) => { planHandle?.close(); setChatOpen(true); setSendReq({ n: Date.now(), plan: false, text }); } : null} /> : tab === "tests" && pulled ? <TestsView dir={dir} course={course} lang={editLang} revision={revision} onOpen={select} onAddTest={addTest} /> : tab === "audit" && pulled ? <AuditView dir={dir} tree={course.tree} lang={editLang} languages={languages} primaryLanguage={course?.course?.primaryLanguage ?? languages[0]} revision={revision} hasAgent={hasAgent} agentsKnown={agentsNow != null} onReviewChanges={reviewChanges} onOpen={select} onOpenItem={openItem} onAsk={hasAgent ? (attach) => { planHandle?.close(); setChatOpen(true); setSendReq({ n: Date.now(), plan: false, attach }); } : null} /> : tab === "states" && pulled ? <StatesView dir={dir} tree={course.tree} tests={course.tests} lang={editLang} revision={revision} onSetState={setStates} onOpen={select} onOpenItem={openItem} /> : tab === "entity" && selected ? <EditorCrumbs.Provider value={crumbsNode || null}>{editor()}</EditorCrumbs.Provider> : tab === "publish" ? <PublishPanel dir={dir} lang={editLang} account={account} branchName={lsiText(course.remote?.branch?.name, editLang)} onReviewChanges={reviewChanges} onAccountChange={onAccountChange} onDone={() => { setRevision((r) => r + 1); load(); }} /> : tab === "sources" ? <SourcesPanel dir={dir} lessons={course.lessons} tree={course.tree} lang={editLang} revision={revision} /> : <>
            {/* one place for what happened to the course: the changes one by one, or the saved versions of the whole course */}
            <span className="ef-seg hj-mode" role="radiogroup" aria-label={t("Historie", "History")}>
              <button type="button" role="radio" aria-checked={tab === "history"} onClick={() => setTab("history")}>{t("Změny", "Changes")}</button>
              <button type="button" role="radio" aria-checked={tab === "versions"} onClick={() => setTab("versions")}>{t("Verze", "Versions")}</button>
            </span>
            {tab === "history" ? <HistoryView key={histFocus?.n ?? 0} focus={histFocus} dir={dir} lang={editLang} onOpen={select} onOpenItem={openItem} onReviewChanges={reviewChanges} /> : <SnapshotsPanel key={revision} dir={dir} onRestored={load} onReviewChanges={reviewChanges} onExport={() => setBackup("export")} onImport={() => setBackup("import")} />}
          </>}
        </div></div>
        </div>
      </section>
      {changeReview && course && pulled && <ChangeReview key={changeReview.n} dir={dir} course={course} lang={editLang} scope={changeReview.scope} onClose={() => { setChangeReview(null); setRevision((r) => r + 1); }} onEdit={(lessonOid, key) => { setChangeReview(null); if (key) openItem(lessonOid, key); else select(`lesson/${lessonOid}`); }} onChanged={() => { setRevision((r) => r + 1); load(); }} />}
      {backup === "export" && <ExportBackupDialog dir={dir} onClose={() => setBackup(null)} />}
      {linking && course && <LinkCourseDialog dir={dir} project={course.project} onClose={() => setLinking(false)} onLinked={(r) => { setLinking(false); onReplaced?.({ ...r, mode: "link", linkMode: r.mode }); }} />}
      {backup === "import" && <RestoreBackupDialog intoDir={dir} onClose={() => setBackup(null)} onDone={(r) => { setBackup(null); if (r.mode === "replace" || r.mode === "content") onReplaced?.(r); else if (r.mode === "version" && r.dir === dir) { setTab("versions"); setRevision((n) => n + 1); toast(t("Záloha je uložená jako verze: porovnejte ji a obnovte, co potřebujete.", "The backup is saved as a version: compare it and restore what you need.")); } else onOpenProject?.({ dir: r.dir, name: r.name, ...(r.mode === "version" ? { openTab: "versions" } : {}) }); }} />}
      {syncAsk && course && <SyncDialog localCount={course.localChanges?.length ?? 0} status={remoteNews} lang={editLang} busy={Boolean(pulling)} onRun={doPull} onReviewLocal={() => reviewChanges("unpublished")} onClose={() => setSyncAsk(false)} />}
      {previewOpen && course && pulled && <CoursePreview start={previewAt} startMode={previewMode} dir={dir} course={course} lang={editLang} languages={languages} onLang={setLang} notes={notes} onClose={() => setPreviewOpen(false)} onEdit={(lessonOid, key) => { setPreviewOpen(false); openItem(lessonOid, key); }} onOpenTest={(oid) => { setPreviewOpen(false); select(`test/${oid}`); }} />}
    </div>
    </ProjectDirContext.Provider>
  );
}

function Overview({ course, lastPull }) {
  if (!course.remote) return <div className="cv-card">{t("Kurz zatím není stažený. Přihlaste se do Plus4U a stáhněte ho tlačítkem „Stáhnout kurz“. Uloží se do počítače a můžete s ním pracovat offline.", "The course isn’t downloaded yet. Sign in to Plus4U and download it with the “Download course” button. It’s saved to your computer and you can work with it offline.")}</div>;
  const c = course.counts, cfg = course.course ?? {};
  const rows = [
    [t("Struktura", "Structure"), t(`${c.block} bloků · ${c.topic} témat · ${c.lesson} lekcí`, `${c.block} blocks · ${c.topic} topics · ${c.lesson} lessons`)],
    [t("Obsah", "Content"), t(`${c.knowledgeCard} kartiček · ${c.question} otázek · ${c.test} testů`, `${c.knowledgeCard} cards · ${c.question} questions · ${c.test} tests`)],
    [t("Jazyky", "Languages"), `${(cfg.languages ?? []).join(", ")}${cfg.primaryLanguage ? t(` (primární ${cfg.primaryLanguage})`, ` (primary ${cfg.primaryLanguage})`) : ""}`],
    [t("Typ struktury", "Structure type"), cfg.structureType ?? "—"],
    [t("Autoři", "Authors"), (cfg.leadingAuthorList ?? []).map((a) => a.name).join(", ") || "—"],
    [t("Větev", "Branch"), `${lsiText(course.remote.branch?.name) || "—"} (${course.remote.branch?.state ?? "?"})`],
  ];
  return (
    <>
      <div className="cv-card cv-kv">{rows.map(([k, v]) => <React.Fragment key={k}><div>{k}</div><div>{v}</div></React.Fragment>)}</div>
      {course.invalid.length > 0 ? (
        <div className="cv-card cv-warn"><b>{t(`${course.invalid.length} položek neodpovídá datovému modelu uuCourseKit`, `${course.invalid.length} items don’t match the uuCourseKit data model`)}</b><div className="mute">{course.invalid.slice(0, 8).join(", ")}{course.invalid.length > 8 ? "…" : ""}</div></div>
      ) : lastPull && <div className="mute">{t("Všechny položky odpovídají datovému modelu uuCourseKit.", "All items match the uuCourseKit data model.")}</div>}
    </>
  );
}
