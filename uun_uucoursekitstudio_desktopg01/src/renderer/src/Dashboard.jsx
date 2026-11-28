// The start screen, built like the dashboard of uu5Mock Studio (#dash): the sidebar with the brand, the navigation and the projects
// folder; the pane with the header (New…, account) and the grid of course projects.
import React from "react";
import { useState, useEffect, useCallback, useMemo } from "uu5g05";
import { call, lsiText, formatTs } from "./api.js";
import { Ico, Dialog, useToast } from "./ui.jsx";
import AccountButton from "./AccountButton.jsx";
import CourseTile from "./CourseTile.jsx";

const FILTERS = [["all", "Všechny"], ["pulled", "Stažené"], ["new", "Nestažené"]];

export default function Dashboard({ account, onAccountChange, onSettings, onOpen }) {
  const [projects, setProjects] = useState(null);
  const [root, setRoot] = useState("");
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [view, setView] = useState(() => { try { return localStorage.getItem("ckstudio.dashView") || "grid"; } catch { return "grid"; } });
  const toast = useToast();

  const load = useCallback(() => call("projects:list").then(setProjects, (e) => { setProjects([]); toast(e.message, { err: true }); }), [toast]);
  useEffect(() => { load(); call("app:info").then((i) => setRoot(i.root), () => {}); }, [load]);
  useEffect(() => { try { localStorage.setItem("ckstudio.dashView", view); } catch { /* per-viewer convenience */ } }, [view]);

  const shown = useMemo(() => (projects ?? []).filter((p) => (filter === "all" || (filter === "pulled" ? p.pulledAt : !p.pulledAt)) && (!query || `${p.name} ${lsiText(p.courseName)}`.toLowerCase().includes(query.toLowerCase()))), [projects, filter, query]);
  const open = (p) => onOpen({ dir: p.dir, name: p.name });
  const folderName = root.split(/[\\/]/).filter(Boolean).pop() || root;

  return (
    <div id="dash">
      <aside id="dash-side">
        <div id="dash-brand" className="drag"><img src="assets/icon.svg" alt="" /><b>uuCourseKit Studio</b></div>
        <nav id="dash-nav">
          <button type="button" className="on"><Ico name="folder" />Všechny kurzy</button>
        </nav>
        <div id="dash-where">
          <span className="mute">Složka projektů</span>
          <b id="dash-path" title={root}>{folderName}</b>
          <div className="dw-row"><button type="button" onClick={() => call("projects:reveal").catch((e) => toast(e.message, { err: true }))}>Zobrazit</button></div>
        </div>
      </aside>
      <section id="dash-pane">
        <header id="dash-top" className="drag">
          <h1>Kurzy</h1>
          <div className="dash-tools">
            <button type="button" className="icon" title="Nastavení" aria-label="Nastavení" onClick={onSettings}><Ico name="settings" /></button>
            <span id="dash-new" className="dash-split"><button id="dash-newbtn" type="button" className="primary" onClick={() => setCreating(true)}><Ico name="plus" />Propojit kurz</button></span>
            <AccountButton account={account} onChange={onAccountChange} />
          </div>
        </header>
        <div id="dash-scroll"><main id="dash-main">
          <section id="dash-recent" style={{ marginTop: 8 }}>
            <div className="dash-head">
              <h2>Vaše kurzy</h2>
              <input id="dash-search" type="search" placeholder="Hledat kurzy…" autoComplete="off" spellCheck={false} value={query} onChange={(e) => setQuery(e.target.value)} />
              <div id="dash-views" role="group" aria-label="Zobrazení">
                <button type="button" className={view === "grid" ? "on" : ""} title="Mřížka" aria-label="Mřížka" onClick={() => setView("grid")}><Ico name="grid" /></button>
                <button type="button" className={view === "list" ? "on" : ""} title="Seznam" aria-label="Seznam" onClick={() => setView("list")}><Ico name="list" /></button>
              </div>
            </div>
            <div id="dash-filters" role="group" aria-label="Filtr kurzů">
              {FILTERS.map(([id, label]) => <button key={id} type="button" className={filter === id ? "on" : ""} onClick={() => setFilter(id)}>{label}</button>)}
            </div>
            <div id="dash-grid" className={view === "list" ? "list" : ""}>
              {projects == null ? <p className="dc-none mute">Načítám…</p> : shown.length === 0 ? (
                <p className="dc-none mute">{projects.length ? "Žádný kurz neodpovídá filtru." : "Zatím tu není žádný kurz. Propojte kurz z uuCourseKit: vložte jeho adresu s parametrem ?bid= (větev kurzu). Kurz se stáhne do počítače a můžete s ním pracovat i offline."}</p>
              ) : shown.map((p) => (
                <div key={p.dir} className="dcw">
                  <button type="button" className="dc" onClick={() => open(p)} title={p.dir}>
                    <div className="dc-pic">{p.logo ? <CourseTile logo={p.logo} fallbackTitle={lsiText(p.courseName) || p.name} /> : <span className="dc-initial">{(p.name || "?").trim()[0]?.toUpperCase()}</span>}</div>
                    <div className="dc-meta">
                      <b>{p.name}</b>
                      <span className="mute">{lsiText(p.courseName) || `větev ${p.course?.bid}`}</span>
                      <div className="dc-tags">
                        {p.pulledAt ? <span className="dc-tag">staženo {formatTs(p.pulledAt)}</span> : <span className="dc-tag plan">zatím nestaženo</span>}
                      </div>
                    </div>
                  </button>
                </div>
              ))}
            </div>
          </section>
        </main></div>
      </section>
      {creating && <CreateProjectDialog onClose={() => setCreating(false)} onCreated={(p) => { setCreating(false); load(); open(p); }} />}
    </div>
  );
}

const URL_RE = /^https:\/\/[^/]+\/uu-coursekit-maing02\/[0-9a-f]{32}\/[^?]*\?(.*&)?bid=[0-9a-f]{24}/i;

function CreateProjectDialog({ onClose, onCreated }) {
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (!URL_RE.test(url.trim())) return setErr("Adresa musí být kurz uuCourseKit g02 s parametrem ?bid= (větev).");
    setBusy(true); setErr("");
    try { onCreated(await call("projects:create", { courseUrl: url.trim(), name: name.trim() })); } catch (e) { setErr(e.message); setBusy(false); }
  }
  return (
    <Dialog boxId="dialog" as="form" title="Propojit kurz z uuCourseKit" onClose={onClose} onSubmit={submit}>
      <label className="field-label" htmlFor="ck-url">Adresa kurzu</label>
      <input id="dlg-input" name="courseUrl" autoFocus autoComplete="off" spellCheck={false} placeholder="https://uuapp.plus4u.net/uu-coursekit-maing02/…/courseMenu?bid=…" value={url} onChange={(e) => setUrl(e.target.value)} />
      <p className="field-help">Otevřete kurz v uuCourseKit a zkopírujte adresu z prohlížeče. Parametr bid určuje větev kurzu.</p>
      <label className="field-label" htmlFor="ck-name">Název projektu (jen pro vás)</label>
      <input id="ck-name" className="field" autoComplete="off" placeholder="Např. Matematika 6. třída" value={name} onChange={(e) => setName(e.target.value)} />
      <p id="dlg-err" className="mute">{err}</p>
      <div className="row"><button type="button" onClick={onClose}>Zrušit</button><button id="dlg-ok" type="submit" disabled={busy}>{busy ? "Propojuji…" : "Propojit"}</button></div>
    </Dialog>
  );
}
