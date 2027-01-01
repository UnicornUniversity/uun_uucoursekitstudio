// Study materials of the course: files (md, txt, html, docx, pptx, pdf) and links to uuBookKit / uuManagementKit documents or web pages, and the
// coverage of lessons by them (which lesson is based on which material).
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, on, lsiText } from "./api.js";
import { markdownDoc } from "@uun/uustudio-ui/markdown.js";
import { Ico, Confirm, Dialog, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t, plural, locale } from "@uun/uustudio-ui/i18n.js";
import LinkPreview from "@uun/uustudio-ui/LinkPreview.jsx";
import { useCoverage, CoverageRunBar, CoverageGaps, CoverageTable } from "./CoverageCheck.jsx";

const KIND = { file: t("Soubor", "File"), bookkit: "uuBookKit", managementkit: "uuManagementKit", web: "Web" };
/** What a pasted address is (as sources.mjs linkKind decides it), for the badge of the link field. */
const kindOfUrl = (u) => (/\/uu-bookkit-maing01\//.test(u) ? "bookkit" : /\/uu-managementkit-maing\d+\//.test(u) ? "managementkit" : /^https?:\/\/\S+\.\S+/.test(u) ? "web" : null);
const LINK_HINT = {
  bookkit: t("Kniha uuBookKit · stáhne se offline kopie textu", "uuBookKit book · an offline copy of the text is downloaded"),
  managementkit: t("Dokument uuManagementKit · stáhne se offline kopie textu", "uuManagementKit document · an offline copy of the text is downloaded"),
  web: t("Webová stránka · stáhne se její text", "Web page · its text is downloaded"),
};
const UploadIco = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.4 18.4A5 5 0 0 0 18 9h-1.3A8 8 0 1 0 3 16.3" /><polyline points="16 16 12 12 8 16" /><line x1="12" y1="12" x2="12" y2="21" /></svg>;
const LinkIco = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></svg>;
const ext = (s) => (/\.(\w+)$/.exec(s.file ?? "")?.[1] ?? "").toUpperCase();
const kchars = (n) => (n >= 1000 ? t(`${Math.round(n / 1000)} tis. znaků`, `${Math.round(n / 1000)}k characters`) : t(`${n} znaků`, `${n} characters`));

const host = (url) => { try { return new URL(url).host; } catch { return url; } };

/** How many pages of the book / document are in the offline copy: "16 stránek", "14 z 16 stránek", "3 z 16 stránek (výběr)". */
function pagesInfo(src) {
  const got = src.pageCount ?? (typeof src.pages === "number" ? src.pages : null); // older copies kept the count in `pages`
  if (got == null) return null;
  const all = src.bookPages, picked = Array.isArray(src.pages) && all && src.pickedPages < all;
  if (!all || (got >= all && !picked)) return plural(got, ["stránka", "stránky", "stránek"], ["page", "pages"]);
  const of = t(`${got} z ${all} stránek`, `${got} of ${all} pages`);
  return picked ? `${of} ${t("(výběr)", "(selection)")}` : of;
}
/** The pages that could not be downloaded, for the author to see (a material downloaded in part). */
const missingNote = (src) => (src.failedPages ? t(`${src.failedPages} ${src.failedPages === 1 ? "stránka se nestáhla" : "stránek se nestáhlo"}`, `${src.failedPages} ${src.failedPages === 1 ? "page" : "pages"} not downloaded`) : null);

/** The address of a linked material: clickable, opens in the browser. */
function SourceUrl({ dir, src }) {
  return <a className="src-url" href={src.url} title={t(`Otevřít v prohlížeči: ${src.url}`, `Open in the browser: ${src.url}`)} onClick={(e) => { e.preventDefault(); call("sources:open", dir, src.id); }}>{src.url}</a>;
}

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
    src.url ? (src.text ? t("Offline kopie", "Offline copy") : t("Jen online", "Online only")) : t("Soubor v projektu", "File in the project"),
    src.fetchedAt && new Date(src.fetchedAt).toLocaleDateString(locale()),
    pagesInfo(src),
    data?.total ? kchars(data.total) : src.chars ? kchars(src.chars) : null,
    src.truncated ? t("jen prvních 500 stránek", "first 500 pages only") : null,
  ].filter(Boolean);
  return (
    <Dialog boxId="srcview" title={src.title} onClose={onClose}>
      <div className="sv-meta">
        <span className="li-kind">{src.file ? ext(src) || KIND.file : KIND[src.kind] ?? src.kind}</span>
        <span className="mute">{meta.join(" · ")}</span>
        {src.url && <SourceUrl dir={dir} src={src} />}
      </div>
      {src.failedPages > 0 && (
        <div className="cv-warn src-missing">
          <b>{missingNote(src)}</b> {t("– v offline kopii chybí, agent je nevidí. Zkuste „Aktualizovat“.", "– missing from the offline copy, the agent does not see them. Try “Update”.")}
          {src.failedList?.length > 0 && <ul>{src.failedList.map((f) => <li key={f.code}>{f.title}<span className="mute"> · {f.error}</span></li>)}</ul>}
        </div>
      )}
      <div className="sv-tools">
        {src.text && <label className="sv-find"><Ico name="search" /><input placeholder={t("Hledat v textu", "Search the text")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("Hledat v textu materiálu", "Search the text of the material")} />{needle && <span className="mute">{lines.length}</span>}</label>}
        <span className="grow" />
        {src.url && <button type="button" disabled={busy} onClick={() => download(src)} title={src.kind === "web" ? t("Uložit stránku offline znovu", "Save the page offline again") : t("Uložit text dokumentu do projektu", "Save the text of the document into the project")}><Ico name="sync" />{busy ? (progress.total ? t(`Ukládám ${progress.done}/${progress.total}…`, `Saving ${progress.done}/${progress.total}…`) : t("Ukládám…", "Saving…")) : src.text ? t("Aktualizovat", "Update") : t("Uložit offline", "Save offline")}</button>}
        <button type="button" onClick={open} title={src.url ? src.url : t("Otevřít původní soubor ve výchozí aplikaci", "Open the original file in the default app")}><Ico name="open" />{src.url ? t("Otevřít online", "Open online") : t(`Otevřít ${ext(src) || "soubor"}`, `Open ${ext(src) || "file"}`)}</button>
        {src.file && <button type="button" className="icon" title={t("Zobrazit ve složce", "Show in folder")} aria-label={t("Zobrazit ve složce", "Show in folder")} onClick={() => call("sources:reveal", dir, src.id)}><Ico name="folder" /></button>}
      </div>
      <div className="sv-body">
        {!data ? <p className="mute">{t("Načítám…", "Loading…")}</p>
          : data.error ? <div className="cv-warn">{data.error}</div>
          : data.text == null ? <div className="sv-empty"><p>{src.kind === "web" ? t(`Text stránky zatím není stažený${src.error ? ` (${src.error})` : ""}.`, `The text of the page is not downloaded yet${src.error ? ` (${src.error})` : ""}.`) : t("Dokument zatím není stažený.", "The document is not downloaded yet.")}</p><p className="mute">{t("„Stáhnout offline“ uloží jeho text do projektu. Uvidíte ho vy i agent i bez připojení.", "“Download offline” saves its text into the project. You and the agent can read it even without a connection.")}</p></div>
          : lines && !lines.length ? <p className="mute">{t("Nic nenalezeno.", "Nothing found.")}</p>
          : <div className="md" dangerouslySetInnerHTML={{ __html: markdownDoc(lines ? lines.join("\n\n") : text) }} />}
      </div>
    </Dialog>
  );
}

export default function SourcesPanel({ dir, lessons = [], tree = null, lang, revision }) {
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
      toast(src.kind === "web" ? t("Stránka je znovu stažená.", "The page is downloaded again.") : t(`„${r.title}“ je stažený do projektu (${pagesInfo(r)}).`, `“${r.title}” is downloaded into the project (${pagesInfo(r)}).`) + (r.failedPages ? ` ${missingNote(r)}.` : ""), r.failedPages ? { err: true, ms: 9000 } : undefined);
    } catch (e) { toast(t(`Nepodařilo se stáhnout „${src.title}“: ${e.message}`, `Could not download “${src.title}”: ${e.message}`), { err: true, ms: 8000 }); }
    finally { setDl((d) => { const n = { ...d }; delete n[src.id]; return n; }); load(); }
  }
  const toast = useToast();
  const load = useCallback(() => call("sources:list", dir).then(setList, (e) => toast(e.message, { err: true })), [dir, toast]);
  useEffect(() => { load(); }, [load, revision]);
  const coverage = useCoverage(dir, load);
  useEffect(() => { coverage.reload(); }, [revision, list?.length]); // a material added, removed or downloaded again

  async function addFiles() {
    setBusy(true);
    try {
      const r = await call("sources:addFiles", dir);
      if (r.added.length) toast(t(`Přidáno: ${r.added.map((s) => s.title).join(", ")}.`, `Added: ${r.added.map((s) => s.title).join(", ")}.`));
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
      if (r.added.length) toast(t(`Přidáno: ${r.added.map((s) => s.title).join(", ")}.`, `Added: ${r.added.map((s) => s.title).join(", ")}.`));
      for (const f of r.failed) toast(`${f.file.split(/[\\/]/).pop()}: ${f.error}`, { err: true, ms: 7000 });
      load();
    } catch (e) { toast(e.message, { err: true }); } finally { setBusy(false); }
  }
  async function addLink(e, value = url) {
    e?.preventDefault();
    if (!String(value).trim() || !kindOfUrl(String(value).trim())) return;
    const urlNow = String(value).trim();
    // a book or a document: first its preview with the pages to pick (LinkPreview), then it is added and downloaded
    if (kindOfUrl(urlNow) !== "web" && !e?.picked) { setPreviewUrl(urlNow); return; }
    setBusy(true);
    try {
      const s = await call("sources:addLink", dir, urlNow, e?.picked?.title, e?.picked?.pages ?? undefined); setUrl(""); toast(s.error ? s.error : t(`Přidáno: ${s.title}.`, `Added: ${s.title}.`), { err: Boolean(s.error) }); await load();
      if (s.kind === "bookkit" || s.kind === "managementkit") download(s);
    }
    catch (err) { toast(err.message, { err: true }); }
    finally { setBusy(false); }
  }
  const [previewUrl, setPreviewUrl] = useState(null);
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
        const pasted = e.clipboardData?.getData("text/plain")?.trim();
        if (pasted && kindOfUrl(pasted)) { e.preventDefault(); setUrl(pasted); addLink(null, pasted); }
      }} tabIndex={-1}>
      {previewUrl && <LinkPreview url={previewUrl} onCancel={() => setPreviewUrl(null)} onAdd={(picked) => { const u = previewUrl; setPreviewUrl(null); addLink({ picked, preventDefault() {} }, u); }} />}
      <div className="ed-head"><h2 className="cv-h2">{t("Studijní materiály", "Study materials")}</h2>{list?.length > 0 && <span className="src-total">{list.length}</span>}<span className="grow" /></div>
      {/* adding: two tiles of the same kind — files (drop anywhere here, or click) and a link recognised as you paste it */}
      <div className="src-add">
        <button type="button" className={`src-tile src-drop${drag ? " hot" : ""}${busy ? " busy" : ""}`} disabled={busy} onClick={addFiles} aria-label={t("Přidat soubory: přetáhněte je sem, nebo klikněte a vyberte", "Add files: drag them here, or click to choose")}>
          <span className="src-ico"><UploadIco /></span>
          <span className="src-tt"><b>{busy ? t("Přidávám…", "Adding…") : drag ? t("Pusťte soubory", "Drop the files") : t("Přetáhněte soubory sem", "Drag files here")}</b><span>{t("nebo klikněte a vyberte z disku", "or click to choose from disk")}</span></span>
          <span className="src-types">{["MD", "DOCX", "PPTX", "PDF", "HTML", "TXT"].map((x) => <span key={x}>{x}</span>)}</span>
        </button>
        <form className={`src-tile src-link${kindOfUrl(url.trim()) ? ` ok ${kindOfUrl(url.trim())}` : ""}`} onSubmit={addLink}>
          <span className="src-ico"><LinkIco /></span>
          <span className="src-tt"><b>{t("Vložte odkaz", "Paste a link")}</b><span>{LINK_HINT[kindOfUrl(url.trim())] ?? t("Kniha uuBookKit, dokument uuManagementKit nebo web", "uuBookKit book, uuManagementKit document or web page")}</span></span>
          <span className="src-field">
            {kindOfUrl(url.trim()) && <span className={`src-kind ${kindOfUrl(url.trim())}`}>{KIND[kindOfUrl(url.trim())]}</span>}
            <input placeholder="https://uuapp.plus4u.net/…" value={url} onChange={(e) => setUrl(e.target.value)} aria-label={t("Odkaz na materiál", "Link to the material")} spellCheck={false} />
            <button type="submit" className="src-go" disabled={busy || !kindOfUrl(url.trim())} title={t("Přidat (Enter)", "Add (Enter)")} aria-label={t("Přidat odkaz", "Add link")}>↵</button>
          </span>
        </form>
      </div>
      <p className="mute src-note">{t("Soubory se zkopírují do projektu, odkazy na Plus4U se stáhnou jako offline kopie (s vaším přihlášením). Agent čte text všech materiálů. Odkaz můžete vložit i ⌘V kamkoli sem.", "Files are copied into the project; Plus4U links are downloaded as offline copies (with your sign-in). The agent reads the text of all materials. You can also paste a link with ⌘V anywhere here.")}</p>
      {!list ? <p className="mute">{t("Načítám…", "Loading…")}</p> : list.length === 0 ? <div className="src-empty mute">{t("Zatím žádné materiály. Přidejte soubory nebo odkazy, ze kterých má agent vycházet.", "No materials yet. Add the files or links the agent should work from.")}</div> : (
        [["offline", t("V projektu (offline)", "In the project (offline)"), list.filter((s) => !s.url)], ["online", t("Odkazy (online)", "Links (online)"), list.filter((s) => s.url)]].map(([key, title, items]) => items.length > 0 && (
          <div key={key} className="src-group">
            <h3 className="src-h3">{title} <span className="mute">{items.length}</span></h3>
            <div className="cv-list">
              {items.map((s) => (
                <div key={s.id} className="cv-card cv-row src-item">
                  <span className="li-kind">{s.file ? ext(s) || KIND.file : KIND[s.kind] ?? s.kind}</span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <b className="src-title">{s.title}</b>
                    {s.url && <SourceUrl dir={dir} src={s} />}
                    <div className="mute src-sub">{dl[s.id] ? `${t("Ukládám", "Saving")}${dl[s.id].total ? ` ${dl[s.id].done}/${dl[s.id].total}` : ""}… · ` : s.url ? (s.text ? t("offline kopie · ", "offline copy · ") : t("jen online · ", "online only · ")) : ""}{s.url ? host(s.url) : t("uloženo v projektu", "saved in the project")}{s.text && pagesInfo(s) ? ` · ${pagesInfo(s)}` : ""}{s.chars ? ` · ${kchars(s.chars)}` : ""}{s.error ? ` · ${s.error}` : ""} · {plural((s.lessonOids ?? []).length, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])}{s.failedPages ? <span className="src-warn"> · {missingNote(s)}</span> : null}</div>
                  </div>
                  <div className="src-acts">
                    <button type="button" onClick={() => setSel(s.id)} title={t("Zobrazit obsah materiálu", "Show the content of the material")}><Ico name="eye" />{t("Zobrazit", "View")}</button>
                    {s.url && <button type="button" className="icon" disabled={Boolean(dl[s.id])} onClick={() => download(s)} title={s.text ? t("Aktualizovat offline kopii", "Update the offline copy") : t("Uložit offline", "Save offline")} aria-label={s.text ? t(`Aktualizovat offline kopii ${s.title}`, `Update the offline copy of ${s.title}`) : t(`Uložit offline ${s.title}`, `Save ${s.title} offline`)}><Ico name="sync" /></button>}
                    <button type="button" className="icon" title={t("Odebrat", "Remove")} aria-label={t(`Odebrat ${s.title}`, `Remove ${s.title}`)} onClick={() => setDel(s)}><Ico name="cross" /></button>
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
          <b>{t("Pokrytí lekcí materiály", "Lesson coverage by materials")}</b>
          <CoverageRunBar {...coverage} lessons={lessons} tree={tree} lang={lang} hasText={list.some((s) => s.text)} />
          <CoverageTable list={list} lessons={lessons} cov={coverage.cov} lang={lang} toggle={toggle} />
          <p className="mute" style={{ margin: "8px 0 0", fontSize: 12 }}>{t("Lekce bez materiálu jsou zvýrazněné. Pokrytí zapisuje i agent, když lekci tvoří z materiálů. Sloupce za „Materiál“ jsou kapitoly materiálu (stránky knihy). Číslo v buňce = kolik oddílů té kapitoly (nadpisů uvnitř stránky) lekce podle posledního ověření učí, např. 3 = tři oddíly. Klikněte na číslo nebo na ⓘ u lekce: pod řádkem se ukáže poznámka agenta a které oddíly to jsou. Šedá buňka = lekce zatím nebyla ověřená. Spodní řádek: kolik % oddílů kapitoly učí aspoň jedna lekce.", "Lessons without a material are highlighted. The agent also records coverage when it builds a lesson from materials. The columns after “Material” are the chapters of the material (pages of a book). The number in a cell = how many sections of that chapter (headings within the page) the lesson teaches by the last check, e.g. 3 = three sections. Click the number or the ⓘ at a lesson: the agent's note and which sections they are show under the row. A grey cell = the lesson has not been checked yet. The bottom row: what % of the sections of the chapter at least one lesson teaches.")}</p>
        </div>
      )}
      {list?.length > 0 && lessons.length > 0 && <CoverageGaps cov={coverage.cov} lessons={lessons} lang={lang} />}
      {del && <Confirm danger title={t(`Odebrat „${del.title}“?`, `Remove “${del.title}”?`)} detail={t("Materiál se odebere z projektu (u souboru i jeho kopie). Obsah kurzu se nezmění.", "The material is removed from the project (for a file, its copy too). The content of the course does not change.")} okText={t("Odebrat", "Remove")} onCancel={() => setDel(null)} onOk={async () => { const s = del; setDel(null); await call("sources:remove", dir, s.id); if (sel === s.id) setSel(null); load(); }} />}
    </div>
  );
}
