// The rules the agent follows, in the dialog of uu5Mock Studio (#rules, its rulesPanel.js): two scopes — this course (rules.md) and
// all courses (GLOBAL_RULES.md) — and two views of the same file: rendered (each rule edited in place and saved at once, add a rule
// to a section) and Markdown (free editing, saved with Uložit / ⌘S).
import React from "react";
import { useState, useEffect, useCallback, useRef } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Ico } from "./ui.jsx";
import { markdown } from "./markdown.js";
import { parseRules, editItem, deleteItem, countRules } from "./rulesDoc.js";

const SCOPE_KEY = "ckstudio.rulesScope", MODE_KEY = "ckstudio.rulesMode";
const read = (k, ok, d) => { try { const v = localStorage.getItem(k); return ok.includes(v) ? v : d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* per viewer */ } };
const SECTIONS = ["Obecné", "Struktura kurzu", "Kartičky", "Otázky", "Jazyk a styl"];

/** `dir` null = only the rules of all courses (no course is open). `lessons` for the sections of single lessons. */
/** A guide with rules (a uuBookKit book, a uuManagementKit document, a web page, or a file md / txt / docx / html): downloaded as a
 * study material of the course, then the agent reads it and records its rules (onImport). */
function GuideImport({ dir, scope, onImport, onCancel }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [drag, setDrag] = useState(false);
  async function done(src) { if (!src) return; onImport({ id: src.id, title: src.title, scope }); }
  async function fromUrl(e) {
    e?.preventDefault();
    const u = url.trim();
    if (!/^https?:\/\//i.test(u)) return setErr("Vložte odkaz začínající https://");
    setErr(""); setBusy("Stahuji příručku…");
    try {
      const s = await call("sources:addLink", dir, u);
      if (s.error) throw new Error(s.error);
      await call("sources:refresh", dir, s.id).catch((x) => { throw new Error(`Příručku se nepodařilo stáhnout: ${x.message}`); });
      await done(s);
    } catch (x) { setErr(x.message); setBusy(""); }
  }
  async function fromFiles(r) {
    const s = r?.added?.[0];
    if (!s) { setBusy(""); if (r?.failed?.length) setErr(r.failed[0].error); return; }
    await done(s);
  }
  const pick = async () => { setErr(""); setBusy("Načítám soubor…"); try { await fromFiles(await call("sources:addFiles", dir)); } catch (x) { setErr(x.message); setBusy(""); } };
  const drop = async (e) => {
    e.preventDefault(); setDrag(false);
    const paths = [...e.dataTransfer.files].map((f) => window.studio.pathOf?.(f)).filter(Boolean).slice(0, 1);
    if (!paths.length) { const t = e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain"); if (t) setUrl(t.trim()); return; }
    setErr(""); setBusy("Načítám soubor…");
    try { await fromFiles(await call("sources:addPaths", dir, paths)); } catch (x) { setErr(x.message); setBusy(""); }
  };
  return (
    <div className={`rc-guide${drag ? " drag" : ""}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={drop}>
      <b>Pravidla z příručky</b>
      <p className="mute">Agent příručku přečte a zapíše z ní pravidla {scope === "global" ? "pro všechny kurzy" : "tohoto kurzu"}: cílovou skupinu, jazyk a styl, strukturu, kartičky, otázky… Příručka zůstane mezi studijními materiály kurzu.</p>
      <form className="rc-guide-row" onSubmit={fromUrl}>
        <input className="field" autoFocus placeholder="Odkaz na knihu uuBookKit, dokument uuManagementKit nebo web" value={url} disabled={Boolean(busy)} onChange={(e) => setUrl(e.target.value)} />
        <button type="submit" className="primary" disabled={Boolean(busy) || !url.trim()}>Načíst</button>
      </form>
      <div className="rc-guide-row"><span className="mute">nebo</span><button type="button" disabled={Boolean(busy)} onClick={pick}>Vybrat soubor…</button><span className="mute">md, txt, docx, html — můžete ho sem i přetáhnout</span></div>
      {busy && <p className="rc-guide-busy"><span className="st run" />{busy}</p>}
      {err && <p className="err">{err}</p>}
      <div className="rc-guide-row end"><button type="button" onClick={onCancel} disabled={Boolean(busy)}>Zrušit</button></div>
    </div>
  );
}

export default function RulesDialog({ dir, lessons = [], lang, onClose, onCount, onImport, embedded = false }) {
  const [guide, setGuide] = useState(false);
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
    const t = await call("rules:get", dir, s);
    setMd(t); setCode(t); setErr(""); setMeta("");
    setCounts((c) => ({ ...c, [s]: countRules(t) }));
    if (s === "course") onCount?.(countRules(t));
  }, [dir, scope, onCount]);
  useEffect(() => { load(scope); }, [scope]);
  useEffect(() => { // the count of the other scope for its tab
    const other = scope === "course" ? "global" : "course";
    if (other === "course" && !dir) return;
    call("rules:get", dir, other).then((t) => setCounts((c) => ({ ...c, [other]: countRules(t) })), () => {});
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
  async function saveCode() { if (await write(code)) setMeta("Uloženo"); }
  async function commit(el, i, revert) {
    const now = parseRules(md)[i];
    if (!now || now.kind !== "item") return;
    const text = el.textContent.replace(/\s+/g, " ").trim();
    if (revert || text === now.text) { el.textContent = now.text; return; }
    if (!text) { el.textContent = now.text; if (await write(deleteItem(md, i))) setMeta("Pravidlo smazáno"); return; }
    if (await write(editItem(md, i, text))) setMeta(`Uloženo${now.id ? ` ${now.id}` : ""}`);
  }
  async function add() {
    const text = newRule.trim();
    if (!text) return;
    try {
      const r = await call("rules:add", dir, scope, text, section || null);
      setNewRule(""); setMd(r.content); setCode(r.content); setMeta(`Přidáno ${r.id}`); setErr("");
      setCounts((c) => ({ ...c, [scope]: countRules(r.content) })); if (scope === "course") onCount?.(countRules(r.content));
      setTimeout(() => { if (viewRef.current) viewRef.current.scrollTop = viewRef.current.scrollHeight; });
    } catch (e) { setErr(e.message); }
  }
  const switchScope = (s) => { if (s === scope) return; keep(SCOPE_KEY, s); setScope(s); setMd(null); };
  const switchMode = () => { const m = mode === "rendered" ? "code" : "rendered"; keep(MODE_KEY, m); setMode(m); if (m === "rendered" && code !== md) setCode(md); };

  const items = md == null ? [] : parseRules(md);
  const label = (s, t) => (counts[s] ? `${t} (${counts[s]})` : t);
  return (
    <div id="rules" className={embedded ? "embedded" : undefined} data-mode={mode} onMouseDown={(e) => { if (!embedded && e.target === e.currentTarget) onClose(); }}>
      <div className="card" role={embedded ? "region" : "dialog"} aria-modal={embedded ? undefined : "true"} aria-labelledby="ru-title">
        <div className="ru-head">
          <h2 id="ru-title">{embedded ? "Pravidla kurzu" : "Pravidla"}</h2>
          <div className="rc-scope" role="tablist" aria-label="Která pravidla">
            {dir && <button type="button" role="tab" aria-selected={scope === "course"} className={scope === "course" ? "on" : ""} onClick={() => switchScope("course")}>{label("course", "Tento kurz")}</button>}
            <button type="button" role="tab" aria-selected={scope === "global"} className={scope === "global" ? "on" : ""} onClick={() => switchScope("global")}>{label("global", "Všechny kurzy")}</button>
          </div>
          <button type="button" className="rc-toggle icon" title={mode === "rendered" ? "Zobrazit Markdown" : "Zobrazit pravidla"} aria-label={mode === "rendered" ? "Zobrazit Markdown" : "Zobrazit pravidla"} onClick={switchMode}>
            {mode === "rendered" ? <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></svg> : <Ico name="eye" />}
          </button>
          {!embedded && <button type="button" className="rc-x dlg-x icon" title="Zavřít (Esc)" aria-label="Zavřít" onClick={onClose}><Ico name="cross" /></button>}
        </div>
        <p className="mute rc-about">{scope === "global"
          ? <>Soubor <code>GLOBAL_RULES.md</code> ve složce kurzů. Platí ve všech kurzech (styl, stavba kartiček a otázek, konvence uu5stringu…).</>
          : <>Soubor <code>rules.md</code> v projektu kurzu. Cílová skupina, jazyk, tón, obtížnost, preferované typy otázek… Agent je dodržuje při návrhu i tvorbě obsahu.</>}</p>
        {md == null ? <p className="mute">Načítám…</p> : mode === "code"
          ? <textarea className="rc-code" spellCheck={false} aria-label={scope === "global" ? "GLOBAL_RULES.md" : "rules.md"} value={code} onChange={(e) => setCode(e.target.value)} />
          : (
            <div className="rc-view" ref={viewRef}>
              {items.map((l) => {
                if (l.kind === "blank" || l.kind === "h1" || l.kind === "code") return null;
                if (l.kind === "h2") return <h5 key={l.i} className="rc-h2">{l.text}</h5>;
                if (l.kind === "item") return (
                  <div key={`${scope}${l.i}${l.text}`} className="rc-item">
                    {l.id ? <span className="rc-id">{l.id}</span> : <span className="rc-dot">•</span>}
                    <span className="rc-text" contentEditable="plaintext-only" suppressContentEditableWarning spellCheck={false} role="textbox" aria-label="Text pravidla"
                      onInput={(e) => { e.currentTarget.dataset.dirty = "1"; }}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } else if (e.key === "Escape" && e.currentTarget.dataset.dirty) { e.preventDefault(); e.stopPropagation(); e.currentTarget.dataset.revert = "1"; e.currentTarget.blur(); } }}
                      onBlur={(e) => { const el = e.currentTarget, revert = el.dataset.revert === "1"; delete el.dataset.dirty; delete el.dataset.revert; commit(el, l.i, revert); }}>{l.text}</span>
                    <button type="button" className="rc-del" title="Smazat pravidlo" aria-label="Smazat pravidlo" onClick={async () => { if (await write(deleteItem(md, l.i))) setMeta("Pravidlo smazáno"); }}><Ico name="cross" /></button>
                  </div>
                );
                return <div key={l.i} className="rc-p" dangerouslySetInnerHTML={{ __html: markdown(l.text) }} />;
              })}
              {!items.some((l) => l.kind === "item") && <p className="mute rc-empty">Zatím žádná pravidla. Přidejte první níže; agent sem zapisuje pravidla, která vyplynou z vašich požadavků.</p>}
            </div>
          )}
        {mode === "rendered" && (
          <div className="rc-add">
            <input className="rc-new" autoComplete="off" spellCheck={false} placeholder="Nové pravidlo a Enter…" value={newRule} onChange={(e) => setNewRule(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
            <select className="rc-screen" aria-label="Oddíl" value={section} onChange={(e) => setSection(e.target.value)}>
              {SECTIONS.map((s) => <option key={s} value={s === "Obecné" ? "" : s}>{s}</option>)}
              {scope === "course" && lessons.map((l) => { const n = lsiText(l.name, lang); return <option key={l.oid} value={`Lekce: ${n}`}>Lekce: {n}</option>; })}
            </select>
            <button type="button" className="rc-addbtn" disabled={!newRule.trim()} onClick={add}>Přidat</button>
          </div>
        )}
        {err && <p className="rc-err err">{err}</p>}
        {guide && dir && onImport && <GuideImport dir={dir} scope={scope} onCancel={() => setGuide(false)} onImport={onImport} />}
        <div className="row"><span className="rc-meta mute grow">{meta}</span>{dir && onImport && !guide && <button type="button" className="rc-guidebtn" onClick={() => setGuide(true)} title="Vytvořit pravidla z příručky: kniha uuBookKit, dokument uuManagementKit, web nebo soubor">Z příručky…</button>}{mode === "code" && <button type="button" className="rc-save primary" disabled={code === md} onClick={saveCode}>Uložit</button>}</div>
      </div>
    </div>
  );
}
