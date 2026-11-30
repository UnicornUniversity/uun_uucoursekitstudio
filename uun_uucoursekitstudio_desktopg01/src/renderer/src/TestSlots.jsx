// Where the tests of a course belong, shown where the author looks: a checkpoint in each block, the final test of the course, exams and
// trial tests. A slot shows its test (kind, limit, thresholds, problems) or offers to create it. Also the "Add test" button with its menu.
import React from "react";
import { useState, useEffect } from "uu5g05";
import { lsiText } from "./api.js";
import { Ico } from "./ui.jsx";
import { t } from "./i18n.js";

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
  return e ? <span className="au-sev error">{t(`${e} chyb`, `${e} errors`)}</span> : w ? <span className="au-sev warning">{t(`${w} varování`, `${w} warnings`)}</span> : <span className="ts-ok"><Ico name="check" />OK</span>;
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
export function AddTestMenu({ course, lang, onAddTest, label = t("Přidat test", "Add test"), className = "" }) {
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
  return (
    <span className={`atm ${className}`}>
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><Ico name="plus" />{label}<Ico name="chevD" /></button>
      {open && (
        <div className="atm-menu" role="menu">
          {free.length > 0 && <div className="ct-menuh">{t("Checkpoint bloku", "Block checkpoint")}</div>}
          {free.map((b) => <button key={b.oid} type="button" role="menuitem" onClick={() => pick("checkpoint", b.oid)}>{lsiText(b.name, lang)}</button>)}
          <div className="ct-menuh">{t("Kurz", "Course")}</div>
          {!tests.some((x) => x.kind === "finalTest") && <button type="button" role="menuitem" onClick={() => pick("finalTest")}>{t("Závěrečný test", "Final test")}</button>}
          <button type="button" role="menuitem" onClick={() => pick("exam")}>{t("Zkouška", "Exam")}<small>{t("skrytý test, časový limit, skryté otázky", "hidden test, time limit, hidden questions")}</small></button>
          <button type="button" role="menuitem" onClick={() => pick("trialTest")}>{t("Zkušební test", "Trial test")}<small>{t("procvičování mezi zkušebními testy", "practice among the trial tests")}</small></button>
        </div>
      )}
    </span>
  );
}
