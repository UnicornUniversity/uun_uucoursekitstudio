// A course: the layout of the dashboard of uu5Mock Studio — the sidebar holds the course tree, the pane the header (pull, account)
// and the content (overview, detail of the selected item, versions).
import React from "react";
import { useState, useEffect, useCallback, useRef } from "uu5g05";
import { call, on, lsiText, formatTs, KIND_LABEL, useMenuAction } from "./api.js";
import { Ico, useToast } from "./ui.jsx";
import AccountButton from "./AccountButton.jsx";
import CourseTree from "./CourseTree.jsx";
import { CourseEditor, StructureEditor, LessonEditor, CardEditor, QuestionEditor, TestEditor } from "./editors.jsx";
import SnapshotsPanel from "./SnapshotsPanel.jsx";
import RulesDialog from "./RulesDialog.jsx";
import PlanCanvas from "./PlanCanvas.jsx";
import ChatPanel from "./ChatPanel.jsx";
import SourcesPanel from "./SourcesPanel.jsx";
import PublishPanel from "./PublishPanel.jsx";

const STEP_LABEL = { branch: "Načítám větev", structure: "Načítám strukturu", lessons: "Načítám lekce", tests: "Načítám testy", write: "Ukládám", done: "Hotovo" };

export default function CourseScreen({ project, account, onAccountChange, onSettings, onBack, onOpenProject, onNewProject }) {
  const { dir } = project;
  const [course, setCourse] = useState(null);
  const [selected, setSelected] = useState(null); // course | rules | block/… | topic/… | lesson/… | test/…
  const [item, setItem] = useState(null); // a card or question opened from a lesson: { key, lessonOid }
  const [tab, setTab] = useState("overview");
  const [lang, setLang] = useState(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [planHandle, setPlanHandle] = useState(null); // the plan of the agent open over the canvas (ChatPanel owns it)
  const [plansMenu, setPlansMenu] = useState(null); // the Plans menu: list of the plans of all chats
  const [projMenu, setProjMenu] = useState(null); // the course switcher: list of the courses
  const [courseMenu, setCourseMenu] = useState(false); // Kurz ▾: settings, rules, materials, versions, uuCourseKit
  useEffect(() => {
    if (!projMenu && !courseMenu) return;
    const close = (e) => { if (!e.target.closest?.("#projpick,#projinfow")) { setProjMenu(null); setCourseMenu(false); } };
    const esc = (e) => { if (e.key === "Escape") { setProjMenu(null); setCourseMenu(false); } };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [projMenu, courseMenu]);
  const toggleProj = async () => { if (projMenu) return setProjMenu(null); setProjMenu(await call("projects:list").catch(() => [])); };
  const menuDo = (fn) => () => { setCourseMenu(false); fn(); };
  const narrow = () => (document.getElementById("dash-pane")?.offsetWidth ?? 9999) < 820; // the tree floats over the content there
  const [planReq, setPlanReq] = useState(null); // open this plan: { chatId, index }
  async function togglePlans() {
    if (plansMenu) return setPlansMenu(null);
    try { setPlansMenu(await call("agent:plans", dir)); } catch (e) { toast(e.message, { err: true }); }
  }
  useEffect(() => {
    if (!plansMenu) return;
    const close = (e) => { if (!e.target.closest?.("#plansw")) setPlansMenu(null); };
    const esc = (e) => { if (e.key === "Escape") setPlansMenu(null); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [plansMenu]);
  const openPlan = (p) => { setPlansMenu(null); setChatOpen(true); setPlanReq({ chatId: p.chatId, index: p.index, n: Date.now() }); };
  const [rulesCount, setRulesCount] = useState(null);
  const [rulesRev, setRulesRev] = useState(0); // the agent recorded a rule: the dialog loads again
  const [revision, setRevision] = useState(0); // grows when the agent changes the course: the tree and the open editor load again
  const [chatOpen, setChatOpen] = useState(() => { try { return localStorage.getItem("ckstudio.chat") !== "0"; } catch { return true; } });
  // the structure panel: pinned next to the content, or folded to a rail on the left edge that slides it out on hover / click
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
  const toast = useToast();
  const sameCourse = (d) => d?.split(/[\\/]/).pop() === dir.split(/[\\/]/).pop();

  const load = useCallback(() => call("course:open", dir).then(setCourse, (e) => toast(e.message, { err: true })), [dir, toast]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => on("pull:progress", (p) => setPulling(p)), []);
  useEffect(() => on("course:changed", (p) => { if (p.dir?.split(/[\\/]/).pop() === dir.split(/[\\/]/).pop()) { setRevision((r) => r + 1); load(); } }), [dir, load]);
  useEffect(() => { try { localStorage.setItem("ckstudio.chat", chatOpen ? "1" : "0"); } catch { /* per viewer */ } }, [chatOpen]);

  async function doPull() {
    setPulling({ step: "branch" });
    try {
      const r = await call("course:pull", dir);
      setLastPull(r);
      toast(`Kurz stažen: ${r.counts.lesson} lekcí, ${r.counts.knowledgeCard} kartiček, ${r.counts.question} otázek, ${r.counts.test} testů.${r.localChangesKept ? ` Lokální změny (${r.localChangesKept}) jsou ve verzi „Před stažením“.` : ""}`, { ms: 6000 });
      await load();
    } catch (e) { toast(`Stažení se nepodařilo: ${e.message}`, { err: true }); }
    finally { setPulling(null); }
  }

  const languages = course?.course?.languages?.length ? course.course.languages : ["cs"];
  const editLang = lang && languages.includes(lang) ? lang : course?.course?.primaryLanguage ?? languages[0];
  const name = lsiText(course?.course?.name, editLang) || project.name;
  const pulled = Boolean(course?.remote);
  // Undo / Redo of course changes (deletes, moves, saves): ⌘Z / ⇧⌘Z outside a text field, or Edit ▸ Undo / Redo
  const editable = (el) => Boolean(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)));
  async function travel(which) {
    try {
      const r = await call(which === "undo" ? "course:undo" : "course:redo", dir);
      toast(`${which === "undo" ? "Vráceno" : "Zopakováno"}: ${r.label}${which === "undo" && r.redo ? " (⇧⌘Z zopakuje)" : ""}`);
      setRevision((n) => n + 1); load();
    } catch (e) { toast(e.message, { err: !/Není co/.test(e.message) }); }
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
  useMenuAction((id) => {
    if (id === "edit:undo" || id === "edit:redo") {
      if (editable(document.activeElement)) document.execCommand(id === "edit:undo" ? "undo" : "redo");
      else travel(id === "edit:undo" ? "undo" : "redo");
      return;
    }
    if (id === "course:settings") select("course");
    else if (id === "course:rules" || id === "rules:global") setRulesOpen(true);
    else if (id === "course:sources") setTab("sources");
    else if (id === "course:versions") setTab("versions");
    else if (id === "course:publish") setTab("publish");
    else if (id === "course:pull") { if (!pulling && account?.signedIn) doPull(); }
    else if (id === "course:openRemote") { if (course?.project?.course?.url) window.open(course.project.course.url, "_blank"); }
    else if (id === "chat:toggle") setChatOpen((o) => !o);
    else if (id === "chat:new") setChatOpen(true);
  }, useRef, useEffect);
  useEffect(() => {
    const count = () => call("rules:get", dir, "course").then((t) => setRulesCount((t.match(/^\s*[-*]\s+R-\d+/gm) ?? []).length), () => {});
    count();
    return on("rules:changed", (p) => { if (sameCourse(p.dir)) { count(); setRulesRev((n) => n + 1); } });
  }, [dir]);
  const select = (key) => { if (key === "rules") { setRulesOpen(true); return; } setItem(null); setSelected(key); setTab(key ? "entity" : "overview"); };
  const openItem = (lessonOid, key) => { setSelected(`lesson/${lessonOid}`); setItem({ key, lessonOid }); setTab("entity"); };
  const lessonOf = (oid) => course?.tree?.blocks.flatMap((b) => b.topics.flatMap((t) => t.lessons)).find((l) => l.oid === oid);
  const tabLabel = item ? KIND_LABEL[item.key.split("/")[0]] : selected === "rules" ? "Pravidla" : KIND_LABEL[selected?.split("/")[0]] ?? "Detail";
  const tabs = [["overview", "Přehled"], ...(selected ? [["entity", tabLabel]] : []), ["sources", "Materiály"], ["versions", "Verze"], ["publish", "Publikace"]];
  // what the author has open, for the agent ("this lesson", "the selected question")
  const context = (() => {
    if (item) return `${KIND_LABEL[item.key.split("/")[0]]} ${item.key} in lesson/${item.lessonOid}`;
    if (!selected || selected === "rules") return selected === "rules" ? "the rules of the course" : "";
    if (selected === "course") return "the settings of the course";
    const [kind, oid] = selected.split("/");
    const l = kind === "lesson" ? course?.lessons?.find((x) => x.oid === oid) : null;
    return `${KIND_LABEL[kind]} ${selected}${l ? ` „${lsiText(l.name, editLang)}“` : ""}`;
  })();
  const changed = () => load();
  async function addBlock() {
    try { const r = await call("course:mutate", dir, "addBlock", { lang: editLang }); await load(); select(`block/${r.result}`); } catch (e) { toast(e.message, { err: true }); }
  }
  function editor() {
    const common = { dir, lang: editLang, onChanged: changed };
    if (item) {
      const [kind, oid] = item.key.split("/");
      const back = () => setItem(null);
      const lesson = lessonOf(item.lessonOid);
      const nav = lesson && { lessonName: lsiText(lesson.name, editLang), items: lesson.items ?? [], current: item.key, go: (key) => setItem({ key, lessonOid: item.lessonOid }), back };
      return kind === "knowledgeCard" ? <CardEditor key={`${item.key}#${revision}`} {...common} oid={oid} onBack={back} nav={nav} /> : <QuestionEditor key={`${item.key}#${revision}`} {...common} oid={oid} onBack={back} nav={nav} />;
    }
    if (selected === "course") return <CourseEditor key={`course#${revision}`} {...common} />;
    const [kind, oid] = selected.split("/");
    if (kind === "block" || kind === "topic") return <StructureEditor key={`${selected}#${revision}`} {...common} entityKey={selected} onSelect={select} />;
    if (kind === "lesson") return <LessonEditor key={`${selected}#${revision}`} {...common} oid={oid} onSelect={select} onOpenItem={(key) => setItem({ key, lessonOid: oid })} />;
    if (kind === "test") return <TestEditor key={`${selected}#${revision}`} {...common} oid={oid} lessons={course.lessons} />;
    return null;
  }

  return (
    <div id="dash" className={`cs${chatOpen && pulled ? " with-chat" : ""}${docked ? " with-tree" : ""}`}>
      {/* as uu5Mock Studio: the agent docked on the left, the work on the right */}
      {chatOpen && pulled && <ChatPanel onPlan={setPlanHandle} openPlanRequest={planReq} dir={dir} context={context} lang={editLang} onClose={() => setChatOpen(false)} onOpenSources={() => setTab("sources")} />}
      <section id="dash-pane">
        <header id="dash-top" className="drag">
          <span className="grow" />
          <div className="dash-tools">
            {/* the header of uu5Mock Studio: the switcher, the view switch, the course menu, the account — groups of buttons (.tbgroup) */}
            <div id="projpick" className="tbgroup" role="group" aria-label="Kurz">
              <button id="projbtn" type="button" aria-haspopup="menu" aria-expanded={Boolean(projMenu)} title={`Kurz: ${name}`} onClick={toggleProj}>
                <Ico name="folder" /><span id="projname">{name}</span><svg className="zcar" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
              </button>
              {projMenu && (
                <div id="projmenu" role="menu">
                  {projMenu.map((p) => <button key={p.dir} type="button" role="menuitem" className={p.dir === dir ? "cur" : ""} onClick={() => { setProjMenu(null); if (p.dir !== dir) onOpenProject?.(p); }}><span>{p.courseName || p.name}</span>{p.dir === dir && <small>otevřený</small>}</button>)}
                  <hr />
                  <button type="button" role="menuitem" onClick={() => { setProjMenu(null); onBack(); }}>Všechny kurzy</button>
                  <button type="button" role="menuitem" onClick={() => { setProjMenu(null); onNewProject?.(); }}>Propojit kurz…</button>
                </div>
              )}
            </div>
            {pulled && (
              // Course | Plans ▾, as the view switch of uu5Mock Studio (Canvas | Sitemap | Plans)
              <div id="viewsw" className="tbgroup" role="group" aria-label="Zobrazení">
                <button type="button" aria-pressed={!planHandle} title="Obsah kurzu: struktura, editory, materiály" onClick={() => planHandle?.close()}>
                  <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="8" height="7" rx="1.5" /><rect x="13" y="4" width="8" height="7" rx="1.5" /><rect x="3" y="13" width="8" height="7" rx="1.5" /><rect x="13" y="13" width="8" height="7" rx="1.5" /></svg><span>Obsah</span>
                </button>
                <div id="plansw">
                  <button id="plansbtn" type="button" aria-haspopup="menu" aria-expanded={Boolean(plansMenu)} aria-pressed={Boolean(planHandle)} title="Plány agenta v tomto kurzu" onClick={togglePlans}>
                    <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5" /><path d="M9 13h7M9 17h5" /></svg><span>Plány</span><svg className="zcar" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
                  </button>
                  {plansMenu && (
                    <div id="plansmenu" role="menu">
                      {plansMenu.length === 0 && <div className="pm-empty">Zatím žádné plány. Přepněte agenta do režimu Plán a popište, co navrhnout.</div>}
                      {[["Návrhy", plansMenu.filter((p) => p.state === "proposed")], ["Starší", plansMenu.filter((p) => p.state !== "proposed")]].map(([sec, items]) => items.length > 0 && (
                        <React.Fragment key={sec}>
                          <div className="pm-sec">{sec}</div>
                          {items.map((p) => (
                            <div key={`${p.chatId}:${p.index}`} className={`pm-row${p.state === "proposed" ? "" : " off"}`}>
                              <button type="button" role="menuitem" className="pm-main" onClick={() => openPlan(p)} title={`${p.title} · konverzace ${p.chatTitle}`}>
                                <span className="pm-title">{p.title}</span>
                                <span className="pm-meta">{p.lessons ? `${p.lessons} lekcí · ` : ""}{new Date(p.updatedAt).toLocaleDateString("cs")}</span>
                              </button>
                              <span className={`pm-chip plan-state ${p.state}`}>{{ proposed: "návrh", approved: "schválený", superseded: "nahrazený", discarded: "zahozený" }[p.state]}</span>
                            </div>
                          ))}
                        </React.Fragment>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
            <div id="projsw" className="tbgroup" role="group" aria-label="Kurz a agent">
              <button type="button" className={treePinned ? "on" : ""} aria-pressed={treePinned} title={treePinned ? "Odepnout strukturu: schová se k okraji a vyjede po najetí myší" : "Připnout strukturu vedle obsahu"} onClick={() => { setTreePinned(!treePinned); setPeek(false); }}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><line x1="9" y1="4" x2="9" y2="20" /></svg><span>Struktura</span></button>
              <div id="projinfow">
                <button id="projinfo" type="button" aria-haspopup="menu" aria-expanded={courseMenu} className={courseMenu ? "open" : ""} title="Kurz: nastavení, pravidla, materiály, verze, uuCourseKit" onClick={() => setCourseMenu(!courseMenu)}>
                  {rulesCount ? <span className="rbadge" title={`${rulesCount} pravidel`}>{rulesCount}</span> : null}<Ico name="book" /><span>Kurz</span><svg className="zcar" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
                </button>
                {courseMenu && (
                  <div id="projinfomenu" role="menu">
                    <button type="button" role="menuitem" onClick={menuDo(() => select("course"))}>Nastavení kurzu…</button>
                    <button type="button" role="menuitem" onClick={menuDo(() => setRulesOpen(true))}>Pravidla…<small>{rulesCount ? `${rulesCount}` : "žádná"}</small></button>
                    <button type="button" role="menuitem" onClick={menuDo(() => setTab("sources"))}>Studijní materiály</button>
                    <button type="button" role="menuitem" onClick={menuDo(() => setTab("versions"))}>Verze</button>
                    <i className="pi-sep" />
                    <button type="button" role="menuitem" disabled={Boolean(pulling) || !account?.signedIn} onClick={menuDo(doPull)}>{pulled ? "Stáhnout znovu z uuCourseKit" : "Stáhnout kurz z uuCourseKit"}<small>⇧⌘R</small></button>
                    {course?.project?.course?.url && <button type="button" role="menuitem" onClick={menuDo(() => window.open(course.project.course.url, "_blank"))}>Otevřít v uuCourseKit</button>}
                  </div>
                )}
              </div>
              <button type="button" className={chatOpen ? "on" : ""} aria-pressed={chatOpen} title={chatOpen ? "Skrýt agenta (⇧⌘L)" : "Zobrazit agenta (⇧⌘L)"} onClick={() => setChatOpen(!chatOpen)}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg><span>Agent</span></button>
              {pulled
                ? <button type="button" className={`pubbtn${course?.localChanges?.length ? " has" : ""}`} disabled={!account?.signedIn} title="Zkontrolovat a publikovat změny do uuCourseKit (⇧⌘P)" onClick={() => setTab("publish")}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><polyline points="16 16 12 12 8 16" /><line x1="12" y1="12" x2="12" y2="21" /><path d="M20.4 18.4A5 5 0 0 0 18 9h-1.3A8 8 0 1 0 3 16.3" /></svg><span>Publikovat</span>{course?.localChanges?.length ? <span className="pubcount">{course.localChanges.length}</span> : null}</button>
                : <button type="button" className="pubbtn has" disabled={Boolean(pulling) || !account?.signedIn} title={account?.signedIn ? "Načíst aktuální stav větve z uuCourseKit" : "Nejdřív se přihlaste do Plus4U"} onClick={doPull}><Ico name="sync" /><span>Stáhnout kurz</span></button>}
            </div>
            <div id="acctgrp">
            <AccountButton account={account} onChange={onAccountChange} />
            </div>
          </div>
        </header>
        {planHandle && <PlanCanvas handle={planHandle} />}
        <div className="cs-body">
        {!docked && (
          // folded: a rail on the left edge; hovering or clicking it slides the panel out over the content
          <nav className={`cs-rail${peek ? " on" : ""}`} aria-label="Kurz">
            <button type="button" className={selected === "course" && !item ? "cur" : ""} title="Nastavení kurzu" aria-label="Nastavení kurzu" onClick={() => { setPeek(false); select("course"); }}><Ico name="settings" /></button>
            <button type="button" title="Pravidla kurzu (⌥⌘R)" aria-label="Pravidla kurzu" onClick={() => { setPeek(false); setRulesOpen(true); }}><Ico name="book" />{rulesCount ? <span className="rbadge">{rulesCount}</span> : null}</button>
            <span className="cs-rail-sep" />
            <button type="button" className={peek ? "cur" : ""} title="Struktura kurzu (najeďte myší nebo klikněte)" aria-label="Struktura kurzu" aria-expanded={peek}
              onMouseEnter={() => { clearTimeout(peekTimer.current); peekTimer.current = setTimeout(() => setPeek(true), 150); }} onMouseLeave={() => hidePeek(500)} onClick={() => (peek ? setPeek(false) : showPeek())}>
              <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="6" height="5" rx="1" /><rect x="11" y="10" width="10" height="4" rx="1" /><rect x="11" y="17" width="10" height="4" rx="1" /><path d="M6 8v11h5M6 12h5" /></svg>
            </button>
            {pulled && <button type="button" title="Přidat blok" aria-label="Přidat blok" onClick={() => { setPeek(false); addBlock(); }}><Ico name="plus" /></button>}
          </nav>
        )}
        {course && (
          <aside className={`cs-tree${docked ? "" : ` drawer${peek ? " open" : ""}`}`} aria-label="Struktura kurzu" onMouseEnter={docked ? undefined : showPeek} onMouseLeave={docked ? undefined : () => hidePeek()}>
            <div className="cs-tree-head">
              <span className="ct-head">Struktura kurzu</span>
              <button type="button" className={`icon cs-pin${treePinned ? " on" : ""}`} title={treePinned ? "Odepnout: schovat k okraji, vyjede po najetí myší" : "Připnout vedle obsahu"} aria-label={treePinned ? "Odepnout strukturu" : "Připnout strukturu"} aria-pressed={treePinned} onClick={() => { setTreePinned(!treePinned); setPeek(false); }}>
                <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l-1 6 3 3v2H7v-2l3-3z" /><line x1="12" y1="15" x2="12" y2="21" /></svg>
              </button>
            </div>
            <div id="course-tree">
              {course && pulled ? <CourseTree tree={course.tree} tests={course.tests} selected={selected} item={item?.key} onSelect={(k) => { select(k); if (narrow()) setTreeOpen(false); }} onSelectItem={(l, k) => { openItem(l, k); if (narrow()) setTreeOpen(false); }} lang={editLang} onAddBlock={addBlock} /> : <p className="mute" style={{ padding: "4px 10px", margin: 0 }}>{course ? "Strom se zobrazí po stažení kurzu." : "Načítám…"}</p>}
            </div>
          </aside>
        )}
        <div id="dash-scroll"><div className="cv-main">
          {course && (
            <div className="cv-sub cv-row">
              <span className="grow">
              větev {course.project?.course?.bid} · {pulled ? `staženo ${formatTs(course.remote.pulledAt)}` : "zatím nestaženo"}
              {course.localChanges.length > 0 && ` · lokální změny: ${course.localChanges.length}`}
              </span>
              {languages.length > 1 && (
                <span className="ef-seg" role="radiogroup" aria-label="Jazyk úprav" title="Jazyk, ve kterém upravujete texty">
                  {languages.map((l) => <button key={l} type="button" role="radio" aria-checked={editLang === l} onClick={() => setLang(l)}>{l}</button>)}
                </span>
              )}
            </div>
          )}
          {pulling && <div className="cv-progress"><span className="st run" />{STEP_LABEL[pulling.step] ?? pulling.step}{pulling.total ? ` ${pulling.done}/${pulling.total}` : ""}…</div>}
          <div className="cv-tabs" role="tablist">
            {tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}>{label}</button>)}
          </div>
          {!course ? <p className="mute">Načítám…</p> : tab === "overview" ? <Overview course={course} lastPull={lastPull} /> : tab === "entity" && selected ? editor() : tab === "publish" ? <PublishPanel dir={dir} lang={editLang} account={account} onDone={() => { setRevision((r) => r + 1); load(); }} /> : tab === "sources" ? <SourcesPanel dir={dir} lessons={course.lessons} lang={editLang} revision={revision} /> : <SnapshotsPanel dir={dir} onRestored={load} />}
        </div></div>
        </div>
      </section>
      {rulesOpen && <RulesDialog key={rulesRev} dir={dir} lessons={course?.lessons ?? []} lang={editLang} onCount={setRulesCount} onClose={() => setRulesOpen(false)} />}
    </div>
  );
}

function Overview({ course, lastPull }) {
  if (!course.remote) return <div className="cv-card">Kurz zatím není stažený. Přihlaste se do Plus4U a stáhněte ho tlačítkem „Stáhnout kurz“. Uloží se do počítače a můžete s ním pracovat offline.</div>;
  const c = course.counts, cfg = course.course ?? {};
  const rows = [
    ["Struktura", `${c.block} bloků · ${c.topic} témat · ${c.lesson} lekcí`],
    ["Obsah", `${c.knowledgeCard} kartiček · ${c.question} otázek · ${c.test} testů`],
    ["Jazyky", `${(cfg.languages ?? []).join(", ")}${cfg.primaryLanguage ? ` (primární ${cfg.primaryLanguage})` : ""}`],
    ["Typ struktury", cfg.structureType ?? "—"],
    ["Autoři", (cfg.leadingAuthorList ?? []).map((a) => a.name).join(", ") || "—"],
    ["Větev", `${lsiText(course.remote.branch?.name) || "—"} (${course.remote.branch?.state ?? "?"})`],
  ];
  return (
    <>
      <div className="cv-card cv-kv">{rows.map(([k, v]) => <React.Fragment key={k}><div>{k}</div><div>{v}</div></React.Fragment>)}</div>
      {course.invalid.length > 0 ? (
        <div className="cv-card cv-warn"><b>{course.invalid.length} položek neodpovídá datovému modelu uuCourseKit</b><div className="mute">{course.invalid.slice(0, 8).join(", ")}{course.invalid.length > 8 ? "…" : ""}</div></div>
      ) : lastPull && <div className="mute">Všechny položky odpovídají datovému modelu uuCourseKit.</div>}
    </>
  );
}
