// Editors of the course entities. Each edits a draft and saves it as a whole (⌘S); the shape follows docs/coursekit-model.md.
import React from "react";
import TopicImageField from "./TopicImage.jsx";
import PersonPicker from "./PersonPicker.jsx";
import { useState, useEffect, useCallback, useContext } from "uu5g05";
import { call, lsiText, KIND_LABEL } from "./api.js";
import { Ico, Confirm, useToast } from "@uun/uustudio-ui/ui.jsx";
import { useDraft } from "@uun/uustudio-ui/useDraft.js";
import { Text, NumberField, Select, Toggle, LsiText, Uu5Field, Uu5Inline, ListEditor, Issues, getLsi, setLsi, UU5 } from "./fields.jsx";
import ItemPreview from "./ItemPreview.jsx";
import TestRangesEditor from "./TestRangesEditor.jsx";
import { TestSlot, TestMap } from "./TestSlots.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import { layoutOf, plainText } from "../../main/courseModel/layout.mjs";
import { useItemComment } from "./ItemComment.jsx";
import { useItemHistory } from "./HistoryView.jsx";

const STATES = [["underConstruction", t("V přípravě", "In preparation")], ["onReview", t("Prochází revizí", "In review")], ["published", t("Publikováno", "Published")], ["passive", t("Pasivní", "Passive")]];
export const QUESTION_LABEL = {
  T01: t("Výběr do mezery", "Fill in the gap"), T02: t("Jedna správná odpověď", "One correct answer"), T03: t("Více správných odpovědí", "Multiple correct answers"),
  T04: t("Jeden správný obrázek", "One correct picture"), T05: t("Více správných obrázků", "Multiple correct pictures"), T06: t("Páry / trojice", "Pairs / triples"),
  T07: t("Seřazení", "Ordering"), T08: t("Pravda / nepravda", "True / false"), T09: t("Více mezer", "Multiple gaps"),
};

/** The way to the item being edited (the breadcrumb of CourseScreen.jsx): the head of the editor shows it in its first row. */
export const EditorCrumbs = React.createContext(null);

/**
 * The head of every editor, one card the same for every item: the way to it (breadcrumb) with the arrows through the items on the
 * right (`top`, ItemNav), then what it is (a small kicker: Lesson, Card…) and its name with the state of the changes on the right
 * ("Saved ✓" as plain text, or Discard + Save while there is something to save), then the tools of the item (add, move, comment,
 * history, preview, delete). Below it the issues and the form.
 */
function Frame({ title, kicker, draft, children, actions, top }) {
  const crumbs = useContext(EditorCrumbs);
  return (
    <>
      <div className="ed-hcard">
        {(crumbs || top) && <div className="ed-hrow">{crumbs ?? <span />}<span className="grow" />{top}</div>}
        <div className="ed-head">
        <div className="ed-title">{kicker && <span className="ed-kicker">{kicker}</span>}<h2 className="cv-h2" title={typeof title === "string" ? title : undefined}>{title}</h2></div>
        <span className="grow" />
        <div className="ed-save" aria-live="polite">
          {draft.saving ? <span className="ed-state mute">{t("Ukládám…", "Saving…")}</span>
            : draft.dirty ? <>
              <button type="button" className="quiet" onClick={draft.revert}>{t("Zahodit", "Discard")}</button>
              <button type="button" className="primary" onClick={draft.save} title={t("Uložit (⌘S)", "Save (⌘S)")}>{t("Uložit", "Save")}</button>
            </>
            : <span className="ed-state saved" title={t("Všechny změny jsou uložené", "All changes are saved")}><Ico name="check" />{t("Uloženo", "Saved")}</span>}
        </div>
        </div>
        {actions && <div className="ed-tools">{actions}</div>}
      </div>
      <Issues validation={draft.validation} />
      {children}
    </>
  );
}

/** Move an item up / down in its parent: one pair of buttons. */
function MoveButtons({ onMove }) {
  return (
    <span className="ed-seg" role="group" aria-label={t("Pořadí", "Order")}>
      <button type="button" className="icon" title={t("Posunout nahoru", "Move up")} aria-label={t("Posunout nahoru", "Move up")} onClick={() => onMove(-1)}><Ico name="chevU" /></button>
      <button type="button" className="icon" title={t("Posunout dolů", "Move down")} aria-label={t("Posunout dolů", "Move down")} onClick={() => onMove(1)}><Ico name="chevD" /></button>
    </span>
  );
}
/** Delete: a quiet icon that turns red on hover (it always asks first, and ⌘Z undoes it). */
const DeleteButton = ({ label, onClick }) => <button type="button" className="icon ed-del" title={label} aria-label={label} onClick={onClick}><Ico name="trash" /></button>;

function useEditor(dir, key, onChanged) {
  const toast = useToast();
  return useDraft(dir, key, { toast, onSaved: onChanged });
}

/** While the item loads: the way to it stays where it will be, so the page does not jump. */
function Loading({ d }) {
  const crumbs = useContext(EditorCrumbs);
  return <>{crumbs && <div className="ed-hcard"><div className="ed-hrow">{crumbs}</div></div>}{d.error ? <div className="cv-card cv-warn">{d.error}</div> : <p className="mute">{t("Načítám…", "Loading…")}</p>}</>;
}
const loading = (d) => <Loading d={d} />;

// ---- course settings ---------------------------------------------------------------------------------
const KNOWN_LANGS = ["cs", "en", "sk", "uk", "de", "pl", "es", "fr", "it", "hu", "ru"];

export function CourseEditor({ dir, lang, onChanged, course, onAddTest, onOpenTest }) {
  const d = useEditor(dir, "course", onChanged);
  if (!d.data) return loading(d);
  const c = d.data;
  const langs = c.languages ?? [];
  const toggleIn = (field, l) => {
    const on = (c[field] ?? []).includes(l), next = on ? (c[field] ?? []).filter((x) => x !== l) : [...(c[field] ?? []), l];
    // a language taken out of the course is no longer published nor primary
    if (field === "languages" && on) return d.set({ languages: next, publishedLanguages: (c.publishedLanguages ?? []).filter((x) => x !== l), ...(c.primaryLanguage === l ? { primaryLanguage: next[0] ?? null } : {}) });
    d.set({ [field]: next });
  };
  const stalePublished = (c.publishedLanguages ?? []).filter((l) => !langs.includes(l));
  const authors = (field, title) => (
    <div className="ef wide">
      <span className="ef-label">{title}</span>
      <ListEditor items={c[field] ?? []} onChange={(v) => d.set({ [field]: v })} make={() => ({ name: "", uuIdentity: "", role: { [lang]: "" } })} addLabel={t("Přidat autora", "Add author")}
        render={(a, set) => <div className="ef-author"><PersonPicker value={a} placeholder={a.name && !a.uuIdentity ? t(`${a.name} — vyhledat v Plus4U People…`, `${a.name} — search Plus4U People…`) : undefined} onPick={(p) => set({ ...a, ...p })} /><input className="field" placeholder={`Role (${lang})`} value={getLsi(a.role, lang)} onChange={(e) => set({ ...a, role: setLsi(a.role, lang, e.target.value) })} aria-label={t("Role", "Role")} /></div>} />
    </div>
  );
  return (
    <Frame title={t("Nastavení kurzu", "Course settings")} draft={d}>
      <div className="cv-card ed-form">
        <h3 className="od-h wide">{t("Základní údaje", "Basics")}</h3>
        <LsiText label={t("Název kurzu", "Course name")} value={c.name} lang={lang} onChange={(v) => d.set({ name: v })} wide />
        <LsiText label={t("Titulek", "Title")} value={c.title} lang={lang} onChange={(v) => d.set({ title: v })} wide />
        <Uu5Field label={t("Popis", "Description")} value={c.desc} lang={lang} onChange={(v) => d.set({ desc: v })} rows={3} />
        <Uu5Field label={t("Úvod", "Introduction")} value={c.intro} lang={lang} onChange={(v) => d.set({ intro: v })} rows={3} />
      </div>
      <div className="cv-card ed-form">
        <h3 className="od-h wide">{t("Zdroje", "Sources")}</h3>
        <Uu5Field label={t("Zdroje kurzu", "Sources of the course")} value={c.sources ?? ""} lang={lang} single onChange={(v) => d.set({ sources: v })} rows={6}
          help={t("Literatura a odkazy, ze kterých kurz vychází (v uuCourseKit Nastavení obsahu → Zdroje). Jeden text pro všechny jazyky. Agent je umí sestavit ze studijních materiálů.", "The literature and links the course draws on (in uuCourseKit Content settings → Sources). One text for all languages. The agent can compile them from the study materials.")} />
      </div>
      <div className="cv-card ed-form">
        <h3 className="od-h wide">{t("Jazyky a struktura", "Languages and structure")}</h3>
        <div className="ef wide"><span className="ef-label">{t("Jazyky kurzu", "Course languages")}</span><div className="ef-chips">{KNOWN_LANGS.map((l) => <button key={l} type="button" className={langs.includes(l) ? "on" : ""} onClick={() => toggleIn("languages", l)}>{l}</button>)}</div><span className="ef-help">{t("Do kterých jazyků lze obsah překládat (1–10).", "Languages the content can be translated into (1–10).")}</span></div>
        <div className="ef wide"><span className="ef-label">{t("Publikované jazyky", "Published languages")}</span><div className="ef-chips">{langs.map((l) => <button key={l} type="button" className={(c.publishedLanguages ?? []).includes(l) ? "on" : ""} onClick={() => toggleIn("publishedLanguages", l)}>{l}</button>)}{stalePublished.map((l) => <button key={l} type="button" className="bad" title={t(`${l} není mezi jazyky kurzu: kliknutím odeberete`, `${l} is not a course language: click to remove`)} onClick={() => toggleIn("publishedLanguages", l)}>{l} ✕</button>)}</div><span className="ef-help">{t("Ve kterých jazycích kurz uvidí studenti.", "Languages students will see the course in.")}</span></div>
        <Select label={t("Primární jazyk", "Primary language")} value={c.primaryLanguage} onChange={(v) => d.set({ primaryLanguage: v })} options={[[null, "—"], ...langs.map((l) => [l, l])]} />
        <Select label={t("Typ struktury", "Structure type")} value={c.structureType} onChange={(v) => d.set({ structureType: v })} options={[[null, "—"], ["closed", t("Uzavřená (closed)", "Closed")], ["open", t("Otevřená (open)", "Open")], ["shortcut", t("Se zkratkami (shortcut)", "With shortcuts")]]} />
      </div>
      <div className="cv-card ed-form">
        <h3 className="od-h wide">{t("Procvičování v lekcích", "Practice in lessons")}</h3>
        <NumberField label={t("Otázek v procvičování", "Questions in practice")} value={c.activityQuestionNumber} min={0} max={100} onChange={(v) => d.set({ activityQuestionNumber: v })} />
        <NumberField label={t("Délka procvičování (s)", "Practice duration (s)")} value={c.activityMaxDuration} min={10} max={3600} onChange={(v) => d.set({ activityMaxDuration: v })} />
        <NumberField label={t("Minimum ke splnění (%)", "Minimum to pass (%)")} value={c.activityMinScoreToPass} min={0} max={100} onChange={(v) => d.set({ activityMinScoreToPass: v })} />
        <NumberField label={t("Minimum na plný počet hvězd (%)", "Minimum for full stars (%)")} value={c.activityMinScoreToFullStar} min={0} max={100} onChange={(v) => d.set({ activityMinScoreToFullStar: v })} />
        <NumberField label={t("Počet hvězd", "Number of stars")} value={c.activityMaxStars} min={3} max={5} onChange={(v) => d.set({ activityMaxStars: v })} />
      </div>
      <div className="cv-card ed-form">
        <h3 className="od-h wide">{t("Texty před lekcí a testem", "Texts before a lesson and a test")}</h3>
        <Uu5Field label={t("Text před začátkem lekce", "Text before a lesson starts")} value={c.lessonStartDescription} lang={lang} onChange={(v) => d.set({ lessonStartDescription: v })} rows={2} />
        <Uu5Field label={t("Text před testem s limitem na celý test", "Text before a test with a limit for the whole test")} value={c.testLimitStartDescription} lang={lang} onChange={(v) => d.set({ testLimitStartDescription: v })} rows={2} />
        <Uu5Field label={t("Text před testem s limitem na otázku", "Text before a test with a limit per question")} value={c.testQuestionLimitStartDescription} lang={lang} onChange={(v) => d.set({ testQuestionLimitStartDescription: v })} rows={2} />
      </div>
      <div className="cv-card ed-form">
        {authors("leadingAuthorList", t("Hlavní autoři", "Lead authors"))}
        {authors("otherAuthorList", t("Další autoři", "Other authors"))}
        {authors("technologyAuthorList", t("Technologičtí autoři", "Technology authors"))}
      </div>
      <div className="cv-card ed-form">
        <Text label="uuFls base URI" value={c.uuFlsBaseUri} onChange={(v) => d.set({ uuFlsBaseUri: v || null })} placeholder="https://uuapp.plus4u.net/uu-fls-maing01/…" wide />
        <Text label="uuFls product key" value={c.uuFlsProductKey} onChange={(v) => d.set({ uuFlsProductKey: v || null })} />
      </div>
      {course && <div className="cv-card"><h3 className="od-h">{t("Testy kurzu", "Tests of the course")}</h3><p className="mute ts-hint">{t("Checkpointy bloků najdete u bloků, všechny testy na kartě Testy.", "Block checkpoints are with their blocks, all tests on the Tests tab.")}</p><TestMap course={course} lang={lang} onOpen={onOpenTest} onAddTest={onAddTest} only="course" /></div>}
    </Frame>
  );
}

// ---- rules (rules.md) -----------------------------------------------------------------------------------
export function RulesEditor({ dir }) {
  const [text, setText] = useState(null);
  const [orig, setOrig] = useState(null);
  const toast = useToast();
  useEffect(() => { call("course:rules", dir).then((s) => { setText(s); setOrig(s); }); }, [dir]);
  const save = useCallback(async () => { try { await call("course:setRules", dir, text); setOrig(text); toast(t("Pravidla uložena.", "Rules saved.")); } catch (e) { toast(e.message, { err: true }); } }, [dir, text, toast]);
  useEffect(() => { const k = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); } }; document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [save]);
  if (text == null) return <p className="mute">{t("Načítám…", "Loading…")}</p>;
  return (
    <>
      <div className="ed-head"><h2 className="cv-h2">{t("Pravidla kurzu", "Course rules")}</h2><span className="grow" /><button type="button" className="primary" disabled={text === orig} onClick={save}>{text === orig ? t("Uloženo", "Saved") : t("Uložit", "Save")}</button></div>
      <p className="mute" style={{ margin: 0 }}>{t("Pravidla, která agent dodržuje při návrhu struktury a obsahu (cílová skupina, jazyk, tón, typy otázek…). Soubor rules.md v projektu.", "Rules the agent follows when designing the structure and content (audience, language, tone, question types…). The rules.md file in the project.")}</p>
      <textarea className="field mono ed-rules" spellCheck value={text} onChange={(e) => setText(e.target.value)} />
    </>
  );
}

// ---- block / topic ---------------------------------------------------------------------------------------
export function StructureEditor({ dir, entityKey, lang, onChanged, onSelect, course, onAddTest, onOpenTest }) {
  const d = useEditor(dir, entityKey, onChanged);
  const [kind, oid] = entityKey.split("/");
  const [confirm, setConfirm] = useState(false);
  const toast = useToast();
  const hist = useItemHistory(dir, entityKey, { label: lsiText(d.data?.name, lang), lang });
  const comment = useItemComment(dir, entityKey, { label: lsiText(d.data?.name, lang) }, { withTags: false, placeholder: kind === "block" ? t("Komentář k bloku: témata, pořadí, rozsah…", "Comment on the block: topics, order, scope…") : t("Komentář k tématu: název, pořadí lekcí, obrázek…", "Comment on the topic: name, lesson order, image…") });
  if (!d.data) return loading(d);
  const mutate = async (op, ...args) => { try { const r = await call("course:mutate", dir, op, ...args); onChanged?.(r); return r; } catch (e) { toast(e.message, { err: true }); } };
  const child = kind === "block" ? ["addTopic", t("Přidat téma", "Add topic"), "topic"] : kind === "topic" ? ["addLesson", t("Přidat lekci", "Add lesson"), "lesson"] : null;
  return (
    <Frame kicker={KIND_LABEL[kind]} title={lsiText(d.data.name, lang) || t("(bez názvu)", "(untitled)")} draft={d} actions={<>
      {child && <button type="button" onClick={async () => { const r = await mutate(child[0], oid, { lang }); if (r) onSelect(`${child[2]}/${r.result}`); }}><Ico name="plus" />{child[1]}</button>}
      <MoveButtons onMove={(dir1) => mutate("move", kind, oid, dir1)} />
      {comment.button}
      {hist.button}
      <DeleteButton label={kind === "block" ? t("Smazat blok", "Delete block") : t("Smazat téma", "Delete topic")} onClick={() => setConfirm(true)} />
    </>}>
      {comment.box}
      {hist.dialog}
      <div className="cv-card ed-form">
        <LsiText label={t("Název", "Name")} value={d.data.name} lang={lang} onChange={(v) => d.set({ name: v })} wide />
        <Uu5Field label={t("Popis", "Description")} value={d.data.desc} lang={lang} onChange={(v) => d.set({ desc: v })} rows={3} />
        {kind === "topic" && <TopicImageField dir={dir} topic={{ ...d.data, oid }} lang={lang} onChange={(image) => d.set({ image: image ?? undefined })} />}
        <Select label={t("Stav", "State")} value={d.data.state} onChange={(v) => d.set({ state: v })} options={STATES} />
      </div>
      {kind === "block" && course && (() => {
        const cp = (course.tests ?? []).find((x) => x.kind === "checkpoint" && x.blockOid === oid);
        return <div className="cv-card"><h3 className="od-h">{t("Checkpoint bloku", "Checkpoint of the block")}</h3><TestSlot label={t("Test na konci bloku", "The test at the end of the block")} test={cp} issues={course.testIssues?.[cp?.oid]} lang={lang} onOpen={onOpenTest} missing={t("blok nemá checkpoint", "the block has no checkpoint")} createLabel={t("Vytvořit checkpoint", "Create checkpoint")} onCreate={() => onAddTest("checkpoint", oid)} /></div>;
      })()}
      {confirm && <Confirm danger title={t(`Smazat ${KIND_LABEL[kind].toLowerCase()}?`, `Delete ${KIND_LABEL[kind].toLowerCase()}?`)} detail={t("Smaže se i vše pod ním. Kartičky a otázky, které nepoužívá jiná lekce, se smažou také. Změnu jde vrátit z verze (Verze → Obnovit).", "Everything under it is deleted too, as are cards and questions no other lesson uses. You can undo it from a version (Versions → Restore).")} okText={t("Smazat", "Delete")} onCancel={() => setConfirm(false)} onOk={async () => { setConfirm(false); await mutate("removeStructure", kind, oid); onSelect(null); }} />}
    </Frame>
  );
}

// ---- lesson ------------------------------------------------------------------------------------------------
const QUESTION_HINT = {
  T01: t("Doplnění do mezery výběrem z možností", "Fill a gap by choosing from options"), T02: t("Výběr jedné odpovědi", "Choose one answer"), T03: t("Zaškrtnutí všech správných", "Check all correct answers"),
  T04: t("Výběr jednoho obrázku", "Choose one picture"), T05: t("Výběr více obrázků", "Choose several pictures"), T06: t("Spojování dvojic nebo trojic", "Match pairs or triples"),
  T07: t("Seřazení položek", "Put items in order"), T08: t("Tvrzení je pravda, nebo ne", "Is the statement true or not"), T09: t("Více mezer v textu", "Several gaps in the text"),
};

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
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><Ico name="plus" />{t("Přidat", "Add")}<Ico name="chevD" /></button>
      {open && (
        <div className="addmenu-list" role="menu">
          <button type="button" role="menuitem" onClick={() => pick("card")}><span className="li-kind knowledgeCard">{t("Kartička", "Card")}</span><span><b>{t("Znalostní kartička", "Knowledge card")}</b><span className="mute">{t("Zadání a řešení k zapamatování", "A task and solution to remember")}</span></span></button>
          <div className="addmenu-sep">{t("Otázka", "Question")}</div>
          {Object.entries(QUESTION_LABEL).map(([qt, l]) => (
            <button key={qt} type="button" role="menuitem" onClick={() => pick(qt)}><span className="li-kind">{qt}</span><span><b>{l}</b><span className="mute">{QUESTION_HINT[qt]}</span></span></button>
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
  const hist = useItemHistory(dir, `lesson/${oid}`, { label: lsiText(d.data?.name, lang), lang, related: (content?.items ?? []).map((it) => `${it.type}/${it.oid}`) });
  const comment = useItemComment(dir, `lesson/${oid}`, { label: lsiText(d.data?.name, lang) }, { withTags: false, placeholder: t("Komentář k celé lekci: pořadí, chybějící témata, počet otázek…", "Comment on the whole lesson: order, missing topics, number of questions…") });
  if (!d.data) return loading(d);
  const mutate = async (op, ...args) => { try { const r = await call("course:mutate", dir, op, ...args); await loadContent(); onChanged?.(r); return r; } catch (e) { toast(e.message, { err: true }); } };
  return (
    <Frame kicker={t("Lekce", "Lesson")} title={lsiText(d.data.name, lang) || t("(bez názvu)", "(untitled)")} draft={d} actions={<>
      <MoveButtons onMove={(dir1) => mutate("move", "lesson", oid, dir1)} />
      {comment.button}
      {hist.button}
      <DeleteButton label={t("Smazat lekci", "Delete lesson")} onClick={() => setConfirm(true)} />
    </>}>
      {comment.box}
      {hist.dialog}
      <div className="cv-card">
        <div className="ed-head" style={{ marginBottom: 8 }}>
          <b>{t("Obsah lekce", "Lesson content")}</b><span className="mute">{content ? plural(content.items.length, ["položka", "položky", "položek"], ["item", "items"]) : ""}</span><span className="grow" />
          <AddItemMenu onPick={async (what) => {
            const r = what === "card" ? await mutate("addCard", oid, { lang }) : await mutate("addQuestion", oid, what, { lang });
            if (r) onOpenItem(`${what === "card" ? "knowledgeCard" : "question"}/${r.result}`);
          }} />
        </div>
        {!content ? <p className="mute">{t("Načítám…", "Loading…")}</p> : content.items.length === 0 ? <p className="mute">{t("Lekce zatím nemá kartičky ani otázky.", "The lesson has no cards or questions yet.")}</p> : (
          <div className="li-list">
            {content.items.map((it, i) => (
              <div key={it.oid} className={`li-row${it.validation.ok ? "" : " bad"}`}>
                <span className="li-n">{i + 1}</span>
                <span className={`li-kind ${it.type}`}>{it.type === "knowledgeCard" ? t("Kartička", "Card") : it.data?.type ?? "?"}</span>
                <button type="button" className="li-name" onClick={() => onOpenItem(`${it.type}/${it.oid}`)} title={t("Upravit", "Edit")}>{lsiText(it.data?.name, lang) || t("(bez názvu)", "(untitled)")}</button>
                {it.type === "question" && <span className="mute li-meta">{QUESTION_LABEL[it.data?.type]}</span>}
                {it.shared && <span className="dc-tag" title={t("Položka je i v jiné lekci nebo testu", "The item is also in another lesson or test")}>{t("sdílená", "shared")}</span>}
                {!it.validation.ok && <span className="dc-tag plan" title={it.validation.issues?.map((x) => `${x.path}: ${x.message}`).join("\n")}>{t("k opravě", "needs fixing")}</span>}
                <span className="le-tools">
                  <button type="button" className="icon" aria-label={t("Nahoru", "Up")} title={t("Nahoru", "Up")} disabled={i === 0} onClick={() => mutate("move", it.type, it.oid, -1, { lessonOid: oid })}><Ico name="chevU" /></button>
                  <button type="button" className="icon" aria-label={t("Dolů", "Down")} title={t("Dolů", "Down")} disabled={i === content.items.length - 1} onClick={() => mutate("move", it.type, it.oid, 1, { lessonOid: oid })}><Ico name="chevD" /></button>
                  <button type="button" className="icon ed-del" aria-label={t("Odebrat z lekce", "Remove from lesson")} title={it.shared ? t("Odebrat z lekce (zůstane v ostatních)", "Remove from lesson (stays in the others)") : t("Odebrat z lekce a smazat", "Remove from lesson and delete")} onClick={() => mutate("unlinkItem", oid, it.oid)}><Ico name="trash" /></button>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="cv-card ed-form">
        <LsiText label={t("Název", "Name")} value={d.data.name} lang={lang} onChange={(v) => d.set({ name: v })} wide />
        <Uu5Field label={t("Popis", "Description")} value={d.data.desc} lang={lang} onChange={(v) => d.set({ desc: v })} rows={3} />
        <Uu5Field label={t("Text na začátku lekce", "Text at the start of the lesson")} value={d.data.startDesc} lang={lang} onChange={(v) => d.set({ startDesc: v })} rows={3} />
        <LsiText label={t("Studijní materiál (odkaz)", "Study material (link)")} value={typeof d.data.studyMaterial === "string" ? { [lang]: d.data.studyMaterial } : d.data.studyMaterial} lang={lang} onChange={(v) => d.set({ studyMaterial: v })} placeholder="https://uuapp.plus4u.net/uu-bookkit-maing01/…" wide />
        <NumberField label={t("Minimum ke splnění (%)", "Minimum to pass (%)")} value={d.data.minScoreToPass} min={0} max={100} onChange={(v) => d.set({ minScoreToPass: v })} />
        <NumberField label={t("Minimum na plný počet hvězd (%)", "Minimum for full stars (%)")} value={d.data.minScoreToFullStar} min={0} max={100} onChange={(v) => d.set({ minScoreToFullStar: v })} />
        <Select label={t("Stav", "State")} value={d.data.state} onChange={(v) => d.set({ state: v })} options={STATES} />
      </div>
      {confirm && <Confirm danger title={t("Smazat lekci?", "Delete lesson?")} detail={t("Kartičky a otázky, které nepoužívá jiná lekce, se smažou také. Změnu jde vrátit z verze.", "Cards and questions no other lesson uses are deleted too. You can undo it from a version.")} okText={t("Smazat", "Delete")} onCancel={() => setConfirm(false)} onOk={async () => { setConfirm(false); await mutate("removeStructure", "lesson", oid); onSelect(null); }} />}
    </Frame>
  );
}

// ---- knowledge card ---------------------------------------------------------------------------------------
/**
 * Moving between the cards and questions while editing one: previous / next (also ⌥↑ / ⌥↓) and a list. It goes through what the course
 * tree shows: the items of the lesson, or with a filter of the tree (cards, items with pictures or uuBml diagrams) those of the whole course.
 * Unsaved changes are saved before moving on.
 * `nav` = { lessonName, filter, items: [{ oid, type, name, qtype, lessonOid?, lessonName? }], courseItems (all, in the course order),
 * current: key, go(key, lessonOid), back() }.
 */
function ItemNav({ nav, draft, lang }) {
  const toast = useToast();
  const course = nav.filter && nav.filter !== "all";
  const list = nav.items;
  const all = nav.courseItems ?? [];
  const keys = list.map((it) => `${it.type}/${it.oid}`);
  const i = keys.indexOf(nav.current);
  // the current item may be outside the list (a question while the tree shows cards): previous / next are the nearest ones in the course
  const order = (key) => all.findIndex((it) => `${it.type}/${it.oid}` === key);
  const at = order(nav.current);
  const prev = i >= 0 ? keys[i - 1] : [...keys].reverse().find((k) => order(k) < at);
  const next = i >= 0 ? keys[i + 1] : keys.find((k) => order(k) > at);
  async function go(key) {
    if (!key || key === nav.current) return;
    if (draft.dirty && !(await draft.save())) { toast(t("Změny se nepodařilo uložit, zůstávám u položky.", "Couldn’t save the changes; staying on this item."), { err: true }); return; }
    nav.go(key, course ? list[keys.indexOf(key)]?.lessonOid : undefined);
  }
  useEffect(() => {
    const k = (e) => {
      if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      e.preventDefault();
      go(e.key === "ArrowUp" ? prev : next);
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  });
  const kind = (it) => it.type === "knowledgeCard" ? t("Kartička", "Card") : it.qtype ?? t("Otázka", "Question");
  const label = (it, n) => `${n + 1}. ${nav.filter === "cards" ? "" : `${kind(it)} · `}${lsiText(it.name, lang) || t("(bez názvu)", "(untitled)")}${course ? ` — ${it.lessonName}` : ""}`;
  const chip = nav.filter === "cards" ? t("Kartičky", "Cards") : nav.filter === "graphics" ? t("Grafika", "Graphics") : null;
  return (
    <div className="inav">
      {/* what the arrows go through is set by the filter above the course tree: a chip when it is on; back to the lesson is the breadcrumb */}
      {chip && <span className="inav-chip" title={t("Šipky procházejí, co ukazuje filtr nad stromem kurzu", "The arrows go through what the filter above the course tree shows")}>{chip}</span>}
      <button type="button" className="icon" disabled={!prev} onClick={() => go(prev)} title={t("Předchozí (⌥↑)", "Previous (⌥↑)")} aria-label={t("Předchozí", "Previous")}><Ico name="back" /></button>
      {/* the position opens the list of the items (a native select over it) */}
      <label className="inav-pos" title={t("Seznam položek", "List of the items")}>
        <span>{i >= 0 ? i + 1 : "–"} / {list.length}</span><Ico name="chevD" />
        <select value={i >= 0 ? nav.current : ""} onChange={(e) => go(e.target.value)} aria-label={t("Položka", "Item")}>
          {i < 0 && <option value="" disabled>{list.length ? t("— tato položka není v seznamu —", "— this item is not in the list —") : t("— žádné položky —", "— no items —")}</option>}
          {list.map((it, n) => <option key={`${it.type}/${it.oid}`} value={`${it.type}/${it.oid}`}>{label(it, n)}</option>)}
        </select>
      </label>
      <button type="button" className="icon" disabled={!next} onClick={() => go(next)} title={t("Další (⌥↓)", "Next (⌥↓)")} aria-label={t("Další", "Next")}><Ico name="chevR" /></button>
    </div>
  );
}

const PreviewButton = ({ onClick }) => <button type="button" onClick={onClick} title={t("Jak položku uvidí student", "How a student will see the item")}><Ico name="eye" />{t("Náhled", "Preview")}</button>;

export function CardEditor({ dir, oid, lang, onChanged, onBack, nav }) {
  const d = useEditor(dir, `knowledgeCard/${oid}`, onChanged);
  const hist = useItemHistory(dir, `knowledgeCard/${oid}`, { label: lsiText(d.data?.name, lang), lang });
  const comment = useItemComment(dir, `knowledgeCard/${oid}`, { label: lsiText(d.data?.name, lang), ...(nav?.lessonName ? { where: t(`lekce ${nav.lessonName}`, `lesson ${nav.lessonName}`) } : {}) });
  const [preview, setPreview] = useState(false);
  if (!d.data) return loading(d);
  return (
    <Frame kicker={t("Kartička", "Card")} title={lsiText(d.data.name, lang) || t("(bez názvu)", "(untitled)")} draft={d} top={nav && <ItemNav nav={nav} draft={d} lang={lang} />} actions={<>{!nav && onBack && <button type="button" onClick={onBack}><Ico name="back" />{t("Lekce", "Lesson")}</button>}{comment.button}{hist.button}<PreviewButton onClick={() => setPreview(true)} /></>}>
      {comment.box}
      {hist.dialog}
      {preview && <ItemPreview kind="knowledgeCard" data={d.data} dir={dir} lang={lang} onClose={() => setPreview(false)} />}
      <div className="cv-card ed-form">
        <LsiText label={t("Název", "Name")} value={d.data.name} lang={lang} onChange={(v) => d.set({ name: v })} wide />
        <Uu5Field label={t("Zadání (líc)", "Task (front)")} value={d.data.task} lang={lang} onChange={(v) => d.set({ task: v })} rows={6} layout={layoutOf("knowledgeCard", "task")} />
        <Uu5Field label={t("Řešení (rub)", "Solution (back)")} value={d.data.solution} lang={lang} onChange={(v) => d.set({ solution: v })} rows={8} layout={layoutOf("knowledgeCard", "solution")} />
        <LsiText label={t("Studijní materiál (odkaz)", "Study material (link)")} value={d.data.studyMaterial} lang={lang} onChange={(v) => d.set({ studyMaterial: v })} wide />
        <Select label={t("Stav", "State")} value={d.data.state} onChange={(v) => d.set({ state: v })} options={STATES} />
      </div>
    </Frame>
  );
}

// ---- question ----------------------------------------------------------------------------------------------
const lsiInput = (v, set, lang, placeholder) => <input className="field" value={getLsi(v, lang)} placeholder={placeholder} onChange={(e) => set(setLsi(v, lang, e.target.value))} />;
const uu5Input = (v, set, lang, placeholder, layout) => <Uu5Inline value={v} lang={lang} onChange={set} placeholder={placeholder} layout={layout} />;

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
    try { const r = await call("assets:generate", dir, gen); onChange({ ...answer, imageFile: { ...(answer?.imageFile ?? {}), [lang]: r.path } }); setGen(null); toast(t("Obrázek je vygenerovaný; nahraje se při publikaci.", "Picture generated; it will be uploaded on publish.")); }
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
      <button type="button" className="ans-thumb" onClick={pick} title={local ? t("Nový obrázek – nahraje se při publikaci", "New picture – uploaded on publish") : remote ? t("Obrázek v uuCourseKit", "Picture in uuCourseKit") : t("Vybrat obrázek", "Choose picture")}>
        {url ? <img src={url} alt="" /> : <span className="mute">{error ? t("Obrázek se nenačetl", "Picture failed to load") : local || remote ? t("Načítám…", "Loading…") : t("Bez obrázku", "No picture")}</span>}
        {local && <span className="ans-badge">{t("nový", "new")}</span>}
      </button>
      <div className="ans-tools">
        <button type="button" onClick={pick}>{local || remote ? t("Změnit", "Change") : t("Vybrat obrázek", "Choose picture")}</button>
        <button type="button" onClick={() => setGen(gen == null ? plainText(getLsi(answer?.desc, lang)) : null)} title={t("Vygenerovat obrázek z popisu (OpenAI, zapíná se v Nastavení)", "Generate a picture from the description (OpenAI, turned on in Settings)")}>{t("Vygenerovat", "Generate")}</button>
        {local && <button type="button" onClick={() => { const f = { ...(answer.imageFile ?? {}) }; delete f[lang]; onChange({ ...answer, imageFile: Object.keys(f).length ? f : undefined }); }}>{t("Zrušit změnu", "Undo change")}</button>}
      </div>
      {gen != null && (
        <div className="ans-gen">
          <input className="field" autoFocus value={gen} placeholder={t("Popis obrázku, nejlépe anglicky: co je na něm, styl, pozadí", "Picture description, ideally in English: what it shows, style, background")} onChange={(e) => setGen(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && gen.trim()) generate(); if (e.key === "Escape") setGen(null); }} />
          <button type="button" className="primary" disabled={generating || !gen.trim()} onClick={generate}>{generating ? t("Generuji…", "Generating…") : t("Vytvořit", "Create")}</button>
        </div>
      )}
    </div>
  );
}

function Answers({ q, set, lang, dir }) {
  const al = q.answerList ?? [];
  const setList = (answerList) => set({ answerList });
  const firstCorrect = (i) => (i === 0 ? <span className="ok" title={t("Správná odpověď", "Correct answer")}>✓</span> : <span className="mute">{i + 1}.</span>);
  switch (q.type) {
    case "T01": case "T02":
      return <ListEditor items={al} onChange={setList} min={2} max={5} make={() => ({ [lang]: q.type === "T02" ? UU5 : "" })} marker={firstCorrect} addLabel={t("Přidat odpověď", "Add answer")} render={(a, s) => (q.type === "T02" ? uu5Input : lsiInput)(a, s, lang, undefined, layoutOf("question", "answer", q.type))} />;
    case "T03": {
      const correct = new Set(q.correctAnswerIndexList ?? []);
      const change = (answerList) => set({ answerList, correctAnswerIndexList: [...correct].filter((i) => i < answerList.length) });
      return <ListEditor items={al} onChange={change} min={2} max={5} make={() => ({ [lang]: UU5 })} addLabel={t("Přidat odpověď", "Add answer")} marker={(i) => <input type="checkbox" title={t("Správná", "Correct")} checked={correct.has(i)} onChange={(e) => { const c = new Set(correct); e.target.checked ? c.add(i) : c.delete(i); set({ correctAnswerIndexList: [...c].sort() }); }} />} render={(a, s) => uu5Input(a, s, lang, undefined, layoutOf("question", "answer", q.type))} />;
    }
    case "T04": case "T05": {
      const correct = new Set(q.correctAnswerIndexList ?? []);
      return <ListEditor items={al} onChange={setList} min={2} max={5} make={() => ({ imageOid: null, desc: { [lang]: UU5 } })} addLabel={t("Přidat obrázek", "Add picture")}
        marker={q.type === "T05" ? (i) => <input type="checkbox" title={t("Správný", "Correct")} checked={correct.has(i)} onChange={(e) => { const c = new Set(correct); e.target.checked ? c.add(i) : c.delete(i); set({ correctAnswerIndexList: [...c].sort() }); }} /> : firstCorrect}
        render={(a, s) => <div className="ans-row"><AnswerImage dir={dir} qOid={q.oid} answer={a} lang={lang} onChange={s} />{uu5Input(a.desc, (v) => s({ ...a, desc: v }), lang, t("Popis obrázku", "Picture description"))}</div>} />;
    }
    case "T06": {
      const cols = al[0]?.length === 3 ? 3 : 2;
      return (
        <>
          <span className="ef-seg" role="radiogroup" aria-label={t("Skupiny", "Groups")}>{[[2, t("Páry", "Pairs")], [3, t("Trojice", "Triples")]].map(([n, l]) => <button key={n} type="button" role="radio" aria-checked={cols === n} onClick={() => setList(al.map((row) => Array.from({ length: n }, (_, i) => row[i] ?? { [lang]: UU5 })))}>{l}</button>)}</span>
          <ListEditor items={al} onChange={setList} min={2} max={5} make={() => Array.from({ length: cols }, () => ({ [lang]: UU5 }))} addLabel={cols === 3 ? t("Přidat trojici", "Add triple") : t("Přidat pár", "Add pair")} render={(row, s) => <div className={cols === 3 ? "ef-grid3" : "ef-grid2"}>{row.map((a, i) => <React.Fragment key={i}>{uu5Input(a, (v) => s(row.map((x, n) => (n === i ? v : x))), lang, undefined, layoutOf("question", "answer", q.type))}</React.Fragment>)}</div>} />
          <Toggle label={t("Odpovědi ve skupinách", "Answers in groups")} help={t("Míchají se jen v rámci sloupců.", "Shuffled only within columns.")} value={q.groupAnswers} onChange={(v) => set({ groupAnswers: v })} />
        </>
      );
    }
    case "T07":
      return (
        <>
          <ListEditor items={al} onChange={setList} min={2} max={10} make={() => ({ [lang]: UU5 })} addLabel={t("Přidat položku", "Add item")} render={(a, s) => uu5Input(a, s, lang, undefined, layoutOf("question", "answer", q.type))} />
          <span className="ef-help">{t("Pořadí v seznamu je správné pořadí.", "The order in the list is the correct order.")}</span>
          <Toggle label={t("Vodorovně", "Horizontal")} help={t("Např. skládání věty.", "E.g. building a sentence.")} value={q.horizontal} onChange={(v) => set({ horizontal: v })} />
          <Select label={t("Označení položek", "Item labels")} value={q.labelAnswers ?? "noLabels"} onChange={(v) => set({ labelAnswers: v })} options={[["noLabels", t("Bez označení", "None")], ["numbers", t("Čísla", "Numbers")], ["letters", t("Písmena", "Letters")]]} />
        </>
      );
    case "T08":
      return (
        <>
          <span className="ef-seg" role="radiogroup" aria-label={t("Správná odpověď", "Correct answer")}>{[[true, t("Pravda", "True")], [false, t("Nepravda", "False")]].map(([v, l]) => <button key={l} type="button" role="radio" aria-checked={q.correctAnswer === v} onClick={() => set({ correctAnswer: v })}>{l}</button>)}</span>
          <Select label={t("Vzhled odpovědí", "Answer style")} value={q.answerType ?? "text"} onChange={(v) => set({ answerType: v })} options={[["text", t("Text", "Text")], ["icon", t("Ikony", "Icons")], ["emoticon", t("Emotikony", "Emoticons")]]} />
        </>
      );
    case "T09":
      return <ListEditor items={al} onChange={setList} min={2} max={5} make={() => [{ [lang]: "" }, { [lang]: "" }]} addLabel={t("Přidat mezeru", "Add gap")} marker={(i) => <span className="mute">${i + 1}</span>}
        render={(opts, s) => <ListEditor items={opts} onChange={s} min={2} max={5} make={() => ({ [lang]: "" })} marker={firstCorrect} addLabel={t("Přidat možnost", "Add option")} render={(a, s2) => lsiInput(a, s2, lang)} />} />;
    default: return null;
  }
}

export function QuestionEditor({ dir, oid, lang, onChanged, onBack, nav }) {
  const d = useEditor(dir, `question/${oid}`, onChanged);
  const hist = useItemHistory(dir, `question/${oid}`, { label: lsiText(d.data?.name, lang), lang });
  const comment = useItemComment(dir, `question/${oid}`, { label: lsiText(d.data?.name, lang), ...(nav?.lessonName ? { where: t(`lekce ${nav.lessonName}`, `lesson ${nav.lessonName}`) } : {}) });
  const [preview, setPreview] = useState(false);
  if (!d.data) return loading(d);
  const q = d.data;
  const gaps = q.type === "T01" || q.type === "T09";
  return (
    <Frame kicker={t(`Otázka ${q.type}`, `Question ${q.type}`)} title={lsiText(q.name, lang) || t("(bez názvu)", "(untitled)")} draft={d} top={nav && <ItemNav nav={nav} draft={d} lang={lang} />} actions={<>{!nav && onBack && <button type="button" onClick={onBack}><Ico name="back" />{t("Lekce", "Lesson")}</button>}{comment.button}{hist.button}<PreviewButton onClick={() => setPreview(true)} /></>}>
      {comment.box}
      {hist.dialog}
      {preview && <ItemPreview kind="question" data={q} dir={dir} lang={lang} onClose={() => setPreview(false)} />}
      <div className="cv-card ed-form">
        <LsiText label={t("Název", "Name")} value={q.name} lang={lang} onChange={(v) => d.set({ name: v })} wide help={QUESTION_LABEL[q.type]} />
        <Uu5Field label={t("Instrukce", "Instruction")} value={q.instruction} lang={lang} onChange={(v) => d.set({ instruction: v })} rows={2} />
        <Uu5Field label={t("Zadání", "Task")} value={q.task} lang={lang} onChange={(v) => d.set({ task: v })} rows={gaps ? 2 : 5} plain={gaps} layout={layoutOf("question", "task", q.type)}
          help={gaps ? (q.type === "T01" ? t("Místo mezery napište $1. První možnost v odpovědích je správná.", "Write $1 in place of the gap. The first option in the answers is correct.") : t("Mezery označte $1, $2 … (tolik, kolik je mezer v odpovědích). První možnost každé mezery je správná.", "Mark the gaps $1, $2 … (as many as there are gaps in the answers). The first option of each gap is correct.")) : t("Do zadání můžete vložit i uuBml diagram.", "You can also insert a uuBml diagram into the task.")} />
      </div>
      <div className="cv-card ed-form">
        <div className="ef wide"><span className="ef-label">{t("Odpovědi", "Answers")}</span><Answers q={q} set={d.set} lang={lang} dir={dir} />{(q.type === "T04" || q.type === "T05") && <span className="ef-help">{t(`Obrázky se nahrají do uuCourseKit při publikaci, pro každý jazyk zvlášť (jazyk úprav: ${lang}).`, `Pictures are uploaded to uuCourseKit on publish, separately for each language (editing language: ${lang}).`)}</span>}</div>
        {["T01", "T02", "T03", "T09"].includes(q.type) && <Toggle label={t("Odpovědi v jednom sloupci", "Answers in one column")} value={q.answersInOneColumn} onChange={(v) => d.set({ answersInOneColumn: v })} />}
        {q.type === "T03" && <Toggle label={t("Odpověď je povinná", "Answer required")} help={t("Musí být vybrána alespoň jedna odpověď.", "At least one answer must be selected.")} value={q.answerIsMandatory} onChange={(v) => d.set({ answerIsMandatory: v })} />}
      </div>
      <div className="cv-card ed-form">
        <Uu5Field label={t("Zpětná vazba – správně", "Feedback – correct")} value={q.successFeedback} lang={lang} onChange={(v) => d.set({ successFeedback: v })} rows={3} />
        <Uu5Field label={t("Zpětná vazba – špatně", "Feedback – wrong")} value={q.errorFeedback} lang={lang} onChange={(v) => d.set({ errorFeedback: v })} rows={3} />
        <Uu5Field label={t("Zpětná vazba ve výsledku", "Feedback in the result")} value={q.resultFeedback} lang={lang} onChange={(v) => d.set({ resultFeedback: v })} rows={3} />
        <LsiText label={t("Studijní materiál (odkaz)", "Study material (link)")} value={q.studyMaterial} lang={lang} onChange={(v) => d.set({ studyMaterial: v })} wide />
        <NumberField label={t("Časový limit (s)", "Time limit (s)")} value={q.timeLimit} min={1} max={2000} onChange={(v) => d.set({ timeLimit: v })} />
        <Select label={t("Stav", "State")} value={q.state} onChange={(v) => d.set({ state: v })} options={STATES} />
        <Toggle label={t("Skrytá otázka (jen v testech)", "Hidden question (tests only)")} help={t("Student ji v lekci nevidí; dostane ji jen v testu, který má podíl skrytých otázek.", "Students don’t see it in the lesson; they get it only in a test with a share of hidden questions.")} value={q.hiddenQuestion} onChange={(v) => d.set({ hiddenQuestion: v, ...(v ? { isForCompetition: false } : {}) })} />
        <Toggle label={t("Soutěžní otázka", "Competition question")} value={q.isForCompetition} onChange={(v) => d.set({ isForCompetition: v })} />
      </div>
    </Frame>
  );
}

// ---- test --------------------------------------------------------------------------------------------------
const TEST_KIND_LABEL = { checkpoint: t("Checkpoint bloku", "Block checkpoint"), finalTest: t("Závěrečný test kurzu", "Final test of the course"), trialTest: t("Zkušební test", "Trial test"), exam: t("Zkouška", "Exam"), other: t("Jiný test", "Other test") };
const TEST_KIND_HELP = {
  checkpoint: t("Test na konci bloku, student ho vidí v menu kurzu.", "The test at the end of a block, shown in the course menu."),
  finalTest: t("Závěrečný test celého kurzu.", "The final test of the whole course."),
  trialTest: t("Procvičovací test mezi zkušebními testy.", "A practice test among the trial tests."),
  exam: t("Test s limitem na celý test (např. certifikační zkouška) mimo menu kurzu a zkušební testy; nová zkouška je skrytá (student k ní přijde odkazem) a má podíl skrytých otázek.", "A test with one limit for the whole test (e.g. a certification exam) outside the course menu and the trial tests; a new exam is hidden (students reach it by its link) and has a share of hidden questions."),
  other: t("Jiný test (s limitem na otázku, vstupní, rozřazovací…) – ponechán, jak je.", "Another test (with a limit per question, prerequisite, placement…) – kept as it is."),
};
export { TEST_KIND_LABEL };

export function TestEditor({ dir, oid, lang, onChanged, onSelect }) {
  const d = useEditor(dir, `test/${oid}`, onChanged);
  const [info, setInfo] = useState(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const toast = useToast();
  const te = d.data;
  const hist = useItemHistory(dir, `test/${oid}`, { label: lsiText(te?.name, lang), lang });
  const draftJson = te ? JSON.stringify(te) : null;
  useEffect(() => {
    if (!draftJson) return;
    const h = setTimeout(() => call("course:testInfo", dir, oid, JSON.parse(draftJson)).then(setInfo, () => {}), 250);
    return () => clearTimeout(h);
  }, [dir, oid, draftJson]);
  if (!te) return loading(d);
  const mutate = async (op, ...args) => {
    if (d.dirty && !(await d.save())) return;
    try { await call("course:mutate", dir, op, ...args); await d.reload(); onChanged?.(); } catch (e) { toast(e.message, { err: true }); }
  };
  const kind = info?.kind ?? null;
  const minutes = te.maxDuration != null ? Math.round(te.maxDuration / 60) : null;
  const errors = (info?.issues ?? []);
  const cats = [[null, "—"], ["checkpoint", t("Checkpoint", "Checkpoint")], ["finalTest", t("Závěrečný test", "Final test")], ["finalExam", t("Závěrečná zkouška", "Final exam")], ["prerequisiteTest", t("Vstupní test", "Prerequisite test")], ["scanTest", t("Rozřazovací test", "Placement test")]];
  return (
    <Frame kicker={kind ? TEST_KIND_LABEL[kind] : "Test"} title={lsiText(te.name, lang) || t("(bez názvu)", "(untitled)")} draft={d}
      actions={<>{hist.button}<DeleteButton label={t("Smazat test", "Delete test")} onClick={() => setConfirmDel(true)} /></>}>
      {hist.dialog}
      {confirmDel && <Confirm title={t("Smazat test?", "Delete the test?")} detail={t("Test se odpojí od bloku / kurzu a smaže. Vrátit lze ⌘Z.", "The test is unlinked from its block / course and deleted. Undo with ⌘Z.")} okText={t("Smazat", "Delete")} danger onCancel={() => setConfirmDel(false)} onOk={async () => { setConfirmDel(false); await mutate("removeTest", oid); onSelect?.(null); }} />}
      {errors.length > 0 && (
        <div className={`cv-card ${errors.some((x) => x.severity === "error") ? "cv-warn" : ""} tc-issues`}>
          {errors.map((x, i) => <div key={i} className={`tc-i ${x.severity}`}><Ico name="alert" /><span>{t(x.message.cs, x.message.en)}</span></div>)}
          {info?.shortfall?.length > 0 && <div className="mute">{t(`Chybí skryté otázky: ${info.shortfall.map((s) => `${lsiText(info.order.find((l) => l.oid === s.lessonOid)?.name, lang)} ${s.missing}×`).join(", ")}. Můžete je nechat vytvořit agentem.`, `Hidden questions missing: ${info.shortfall.map((s) => `${lsiText(info.order.find((l) => l.oid === s.lessonOid)?.name, lang)} ${s.missing}×`).join(", ")}. You can have the agent write them.`)}</div>}
        </div>
      )}
      <div className="cv-card ed-form">
        <div className="ef wide">
          <span className="ef-label">{t("Druh testu", "Kind of test")}</span>
          <span className="ef-seg" role="radiogroup" aria-label={t("Druh testu", "Kind of test")}>
            {["checkpoint", "finalTest", "trialTest", "exam"].map((k) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} disabled={k === "checkpoint" && !info?.blocks?.length}
                onClick={() => kind !== k && mutate("setTestKind", oid, k, { blockOid: k === "checkpoint" ? (info.blockOid ?? info.blocks.find((b) => !b.testOid)?.oid ?? info.blocks[0].oid) : undefined })}>{TEST_KIND_LABEL[k]}</button>
            ))}
          </span>
          <span className="ef-help">{TEST_KIND_HELP[kind ?? "other"]}</span>
        </div>
        {kind === "checkpoint" && info && <Select label={t("Blok", "Block")} value={info.blockOid} onChange={(v) => v && mutate("setTestKind", oid, "checkpoint", { blockOid: v })} options={info.blocks.map((b) => [b.oid, `${lsiText(b.name, lang)}${b.testOid && b.testOid !== oid ? t(" (má jiný checkpoint)", " (has another checkpoint)") : ""}`])} />}
        <LsiText label={t("Název", "Name")} value={te.name} lang={lang} onChange={(v) => d.set({ name: v })} wide />
        <Uu5Field label={t("Popis", "Description")} value={te.desc} lang={lang} onChange={(v) => d.set({ desc: v })} rows={2} />
      </div>
      <div className="cv-card ed-form">
        <div className="ef wide">
          <span className="ef-label">{t("Časový limit testu", "Time limit of the test")}</span>
          <span className="ef-seg" role="radiogroup">
            {[["questionLimit", t("Limit na otázku", "Limit per question")], ["testLimit", t("Limit na test", "Limit per test")]].map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={(te.limitType ?? "questionLimit") === v} onClick={() => d.set({ limitType: v })}>{l}</button>)}
          </span>
          <span className="ef-help">{(te.limitType ?? "questionLimit") === "testLimit" ? t("Jeden časový limit pro celý test (maximální doba testu); počet otázek je nejvyšší, kolik jich student dostane.", "One time limit for the whole test (the max duration of the test); the number of questions is the most a student gets.") : t("Každá otázka má svůj časový limit (nastavený u otázky); maximální doba testu je horní mez.", "Each question has its own time limit (set on the question); the max duration of the test is an upper bound.")}</span>
        </div>
        <NumberField label={t("Počet otázek", "Number of questions")} value={te.maxQuestionNumber} min={1} max={100} onChange={(v) => d.set({ maxQuestionNumber: v })} />
        <NumberField label={t("Max. doba testu (min)", "Max duration of the test (min)")} value={minutes} min={1} max={300} onChange={(v) => d.set({ maxDuration: v == null ? null : v * 60 })} />
        <NumberField label={t("Podíl dříve chybně zodpovězených (%)", "Share of previously wrong answers (%)")} help={t("Kolik % otázek se vybere z těch, na které student dřív odpověděl špatně.", "What % of questions are picked from those the student answered wrong before.")} value={te.wrongAnswersShare} min={0} max={100} onChange={(v) => d.set({ wrongAnswersShare: v })} />
        <NumberField label={t("Minimum ke splnění (%)", "Minimum to pass (%)")} value={te.minScoreToPass} min={1} max={100} onChange={(v) => d.set({ minScoreToPass: v })} />
        <NumberField label={t("Minimum na výbornou (%)", "Minimum for excellent (%)")} value={te.minScoreToFullStar} min={1} max={100} onChange={(v) => d.set({ minScoreToFullStar: v })} />
        {kind !== "checkpoint" && kind !== "finalTest" && <Toggle label={t("Zobrazit test mezi zkušebními testy", "Show the test among the trial tests")} help={t("Vypnuté: test není v menu kurzu ani mezi zkušebními testy, student se k němu dostane jen odkazem (zkouška). Checkpoint a závěrečný test jsou v menu kurzu vždy.", "Off: the test is neither in the course menu nor among the trial tests, students reach it by its link only (exam). A checkpoint and the final test are always in the course menu.")} value={!te.hideTest} onChange={(v) => d.set({ hideTest: !v })} />}
        <Toggle label={t("Po testu zobrazit odpovědi", "Show answers after the test")} help={t("Student si po dokončení může zkontrolovat své odpovědi.", "The student can check their answers after finishing.")} value={te.displayActivityLog} onChange={(v) => d.set({ displayActivityLog: v })} />
        <Toggle label={t("Míchat otázky mezi rozsahy", "Shuffle questions between ranges")} value={te.shuffleRanges} onChange={(v) => d.set({ shuffleRanges: v })} />
        <Toggle label={t("Hodnotit rozsahy zvlášť", "Evaluate ranges separately")} help={t("Každý rozsah má vlastní minimum ke splnění.", "Each range has its own minimum to pass.")} value={te.evaluateRanges} onChange={(v) => d.set({ evaluateRanges: v })} />
        {kind === "other" && <Select label={t("Kategorie", "Category")} value={te.category} onChange={(v) => d.set({ category: v })} options={cats} />}
      </div>
      <div className="cv-card ed-form">
        <div className="ef wide"><span className="ef-label">{t("Otázky testu – rozsahy lekcí (1–10)", "Questions of the test – lesson ranges (1–10)")}</span>
          <TestRangesEditor test={te} info={info} lang={lang} evaluate={te.evaluateRanges} onChange={(v) => d.set({ priorityRanges: v })} onAuto={() => mutate("autoRanges", oid)} />
        </div>
      </div>
    </Frame>
  );
}
