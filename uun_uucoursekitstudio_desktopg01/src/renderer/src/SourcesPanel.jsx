// Study materials of the course: files (md, txt, html, docx) and links to uuBookKit / uuManagementKit documents or web pages, and the
// coverage of lessons by them (which lesson is based on which material).
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, on, lsiText } from "./api.js";
import { markdownDoc } from "./markdown.js";
import { Ico, Confirm, Dialog, useToast } from "./ui.jsx";

const KIND = { file: "Soubor", bookkit: "uuBookKit", managementkit: "uuManagementKit", web: "Web" };
/** What a pasted address is (as sources.mjs linkKind decides it), for the badge of the link field. */
const kindOfUrl = (u) => (/\/uu-bookkit-maing01\//.test(u) ? "bookkit" : /\/uu-managementkit-maing\d+\//.test(u) ? "managementkit" : /^https?:\/\/\S+\.\S+/.test(u) ? "web" : null);
const LINK_HINT = { bookkit: "Kniha uuBookKit · stáhne se offline kopie textu", managementkit: "Dokument uuManagementKit · stáhne se offline kopie textu", web: "Webová stránka · stáhne se její text" };
const UploadIco = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.4 18.4A5 5 0 0 0 18 9h-1.3A8 8 0 1 0 3 16.3" /><polyline points="16 16 12 12 8 16" /><line x1="12" y1="12" x2="12" y2="21" /></svg>;
const LinkIco = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></svg>;
const ext = (s) => (/\.(\w+)$/.exec(s.file ?? "")?.[1] ?? "").toUpperCase();
const kchars = (n) => (n >= 1000 ? `${Math.round(n / 1000)} tis. znaků` : `${n} znaků`);

const plural = (n, one, few, many) => `${n} ${n === 1 ? one : n > 1 && n < 5 ? few : many}`;
const host = (url) => { try { return new URL(url).host; } catch { return url; } };

/** The text of one material in a dialog (opened on demand): what the agent reads, with the original one click away. */
function SourceViewer({ dir, src, onClose, progress, download }) {
  const [data, setData] = useState(null);
  const [q, setQ] = useState("");
  const toast = useToast();
  const load = useCallback(() => { setData(null); call("sources:read", dir, src.id).then(setData, (e) => setData({ error: e.message })); }, [dir, src.id]);
  useEffect(() => { load(); }, [load, src.chars, src.fetchedAt]);
  const busy = Boolean(progress);
  const open = () => call("sources:open", dir, src.id).catch((e) => toast(e.message, { err: true }));
  const text = data?.text ?? "";
  const needle = q.trim().toLowerCase();
  const lines = needle ? text.split("\n").filter((l) => l.toLowerCase().includes(needle)) : null;
  const meta = [
    src.url ? (src.text ? "Offline kopie" : "Jen online") : "Soubor v projektu",
    src.fetchedAt && new Date(src.fetchedAt).toLocaleDateString("cs"),
    src.pages && plural(src.pages, "stránka", "stránky", "stránek"),
    data?.total ? kchars(data.total) : src.chars ? kchars(src.chars) : null,
    src.failedPages ? `${src.failedPages} stránek se nenačetlo` : null,
    src.truncated ? "jen prvních 500 stránek" : null,
  ].filter(Boolean);
  return (
    <Dialog boxId="srcview" title={src.title} onClose={onClose}>
      <div className="sv-meta">
        <span className="li-kind">{src.file ? ext(src) || KIND.file : KIND[src.kind] ?? src.kind}</span>
        <span className="mute">{meta.join(" · ")}</span>
        {src.url && <span className="mute sv-host" title={src.url}>{host(src.url)}</span>}
      </div>
      <div className="sv-tools">
        {src.text && <label className="sv-find"><Ico name="search" /><input placeholder="Hledat v textu" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Hledat v textu materiálu" />{needle && <span className="mute">{lines.length}</span>}</label>}
        <span className="grow" />
        {src.url && <button type="button" disabled={busy} onClick={() => download(src)} title={src.kind === "web" ? "Stáhnout stránku znovu" : "Stáhnout text dokumentu do projektu"}><Ico name="sync" />{busy ? (progress.total ? `Stahuji ${progress.done}/${progress.total}…` : "Stahuji…") : src.text ? "Aktualizovat" : "Stáhnout offline"}</button>}
        <button type="button" onClick={open} title={src.url ? src.url : "Otevřít původní soubor ve výchozí aplikaci"}><Ico name="open" />{src.url ? "Otevřít online" : `Otevřít ${ext(src) || "soubor"}`}</button>
        {src.file && <button type="button" className="icon" title="Zobrazit ve složce" aria-label="Zobrazit ve složce" onClick={() => call("sources:reveal", dir, src.id)}><Ico name="folder" /></button>}
      </div>
      <div className="sv-body">
        {!data ? <p className="mute">Načítám…</p>
          : data.error ? <div className="cv-warn">{data.error}</div>
          : data.text == null ? <div className="sv-empty"><p>{src.kind === "web" ? `Text stránky zatím není stažený${src.error ? ` (${src.error})` : ""}.` : "Dokument zatím není stažený."}</p><p className="mute">„Stáhnout offline“ uloží jeho text do projektu. Uvidíte ho vy i agent i bez připojení.</p></div>
          : lines && !lines.length ? <p className="mute">Nic nenalezeno.</p>
          : <div className="md" dangerouslySetInnerHTML={{ __html: markdownDoc(lines ? lines.join("\n\n") : text) }} />}
      </div>
    </Dialog>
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
      toast(src.kind === "web" ? "Stránka je znovu stažená." : `„${r.title}“ je stažený do projektu (${r.pages} ${r.pages === 1 ? "stránka" : "stránek"}).`);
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
  const [drag, setDrag] = useState(false);
  const hasFiles = (e) => [...(e.dataTransfer?.types ?? [])].includes("Files");
  async function dropFiles(files) {
    const paths = [...files].map((f) => window.studio.pathOf?.(f)).filter(Boolean);
    if (!paths.length) return;
    setBusy(true);
    try {
      const r = await call("sources:addPaths", dir, paths);
      if (r.added.length) toast(`Přidáno: ${r.added.map((s) => s.title).join(", ")}.`);
      for (const f of r.failed) toast(`${f.file.split(/[\\/]/).pop()}: ${f.error}`, { err: true, ms: 7000 });
      load();
    } catch (e) { toast(e.message, { err: true }); } finally { setBusy(false); }
  }
  async function addLink(e, value = url) {
    e?.preventDefault();
    if (!String(value).trim() || !kindOfUrl(String(value).trim())) return;
    const urlNow = String(value).trim();
    setBusy(true);
    try {
      const s = await call("sources:addLink", dir, urlNow); setUrl(""); toast(s.error ? s.error : `Přidáno: ${s.title}.`, { err: Boolean(s.error) }); await load();
      if (s.kind === "bookkit" || s.kind === "managementkit") download(s);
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
    <div className={`src-panel${drag ? " dragging" : ""}`}
      onDragEnter={(e) => { if (hasFiles(e)) { e.preventDefault(); setDrag(true); } }}
      onDragOver={(e) => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false); }}
      onDrop={(e) => { if (!hasFiles(e)) return; e.preventDefault(); setDrag(false); dropFiles(e.dataTransfer.files); }}
      onPaste={(e) => { // ⌘V of an address anywhere on the tab (not in a field): add it right away
        if (e.target.closest?.("input,textarea,[contenteditable]")) return;
        const t = e.clipboardData?.getData("text/plain")?.trim();
        if (t && kindOfUrl(t)) { e.preventDefault(); setUrl(t); addLink(null, t); }
      }} tabIndex={-1}>
      <div className="ed-head"><h2 className="cv-h2">Studijní materiály</h2>{list?.length > 0 && <span className="src-total">{list.length}</span>}<span className="grow" /></div>
      {/* adding: two tiles of the same kind — files (drop anywhere here, or click) and a link recognised as you paste it */}
      <div className="src-add">
        <button type="button" className={`src-tile src-drop${drag ? " hot" : ""}${busy ? " busy" : ""}`} disabled={busy} onClick={addFiles} aria-label="Přidat soubory: přetáhněte je sem, nebo klikněte a vyberte">
          <span className="src-ico"><UploadIco /></span>
          <span className="src-tt"><b>{busy ? "Přidávám…" : drag ? "Pusťte soubory" : "Přetáhněte soubory sem"}</b><span>nebo klikněte a vyberte z disku</span></span>
          <span className="src-types">{["MD", "DOCX", "HTML", "TXT"].map((t) => <span key={t}>{t}</span>)}</span>
        </button>
        <form className={`src-tile src-link${kindOfUrl(url.trim()) ? ` ok ${kindOfUrl(url.trim())}` : ""}`} onSubmit={addLink}>
          <span className="src-ico"><LinkIco /></span>
          <span className="src-tt"><b>Vložte odkaz</b><span>{LINK_HINT[kindOfUrl(url.trim())] ?? "Kniha uuBookKit, dokument uuManagementKit nebo web"}</span></span>
          <span className="src-field">
            {kindOfUrl(url.trim()) && <span className={`src-kind ${kindOfUrl(url.trim())}`}>{KIND[kindOfUrl(url.trim())]}</span>}
            <input placeholder="https://uuapp.plus4u.net/…" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Odkaz na materiál" spellCheck={false} />
            <button type="submit" className="src-go" disabled={busy || !kindOfUrl(url.trim())} title="Přidat (Enter)" aria-label="Přidat odkaz">↵</button>
          </span>
        </form>
      </div>
      <p className="mute src-note">Soubory se zkopírují do projektu, odkazy na Plus4U se stáhnou jako offline kopie (s vaším přihlášením). Agent čte text všech materiálů. Odkaz můžete vložit i ⌘V kamkoli sem.</p>
      {!list ? <p className="mute">Načítám…</p> : list.length === 0 ? <div className="src-empty mute">Zatím žádné materiály. Přidejte soubory nebo odkazy, ze kterých má agent vycházet.</div> : (
        [["offline", "V projektu (offline)", list.filter((s) => !s.url)], ["online", "Odkazy (online)", list.filter((s) => s.url)]].map(([key, title, items]) => items.length > 0 && (
          <div key={key} className="src-group">
            <h3 className="src-h3">{title} <span className="mute">{items.length}</span></h3>
            <div className="cv-list">
              {items.map((s) => (
                <div key={s.id} className="cv-card cv-row src-item">
                  <span className="li-kind">{s.file ? ext(s) || KIND.file : KIND[s.kind] ?? s.kind}</span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <b className="src-title">{s.title}</b>
                    <div className="mute src-sub">{dl[s.id] ? `Stahuji${dl[s.id].total ? ` ${dl[s.id].done}/${dl[s.id].total}` : ""}… · ` : s.url ? (s.text ? "offline kopie · " : "jen online · ") : ""}{s.url ? host(s.url) : "uloženo v projektu"}{s.chars ? ` · ${kchars(s.chars)}` : ""}{s.error ? ` · ${s.error}` : ""} · {(s.lessonOids ?? []).length} lekcí</div>
                  </div>
                  <div className="src-acts">
                    <button type="button" onClick={() => setSel(s.id)} title="Zobrazit obsah materiálu"><Ico name="eye" />Zobrazit</button>
                    {s.url && <button type="button" className="icon" disabled={Boolean(dl[s.id])} onClick={() => download(s)} title={s.text ? "Aktualizovat offline kopii" : "Stáhnout offline"} aria-label={`Stáhnout ${s.title}`}><Ico name="sync" /></button>}
                    <button type="button" className="icon" title="Odebrat" aria-label={`Odebrat ${s.title}`} onClick={() => setDel(s)}><Ico name="cross" /></button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
      {sel && list?.find((s) => s.id === sel) && <SourceViewer dir={dir} src={list.find((s) => s.id === sel)} onClose={() => setSel(null)} progress={dl[sel]} download={download} />}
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
    </div>
  );
}
