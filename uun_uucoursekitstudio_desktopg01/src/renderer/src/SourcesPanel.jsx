// Study materials of the course: files (md, txt, html, docx) and links to uuBookKit / uuManagementKit documents or web pages, and the
// coverage of lessons by them (which lesson is based on which material).
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Ico, Confirm, useToast } from "./ui.jsx";

const KIND = { file: "Soubor", bookkit: "uuBookKit", managementkit: "uuManagementKit", web: "Web" };

export default function SourcesPanel({ dir, lessons = [], lang, revision }) {
  const [list, setList] = useState(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(null);
  const toast = useToast();
  const load = useCallback(() => call("sources:list", dir).then(setList, (e) => toast(e.message, { err: true })), [dir, toast]);
  useEffect(() => { load(); }, [load, revision]);

  async function addFiles() {
    setBusy(true);
    try {
      const r = await call("sources:addFiles", dir);
      if (r.added.length) toast(`Přidáno: ${r.added.map((s) => s.title).join(", ")}.`);
      for (const f of r.failed) toast(`${f.file.split(/[\\/]/).pop()}: ${f.error}`, { err: true, ms: 7000 });
      load();
    } finally { setBusy(false); }
  }
  async function addLink(e) {
    e.preventDefault();
    if (!url.trim()) return;
    setBusy(true);
    try { const s = await call("sources:addLink", dir, url.trim()); setUrl(""); toast(s.error ? s.error : `Přidáno: ${s.title}.`, { err: Boolean(s.error) }); load(); }
    catch (err) { toast(err.message, { err: true }); }
    finally { setBusy(false); }
  }
  async function toggle(lessonOid, srcId, on) {
    const ids = (list ?? []).filter((s) => (s.id === srcId ? on : (s.lessonOids ?? []).includes(lessonOid))).map((s) => s.id);
    await call("sources:setCoverage", dir, lessonOid, ids).catch((e) => toast(e.message, { err: true }));
    load();
  }

  return (
    <>
      <div className="ed-head"><h2 className="cv-h2">Studijní materiály</h2><span className="grow" /><button type="button" disabled={busy} onClick={addFiles}><Ico name="plus" />Přidat soubory</button></div>
      <form className="cv-row" onSubmit={addLink}>
        <input className="field grow" placeholder="Odkaz na knihu uuBookKit, dokument uuManagementKit nebo webovou stránku" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Odkaz na materiál" />
        <button type="submit" className="primary" disabled={busy || !url.trim()}><Ico name="plus" />Přidat odkaz</button>
      </form>
      <p className="mute" style={{ margin: 0, fontSize: 12 }}>Soubory md, txt, html a docx se zkopírují do projektu a agent čte jejich text. Knihy uuBookKit a dokumenty uuManagementKit čte agent svými nástroji Plus4U.</p>
      {!list ? <p className="mute">Načítám…</p> : list.length === 0 ? <div className="cv-card">Zatím žádné materiály. Přidejte soubory nebo odkazy, ze kterých má agent vycházet.</div> : (
        <div className="cv-list">
          {list.map((s) => (
            <div key={s.id} className="cv-card cv-row">
              <span className="li-kind">{KIND[s.kind] ?? s.kind}</span>
              <div className="grow">
                <b>{s.title}</b>
                <div className="mute" style={{ fontSize: 12 }}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.url}</a> : s.file}{s.chars ? ` · ${Math.round(s.chars / 1000)} tis. znaků` : ""}{s.error ? ` · ${s.error}` : ""} · {(s.lessonOids ?? []).length} lekcí</div>
              </div>
              <button type="button" className="icon" title="Odebrat" aria-label="Odebrat" onClick={() => setDel(s)}><Ico name="cross" /></button>
            </div>
          ))}
        </div>
      )}
      {list?.length > 0 && lessons.length > 0 && (
        <div className="cv-card">
          <b>Pokrytí lekcí materiály</b>
          <div className="cov-wrap">
            <table className="cov">
              <thead><tr><th>Lekce</th>{list.map((s) => <th key={s.id} title={s.title}>{s.title.length > 18 ? `${s.title.slice(0, 17)}…` : s.title}</th>)}</tr></thead>
              <tbody>
                {lessons.map((l) => {
                  const covered = list.some((s) => (s.lessonOids ?? []).includes(l.oid));
                  return (
                    <tr key={l.oid} className={covered ? "" : "uncovered"}>
                      <td>{lsiText(l.name, lang)}</td>
                      {list.map((s) => <td key={s.id}><input type="checkbox" aria-label={`${lsiText(l.name, lang)} – ${s.title}`} checked={(s.lessonOids ?? []).includes(l.oid)} onChange={(e) => toggle(l.oid, s.id, e.target.checked)} /></td>)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mute" style={{ margin: "8px 0 0", fontSize: 12 }}>Lekce bez materiálu jsou zvýrazněné. Pokrytí zapisuje i agent, když lekci tvoří z materiálů.</p>
        </div>
      )}
      {del && <Confirm danger title={`Odebrat „${del.title}“?`} detail="Materiál se odebere z projektu (u souboru i jeho kopie). Obsah kurzu se nezmění." okText="Odebrat" onCancel={() => setDel(null)} onOk={async () => { const s = del; setDel(null); await call("sources:remove", dir, s.id); load(); }} />}
    </>
  );
}
