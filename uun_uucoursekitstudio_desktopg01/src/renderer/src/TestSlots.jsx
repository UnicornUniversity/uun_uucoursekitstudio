// Where the tests of a course belong, shown where the author looks: a checkpoint in each block, the final test of the course, exams and
// trial tests. A slot shows its test (kind, limit, thresholds, problems) or offers to create it. Also the "Add test" button with its menu.
import React from "react";
import { useState, useEffect } from "uu5g05";
import { lsiText } from "./api.js";
import { Ico, Dialog } from "@uun/uustudio-ui/ui.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";

export const TEST_KIND = { checkpoint: t("Checkpoint", "Checkpoint"), finalTest: t("Závěrečný test", "Final test"), trialTest: t("Zkušební test", "Trial test"), exam: t("Zkouška", "Exam"), other: t("Jiný test", "Other test") };

/** "20 otázek · 40 min · splnění 60 %" (a time limited test: "15 min · až 30 otázek"). */
export function testSummary(te) {
  if (!te) return "";
  const min = Math.round((te.maxDuration ?? 0) / 60);
  const limit = te.limitType === "testLimit" ? t(`${min} min · až ${te.maxQuestionNumber ?? "?"} otázek`, `${min} min · up to ${te.maxQuestionNumber ?? "?"} questions`) : t(`${te.maxQuestionNumber ?? "?"} otázek · ${min} min`, `${te.maxQuestionNumber ?? "?"} questions · ${min} min`);
  return [limit, te.minScoreToPass != null ? t(`splnění ${te.minScoreToPass} %`, `pass ${te.minScoreToPass} %`) : null, te.hiddenShare ? t(`${Math.round(te.hiddenShare)} % skrytých`, `${Math.round(te.hiddenShare)} % hidden`) : null, te.hideTest ? t("skrytý test", "hidden test") : null].filter(Boolean).join(" · ");
}

function CheckBadge({ issues = [] }) {
  const e = issues.filter((x) => x.severity === "error").length, w = issues.filter((x) => x.severity === "warning").length;
  return e ? <span className="au-sev error">{plural(e, ["chyba", "chyby", "chyb"], ["error", "errors"])}</span> : w ? <span className="au-sev warning">{plural(w, ["varování", "varování", "varování"], ["warning", "warnings"])}</span> : <span className="ts-ok"><Ico name="check" />OK</span>;
}

/** One slot: the test in it, or "missing" with a create button. */
export function TestSlot({ label, test, issues, lang, onOpen, onCreate, createLabel, missing }) {
  return (
    <div className={`tsl${test ? "" : " empty"}`}>
      <span className="tsl-l">{label}</span>
      {test ? (
        <button type="button" className="tsl-t" title={`${lsiText(test.name, lang)}\n${testSummary(test)}`} onClick={() => onOpen(`test/${test.oid}`)}>
          <span className={`ct-tk ${test.kind}`}>{TEST_KIND[test.kind]}</span>
          <b>{lsiText(test.name, lang) || t("(bez názvu)", "(untitled)")}</b>
          <span className="mute">{testSummary(test)}</span>
          <span className="grow" />
          <CheckBadge issues={issues} />
        </button>
      ) : (
        <span className="tsl-t">
          <span className="tsl-miss"><Ico name="alert" />{missing}</span>
          <span className="grow" />
          {onCreate && <button type="button" onClick={onCreate}><Ico name="plus" />{createLabel}</button>}
        </span>
      )}
    </div>
  );
}

/** The map of the tests of a course: blocks with their checkpoints, the final test, exams, trial tests. */
export function TestMap({ course, lang, onOpen, onAddTest, only }) {
  const tests = course.tests ?? [], issues = course.testIssues ?? {}, blocks = course.tree.blocks;
  const of = (kind) => tests.filter((x) => x.kind === kind);
  const showBlocks = !only || only === "blocks", showCourse = !only || only === "course";
  return (
    <div className="tsm">
      {showBlocks && blocks.map((b) => {
        const cp = tests.find((x) => x.kind === "checkpoint" && x.blockOid === b.oid);
        return <TestSlot key={b.oid} label={<>{t("Blok", "Block")} <b>{lsiText(b.name, lang)}</b></>} test={cp} issues={issues[cp?.oid]} lang={lang} onOpen={onOpen} missing={t("bez checkpointu", "no checkpoint")} createLabel={t("Vytvořit checkpoint", "Create checkpoint")} onCreate={() => onAddTest("checkpoint", b.oid)} />;
      })}
      {showCourse && <>
        <TestSlot label={<b>{t("Závěrečný test kurzu", "Final test of the course")}</b>} test={of("finalTest")[0]} issues={issues[of("finalTest")[0]?.oid]} lang={lang} onOpen={onOpen} missing={t("kurz nemá závěrečný test", "the course has no final test")} createLabel={t("Vytvořit závěrečný test", "Create final test")} onCreate={() => onAddTest("finalTest")} />
        {of("exam").length ? of("exam").map((x) => <TestSlot key={x.oid} label={<b>{t("Zkouška", "Exam")}</b>} test={x} issues={issues[x.oid]} lang={lang} onOpen={onOpen} />)
          : <TestSlot label={<b>{t("Zkouška", "Exam")}</b>} lang={lang} onOpen={onOpen} missing={t("žádná (nepovinné)", "none (optional)")} createLabel={t("Vytvořit zkoušku", "Create exam")} onCreate={() => onAddTest("exam")} />}
        {of("trialTest").map((x) => <TestSlot key={x.oid} label={<b>{t("Zkušební test", "Trial test")}</b>} test={x} issues={issues[x.oid]} lang={lang} onOpen={onOpen} />)}
        {of("other").map((x) => <TestSlot key={x.oid} label={<b>{t("Jiný test", "Other test")}</b>} test={x} issues={issues[x.oid]} lang={lang} onOpen={onOpen} />)}
      </>}
    </div>
  );
}

/** "Add test ▾": what can be created now (checkpoints only for blocks without one, the final test only when there is none). */
export function AddTestMenu({ course, lang, onAddTest, label = t("Přidat test", "Add test"), className = "", row = false, up = false }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (!e.target.closest?.(".atm")) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const tests = course.tests ?? [];
  const free = course.tree.blocks.filter((b) => !tests.some((x) => x.kind === "checkpoint" && x.blockOid === b.oid));
  const pick = (kind, blockOid) => { setOpen(false); onAddTest(kind, blockOid); };
  const [custom, setCustom] = useState(false);
  return (
    <span className={`atm${up ? " up" : ""} ${className}`}>
      {row
        // in the course tree: a row like "Add block" (the menu opens upwards, the button is at the bottom of the scrolled tree)
        ? <button type="button" className="ct-row ct-add" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><span className="ct-tw"><Ico name="plus" /></span><span className="ct-label">{label}</span><Ico name="chevD" /></button>
        : <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><Ico name="plus" />{label}<Ico name="chevD" /></button>}
      {open && (
        <div className="atm-menu" role="menu" ref={(el) => el?.scrollIntoView({ block: "nearest" })}>
          {free.length > 0 && <div className="ct-menuh">{t("Checkpoint bloku", "Block checkpoint")}</div>}
          {free.map((b) => <button key={b.oid} type="button" role="menuitem" onClick={() => pick("checkpoint", b.oid)}>{lsiText(b.name, lang)}</button>)}
          <div className="ct-menuh">{t("Kurz", "Course")}</div>
          {!tests.some((x) => x.kind === "finalTest") && <button type="button" role="menuitem" onClick={() => pick("finalTest")}>{t("Závěrečný test", "Final test")}</button>}
          <button type="button" role="menuitem" onClick={() => pick("exam")}>{t("Zkouška", "Exam")}<small>{t("limit na celý test, skryté otázky", "limit for the whole test, hidden questions")}</small></button>
          <button type="button" role="menuitem" onClick={() => pick("trialTest")}>{t("Zkušební test", "Trial test")}<small>{t("procvičování mezi zkušebními testy", "practice among the trial tests")}</small></button>
          <div className="atm-sep" role="separator" />
          <button type="button" role="menuitem" onClick={() => { setOpen(false); setCustom(true); }}>{t("Vlastní test", "Custom test")}<small>{t("kde se zobrazí, kategorie a limit podle vás", "where it shows, category and limit as you choose")}</small></button>
        </div>
      )}
      {custom && <CustomTestDialog lang={lang} onCancel={() => setCustom(false)} onCreate={(opts) => { setCustom(false); onAddTest("custom", null, opts); }} />}
    </span>
  );
}

/** Segmented choice of the dialog: [[value, label, hint]]. */
function Seg({ value, onChange, options, label }) {
  return (
    <div className="ctd-f">
      <span className="field-label">{label}</span>
      <span className="ef-seg ctd-seg" role="radiogroup" aria-label={label}>
        {options.map(([v, l, hint]) => <button key={String(v)} type="button" role="radio" aria-checked={value === v} title={hint} onClick={() => onChange(v)}>{l}</button>)}
      </span>
      {options.find(([v]) => v === value)?.[2] && <span className="field-help">{options.find(([v]) => v === value)[2]}</span>}
    </div>
  );
}

/** Add test › Custom test…: only the decisions the presets make (the rest is set in the editor of the test that opens). */
export function CustomTestDialog({ onCreate, onCancel }) {
  const [name, setName] = useState("");
  const [place, setPlace] = useState("visible");
  const [category, setCategory] = useState(null);
  const [limitType, setLimitType] = useState("testLimit");
  const [hiddenShare, setHiddenShare] = useState(0);
  return (
    <Dialog boxId="dialog" as="form" title={t("Vlastní test", "Custom test")} onClose={onCancel} onSubmit={() => onCreate({ name: name.trim() || undefined, place, category, limitType, hiddenShare })}>
      <label className="field-label" htmlFor="ctd-name">{t("Název", "Name")}</label>
      <input id="ctd-name" className="field" autoFocus autoComplete="off" placeholder={t("Test", "Test")} value={name} onChange={(e) => setName(e.target.value)} />
      <Seg label={t("Kde se zobrazí", "Where it shows")} value={place} onChange={setPlace} options={[
        ["visible", t("Samostatně", "On its own"), t("Viditelný test kurzu, ne mezi zkušebními.", "A visible test of the course, not among the trial tests.")],
        ["trial", t("Mezi zkušebními", "Among trial tests"), t("V seznamu zkušebních testů kurzu.", "In the list of the course trial tests.")],
        ["hidden", t("Skrytý", "Hidden"), t("Studenti se k němu dostanou jen odkazem (jako zkouška).", "Students reach it by its link only (like an exam).")],
      ]} />
      <Seg label={t("Kategorie v uuCourseKit", "Category in uuCourseKit")} value={category} onChange={setCategory} options={[
        [null, t("Žádná", "None"), ""],
        ["prerequisiteTest", t("Vstupní", "Prerequisite"), t("Ověří, co student umí před kurzem.", "Checks what the student knows before the course.")],
        ["scanTest", t("Rozřazovací", "Placement"), t("Zjistí úroveň studenta.", "Finds the level of the student.")],
        ["finalExam", t("Závěrečná zkouška", "Final exam"), t("Zkouška na konci kurzu (není to závěrečný test kurzu).", "An exam at the end of the course (not the final test of the course).")],
      ]} />
      <Seg label={t("Časový limit testu", "Time limit of the test")} value={limitType} onChange={setLimitType} options={[
        ["questionLimit", t("Limit na otázku", "Limit per question"), t("Každá otázka má svůj čas.", "Each question has its own time.")],
        ["testLimit", t("Limit na test", "Limit per test"), t("Jeden časový limit pro celý test.", "One time limit for the whole test.")],
      ]} />
      <div className="ctd-f">
        <label className="field-label" htmlFor="ctd-hid">{t("Podíl skrytých otázek", "Share of hidden questions")}</label>
        <span className="ctd-range"><input id="ctd-hid" type="range" min="0" max="100" step="5" value={hiddenShare} onChange={(e) => setHiddenShare(Number(e.target.value))} /><b>{hiddenShare} %</b></span>
      </div>
      <p className="field-help">{t("Počet otázek, čas, bodování a rozsahy nastavíte v editoru testu, který se otevře.", "The number of questions, time, scoring and ranges you set in the editor of the test that opens.")}</p>
      <div className="row"><button type="button" onClick={onCancel}>{t("Zrušit", "Cancel")}</button><button id="dlg-ok" type="submit">{t("Vytvořit test", "Create test")}</button></div>
    </Dialog>
  );
}
