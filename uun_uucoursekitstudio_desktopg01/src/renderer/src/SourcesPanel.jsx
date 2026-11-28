// Study materials of the course: files (md, txt, html, docx) and links to uuBookKit / uuManagementKit documents or web pages, and the
// coverage of lessons by them (which lesson is based on which material).
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, on, lsiText } from "./api.js";
import { markdownDoc } from "./markdown.js";
import { Ico, Confirm, useToast } from "./ui.jsx";

const KIND = { file: "Soubor", bookkit: "uuBookKit", managementkit: "uuManagementKit", web: "Web" };
const ext = (s) => (/\.(\w+)$/.exec(s.file ?? "")?.[1] ?? "").toUpperCase();
const kchars = (n) => (n >= 1000 ? `${Math.round(n / 1000)} tis. znaků` : `${n} znaků`);

/** The text of one material: what the agent reads, with the original one click away. */
function SourceViewer({ dir, src, onClose, onChanged, progress, download }) {
  const [data, setData] = useState(null);
  const [q, setQ] = useState("");
  const toast = useToast();
  const load = useCallback(() => { setData(null); call("sources:read", dir, src.id).then(setData, (e) => setData({ error: e.message })); }, [dir, src.id]);
  useEffect(() => { load(); }, [load, src.chars, src.fetchedAt]);
  const busy = Boolean(progress);
  const canDownload = src.kind === "web" || src.kind === "bookkit";
  const open = () => call("sources:open", dir, src.id).catch((e) => toast(e.message, { err: true }));
  const text = data?.text ?? "";
  const hits = q.trim() ? text.split("\n").filter((l) => l.toLowerCase().includes(q.trim().toLowerCase())).length : 0;
  return (
    <div className="cv-card src-view" ref={(el) => { if (el && el.dataset.id !== src.id) { el.dataset.id = src.id; el.scrollIntoView({ block: "nearest", behavior: "smooth" }); } }}>
      <div className="cv-row">
        <span className="li-kind">{src.file ? ext(src) || KIND.file : KIND[src.kind] ?? src.kind}</span>
        <b className="grow src-title">{src.title}</b>
        {src.text && <input className="field src-find" placeholder="Hledat v textu" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Hledat v textu materiálu" />}
        {canDownload && <button type="button" disabled={busy} onClick={() => download(src)} title={src.kind === "bookkit" ? "Stáhnout text knihy do projektu (offline kopie)" : "Stáhnout stránku znovu"}><Ico name="sync" />{busy ? (progress.total ? `Stahuji ${progress.done}/${progress.total}…` : "Stahuji…") : src.text ? "Stáhnout znovu" : "Stáhnout offline"}</button>}
        <button type="button" onClick={open} title={src.url ? "Otevřít v prohlížeči" : "Otevřít původní soubor ve výchozí aplikaci"}>{src.url ? "Otevřít v prohlížeči" : `Otevřít ${ext(src) || "soubor"}`}</button>
        {src.file && <button type="button" className="icon" title="Zobrazit ve složce" aria-label="Zobrazit ve složce" onClick={() => call("sources:reveal", dir, src.id)}><Ico name="folder" /></button>}
        <button type="button" className="icon" title="Zavřít" aria-label="Zavřít náhled" onClick={onClose}><Ico name="cross" /></button>
      </div>
      <div className="mute src-meta">
        {src.url ? <>{src.text ? `Offline kopie${src.fetchedAt ? ` ze ${new Date(src.fetchedAt).toLocaleString("cs")}` : ""}${src.pages ? ` · ${src.pages} stránek` : ""}${src.failedPages ? ` (${src.failedPages} se nepodařilo načíst)` : ""}${src.truncated ? " · jen prvních 500 stránek" : ""} · ` : "Jen online · "}<a href={src.url} target="_blank" rel="noreferrer">{src.url}</a></> : <>Offline · uloženo v projektu ({src.file})</>}
        {data?.total ? ` · ${kchars(data.total)}` : ""}{q.trim() ? ` · nalezeno na ${hits} řádcích` : ""}
      </div>
      {!data ? <p className="mute">Načítám…</p>
        : data.error ? <div className="cv-warn">{data.error}</div>
        : data.text == null ? <div className="src-note">{src.kind === "bookkit"
          ? <>Kniha zatím není stažená. „Stáhnout offline“ uloží její text do projektu, takže ho uvidíte vy i agent i bez připojení.</>
          : src.kind === "managementkit"
          ? <>Dokument zůstává v uuManagementKit. Agent ho čte svými nástroji Plus4U, když je připojený. Obsah si otevřete v prohlížeči.</>
          : <>Text stránky zatím není stažený{src.error ? ` (${src.error})` : ""}. Zkuste „Stáhnout znovu“.</>}</div>
        : <div className="src-text md" dangerouslySetInnerHTML={{ __html: markdownDoc(q.trim() ? text.split("\n").filter((l) => l.toLowerCase().includes(q.trim().toLowerCase())).join("\n\n") : text) }} />}
    </div>
  );
}

export default function SourcesPanel({ dir, lessons = [], lang, revision }) {
  const [list, setList] = useState(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(null);
  const [sel, setSel] = useState(null);
  const [dl, setDl] = useState({}); // downloads running: { [id]: { done, total } }
  useEffect(() => on("sources:progress", (p) => { if (p.dir === dir) setDl((d) => (d[p.id] ? { ...d, [p.id]: { done: p.done, total: p.total } } : d)); }), [dir]);
  async function download(src) {
    setDl((d) => ({ ...d, [src.id]: { done: 0, total: 0 } }));
    try {
      const r = await call("sources:refresh", dir, src.id);
      toast(src.kind === "bookkit" ? `Kniha „${r.title}“ je stažená (${r.pages} stránek).` : "Stránka je znovu stažená.");
    } catch (e) { toast(`Nepodařilo se stáhnout „${src.title}“: ${e.message}`, { err: true, ms: 8000 }); }
    finally { setDl((d) => { const n = { ...d }; delete n[src.id]; return n; }); load(); }
  }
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
    try {
      const s = await call("sources:addLink", dir, url.trim()); setUrl(""); toast(s.error ? s.error : `Přidáno: ${s.title}.`, { err: Boolean(s.error) }); await load();
      if (s.kind === "bookkit") { setSel(s.id); download(s); }
    }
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
      <p className="mute" style={{ margin: 0, fontSize: 12 }}>Soubory md, txt, html a docx se zkopírují do projektu a agent čte jejich text. Knihy uuBookKit se stáhnou jako offline kopie textu. Dokumenty uuManagementKit čte agent svými nástroji Plus4U.</p>
      {!list ? <p className="mute">Načítám…</p> : list.length === 0 ? <div className="cv-card">Zatím žádné materiály. Přidejte soubory nebo odkazy, ze kterých má agent vycházet. Soubory můžete také přetáhnout do chatu.</div> : (
        [["offline", "V projektu (offline)", list.filter((s) => !s.url)], ["online", "Odkazy (online)", list.filter((s) => s.url)]].map(([key, title, items]) => items.length > 0 && (
          <div key={key} className="src-group">
            <h3 className="src-h3">{title} <span className="mute">{items.length}</span></h3>
            <div className="cv-list">
              {items.map((s) => (
                <div key={s.id} className={`cv-card cv-row src-item${sel === s.id ? " on" : ""}`} role="button" tabIndex={0} aria-pressed={sel === s.id}
                  onClick={() => setSel(sel === s.id ? null : s.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(sel === s.id ? null : s.id); } }}>
                  <span className="li-kind">{s.file ? ext(s) || KIND.file : KIND[s.kind] ?? s.kind}</span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <b className="src-title">{s.title}</b>
                    <div className="mute" style={{ fontSize: 12 }}>{dl[s.id] ? `Stahuji${dl[s.id].total ? ` ${dl[s.id].done}/${dl[s.id].total} stránek` : ""}… · ` : s.url && s.text ? "offline kopie · " : ""}{s.url ? s.url : "uloženo v projektu"}{s.chars ? ` · ${kchars(s.chars)}` : ""}{s.error ? ` · ${s.error}` : ""} · {(s.lessonOids ?? []).length} lekcí</div>
                  </div>
                  <button type="button" className="icon" title="Odebrat" aria-label={`Odebrat ${s.title}`} onClick={(e) => { e.stopPropagation(); setDel(s); }}><Ico name="cross" /></button>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
      {sel && list?.find((s) => s.id === sel) && <SourceViewer dir={dir} src={list.find((s) => s.id === sel)} onClose={() => setSel(null)} onChanged={load} progress={dl[sel]} download={download} />}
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
      {del && <Confirm danger title={`Odebrat „${del.title}“?`} detail="Materiál se odebere z projektu (u souboru i jeho kopie). Obsah kurzu se nezmění." okText="Odebrat" onCancel={() => setDel(null)} onOk={async () => { const s = del; setDel(null); await call("sources:remove", dir, s.id); if (sel === s.id) setSel(null); load(); }} />}
    </>
  );
}
