// The start screen, built like the dashboard of uu5Mock Studio (#dash): the sidebar with the brand, the navigation and the projects
// folder; the pane with the header (New…, account) and the grid of course projects.
import React from "react";
import UpdateStrips from "@uun/uustudio-ui/UpdateStrips.jsx";
import { useState, useEffect, useCallback, useMemo } from "uu5g05";
import { call, lsiText, formatTs } from "./api.js";
import { Ico, Dialog, useToast } from "@uun/uustudio-ui/ui.jsx";
import AccountButton from "@uun/uustudio-ui/AccountButton.jsx";
import CourseLogo from "./CourseLogo.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { useCourseUrl, URL_ERROR } from "./CourseLink.jsx";

const FILTERS = [["all", t("Všechny", "All")], ["pulled", t("Stažené", "Downloaded")], ["new", t("Nestažené", "Not downloaded")]];

export default function Dashboard({ account, onAccountChange, onOpen, onRestore, createRequest = 0 }) {
  const [projects, setProjects] = useState(null);
  const [root, setRoot] = useState("");
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState(null); // the project whose removal is being confirmed
  useEffect(() => { if (createRequest) setCreating(true); }, [createRequest]);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [view, setView] = useState(() => { try { return localStorage.getItem("ckstudio.dashView") || "grid"; } catch { return "grid"; } });
  const toast = useToast();

  const load = useCallback(() => call("projects:list").then(setProjects, (e) => { setProjects([]); toast(e.message, { err: true }); }), [toast]);
  useEffect(() => { load(); call("app:info").then((i) => setRoot(i.root), () => {}); }, [load]);
  useEffect(() => { try { localStorage.setItem("ckstudio.dashView", view); } catch { /* per-viewer convenience */ } }, [view]);

  const shown = useMemo(() => (projects ?? []).filter((p) => (filter === "all" || (filter === "pulled" ? p.pulledAt : !p.pulledAt)) && (!query || `${p.name} ${lsiText(p.courseName)}`.toLowerCase().includes(query.toLowerCase()))), [projects, filter, query]);
  const open = (p) => onOpen({ dir: p.dir, name: p.name });
  // the order of the courses: drag a tile (or a row) before or after another one, or ⌥← / ⌥→ (⌥↑ / ⌥↓ in the list) on a focused tile;
  // the order is kept in the projects folder (projects:order) and the File menu follows it
  const [drag, setDrag] = useState(null); // { dir, over, after }
  const reorder = async (from, to, after) => {
    if (!projects || from === to) return;
    const list = projects.filter((p) => p.dir !== from), moved = projects.find((p) => p.dir === from);
    const i = list.findIndex((p) => p.dir === to); if (!moved || i < 0) return;
    list.splice(after ? i + 1 : i, 0, moved);
    setProjects(list);
    try { await call("projects:order", list.map((p) => p.dir)); call("app:menuContext", null).catch(() => {}); } catch (e) { toast(e.message, { err: true }); load(); }
  };
  const step = (p, d) => { const i = shown.indexOf(p), other = shown[i + d]; if (other) reorder(p.dir, other.dir, d > 0); };
  const dragProps = (p) => ({
    draggable: true,
    onDragStart: (e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.name); setDrag({ dir: p.dir }); },
    onDragEnd: () => setDrag(null),
    onDragOver: (e) => {
      if (!drag || drag.dir === p.dir) return;
      e.preventDefault(); e.dataTransfer.dropEffect = "move";
      const r = e.currentTarget.getBoundingClientRect(), after = view === "list" ? e.clientY > r.top + r.height / 2 : e.clientX > r.left + r.width / 2;
      if (drag.over !== p.dir || drag.after !== after) setDrag({ ...drag, over: p.dir, after });
    },
    onDrop: (e) => { e.preventDefault(); if (drag) reorder(drag.dir, p.dir, drag.after); setDrag(null); },
  });
  const folderName = root.split(/[\\/]/).filter(Boolean).pop() || root;

  return (
    <div id="dash">
      <aside id="dash-side">
        <div id="dash-brand" className="drag"><img src="assets/icon.svg" alt="" /><b>uuCourseKit Studio</b></div>
        <nav id="dash-nav">
          <button type="button" className="on"><Ico name="folder" />{t("Všechny kurzy", "All courses")}</button>
        </nav>
        <div id="dash-where">
          <span className="mute">{t("Složka projektů", "Projects folder")}</span>
          <b id="dash-path" title={root}>{folderName}</b>
          <div className="dw-row"><button type="button" onClick={() => call("projects:reveal").catch((e) => toast(e.message, { err: true }))}>{t("Zobrazit", "Show")}</button></div>
        </div>
      </aside>
      <section id="dash-pane">
        <header id="dash-top" className="drag">
          <h1>{t("Kurzy", "Courses")}</h1>
          <div className="dash-tools">
            {onRestore && <button type="button" onClick={onRestore} title={t("Načíst soubor zálohy (.ckbackup) jako nový kurz nebo do kurzu, který máte", "Load a backup file (.ckbackup) as a new course or into a course you have")}><Ico name="upload" />{t("Importovat zálohu", "Import a backup")}</button>}
            <span id="dash-new" className="dash-split"><button id="dash-newbtn" type="button" className="primary" onClick={() => setCreating(true)}><Ico name="plus" />{t("Přidat kurz", "Add course")}</button></span>
            <AccountButton account={account} onChange={onAccountChange} />
          </div>
        </header>
        <div id="updates"><UpdateStrips /></div>
        <div id="dash-scroll"><main id="dash-main">
          <section id="dash-recent" style={{ marginTop: 8 }}>
            <div className="dash-head">
              <h2>{t("Vaše kurzy", "Your courses")}</h2>
              <input id="dash-search" type="search" placeholder={t("Hledat kurzy…", "Search courses…")} autoComplete="off" spellCheck={false} value={query} onChange={(e) => setQuery(e.target.value)} />
              <div id="dash-views" role="group" aria-label={t("Zobrazení", "View")}>
                <button type="button" className={view === "grid" ? "on" : ""} title={t("Mřížka", "Grid")} aria-label={t("Mřížka", "Grid")} onClick={() => setView("grid")}><Ico name="grid" /></button>
                <button type="button" className={view === "list" ? "on" : ""} title={t("Seznam", "List")} aria-label={t("Seznam", "List")} onClick={() => setView("list")}><Ico name="list" /></button>
              </div>
            </div>
            <div id="dash-filters" role="group" aria-label={t("Filtr kurzů", "Course filter")}>
              {FILTERS.map(([id, label]) => <button key={id} type="button" className={filter === id ? "on" : ""} onClick={() => setFilter(id)}>{label}</button>)}
            </div>
            <div id="dash-grid" className={view === "list" ? "list" : ""}>
              {projects == null ? <p className="dc-none mute">{t("Načítám…", "Loading…")}</p> : shown.length === 0 ? (
                <p className="dc-none mute">{projects.length ? t("Žádný kurz neodpovídá filtru.", "No course matches the filter.") : t("Zatím tu není žádný kurz. Přidejte kurz z uuCourseKit: vložte jeho adresu (větev kurzu). Kurz se stáhne do počítače a můžete s ním pracovat i offline.", "No courses yet. Add a course from uuCourseKit: paste its address (the course branch). The course is downloaded to your computer and you can work with it offline too.")}</p>
              ) : shown.map((p) => (
                <div key={p.dir} className={`dcw${drag?.dir === p.dir ? " dragging" : ""}${drag?.over === p.dir ? (drag.after ? " drop-after" : " drop-before") : ""}`} {...dragProps(p)}>
                  <button type="button" className="dc" onClick={() => open(p)} title={t(`${p.dir}\nPořadí změníte přetažením (nebo ⌥ + šipka).`, `${p.dir}\nDrag to change the order (or ⌥ + arrow).`)}
                    onKeyDown={(e) => { if (!e.altKey) return; const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); step(p, d); } }}>
                    <div className="dc-pic">{p.logo ? <CourseLogo logo={p.logo} type="16x9" className="plogo" fallbackTitle={lsiText(p.courseName) || p.name} /> : <span className="dc-initial">{(p.name || "?").trim()[0]?.toUpperCase()}</span>}</div>
                    <div className="dc-meta">
                      <b>{p.name}</b>
                      <span className="mute">{lsiText(p.courseName) || (p.course?.bid ? t(`větev ${p.course.bid}`, `branch ${p.course.bid}`) : "")}</span>
                      <div className="dc-tags">
                        {!p.course?.bid && <span className="dc-tag plan" title={t("Kurz obnovený ze zálohy bez propojení: propojte ho s adresou kurzu v uuCourseKit, až ji budete mít.", "A course restored from a backup without its link: link it with the address of a course in uuCourseKit once you have it.")}>{t("nepropojeno", "not linked")}</span>}
                        {p.pulledAt ? <span className="dc-tag">{t("staženo", "downloaded")} {formatTs(p.pulledAt)}</span> : <span className="dc-tag plan">{t("zatím nestaženo", "not downloaded yet")}</span>}
                      </div>
                    </div>
                  </button>
                  <button type="button" className="dc-rm" title={t("Odebrat kurz ze Studia", "Remove the course from Studio")} aria-label={t(`Odebrat kurz ${p.name}`, `Remove the course ${p.name}`)} onClick={() => setRemoving(p)}><Ico name="trash" /></button>
                </div>
              ))}
            </div>
          </section>
        </main></div>
      </section>
      {removing && <RemoveProjectDialog project={removing} onClose={() => setRemoving(null)} onRemoved={() => { setRemoving(null); toast(t(`Kurz „${removing.name}“ je odebraný. Jeho složka je v Koši.`, `The course “${removing.name}” is removed. Its folder is in the Trash.`)); call("app:menuContext", null).catch(() => {}); load(); }} />}
      {creating && <CreateProjectDialog onClose={() => setCreating(false)} onCreated={(p) => { setCreating(false); load(); onOpen({ dir: p.dir, name: p.name, autoPull: true }); }} />}
    </div>
  );
}

/** Removing a linked course from Studio: its folder goes to the trash; the course in uuCourseKit stays as it is. */
function RemoveProjectDialog({ project, onClose, onRemoved }) {
  const [info, setInfo] = useState(null); // { unpublished, busy } | { error }
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { call("projects:removeInfo", project.dir).then(setInfo, (e) => setInfo({ error: e.message })); }, [project.dir]);
  async function submit() {
    setBusy(true); setErr("");
    try { await call("projects:remove", project.dir); onRemoved(); } catch (e) { setErr(e.message); setBusy(false); }
  }
  const n = info?.unpublished;
  return (
    <Dialog boxId="dialog" as="form" title={t("Odebrat propojený kurz", "Remove the linked course")} onClose={onClose} onSubmit={submit}>
      <p>{t(`Kurz „${project.name}“ zmizí ze Studia. Jeho složka se přesune do Koše, odkud ji můžete vrátit. Kurz v uuCourseKit zůstane, jak je, a můžete ho kdykoli propojit znovu.`, `The course “${project.name}” disappears from Studio. Its folder goes to the Trash, from where you can put it back. The course in uuCourseKit stays as it is, and you can link it again at any time.`)}</p>
      {info == null ? <p className="mute">{t("Zjišťuji nepublikované změny…", "Checking for unpublished changes…")}</p>
        : n > 0 ? <p className="warn"><b>{t(`Kurz má ${n} nepublikovaných změn.`, `The course has ${n} unpublished changes.`)}</b> {t("V uuCourseKit nejsou; po odebrání zůstanou jen ve složce v Koši.", "They are not in uuCourseKit; after the removal they stay only in the folder in the Trash.")}</p>
        : n == null && !info.error ? <p className="mute">{t("Nepublikované změny se nepodařilo zjistit (kurz možná ještě nebyl stažen).", "Unpublished changes could not be checked (the course may not be downloaded yet).")}</p> : null}
      {info?.busy && <p className="warn">{t("Na kurzu teď běží publikace, agent nebo kontrola. Počkejte, až skončí.", "Publishing, the agent or a check is running on the course now. Wait until it ends.")}</p>}
      <p id="dlg-err" className="mute">{err || info?.error || ""}</p>
      <div className="row"><button type="button" onClick={onClose} autoFocus>{t("Zrušit", "Cancel")}</button><button id="dlg-ok" type="submit" className="danger" disabled={busy || info == null || info.busy || Boolean(info.error)}>{busy ? t("Odebírám…", "Removing…") : t("Odebrat kurz", "Remove course")}</button></div>
    </Dialog>
  );
}

function CreateProjectDialog({ onClose, onCreated }) {
  const c = useCourseUrl();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (c.taken) return;
    if (!c.valid) return setErr(URL_ERROR);
    setBusy(true); setErr("");
    try { onCreated(await call("projects:create", { courseUrl: c.url.trim(), name: c.name.trim() || (c.peek && c.peek.courseName) || "" })); } catch (e) { setErr(e.message); setBusy(false); }
  }
  return (
    <Dialog boxId="dialog" as="form" title={t("Přidat kurz z uuCourseKit", "Add a course from uuCourseKit")} onClose={onClose} onSubmit={submit}>
      {c.fields}
      <p id="dlg-err" className="mute">{err}</p>
      <div className="row"><button type="button" onClick={onClose}>{t("Zrušit", "Cancel")}</button><button id="dlg-ok" type="submit" disabled={busy || c.loading || Boolean(c.taken)}>{busy ? t("Přidávám…", "Adding…") : t("Přidat a stáhnout", "Add and download")}</button></div>
    </Dialog>
  );
}
