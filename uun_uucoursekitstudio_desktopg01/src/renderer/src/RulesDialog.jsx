// The rules the agent follows, in the dialog of uu5Mock Studio (#rules, its rulesPanel.js): two scopes — this course (rules.md) and
// all courses (GLOBAL_RULES.md) — and two views of the same file: rendered (each rule edited in place and saved at once, add a rule
// to a section) and Markdown (free editing, saved with Uložit / ⌘S).
import React from "react";
import { useState, useEffect, useCallback, useRef } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { markdown } from "@uun/uustudio-ui/markdown.js";
import { parseRules, editItem, deleteItem, countRules } from "@uun/uustudio-core/rulesDoc";
import LinkPreview from "@uun/uustudio-ui/LinkPreview.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";

const SCOPE_KEY = "ckstudio.rulesScope", MODE_KEY = "ckstudio.rulesMode";
const read = (k, ok, d) => { try { const v = localStorage.getItem(k); return ok.includes(v) ? v : d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* per viewer */ } };
// names of sections written into the rules file, in the language of the app; the first (general) one adds to no section
const SECTIONS = [t("Obecné", "General"), t("Struktura kurzu", "Course structure"), t("Kartičky", "Knowledge cards"), t("Otázky", "Questions"), t("Jazyk a styl", "Language and style")];

/** `dir` null = only the rules of all courses (no course is open). `lessons` for the sections of single lessons. */
/** A guide with rules (a uuBookKit book, a uuManagementKit document, a web page, or a file md / txt / docx / pptx / pdf / html): downloaded as a
 * study material of the course, then the agent reads it and records its rules (onImport). */
function GuideImport({ dir, scope, onImport, onCancel }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [drag, setDrag] = useState(false);
  async function done(src) { if (!src) return; setBusy(""); onImport({ id: src.id, title: src.title, scope }); }
  const [preview, setPreview] = useState(null); // a book / document: its pages to pick first (LinkPreview)
  async function fromUrl(e, picked = null) {
    e?.preventDefault();
    const u = url.trim();
    if (!/^https?:\/\//i.test(u)) return setErr(t("Vložte odkaz začínající https://", "Paste a link starting with https://"));
    if (!picked && /\/uu-(bookkit|managementkit)-maing\d+\//.test(u)) { setErr(""); setPreview(u); return; }
    setErr(""); setBusy(t("Stahuji příručku…", "Downloading the guide…"));
    try {
      const s = await call("sources:addLink", dir, u, picked?.title, picked?.pages ?? undefined);
      if (s.error) throw new Error(s.error);
      await call("sources:refresh", dir, s.id).catch((x) => { throw new Error(t(`Příručku se nepodařilo stáhnout: ${x.message}`, `Could not download the guide: ${x.message}`)); });
      await done(s);
    } catch (x) { setErr(x.message); setBusy(""); }
  }
  async function fromFiles(r) {
    const s = r?.added?.[0];
    if (!s) { setBusy(""); if (r?.failed?.length) setErr(r.failed[0].error); return; }
    await done(s);
  }
  const pick = async () => { setErr(""); setBusy(t("Načítám soubor…", "Loading the file…")); try { await fromFiles(await call("sources:addFiles", dir)); } catch (x) { setErr(x.message); setBusy(""); } };
  const drop = async (e) => {
    e.preventDefault(); setDrag(false);
    const paths = [...e.dataTransfer.files].map((f) => window.studio.pathOf?.(f)).filter(Boolean).slice(0, 1);
    if (!paths.length) { const link = e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain"); if (link) setUrl(link.trim()); return; }
    setErr(""); setBusy(t("Načítám soubor…", "Loading the file…"));
    try { await fromFiles(await call("sources:addPaths", dir, paths)); } catch (x) { setErr(x.message); setBusy(""); }
  };
  return (
    <>
    {preview && <LinkPreview url={preview} onCancel={() => setPreview(null)} onAdd={(picked) => { setPreview(null); fromUrl(null, picked); }} />}
    <div className={`rc-guide${drag ? " drag" : ""}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={drop}>
      <b>{t("Pravidla z příručky", "Rules from a guide")}</b>
      <p className="mute">{scope === "global"
        ? t("Agent příručku přečte a zapíše z ní pravidla pro všechny kurzy: cílovou skupinu, jazyk a styl, strukturu, kartičky, otázky… Příručka zůstane mezi studijními materiály kurzu.", "The agent reads the guide and records rules for all courses from it: target audience, language and style, structure, cards, questions… The guide stays among the study materials of the course.")
        : t("Agent příručku přečte a zapíše z ní pravidla tohoto kurzu: cílovou skupinu, jazyk a styl, strukturu, kartičky, otázky… Příručka zůstane mezi studijními materiály kurzu.", "The agent reads the guide and records the rules of this course from it: target audience, language and style, structure, cards, questions… The guide stays among the study materials of the course.")}</p>
      <form className="rc-guide-row" onSubmit={fromUrl}>
        <input className="field" autoFocus placeholder={t("Odkaz na knihu uuBookKit, dokument uuManagementKit nebo web", "Link to a uuBookKit book, uuManagementKit document or web page")} value={url} disabled={Boolean(busy)} onChange={(e) => setUrl(e.target.value)} />
        <button type="submit" className="primary" disabled={Boolean(busy) || !url.trim()}>{t("Načíst", "Load")}</button>
      </form>
      <div className="rc-guide-row"><span className="mute">{t("nebo", "or")}</span><button type="button" disabled={Boolean(busy)} onClick={pick}>{t("Vybrat soubor", "Choose file")}</button><span className="mute">{t("md, txt, docx, pptx, pdf, html — můžete ho sem i přetáhnout", "md, txt, docx, pptx, pdf, html — you can also drag it here")}</span></div>
      {busy && <p className="rc-guide-busy"><span className="st run" />{busy}</p>}
      {err && <p className="err">{err}</p>}
      <div className="rc-guide-row end"><button type="button" onClick={onCancel} disabled={Boolean(busy)}>{t("Zrušit", "Cancel")}</button></div>
    </div>
    </>
  );
}

/** Rules another author exported (a zip or an .md): what is in it, where it goes and how (add the missing ones / replace). */
function RulesImport({ pkg, dir, onCancel, onDone }) {
  const hasCourse = Boolean(dir);
  const [target, setTarget] = useState(pkg.scope === "course" && hasCourse ? "course" : "global");
  const [mode, setMode] = useState("merge");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const sections = pkg.rules.reduce((a, r) => ((a[r.section] ??= []).push(r.text), a), {});
  async function apply() {
    setBusy(true); setErr("");
    try { onDone(target, await call("rules:importApply", dir, { text: pkg.text, target, mode })); } catch (e) { setErr(e.message); setBusy(false); }
  }
  return (
    <div className="rc-guide rc-import">
      <b>{t(`Import pravidel${pkg.title ? `: ${pkg.title}` : ""}`, `Import rules${pkg.title ? `: ${pkg.title}` : ""}`)}</b>
      <p className="mute">{pkg.name} · {t(`${pkg.count} pravidel`, `${pkg.count} rules`)}{pkg.exportedAt ? t(` · exportováno ${new Date(pkg.exportedAt).toLocaleDateString("cs")}`, ` · exported ${new Date(pkg.exportedAt).toLocaleDateString("en")}`) : ""}</p>
      <div className="ri-list">
        {Object.entries(sections).map(([sec, list]) => <div key={sec}><h6>{sec}</h6><ul>{list.map((x, i) => <li key={i}>{x}</li>)}</ul></div>)}
      </div>
      <div className="ri-opts">
        <span className="ri-k">{t("Kam", "Where")}</span>
        <span className="ef-seg" role="radiogroup">
          <button type="button" role="radio" aria-checked={target === "global"} onClick={() => setTarget("global")}>{t("Všechny kurzy", "All courses")}</button>
          {hasCourse && <button type="button" role="radio" aria-checked={target === "course"} onClick={() => setTarget("course")}>{t("Tento kurz", "This course")}</button>}
        </span>
        <span className="ri-k">{t("Jak", "How")}</span>
        <span className="ef-seg" role="radiogroup">
          <button type="button" role="radio" aria-checked={mode === "merge"} onClick={() => setMode("merge")}>{t("Přidat chybějící", "Add the missing ones")}</button>
          <button type="button" role="radio" aria-checked={mode === "replace"} onClick={() => setMode("replace")}>{t("Nahradit moje", "Replace mine")}</button>
        </span>
      </div>
      <p className="mute ri-hint">{mode === "merge" ? t("Pravidla, která už máte (stejný text), se přeskočí; nová se přidají do stejných oddílů s vašimi čísly.", "Rules you already have (same text) are skipped; new ones go into the same sections with your numbering.") : t("Vaše pravidla se nahradí importovanými. Předchozí verzi nikde neuchováváme, zvažte nejdřív export.", "Your rules are replaced by the imported ones. The previous version is not kept; consider exporting first.")}</p>
      {err && <p className="err">{err}</p>}
      <div className="rc-guide-row end"><button type="button" onClick={onCancel} disabled={busy}>{t("Zrušit", "Cancel")}</button><button type="button" className={mode === "replace" ? "danger" : "primary"} disabled={busy} onClick={apply}>{mode === "replace" ? t("Nahradit", "Replace") : t("Importovat", "Import")}</button></div>
    </div>
  );
}

export default function RulesDialog({ dir, lessons = [], lang, onClose, onCount, onImport, embedded = false, courseName = "" }) {
  const [guide, setGuide] = useState(false);
  const [incoming, setIncoming] = useState(null); // rules to import (RulesImport)
  const [dropping, setDropping] = useState(false);
  const [scope, setScope] = useState(() => (dir ? read(SCOPE_KEY, ["course", "global"], "course") : "global"));
  const [mode, setMode] = useState(() => read(MODE_KEY, ["rendered", "code"], "rendered"));
  const [md, setMd] = useState(null);
  const [code, setCode] = useState("");
  const [counts, setCounts] = useState({});
  const [err, setErr] = useState("");
  const [meta, setMeta] = useState("");
  const [newRule, setNewRule] = useState("");
  const [section, setSection] = useState("");
  const viewRef = useRef(null);

  const load = useCallback(async (s = scope) => {
    const text = await call("rules:get", dir, s);
    setMd(text); setCode(text); setErr(""); setMeta("");
    setCounts((c) => ({ ...c, [s]: countRules(text) }));
    if (s === "course") onCount?.(countRules(text));
  }, [dir, scope, onCount]);
  useEffect(() => { load(scope); }, [scope]);
  useEffect(() => { // the count of the other scope for its tab
    const other = scope === "course" ? "global" : "course";
    if (other === "course" && !dir) return;
    call("rules:get", dir, other).then((text) => setCounts((c) => ({ ...c, [other]: countRules(text) })), () => {});
  }, [dir]);
  useEffect(() => {
    const k = (e) => {
      if (!embedded && e.key === "Escape" && !e.target.closest?.(".rc-text[data-dirty]")) { e.stopPropagation(); onClose(); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s" && mode === "code") { e.preventDefault(); saveCode(); }
    };
    document.addEventListener("keydown", k, true);
    return () => document.removeEventListener("keydown", k, true);
  });

  async function write(next) {
    try { await call("rules:set", dir, scope, next); } catch (e) { setErr(e.message); return false; }
    setErr(""); setMd(next); setCode(next); setCounts((c) => ({ ...c, [scope]: countRules(next) })); if (scope === "course") onCount?.(countRules(next));
    return true;
  }
  async function saveCode() { if (await write(code)) setMeta(t("Uloženo", "Saved")); }
  async function commit(el, i, revert) {
    const now = parseRules(md)[i];
    if (!now || now.kind !== "item") return;
    const text = el.textContent.replace(/\s+/g, " ").trim();
    if (revert || text === now.text) { el.textContent = now.text; return; }
    if (!text) { el.textContent = now.text; if (await write(deleteItem(md, i))) setMeta(t("Pravidlo smazáno", "Rule deleted")); return; }
    if (await write(editItem(md, i, text))) setMeta(t(`Uloženo${now.id ? ` ${now.id}` : ""}`, `Saved${now.id ? ` ${now.id}` : ""}`));
  }
  async function add() {
    const text = newRule.trim();
    if (!text) return;
    try {
      const r = await call("rules:add", dir, scope, text, section || null);
      setNewRule(""); setMd(r.content); setCode(r.content); setMeta(t(`Přidáno ${r.id}`, `Added ${r.id}`)); setErr("");
      setCounts((c) => ({ ...c, [scope]: countRules(r.content) })); if (scope === "course") onCount?.(countRules(r.content));
      setTimeout(() => { if (viewRef.current) viewRef.current.scrollTop = viewRef.current.scrollHeight; });
    } catch (e) { setErr(e.message); }
  }
  async function exportRules() {
    try {
      const r = await call("rules:export", dir, scope, scope === "global" ? t("Pravidla pro všechny kurzy", "Rules for all courses") : courseName || t("Pravidla kurzu", "Course rules"));
      if (r) setMeta(t(`Exportováno ${r.count} pravidel do ${r.path.split(/[\\/]/).pop()}`, `Exported ${r.count} rules to ${r.path.split(/[\\/]/).pop()}`));
    } catch (e) { setErr(e.message); }
  }
  async function readImport(file) {
    try { const p = await call("rules:importRead", file ?? null); if (p) { setGuide(false); setIncoming(p); setErr(""); } } catch (e) { setErr(e.message); }
  }
  const fileDrag = (e) => [...(e.dataTransfer?.types ?? [])].includes("Files") && !e.target.closest?.(".rc-guide");
  const switchScope = (s) => { if (s === scope) return; keep(SCOPE_KEY, s); setScope(s); setMd(null); };
  const switchMode = () => { const m = mode === "rendered" ? "code" : "rendered"; keep(MODE_KEY, m); setMode(m); if (m === "rendered" && code !== md) setCode(md); };

  const items = md == null ? [] : parseRules(md);
  const label = (s, name) => (counts[s] ? `${name} (${counts[s]})` : name);
  return (
    <div id="rules" className={embedded ? "embedded" : undefined} data-mode={mode} onMouseDown={(e) => { if (!embedded && e.target === e.currentTarget) onClose(); }}>
      <div className={`card${dropping ? " rc-dropping" : ""}`} role={embedded ? "region" : "dialog"} aria-modal={embedded ? undefined : "true"} aria-labelledby="ru-title"
        onDragOver={(e) => { if (fileDrag(e)) { e.preventDefault(); setDropping(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDropping(false); }}
        onDrop={(e) => { if (!fileDrag(e)) return; e.preventDefault(); setDropping(false); const f = e.dataTransfer.files[0]; const p = f && window.studio.pathOf?.(f); if (p) readImport(p); }}>
        {dropping && <div className="rc-drop" aria-hidden="true"><b>{t("Pusťte zip nebo .md s pravidly", "Drop a zip or .md with rules")}</b><span>{t("Ukážu, co obsahuje, a vyberete, kam je přidat.", "You'll see what's inside and choose where to add them.")}</span></div>}
        <div className="ru-head">
          <h2 id="ru-title">{embedded ? t("Pravidla kurzu", "Course rules") : t("Pravidla", "Rules")}</h2>
          <div className="rc-scope" role="tablist" aria-label={t("Která pravidla", "Which rules")}>
            {dir && <button type="button" role="tab" aria-selected={scope === "course"} className={scope === "course" ? "on" : ""} onClick={() => switchScope("course")}>{label("course", t("Tento kurz", "This course"))}</button>}
            <button type="button" role="tab" aria-selected={scope === "global"} className={scope === "global" ? "on" : ""} onClick={() => switchScope("global")}>{label("global", t("Všechny kurzy", "All courses"))}</button>
          </div>
          <div className="ru-acts">
            {dir && onImport && <button type="button" disabled={guide} onClick={() => { setIncoming(null); setGuide(true); }} title={t("Vytvořit pravidla z příručky: kniha uuBookKit, dokument uuManagementKit, web nebo soubor", "Create rules from a guide: a uuBookKit book, uuManagementKit document, web page or file")}>{t("Z příručky", "From a guide")}</button>}
            <button type="button" onClick={() => readImport()} title={t("Importovat pravidla od jiného autora: zip z exportu nebo .md (lze i přetáhnout)", "Import rules from another author: an exported zip or an .md (you can also drop it here)")}>{t("Importovat", "Import")}</button>
            <button type="button" disabled={!counts[scope]} onClick={exportRules} title={t("Uložit tato pravidla do zipu a poslat jinému autorovi", "Save these rules into a zip to send to another author")}>{t("Exportovat", "Export")}</button>
          </div>
          <button type="button" className="rc-toggle icon" title={mode === "rendered" ? t("Zobrazit Markdown", "Show Markdown") : t("Zobrazit pravidla", "Show rules")} aria-label={mode === "rendered" ? t("Zobrazit Markdown", "Show Markdown") : t("Zobrazit pravidla", "Show rules")} onClick={switchMode}>
            {mode === "rendered" ? <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></svg> : <Ico name="eye" />}
          </button>
          {!embedded && <button type="button" className="rc-x dlg-x icon" title={t("Zavřít (Esc)", "Close (Esc)")} aria-label={t("Zavřít", "Close")} onClick={onClose}><Ico name="cross" /></button>}
        </div>
        <p className="mute rc-about">{scope === "global"
          ? t(<>Soubor <code>GLOBAL_RULES.md</code> ve složce kurzů. Platí ve všech kurzech (styl, stavba kartiček a otázek, konvence uu5stringu…).</>, <>The file <code>GLOBAL_RULES.md</code> in the courses folder. Applies to all courses (style, structure of cards and questions, uu5string conventions…).</>)
          : t(<>Soubor <code>rules.md</code> v projektu kurzu. Cílová skupina, jazyk, tón, obtížnost, preferované typy otázek… Agent je dodržuje při návrhu i tvorbě obsahu.</>, <>The file <code>rules.md</code> in the course project. Target audience, language, tone, difficulty, preferred question types… The agent follows them when designing and creating content.</>)}</p>
        {incoming && <RulesImport pkg={incoming} dir={dir} onCancel={() => setIncoming(null)} onDone={(target, r) => { setIncoming(null); setMeta(t(`Importováno ${r.added} pravidel${r.skipped ? `, ${r.skipped} už jste měli` : ""}.`, `Imported ${r.added} rules${r.skipped ? `, ${r.skipped} you already had` : ""}.`)); if (target !== scope) switchScope(target); else load(target); }} />}
        {guide && dir && onImport && <GuideImport dir={dir} scope={scope} onCancel={() => setGuide(false)} onImport={(g) => { setGuide(false); setMeta(t(`Příručka „${g.title}“ je stažená. Agent teď v chatu připravuje návrh pravidel; v kartě „Návrh pravidel“ vyberete, která zapsat.`, `The guide “${g.title}” is downloaded. The agent is preparing the proposed rules in the chat; pick the ones to record in the “Proposed rules” card.`)); onImport(g); }} />}
        {md == null ? <p className="mute">{t("Načítám…", "Loading…")}</p> : mode === "code"
          ? <textarea className="rc-code" spellCheck={false} aria-label={scope === "global" ? "GLOBAL_RULES.md" : "rules.md"} value={code} onChange={(e) => setCode(e.target.value)} />
          : (
            <div className="rc-view" ref={viewRef}>
              {items.map((l) => {
                if (l.kind === "blank" || l.kind === "h1" || l.kind === "code") return null;
                if (l.kind === "h2") return <h5 key={l.i} className="rc-h2">{l.text}</h5>;
                if (l.kind === "item") return (
                  <div key={`${scope}${l.i}${l.text}`} className="rc-item">
                    {l.id ? <span className="rc-id">{l.id}</span> : <span className="rc-dot">•</span>}
                    <span className="rc-text" contentEditable="plaintext-only" suppressContentEditableWarning spellCheck={false} role="textbox" aria-label={t("Text pravidla", "Rule text")}
                      onInput={(e) => { e.currentTarget.dataset.dirty = "1"; }}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } else if (e.key === "Escape" && e.currentTarget.dataset.dirty) { e.preventDefault(); e.stopPropagation(); e.currentTarget.dataset.revert = "1"; e.currentTarget.blur(); } }}
                      onBlur={(e) => { const el = e.currentTarget, revert = el.dataset.revert === "1"; delete el.dataset.dirty; delete el.dataset.revert; commit(el, l.i, revert); }}>{l.text}</span>
                    <button type="button" className="icon ed-del" title={t("Smazat pravidlo", "Delete rule")} aria-label={t("Smazat pravidlo", "Delete rule")} onClick={async () => { if (await write(deleteItem(md, l.i))) setMeta(t("Pravidlo smazáno", "Rule deleted")); }}><Ico name="cross" /></button>
                  </div>
                );
                return <div key={l.i} className="rc-p" dangerouslySetInnerHTML={{ __html: markdown(l.text) }} />;
              })}
              {!items.some((l) => l.kind === "item") && <p className="mute rc-empty">{t("Zatím žádná pravidla. Přidejte první níže; agent sem zapisuje pravidla, která vyplynou z vašich požadavků.", "No rules yet. Add the first one below; the agent records here the rules that follow from your requests.")}</p>}
            </div>
          )}
        {mode === "rendered" && (
          <div className="rc-add">
            <input className="rc-new" autoComplete="off" spellCheck={false} placeholder={t("Nové pravidlo a Enter…", "New rule, then Enter…")} value={newRule} onChange={(e) => setNewRule(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
            <select className="rc-screen" aria-label={t("Oddíl", "Section")} value={section} onChange={(e) => setSection(e.target.value)}>
              {SECTIONS.map((s, i) => <option key={s} value={i === 0 ? "" : s}>{s}</option>)}
              {scope === "course" && lessons.map((l) => { const n = lsiText(l.name, lang); const v = t(`Lekce: ${n}`, `Lesson: ${n}`); return <option key={l.oid} value={v}>{v}</option>; })}
            </select>
            <button type="button" className="primary rc-addbtn" disabled={!newRule.trim()} onClick={add}><Ico name="plus" />{t("Přidat", "Add")}</button>
          </div>
        )}
        {err && <p className="rc-err err">{err}</p>}
        <div className="row"><span className="rc-meta mute grow">{meta}</span>{mode === "code" && <button type="button" className="rc-save primary" disabled={code === md} onClick={saveCode}>{t("Uložit", "Save")}</button>}</div>
      </div>
    </div>
  );
}
