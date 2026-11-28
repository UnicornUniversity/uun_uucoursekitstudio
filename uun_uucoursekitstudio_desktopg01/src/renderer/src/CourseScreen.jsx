// A course: the layout of the dashboard of uu5Mock Studio — the sidebar holds the course tree, the pane the header (pull, account)
// and the content (overview, detail of the selected item, versions).
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, on, lsiText, formatTs, KIND_LABEL } from "./api.js";
import { Ico, useToast } from "./ui.jsx";
import AccountButton from "./AccountButton.jsx";
import CourseTree from "./CourseTree.jsx";
import EntityPanel from "./EntityPanel.jsx";
import SnapshotsPanel from "./SnapshotsPanel.jsx";

const STEP_LABEL = { branch: "Načítám větev", structure: "Načítám strukturu", lessons: "Načítám lekce", tests: "Načítám testy", write: "Ukládám", done: "Hotovo" };

export default function CourseScreen({ project, account, onAccountChange, onSettings, onBack }) {
  const { dir } = project;
  const [course, setCourse] = useState(null);
  const [selected, setSelected] = useState(null);
  const [tab, setTab] = useState("overview");
  const [pulling, setPulling] = useState(null);
  const [lastPull, setLastPull] = useState(null);
  const toast = useToast();

  const load = useCallback(() => call("course:open", dir).then(setCourse, (e) => toast(e.message, { err: true })), [dir, toast]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => on("pull:progress", (p) => setPulling(p)), []);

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

  const name = lsiText(course?.course?.name) || project.name;
  const pulled = Boolean(course?.remote);
  const select = (key) => { setSelected(key); setTab("entity"); };
  const tabs = [["overview", "Přehled"], ...(selected ? [["entity", KIND_LABEL[selected.split("/")[0]] ?? "Detail"]] : []), ["versions", "Verze"]];

  return (
    <div id="dash">
      <aside id="dash-side">
        <div id="dash-brand" className="drag"><img src="assets/icon.svg" alt="" /><b>uuCourseKit Studio</b></div>
        <nav id="dash-nav"><button type="button" onClick={onBack}><Ico name="back" />Všechny kurzy</button></nav>
        <div className="ct-head">Struktura kurzu</div>
        <div id="course-tree">
          {course && pulled ? <CourseTree tree={course.tree} selected={selected} onSelect={select} /> : <p className="mute" style={{ padding: "4px 10px", margin: 0 }}>{course ? "Strom se zobrazí po stažení kurzu." : "Načítám…"}</p>}
        </div>
        <div id="dash-where">
          <span className="mute">Projekt</span>
          <b id="dash-path" title={dir}>{project.name}</b>
          <div className="dw-row"><button type="button" onClick={() => call("projects:reveal", dir).catch((e) => toast(e.message, { err: true }))}>Zobrazit</button></div>
        </div>
      </aside>
      <section id="dash-pane">
        <header id="dash-top" className="drag">
          <h1>{name}</h1>
          <div className="dash-tools">
            {course?.project?.course?.url && <button type="button" className="icon" title="Otevřít v uuCourseKit" aria-label="Otevřít v uuCourseKit" onClick={() => window.open(course.project.course.url, "_blank")}><Ico name="open" /></button>}
            <button type="button" className="icon" title="Nastavení" aria-label="Nastavení" onClick={onSettings}><Ico name="settings" /></button>
            <button type="button" className="primary" disabled={Boolean(pulling) || !account?.signedIn} title={account?.signedIn ? "Načíst aktuální stav větve z uuCourseKit" : "Nejdřív se přihlaste do Plus4U"} onClick={doPull}>
              <Ico name="sync" />{pulled ? "Stáhnout znovu" : "Stáhnout kurz"}
            </button>
            <AccountButton account={account} onChange={onAccountChange} />
          </div>
        </header>
        <div id="dash-scroll"><div className="cv-main">
          {course && (
            <div className="cv-sub">
              větev {course.project?.course?.bid} · {pulled ? `staženo ${formatTs(course.remote.pulledAt)}` : "zatím nestaženo"}
              {course.localChanges.length > 0 && ` · lokální změny: ${course.localChanges.length}`}
            </div>
          )}
          {pulling && <div className="cv-progress"><span className="st run" />{STEP_LABEL[pulling.step] ?? pulling.step}{pulling.total ? ` ${pulling.done}/${pulling.total}` : ""}…</div>}
          <div className="cv-tabs" role="tablist">
            {tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}>{label}</button>)}
          </div>
          {!course ? <p className="mute">Načítám…</p> : tab === "overview" ? <Overview course={course} lastPull={lastPull} /> : tab === "entity" && selected ? <EntityPanel dir={dir} entityKey={selected} /> : <SnapshotsPanel dir={dir} onRestored={load} />}
        </div></div>
      </section>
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
