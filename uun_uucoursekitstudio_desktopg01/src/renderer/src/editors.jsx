// Editors of the course entities. Each edits a draft and saves it as a whole (⌘S); the shape follows docs/coursekit-model.md.
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, lsiText, KIND_LABEL } from "./api.js";
import { Ico, Confirm, useToast } from "./ui.jsx";
import { useDraft } from "./useDraft.js";
import { Text, NumberField, Select, Toggle, LsiText, Uu5Field, Uu5Inline, ListEditor, Issues, getLsi, setLsi, UU5 } from "./fields.jsx";
import ItemPreview from "./ItemPreview.jsx";

const STATES = [["underConstruction", "V přípravě"], ["onReview", "Prochází revizí"], ["published", "Publikováno"], ["passive", "Pasivní"]];
export const QUESTION_LABEL = { T01: "Výběr do mezery", T02: "Jedna správná odpověď", T03: "Více správných odpovědí", T04: "Jeden správný obrázek", T05: "Více správných obrázků", T06: "Páry / trojice", T07: "Seřazení", T08: "Pravda / nepravda", T09: "Více mezer" };

/** The frame of every editor: title, save bar, issues. */
function Frame({ title, draft, children, actions, top }) {
  return (
    <>
      {top}
      <div className="ed-head">
        <h2 className="cv-h2">{title}</h2>
        <span className="grow" />
        {actions}
        {draft.dirty && <button type="button" onClick={draft.revert}>Zahodit změny</button>}
        <button type="button" className="primary" disabled={!draft.dirty || draft.saving} onClick={draft.save} title="Uložit (⌘S)">{draft.saving ? "Ukládám…" : draft.dirty ? "Uložit" : "Uloženo"}</button>
      </div>
      <Issues validation={draft.validation} />
      {children}
    </>
  );
}

function useEditor(dir, key, onChanged) {
  const toast = useToast();
  return useDraft(dir, key, { toast, onSaved: onChanged });
}

const loading = (d) => (d.error ? <div className="cv-card cv-warn">{d.error}</div> : <p className="mute">Načítám…</p>);

// ---- course settings ---------------------------------------------------------------------------------
const KNOWN_LANGS = ["cs", "en", "sk", "uk", "de", "pl", "es", "fr", "it", "hu", "ru"];

export function CourseEditor({ dir, lang, onChanged }) {
  const d = useEditor(dir, "course", onChanged);
  if (!d.data) return loading(d);
  const c = d.data;
  const langs = c.languages ?? [];
  const toggleIn = (field, l) => d.set({ [field]: (c[field] ?? []).includes(l) ? (c[field] ?? []).filter((x) => x !== l) : [...(c[field] ?? []), l] });
  const authors = (field, title) => (
    <div className="ef wide">
      <span className="ef-label">{title}</span>
      <ListEditor items={c[field] ?? []} onChange={(v) => d.set({ [field]: v })} make={() => ({ name: "", uuIdentity: "", role: { [lang]: "" } })} addLabel="Přidat autora"
        render={(a, set) => <div className="ef-grid3"><input className="field" placeholder="Jméno" value={a.name ?? ""} onChange={(e) => set({ ...a, name: e.target.value })} /><input className="field" placeholder="uuIdentity" value={a.uuIdentity ?? ""} onChange={(e) => set({ ...a, uuIdentity: e.target.value || undefined })} /><input className="field" placeholder={`Role (${lang})`} value={getLsi(a.role, lang)} onChange={(e) => set({ ...a, role: setLsi(a.role, lang, e.target.value) })} /></div>} />
    </div>
  );
  return (
    <Frame title="Nastavení kurzu" draft={d}>
      <div className="cv-card ed-form">
        <LsiText label="Název kurzu" value={c.name} lang={lang} onChange={(v) => d.set({ name: v })} wide />
        <LsiText label="Titulek" value={c.title} lang={lang} onChange={(v) => d.set({ title: v })} wide />
        <Uu5Field label="Popis" value={c.desc} lang={lang} onChange={(v) => d.set({ desc: v })} rows={3} />
        <Uu5Field label="Úvod" value={c.intro} lang={lang} onChange={(v) => d.set({ intro: v })} rows={3} />
      </div>
      <div className="cv-card ed-form">
        <div className="ef wide"><span className="ef-label">Jazyky kurzu</span><div className="ef-chips">{KNOWN_LANGS.map((l) => <button key={l} type="button" className={langs.includes(l) ? "on" : ""} onClick={() => toggleIn("languages", l)}>{l}</button>)}</div><span className="ef-help">Do kterých jazyků lze obsah překládat (1–10).</span></div>
        <div className="ef wide"><span className="ef-label">Publikované jazyky</span><div className="ef-chips">{langs.map((l) => <button key={l} type="button" className={(c.publishedLanguages ?? []).includes(l) ? "on" : ""} onClick={() => toggleIn("publishedLanguages", l)}>{l}</button>)}</div><span className="ef-help">Ve kterých jazycích kurz uvidí studenti.</span></div>
        <Select label="Primární jazyk" value={c.primaryLanguage} onChange={(v) => d.set({ primaryLanguage: v })} options={[[null, "—"], ...langs.map((l) => [l, l])]} />
        <Select label="Typ struktury" value={c.structureType} onChange={(v) => d.set({ structureType: v })} options={[[null, "—"], ["closed", "Uzavřená (closed)"], ["open", "Otevřená (open)"], ["shortcut", "Se zkratkami (shortcut)"]]} />
      </div>
      <div className="cv-card ed-form">
        <NumberField label="Otázek v procvičování" value={c.activityQuestionNumber} min={0} max={100} onChange={(v) => d.set({ activityQuestionNumber: v })} />
        <NumberField label="Délka procvičování (s)" value={c.activityMaxDuration} min={10} max={3600} onChange={(v) => d.set({ activityMaxDuration: v })} />
        <NumberField label="Minimum ke splnění (%)" value={c.activityMinScoreToPass} min={0} max={100} onChange={(v) => d.set({ activityMinScoreToPass: v })} />
        <NumberField label="Minimum na plný počet hvězd (%)" value={c.activityMinScoreToFullStar} min={0} max={100} onChange={(v) => d.set({ activityMinScoreToFullStar: v })} />
        <NumberField label="Počet hvězd" value={c.activityMaxStars} min={3} max={5} onChange={(v) => d.set({ activityMaxStars: v })} />
      </div>
      <div className="cv-card ed-form">
        <Uu5Field label="Text před začátkem lekce" value={c.lessonStartDescription} lang={lang} onChange={(v) => d.set({ lessonStartDescription: v })} rows={2} />
        <Uu5Field label="Text před testem s limitem na celý test" value={c.testLimitStartDescription} lang={lang} onChange={(v) => d.set({ testLimitStartDescription: v })} rows={2} />
        <Uu5Field label="Text před testem s limitem na otázku" value={c.testQuestionLimitStartDescription} lang={lang} onChange={(v) => d.set({ testQuestionLimitStartDescription: v })} rows={2} />
      </div>
      <div className="cv-card ed-form">
        {authors("leadingAuthorList", "Hlavní autoři")}
        {authors("otherAuthorList", "Další autoři")}
        {authors("technologyAuthorList", "Technologičtí autoři")}
      </div>
      <div className="cv-card ed-form">
        <Text label="uuFls base URI" value={c.uuFlsBaseUri} onChange={(v) => d.set({ uuFlsBaseUri: v || null })} placeholder="https://uuapp.plus4u.net/uu-fls-maing01/…" wide />
        <Text label="uuFls product key" value={c.uuFlsProductKey} onChange={(v) => d.set({ uuFlsProductKey: v || null })} />
      </div>
    </Frame>
  );
}

// ---- rules (rules.md) -----------------------------------------------------------------------------------
export function RulesEditor({ dir }) {
  const [text, setText] = useState(null);
  const [orig, setOrig] = useState(null);
  const toast = useToast();
  useEffect(() => { call("course:rules", dir).then((t) => { setText(t); setOrig(t); }); }, [dir]);
  const save = useCallback(async () => { try { await call("course:setRules", dir, text); setOrig(text); toast("Pravidla uložena."); } catch (e) { toast(e.message, { err: true }); } }, [dir, text, toast]);
  useEffect(() => { const k = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); } }; document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [save]);
  if (text == null) return <p className="mute">Načítám…</p>;
  return (
    <>
      <div className="ed-head"><h2 className="cv-h2">Pravidla kurzu</h2><span className="grow" /><button type="button" className="primary" disabled={text === orig} onClick={save}>{text === orig ? "Uloženo" : "Uložit"}</button></div>
      <p className="mute" style={{ margin: 0 }}>Pravidla, která agent dodržuje při návrhu struktury a obsahu (cílová skupina, jazyk, tón, typy otázek…). Soubor rules.md v projektu.</p>
      <textarea className="field mono ed-rules" spellCheck value={text} onChange={(e) => setText(e.target.value)} />
    </>
  );
}

// ---- block / topic ---------------------------------------------------------------------------------------
export function StructureEditor({ dir, entityKey, lang, onChanged, onSelect }) {
  const d = useEditor(dir, entityKey, onChanged);
  const [kind, oid] = entityKey.split("/");
  const [confirm, setConfirm] = useState(false);
  const toast = useToast();
  if (!d.data) return loading(d);
  const mutate = async (op, ...args) => { try { const r = await call("course:mutate", dir, op, ...args); onChanged?.(r); return r; } catch (e) { toast(e.message, { err: true }); } };
  const child = kind === "block" ? ["addTopic", "Přidat téma", "topic"] : kind === "topic" ? ["addLesson", "Přidat lekci", "lesson"] : null;
  return (
    <Frame title={`${KIND_LABEL[kind]}: ${lsiText(d.data.name, lang)}`} draft={d} actions={<>
      <button type="button" className="icon" title="Posunout nahoru" aria-label="Posunout nahoru" onClick={() => mutate("move", kind, oid, -1)}>↑</button>
      <button type="button" className="icon" title="Posunout dolů" aria-label="Posunout dolů" onClick={() => mutate("move", kind, oid, 1)}>↓</button>
      {child && <button type="button" onClick={async () => { const r = await mutate(child[0], oid, { lang }); if (r) onSelect(`${child[2]}/${r.result}`); }}><Ico name="plus" />{child[1]}</button>}
      <button type="button" className="danger" onClick={() => setConfirm(true)}>Smazat</button>
    </>}>
      <div className="cv-card ed-form">
        <LsiText label="Název" value={d.data.name} lang={lang} onChange={(v) => d.set({ name: v })} wide />
        <Uu5Field label="Popis" value={d.data.desc} lang={lang} onChange={(v) => d.set({ desc: v })} rows={3} />
        <Select label="Stav" value={d.data.state} onChange={(v) => d.set({ state: v })} options={STATES} />
      </div>
      {confirm && <Confirm danger title={`Smazat ${KIND_LABEL[kind].toLowerCase()}?`} detail="Smaže se i vše pod ním. Kartičky a otázky, které nepoužívá jiná lekce, se smažou také. Změnu jde vrátit z verze (Verze → Obnovit)." okText="Smazat" onCancel={() => setConfirm(false)} onOk={async () => { setConfirm(false); await mutate("removeStructure", kind, oid); onSelect(null); }} />}
    </Frame>
  );
}

// ---- lesson ------------------------------------------------------------------------------------------------
const QUESTION_HINT = { T01: "Doplnění do mezery výběrem z možností", T02: "Výběr jedné odpovědi", T03: "Zaškrtnutí všech správných", T04: "Výběr jednoho obrázku", T05: "Výběr více obrázků", T06: "Spojování dvojic nebo trojic", T07: "Seřazení položek", T08: "Tvrzení je pravda, nebo ne", T09: "Více mezer v textu" };

/** "Add" with a menu: a knowledge card or a question of one of the types. `onPick("card" | "T01"…)`. */
function AddItemMenu({ onPick }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (!e.target.closest?.(".addmenu")) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const pick = (v) => { setOpen(false); onPick(v); };
  return (
    <div className="addmenu">
      <button type="button" className="primary" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><Ico name="plus" />Přidat<Ico name="chevD" /></button>
      {open && (
        <div className="addmenu-list" role="menu">
          <button type="button" role="menuitem" onClick={() => pick("card")}><span className="li-kind knowledgeCard">Kartička</span><span><b>Znalostní kartička</b><span className="mute">Zadání a řešení k zapamatování</span></span></button>
          <div className="addmenu-sep">Otázka</div>
          {Object.entries(QUESTION_LABEL).map(([t, l]) => (
            <button key={t} type="button" role="menuitem" onClick={() => pick(t)}><span className="li-kind">{t}</span><span><b>{l}</b><span className="mute">{QUESTION_HINT[t]}</span></span></button>
          ))}
        </div>
      )}
    </div>
  );
}

export function LessonEditor({ dir, oid, lang, onChanged, onOpenItem, onSelect }) {
  const d = useEditor(dir, `lesson/${oid}`, onChanged);
  const [content, setContent] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const toast = useToast();
  const loadContent = useCallback(() => call("course:lesson", dir, oid).then(setContent, (e) => toast(e.message, { err: true })), [dir, oid, toast]);
  useEffect(() => { loadContent(); }, [loadContent]);
  if (!d.data) return loading(d);
  const mutate = async (op, ...args) => { try { const r = await call("course:mutate", dir, op, ...args); await loadContent(); onChanged?.(r); return r; } catch (e) { toast(e.message, { err: true }); } };
  return (
    <Frame title={`Lekce: ${lsiText(d.data.name, lang)}`} draft={d} actions={<>
      <button type="button" className="icon" title="Posunout nahoru" aria-label="Posunout nahoru" onClick={() => mutate("move", "lesson", oid, -1)}>↑</button>
      <button type="button" className="icon" title="Posunout dolů" aria-label="Posunout dolů" onClick={() => mutate("move", "lesson", oid, 1)}>↓</button>
      <button type="button" className="danger" onClick={() => setConfirm(true)}>Smazat</button>
    </>}>
      <div className="cv-card">
        <div className="ed-head" style={{ marginBottom: 8 }}>
          <b>Obsah lekce</b><span className="mute">{content ? `${content.items.length} položek` : ""}</span><span className="grow" />
          <AddItemMenu onPick={async (what) => {
            const r = what === "card" ? await mutate("addCard", oid, { lang }) : await mutate("addQuestion", oid, what, { lang });
            if (r) onOpenItem(`${what === "card" ? "knowledgeCard" : "question"}/${r.result}`);
          }} />
        </div>
        {!content ? <p className="mute">Načítám…</p> : content.items.length === 0 ? <p className="mute">Lekce zatím nemá kartičky ani otázky.</p> : (
          <div className="li-list">
            {content.items.map((it, i) => (
              <div key={it.oid} className={`li-row${it.validation.ok ? "" : " bad"}`}>
                <span className="li-n">{i + 1}</span>
                <span className={`li-kind ${it.type}`}>{it.type === "knowledgeCard" ? "Kartička" : it.data?.type ?? "?"}</span>
                <button type="button" className="li-name" onClick={() => onOpenItem(`${it.type}/${it.oid}`)} title="Upravit">{lsiText(it.data?.name, lang) || "(bez názvu)"}</button>
                {it.type === "question" && <span className="mute li-meta">{QUESTION_LABEL[it.data?.type]}</span>}
                {it.shared && <span className="dc-tag" title="Položka je i v jiné lekci nebo testu">sdílená</span>}
                {!it.validation.ok && <span className="dc-tag plan" title={it.validation.issues?.map((x) => `${x.path}: ${x.message}`).join("\n")}>k opravě</span>}
                <span className="le-tools">
                  <button type="button" className="icon" aria-label="Nahoru" title="Nahoru" disabled={i === 0} onClick={() => mutate("move", it.type, it.oid, -1, { lessonOid: oid })}>↑</button>
                  <button type="button" className="icon" aria-label="Dolů" title="Dolů" disabled={i === content.items.length - 1} onClick={() => mutate("move", it.type, it.oid, 1, { lessonOid: oid })}>↓</button>
                  <button type="button" className="icon" aria-label="Odebrat z lekce" title={it.shared ? "Odebrat z lekce (zůstane v ostatních)" : "Odebrat z lekce a smazat"} onClick={() => mutate("unlinkItem", oid, it.oid)}><Ico name="cross" /></button>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="cv-card ed-form">
        <LsiText label="Název" value={d.data.name} lang={lang} onChange={(v) => d.set({ name: v })} wide />
        <Uu5Field label="Popis" value={d.data.desc} lang={lang} onChange={(v) => d.set({ desc: v })} rows={3} />
        <Uu5Field label="Text na začátku lekce" value={d.data.startDesc} lang={lang} onChange={(v) => d.set({ startDesc: v })} rows={3} />
        <LsiText label="Studijní materiál (odkaz)" value={typeof d.data.studyMaterial === "string" ? { [lang]: d.data.studyMaterial } : d.data.studyMaterial} lang={lang} onChange={(v) => d.set({ studyMaterial: v })} placeholder="https://uuapp.plus4u.net/uu-bookkit-maing01/…" wide />
        <NumberField label="Minimum ke splnění (%)" value={d.data.minScoreToPass} min={0} max={100} onChange={(v) => d.set({ minScoreToPass: v })} />
        <NumberField label="Minimum na plný počet hvězd (%)" value={d.data.minScoreToFullStar} min={0} max={100} onChange={(v) => d.set({ minScoreToFullStar: v })} />
        <Select label="Stav" value={d.data.state} onChange={(v) => d.set({ state: v })} options={STATES} />
      </div>
      {confirm && <Confirm danger title="Smazat lekci?" detail="Kartičky a otázky, které nepoužívá jiná lekce, se smažou také. Změnu jde vrátit z verze." okText="Smazat" onCancel={() => setConfirm(false)} onOk={async () => { setConfirm(false); await mutate("removeStructure", "lesson", oid); onSelect(null); }} />}
    </Frame>
  );
}

// ---- knowledge card ---------------------------------------------------------------------------------------
/**
 * Moving between the cards and questions of the lesson while editing one: back to the lesson, previous / next (also ⌥↑ / ⌥↓), and a
 * list of all items. Unsaved changes are saved before moving on.
 * `nav` = { lessonName, items: [{ oid, type, name, qtype }], current: key, go(key), back() }.
 */
function ItemNav({ nav, draft, lang }) {
  const toast = useToast();
  const keys = nav.items.map((it) => `${it.type}/${it.oid}`);
  const i = keys.indexOf(nav.current);
  async function go(key) {
    if (!key || key === nav.current) return;
    if (draft.dirty && !(await draft.save())) { toast("Změny se nepodařilo uložit, zůstávám u položky.", { err: true }); return; }
    nav.go(key);
  }
  async function back() { if (draft.dirty && !(await draft.save())) return; nav.back(); }
  useEffect(() => {
    const k = (e) => {
      if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      e.preventDefault();
      go(keys[i + (e.key === "ArrowUp" ? -1 : 1)]);
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  });
  const label = (it, n) => `${n + 1}. ${it.type === "knowledgeCard" ? "Kartička" : it.qtype ?? "Otázka"} · ${lsiText(it.name, lang) || "(bez názvu)"}`;
  return (
    <div className="inav">
      <button type="button" className="inav-back" onClick={back} title="Zpět na obsah lekce"><Ico name="back" /><span className="inav-lesson">{nav.lessonName || "Lekce"}</span></button>
      <span className="grow" />
      <button type="button" className="icon" disabled={i <= 0} onClick={() => go(keys[i - 1])} title="Předchozí položka (⌥↑)" aria-label="Předchozí položka"><Ico name="back" /></button>
      <select className="field inav-sel" value={nav.current} onChange={(e) => go(e.target.value)} aria-label="Položka lekce">
        {nav.items.map((it, n) => <option key={it.oid} value={`${it.type}/${it.oid}`}>{label(it, n)}</option>)}
      </select>
      <span className="mute inav-pos">{i + 1} / {nav.items.length}</span>
      <button type="button" className="icon" disabled={i < 0 || i >= keys.length - 1} onClick={() => go(keys[i + 1])} title="Další položka (⌥↓)" aria-label="Další položka"><Ico name="chevR" /></button>
    </div>
  );
}

const PreviewButton = ({ onClick }) => <button type="button" onClick={onClick} title="Jak položku uvidí student"><Ico name="eye" />Náhled</button>;

export function CardEditor({ dir, oid, lang, onChanged, onBack, nav }) {
  const d = useEditor(dir, `knowledgeCard/${oid}`, onChanged);
  const [preview, setPreview] = useState(false);
  if (!d.data) return loading(d);
  return (
    <Frame title={`Kartička: ${lsiText(d.data.name, lang)}`} draft={d} top={nav && <ItemNav nav={nav} draft={d} lang={lang} />} actions={<>{!nav && onBack && <button type="button" onClick={onBack}><Ico name="back" />Lekce</button>}<PreviewButton onClick={() => setPreview(true)} /></>}>
      {preview && <ItemPreview kind="knowledgeCard" data={d.data} dir={dir} lang={lang} onClose={() => setPreview(false)} />}
      <div className="cv-card ed-form">
        <LsiText label="Název" value={d.data.name} lang={lang} onChange={(v) => d.set({ name: v })} wide />
        <Uu5Field label="Zadání (líc)" value={d.data.task} lang={lang} onChange={(v) => d.set({ task: v })} rows={6} />
        <Uu5Field label="Řešení (rub)" value={d.data.solution} lang={lang} onChange={(v) => d.set({ solution: v })} rows={8} />
        <LsiText label="Studijní materiál (odkaz)" value={d.data.studyMaterial} lang={lang} onChange={(v) => d.set({ studyMaterial: v })} wide />
        <Select label="Stav" value={d.data.state} onChange={(v) => d.set({ state: v })} options={STATES} />
      </div>
    </Frame>
  );
}

// ---- question ----------------------------------------------------------------------------------------------
const lsiInput = (v, set, lang, placeholder) => <input className="field" value={getLsi(v, lang)} placeholder={placeholder} onChange={(e) => set(setLsi(v, lang, e.target.value))} />;
const uu5Input = (v, set, lang, placeholder) => <Uu5Inline value={v} lang={lang} onChange={set} placeholder={placeholder} />;

/** The picture of an answer of T04 / T05 in one language: a new one (assets/…, uploaded on publish) or the one already in uuCourseKit. */
function AnswerImage({ dir, qOid, answer, lang, onChange }) {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(null);
  const toast = useToast();
  const local = answer?.imageFile?.[lang], remote = answer?.imageOid?.[lang];
  const [gen, setGen] = useState(null); // the description of a picture to generate (null = closed)
  const [generating, setGenerating] = useState(false);
  async function generate() {
    setGenerating(true);
    try { const r = await call("assets:generate", dir, gen); onChange({ ...answer, imageFile: { ...(answer?.imageFile ?? {}), [lang]: r.path } }); setGen(null); toast("Obrázek je vygenerovaný; nahraje se při publikaci."); }
    catch (e) { toast(e.message, { err: true, ms: 9000 }); } finally { setGenerating(false); }
  }
  useEffect(() => {
    let live = true;
    setUrl(null); setError(null);
    const p = local ? call("assets:read", dir, local) : remote ? call("assets:remote", dir, "question", qOid, remote) : null;
    p?.then((u) => live && setUrl(u), (e) => live && setError(e.message));
    return () => { live = false; };
  }, [dir, qOid, local, remote]);
  async function pick() {
    try { const r = await call("assets:pickImage", dir); if (r) onChange({ ...answer, imageFile: { ...(answer?.imageFile ?? {}), [lang]: r.path } }); }
    catch (e) { toast(e.message, { err: true }); }
  }
  return (
    <div className="ans-img">
      <button type="button" className="ans-thumb" onClick={pick} title={local ? "Nový obrázek – nahraje se při publikaci" : remote ? "Obrázek v uuCourseKit" : "Vybrat obrázek"}>
        {url ? <img src={url} alt="" /> : <span className="mute">{error ? "Obrázek se nenačetl" : local || remote ? "Načítám…" : "Bez obrázku"}</span>}
        {local && <span className="ans-badge">nový</span>}
      </button>
      <div className="ans-tools">
        <button type="button" onClick={pick}>{local || remote ? "Změnit" : "Vybrat obrázek"}</button>
        <button type="button" onClick={() => setGen(gen == null ? String(getLsi(answer?.desc, lang)).replace(/<[^>]+>/g, "").trim() : null)} title="Vygenerovat obrázek z popisu (OpenAI, zapíná se v Nastavení)">Vygenerovat…</button>
        {local && <button type="button" onClick={() => { const f = { ...(answer.imageFile ?? {}) }; delete f[lang]; onChange({ ...answer, imageFile: Object.keys(f).length ? f : undefined }); }}>Zrušit změnu</button>}
      </div>
      {gen != null && (
        <div className="ans-gen">
          <input className="field" autoFocus value={gen} placeholder="Popis obrázku, nejlépe anglicky: co je na něm, styl, pozadí" onChange={(e) => setGen(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && gen.trim()) generate(); if (e.key === "Escape") setGen(null); }} />
          <button type="button" className="primary" disabled={generating || !gen.trim()} onClick={generate}>{generating ? "Generuji…" : "Vytvořit"}</button>
        </div>
      )}
    </div>
  );
}

function Answers({ q, set, lang, dir }) {
  const al = q.answerList ?? [];
  const setList = (answerList) => set({ answerList });
  const firstCorrect = (i) => (i === 0 ? <span className="ok" title="Správná odpověď">✓</span> : <span className="mute">{i + 1}.</span>);
  switch (q.type) {
    case "T01": case "T02":
      return <ListEditor items={al} onChange={setList} min={2} max={5} make={() => ({ [lang]: q.type === "T02" ? UU5 : "" })} marker={firstCorrect} addLabel="Přidat odpověď" render={(a, s) => (q.type === "T02" ? uu5Input : lsiInput)(a, s, lang)} />;
    case "T03": {
      const correct = new Set(q.correctAnswerIndexList ?? []);
      const change = (answerList) => set({ answerList, correctAnswerIndexList: [...correct].filter((i) => i < answerList.length) });
      return <ListEditor items={al} onChange={change} min={2} max={5} make={() => ({ [lang]: UU5 })} addLabel="Přidat odpověď" marker={(i) => <input type="checkbox" title="Správná" checked={correct.has(i)} onChange={(e) => { const c = new Set(correct); e.target.checked ? c.add(i) : c.delete(i); set({ correctAnswerIndexList: [...c].sort() }); }} />} render={(a, s) => uu5Input(a, s, lang)} />;
    }
    case "T04": case "T05": {
      const correct = new Set(q.correctAnswerIndexList ?? []);
      return <ListEditor items={al} onChange={setList} min={2} max={5} make={() => ({ imageOid: null, desc: { [lang]: UU5 } })} addLabel="Přidat obrázek"
        marker={q.type === "T05" ? (i) => <input type="checkbox" title="Správný" checked={correct.has(i)} onChange={(e) => { const c = new Set(correct); e.target.checked ? c.add(i) : c.delete(i); set({ correctAnswerIndexList: [...c].sort() }); }} /> : firstCorrect}
        render={(a, s) => <div className="ans-row"><AnswerImage dir={dir} qOid={q.oid} answer={a} lang={lang} onChange={s} />{uu5Input(a.desc, (v) => s({ ...a, desc: v }), lang, "Popis obrázku")}</div>} />;
    }
    case "T06": {
      const cols = al[0]?.length === 3 ? 3 : 2;
      return (
        <>
          <span className="ef-seg" role="radiogroup" aria-label="Skupiny">{[[2, "Páry"], [3, "Trojice"]].map(([n, l]) => <button key={n} type="button" role="radio" aria-checked={cols === n} onClick={() => setList(al.map((row) => Array.from({ length: n }, (_, i) => row[i] ?? { [lang]: UU5 })))}>{l}</button>)}</span>
          <ListEditor items={al} onChange={setList} min={2} max={5} make={() => Array.from({ length: cols }, () => ({ [lang]: UU5 }))} addLabel={cols === 3 ? "Přidat trojici" : "Přidat pár"} render={(row, s) => <div className={cols === 3 ? "ef-grid3" : "ef-grid2"}>{row.map((a, i) => <React.Fragment key={i}>{uu5Input(a, (v) => s(row.map((x, n) => (n === i ? v : x))), lang)}</React.Fragment>)}</div>} />
          <Toggle label="Odpovědi ve skupinách" help="Míchají se jen v rámci sloupců." value={q.groupAnswers} onChange={(v) => set({ groupAnswers: v })} />
        </>
      );
    }
    case "T07":
      return (
        <>
          <ListEditor items={al} onChange={setList} min={2} max={10} make={() => ({ [lang]: UU5 })} addLabel="Přidat položku" render={(a, s) => uu5Input(a, s, lang)} />
          <span className="ef-help">Pořadí v seznamu je správné pořadí.</span>
          <Toggle label="Vodorovně" help="Např. skládání věty." value={q.horizontal} onChange={(v) => set({ horizontal: v })} />
          <Select label="Označení položek" value={q.labelAnswers ?? "noLabels"} onChange={(v) => set({ labelAnswers: v })} options={[["noLabels", "Bez označení"], ["numbers", "Čísla"], ["letters", "Písmena"]]} />
        </>
      );
    case "T08":
      return (
        <>
          <span className="ef-seg" role="radiogroup" aria-label="Správná odpověď">{[[true, "Pravda"], [false, "Nepravda"]].map(([v, l]) => <button key={l} type="button" role="radio" aria-checked={q.correctAnswer === v} onClick={() => set({ correctAnswer: v })}>{l}</button>)}</span>
          <Select label="Vzhled odpovědí" value={q.answerType ?? "text"} onChange={(v) => set({ answerType: v })} options={[["text", "Text"], ["icon", "Ikony"], ["emoticon", "Emotikony"]]} />
        </>
      );
    case "T09":
      return <ListEditor items={al} onChange={setList} min={2} max={5} make={() => [{ [lang]: "" }, { [lang]: "" }]} addLabel="Přidat mezeru" marker={(i) => <span className="mute">${i + 1}</span>}
        render={(opts, s) => <ListEditor items={opts} onChange={s} min={2} max={5} make={() => ({ [lang]: "" })} marker={firstCorrect} addLabel="Přidat možnost" render={(a, s2) => lsiInput(a, s2, lang)} />} />;
    default: return null;
  }
}

export function QuestionEditor({ dir, oid, lang, onChanged, onBack, nav }) {
  const d = useEditor(dir, `question/${oid}`, onChanged);
  const [preview, setPreview] = useState(false);
  if (!d.data) return loading(d);
  const q = d.data;
  const gaps = q.type === "T01" || q.type === "T09";
  return (
    <Frame title={`Otázka ${q.type}: ${lsiText(q.name, lang)}`} draft={d} top={nav && <ItemNav nav={nav} draft={d} lang={lang} />} actions={<>{!nav && onBack && <button type="button" onClick={onBack}><Ico name="back" />Lekce</button>}<PreviewButton onClick={() => setPreview(true)} /></>}>
      {preview && <ItemPreview kind="question" data={q} dir={dir} lang={lang} onClose={() => setPreview(false)} />}
      <div className="cv-card ed-form">
        <LsiText label="Název" value={q.name} lang={lang} onChange={(v) => d.set({ name: v })} wide help={QUESTION_LABEL[q.type]} />
        <Uu5Field label="Instrukce" value={q.instruction} lang={lang} onChange={(v) => d.set({ instruction: v })} rows={2} />
        <Uu5Field label="Zadání" value={q.task} lang={lang} onChange={(v) => d.set({ task: v })} rows={gaps ? 2 : 5} plain={gaps}
          help={gaps ? (q.type === "T01" ? "Místo mezery napište $1. První možnost v odpovědích je správná." : "Mezery označte $1, $2 … (tolik, kolik je mezer v odpovědích). První možnost každé mezery je správná.") : "Do zadání můžete vložit i uuBml diagram."} />
      </div>
      <div className="cv-card ed-form">
        <div className="ef wide"><span className="ef-label">Odpovědi</span><Answers q={q} set={d.set} lang={lang} dir={dir} />{(q.type === "T04" || q.type === "T05") && <span className="ef-help">Obrázky se nahrají do uuCourseKit při publikaci, pro každý jazyk zvlášť (jazyk úprav: {lang}).</span>}</div>
        {["T01", "T02", "T03", "T09"].includes(q.type) && <Toggle label="Odpovědi v jednom sloupci" value={q.answersInOneColumn} onChange={(v) => d.set({ answersInOneColumn: v })} />}
        {q.type === "T03" && <Toggle label="Odpověď je povinná" help="Musí být vybrána alespoň jedna odpověď." value={q.answerIsMandatory} onChange={(v) => d.set({ answerIsMandatory: v })} />}
      </div>
      <div className="cv-card ed-form">
        <LsiText label="Zpětná vazba – správně" value={q.successFeedback} lang={lang} onChange={(v) => d.set({ successFeedback: v })} wide />
        <LsiText label="Zpětná vazba – špatně" value={q.errorFeedback} lang={lang} onChange={(v) => d.set({ errorFeedback: v })} wide />
        <LsiText label="Zpětná vazba ve výsledku" value={q.resultFeedback} lang={lang} onChange={(v) => d.set({ resultFeedback: v })} wide />
        <LsiText label="Studijní materiál (odkaz)" value={q.studyMaterial} lang={lang} onChange={(v) => d.set({ studyMaterial: v })} wide />
        <NumberField label="Časový limit (s)" value={q.timeLimit} min={1} max={2000} onChange={(v) => d.set({ timeLimit: v })} />
        <Select label="Stav" value={q.state} onChange={(v) => d.set({ state: v })} options={STATES} />
        <Toggle label="Skrytá při studiu lekce" value={q.hiddenQuestion} onChange={(v) => d.set({ hiddenQuestion: v })} />
        <Toggle label="Soutěžní otázka" value={q.isForCompetition} onChange={(v) => d.set({ isForCompetition: v })} />
      </div>
    </Frame>
  );
}

// ---- test --------------------------------------------------------------------------------------------------
export function TestEditor({ dir, oid, lang, lessons, onChanged }) {
  const d = useEditor(dir, `test/${oid}`, onChanged);
  if (!d.data) return loading(d);
  const t = d.data;
  const lessonOpts = [[null, "—"], ...lessons.map((l) => [l.oid, lsiText(l.name, lang)])];
  return (
    <Frame title={`Test: ${lsiText(t.name, lang)}`} draft={d}>
      <div className="cv-card ed-form">
        <LsiText label="Název" value={t.name} lang={lang} onChange={(v) => d.set({ name: v })} wide />
        <Uu5Field label="Popis" value={t.desc} lang={lang} onChange={(v) => d.set({ desc: v })} rows={2} />
        <Select label="Kategorie" value={t.category} onChange={(v) => d.set({ category: v })} options={[[null, "—"], ["checkpoint", "Kontrolní bod"], ["finalTest", "Závěrečný test"], ["finalExam", "Závěrečná zkouška"], ["prerequisiteTest", "Vstupní test"], ["scanTest", "Rozřazovací test"]]} />
        <Select label="Typ limitu" value={t.limitType} onChange={(v) => d.set({ limitType: v })} options={[[null, "—"], ["testLimit", "Na celý test"], ["questionLimit", "Na otázku"]]} />
        <NumberField label="Délka (s)" value={t.maxDuration} min={60} max={18000} onChange={(v) => d.set({ maxDuration: v })} />
        <NumberField label="Počet otázek" value={t.maxQuestionNumber} min={1} max={100} onChange={(v) => d.set({ maxQuestionNumber: v })} />
        <NumberField label="Minimum ke splnění (%)" value={t.minScoreToPass} min={1} max={100} onChange={(v) => d.set({ minScoreToPass: v })} />
        <NumberField label="Minimum na plný počet hvězd (%)" value={t.minScoreToFullStar} min={1} max={100} onChange={(v) => d.set({ minScoreToFullStar: v })} />
        <NumberField label="Podíl dříve chybných otázek (%)" value={t.wrongAnswersShare} min={0} max={100} onChange={(v) => d.set({ wrongAnswersShare: v })} />
        <Toggle label="Míchat rozsahy" value={t.shuffleRanges} onChange={(v) => d.set({ shuffleRanges: v })} />
        <Toggle label="Hodnotit rozsahy zvlášť" value={t.evaluateRanges} onChange={(v) => d.set({ evaluateRanges: v })} />
        <Toggle label="Skrýt test v menu" value={t.hideTest} onChange={(v) => d.set({ hideTest: v })} />
        <Toggle label="Zobrazit záznam aktivity" value={t.displayActivityLog} onChange={(v) => d.set({ displayActivityLog: v })} />
      </div>
      <div className="cv-card ed-form">
        <div className="ef wide"><span className="ef-label">Rozsahy otázek (1–10)</span>
          <ListEditor items={t.priorityRanges ?? []} onChange={(v) => d.set({ priorityRanges: v })} min={1} max={10} addLabel="Přidat rozsah"
            make={() => ({ startPoint: null, endPoint: null, priority: 100, shuffleQuestions: true, mandatoryQuestionList: [], questionList: [] })}
            render={(r, s) => (
              <div className="ef-grid3">
                <Select label="Od lekce" value={r.startPoint} onChange={(v) => s({ ...r, startPoint: v })} options={lessonOpts} />
                <Select label="Do lekce" value={r.endPoint} onChange={(v) => s({ ...r, endPoint: v })} options={lessonOpts} />
                <NumberField label="Priorita" value={r.priority} min={0} max={100} onChange={(v) => s({ ...r, priority: v })} />
              </div>
            )} />
        </div>
      </div>
    </Frame>
  );
}
