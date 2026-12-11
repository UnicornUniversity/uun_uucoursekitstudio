// The start screen, built like the dashboard of uu5Mock Studio (#dash): the sidebar with the brand, the navigation and the projects
// folder; the pane with the header (New…, account) and the grid of course projects.
import React from "react";
import UpdateStrips from "./UpdateStrips.jsx";
import { useState, useEffect, useCallback, useMemo } from "uu5g05";
import { call, lsiText, formatTs } from "./api.js";
import { Ico, Dialog, useToast } from "./ui.jsx";
import AccountButton from "./AccountButton.jsx";
import CourseTile from "./CourseTile.jsx";
import { t } from "./i18n.js";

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
            {onRestore && <button type="button" onClick={onRestore} title={t("Obnovit kurz ze souboru zálohy (.ckbackup)", "Restore a course from a backup file (.ckbackup)")}><Ico name="upload" />{t("Obnovit ze zálohy", "Restore from backup")}</button>}
            <span id="dash-new" className="dash-split"><button id="dash-newbtn" type="button" className="primary" onClick={() => setCreating(true)}><Ico name="plus" />{t("Propojit kurz", "Link course")}</button></span>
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
                <p className="dc-none mute">{projects.length ? t("Žádný kurz neodpovídá filtru.", "No course matches the filter.") : t("Zatím tu není žádný kurz. Propojte kurz z uuCourseKit: vložte jeho adresu s parametrem ?bid= (větev kurzu). Kurz se stáhne do počítače a můžete s ním pracovat i offline.", "No courses yet. Link a course from uuCourseKit: paste its address with the ?bid= parameter (the course branch). The course is downloaded to your computer and you can work with it offline too.")}</p>
              ) : shown.map((p) => (
                <div key={p.dir} className={`dcw${drag?.dir === p.dir ? " dragging" : ""}${drag?.over === p.dir ? (drag.after ? " drop-after" : " drop-before") : ""}`} {...dragProps(p)}>
                  <button type="button" className="dc" onClick={() => open(p)} title={t(`${p.dir}\nPořadí změníte přetažením (nebo ⌥ + šipka).`, `${p.dir}\nDrag to change the order (or ⌥ + arrow).`)}
                    onKeyDown={(e) => { if (!e.altKey) return; const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); step(p, d); } }}>
                    <div className="dc-pic">{p.logo ? <CourseTile logo={p.logo} fallbackTitle={lsiText(p.courseName) || p.name} /> : <span className="dc-initial">{(p.name || "?").trim()[0]?.toUpperCase()}</span>}</div>
                    <div className="dc-meta">
                      <b>{p.name}</b>
                      <span className="mute">{lsiText(p.courseName) || t(`větev ${p.course?.bid}`, `branch ${p.course?.bid}`)}</span>
                      <div className="dc-tags">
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
      {creating && <CreateProjectDialog onClose={() => setCreating(false)} onCreated={(p) => { setCreating(false); load(); open(p); }} />}
    </div>
  );
}

// a course branch: …/<route>?bid=<branchId> or the branch page …/branch?id=<branchId>
const URL_RE = /^https:\/\/[^/]+\/uu-coursekit-maing02\/(?:\d+-)?[0-9a-f]{32}\/(?:[^?]*\?(.*&)?bid=[0-9a-f]{24}|branch\/?\?(.*&)?id=[0-9a-f]{24})/i;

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
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false); // the author wrote a name: it is not replaced by the name of the course
  const [peek, setPeek] = useState(null); // { courseName, branchName } | { error } | "loading"
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  // the name of the course and its branch, read from uuCourseKit as soon as the address is valid
  useEffect(() => {
    const u = url.trim();
    if (!URL_RE.test(u)) { setPeek(null); return; }
    let live = true;
    setPeek("loading");
    const timer = setTimeout(() => call("projects:peek", u).then((p) => {
      if (!live) return;
      setPeek(p);
      if (!touched && p.courseName) setName(p.branchCode && p.branchCode !== "master" && p.branchName ? `${p.courseName} (${p.branchName})` : p.courseName);
    }, (e) => live && setPeek({ error: e.message })), 400);
    return () => { live = false; clearTimeout(timer); };
  }, [url]);
  async function submit() {
    if (!URL_RE.test(url.trim())) return setErr(t("Adresa musí být kurz uuCourseKit g02 s parametrem ?bid= nebo stránka větve (branch?id=).", "The address must be a uuCourseKit g02 course with the ?bid= parameter or a branch page (branch?id=)."));
    setBusy(true); setErr("");
    try { onCreated(await call("projects:create", { courseUrl: url.trim(), name: name.trim() || (peek && peek.courseName) || "" })); } catch (e) { setErr(e.message); setBusy(false); }
  }
  const loading = peek === "loading";
  const signIn = peek?.error && /sign in|login|Sign in/i.test(peek.error);
  const info = peek === "loading" ? t("Načítám název kurzu z uuCourseKit…", "Loading the course name from uuCourseKit…")
    : peek?.error ? t(`Název kurzu se nepodařilo načíst (${signIn ? "přihlaste se do Plus4U" : peek.error}). Zadejte ho ručně.`, `Could not load the course name (${signIn ? "sign in to Plus4U" : peek.error}). Enter it manually.`)
    : peek?.courseName ? t(`Kurz „${peek.courseName}“, větev ${peek.branchName || peek.branchCode || ""}.`, `Course “${peek.courseName}”, branch ${peek.branchName || peek.branchCode || ""}.`)
    : peek ? t(`Kurz nalezen (větev ${peek.branchName || peek.branchCode || ""}), ale nemá v uuCourseKit název. Zadejte ho ručně.`, `Course found (branch ${peek.branchName || peek.branchCode || ""}), but it has no name in uuCourseKit. Enter it manually.`)
    : t("Otevřete kurz v uuCourseKit a zkopírujte adresu z prohlížeče. Parametr bid určuje větev kurzu.", "Open the course in uuCourseKit and copy the address from the browser. The bid parameter selects the course branch.");
  return (
    <Dialog boxId="dialog" as="form" title={t("Propojit kurz z uuCourseKit", "Link a course from uuCourseKit")} onClose={onClose} onSubmit={submit}>
      <label className="field-label" htmlFor="dlg-input">{t("Adresa kurzu", "Course address")}</label>
      <input id="dlg-input" name="courseUrl" autoFocus autoComplete="off" spellCheck={false} placeholder="https://uuapp.plus4u.net/uu-coursekit-maing02/…/courseMenu?bid=…" value={url} onChange={(e) => setUrl(e.target.value)} />
      <p className={`field-help${loading ? " loading" : peek?.courseName ? " found" : ""}`} aria-live="polite">{loading && <span className="spin" aria-hidden="true" />}{info}</p>
      <label className="field-label" htmlFor="ck-name">{t("Název projektu", "Project name")}</label>
      <span className={`field-wrap${loading ? " loading" : ""}`}>
        <input id="ck-name" className="field" autoComplete="off" aria-busy={loading} placeholder={loading ? t("Načítám název kurzu…", "Loading the course name…") : peek?.courseName || t("Název kurzu se načte z uuCourseKit", "The course name is loaded from uuCourseKit")} value={name} onChange={(e) => { setName(e.target.value); setTouched(true); }} />
        {loading && <span className="spin" aria-hidden="true" />}
      </span>
      <p id="dlg-err" className="mute">{err}</p>
      <div className="row"><button type="button" onClick={onClose}>{t("Zrušit", "Cancel")}</button><button id="dlg-ok" type="submit" disabled={busy || peek === "loading"}>{busy ? t("Propojuji…", "Linking…") : t("Propojit", "Link")}</button></div>
    </Dialog>
  );
}
