// The overview of a course as a dashboard: what it holds (tiles), content per topic, question types and states, its tests and how
// they cover the lessons and study materials (CoverageMatrix). Numbers come from course:stats (courseModel/stats.mjs).
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call, lsiText } from "./api.js";
import { t } from "./i18n.js";
import { HoverTip } from "./ui.jsx";
import { QUESTION_LABEL } from "./editors.jsx";
import CoverageMatrix from "./CoverageMatrix.jsx";
import QuestionBrowser from "./QuestionBrowser.jsx";

const STATE_LABEL = { initial: t("Počáteční", "Initial"), underConstruction: t("V přípravě", "In preparation"), onReview: t("Revize", "In review"), published: t("Publikováno", "Published"), passive: t("Pasivní", "Passive") };
const STATE_ORDER = ["published", "onReview", "underConstruction", "initial", "passive"];
const KIND = { checkpoint: t("Checkpoint", "Checkpoint"), finalTest: t("Závěrečný test", "Final test"), trialTest: t("Zkušební test", "Trial test"), exam: t("Zkouška", "Exam"), other: t("Test", "Test") };
const SERIES = [["cards", t("Kartičky", "Cards"), "var(--viz-1)"], ["visible", t("Viditelné otázky", "Visible questions"), "var(--viz-2)"], ["hidden", t("Skryté otázky", "Hidden questions"), "var(--viz-3)"]];

function Tile({ label, value, sub, warn, onClick }) {
  if (onClick) return <button type="button" className={`od-tile od-click${warn ? " warn" : ""}`} onClick={onClick}><div className="od-v">{value}</div><div className="od-l">{label}</div>{sub && <div className="od-s">{sub}</div>}</button>;
  return <div className={`od-tile${warn ? " warn" : ""}`}><div className="od-v">{value}</div><div className="od-l">{label}</div>{sub && <div className="od-s">{sub}</div>}</div>;
}

function Legend() {
  return <div className="od-legend">{SERIES.map(([k, l, c]) => <span key={k}><i style={{ background: c }} />{l}</span>)}</div>;
}

/** Topics as horizontal stacked bars (cards, visible, hidden), with a hover tooltip. */
function TopicBars({ topics, lang, onOpen }) {
  const [tip, setTip] = useState(null);
  const max = Math.max(1, ...topics.map((x) => x.cards + x.visible + x.hidden));
  return (
    <div className="od-bars">
      {topics.map((tp) => (
        <button key={tp.oid} type="button" className="od-brow" onClick={() => onOpen?.(`topic/${tp.oid}`)} onMouseMove={(e) => setTip({ x: e.clientX, y: e.clientY, tp })} onMouseLeave={() => setTip(null)}>
          <span className="od-bl">{lsiText(tp.name, lang)}</span>
          <span className="od-track">{SERIES.map(([k, , c]) => tp[k] ? <span key={k} className="od-seg" style={{ width: `${(tp[k] / max) * 100}%`, background: c }} /> : null)}</span>
          <span className="od-bn">{tp.cards + tp.visible + tp.hidden}</span>
        </button>
      ))}
      {tip && <HoverTip x={tip.x} y={tip.y}><b>{lsiText(tip.tp.name, lang)}</b><div>{t(`${tip.tp.lessons} lekcí`, `${tip.tp.lessons} lessons`)}</div>{SERIES.map(([k, l]) => <div key={k}>{l}: {tip.tp[k]}</div>)}</HoverTip>}
    </div>
  );
}

function TypeBars({ types, onPick }) {
  const entries = Object.keys(QUESTION_LABEL).map((k) => [k, types[k] ?? 0]);
  const max = Math.max(1, ...entries.map(([, v]) => v));
  return (
    <div className="od-bars">
      {entries.map(([k, v]) => (
        <button key={k} type="button" className="od-brow" disabled={!v} onClick={() => onPick({ type: k })} title={t(`${k} ${QUESTION_LABEL[k]}: ${v} – zobrazit otázky`, `${k} ${QUESTION_LABEL[k]}: ${v} – show the questions`)}>
          <span className="od-bl"><span className="ct-kind question">{k}</span> {QUESTION_LABEL[k]}</span>
          <span className="od-track">{v > 0 && <span className="od-seg" style={{ width: `${(v / max) * 100}%`, background: "var(--viz-seq)" }} />}</span>
          <span className="od-bn">{v}</span>
        </button>
      ))}
    </div>
  );
}

function StateBar({ states }) {
  const total = Object.values(states).reduce((a, b) => a + b, 0) || 1;
  const list = STATE_ORDER.filter((s) => states[s]);
  return (
    <>
      <div className="od-state">{list.map((s) => <span key={s} className={`od-st st-${s}`} style={{ width: `${(states[s] / total) * 100}%` }} title={`${STATE_LABEL[s]}: ${states[s]}`} />)}</div>
      <div className="od-legend">{list.map((s) => <span key={s}><i className={`st-${s}`} />{STATE_LABEL[s]} {states[s]}</span>)}</div>
    </>
  );
}

function TestCards({ tests, topics, lang, onOpen }) {
  if (!tests.length) return <p className="mute">{t("Kurz zatím nemá testy. Přidejte je ve stromu kurzu (Testy → Přidat test) nebo požádejte agenta.", "The course has no tests yet. Add them in the course tree (Tests → Add test) or ask the agent.")}</p>;
  return (
    <div className="od-tests">
      {tests.map((te) => {
        const max = Math.max(1, ...Object.values(te.perTopic));
        return (
          <button key={te.oid} type="button" className="od-test" onClick={() => onOpen?.(`test/${te.oid}`)}>
            <div className="od-th"><span className={`ct-tk ${te.kind}`}>{KIND[te.kind]}</span><b>{lsiText(te.name, lang)}</b></div>
            <div className="mute">{te.limitType === "testLimit" ? t(`limit na test ${Math.round((te.maxDuration ?? 0) / 60)} min · až ${te.maxQuestionNumber} otázek`, `limit per test ${Math.round((te.maxDuration ?? 0) / 60)} min · up to ${te.maxQuestionNumber} questions`) : t(`limit na otázku · ${te.maxQuestionNumber} otázek · ${Math.round((te.maxDuration ?? 0) / 60)} min`, `limit per question · ${te.maxQuestionNumber} questions · ${Math.round((te.maxDuration ?? 0) / 60)} min`)}{te.minScoreToPass != null ? t(` · splnění ${te.minScoreToPass} %`, ` · pass ${te.minScoreToPass} %`) : ""}{te.hideTest ? t(" · skrytý", " · hidden") : ""}</div>
            <div className="od-mini">
              {topics.filter((tp) => te.perTopic[tp.oid]).map((tp) => (
                <div key={tp.oid} className="od-mrow" title={`${lsiText(tp.name, lang)}: ≈ ${te.perTopic[tp.oid].toFixed(1)}`}>
                  <span className="od-ml">{lsiText(tp.name, lang)}</span><span className="od-track"><span className="od-seg" style={{ width: `${(te.perTopic[tp.oid] / max) * 100}%`, background: "var(--viz-seq)" }} /></span><span className="od-bn">{te.perTopic[tp.oid].toFixed(1)}</span>
                </div>
              ))}
            </div>
            {te.lost > 0.05 && <div className="cm-warn">{t(`${Math.round(te.lost)} % testu nemá z čeho brát otázky`, `${Math.round(te.lost)} % of the test has no questions to draw from`)}</div>}
          </button>
        );
      })}
    </div>
  );
}

export default function OverviewDashboard({ dir, course, lang, revision, onOpen, onOpenItem, onOpenTests, onOpenReview }) {
  const [stats, setStats] = useState(null);
  const [review, setReview] = useState(null); // the totals of the review report (audit:report)
  const [browse, setBrowse] = useState(null);
  const [sources, setSources] = useState({});
  const [err, setErr] = useState(null);
  useEffect(() => {
    call("course:stats", dir).then(setStats, (e) => setErr(e.message));
    call("audit:report", dir).then((r) => setReview(r.totals), () => {});
    call("sources:list", dir).then((l) => setSources(Object.fromEntries(l.map((s) => [s.id, s.title]))), () => {});
  }, [dir, revision]);
  if (err) return <div className="cv-card cv-warn">{err}</div>;
  if (!stats) return <p className="mute">{t("Počítám přehled…", "Computing the overview…")}</p>;
  const s = stats.totals, kinds = stats.testsByKind;
  const testSub = Object.entries(kinds).map(([k, n]) => `${n}× ${KIND[k]}`).join(" · ");
  const issues = [...(course.testIssues?.course ?? [])];
  return (
    <div className="od">
      {browse && <QuestionBrowser dir={dir} lang={lang} initial={browse} onClose={() => setBrowse(null)} onEdit={(lessonOid, key) => { setBrowse(null); onOpenItem?.(lessonOid, key); }} />}
      <div className="od-tiles">
        <Tile label={t("Lekce", "Lessons")} value={s.lessons} sub={t(`${s.blocks} bloků · ${s.topics} témat`, `${s.blocks} blocks · ${s.topics} topics`)} />
        <Tile label={t("Kartičky", "Cards")} value={s.cards} />
        <Tile label={t("Otázky", "Questions")} value={s.questions} sub={t(`z toho ${s.hidden} skrytých`, `${s.hidden} hidden`)} onClick={() => setBrowse({})} />
        <Tile label={t("Testy", "Tests")} value={s.tests} sub={testSub || t("žádný", "none")} warn={!s.tests && s.lessons > 0} onClick={onOpenTests} />
        <Tile label={t("Materiály", "Materials")} value={s.sources} sub={stats.unsourced.length ? t(`${stats.unsourced.length} lekcí bez materiálu`, `${stats.unsourced.length} lessons without material`) : null} warn={stats.unsourced.length > 0 && s.sources > 0} />
        <Tile label={t("Zrevidováno", "Reviewed")} value={s.reviewable ? `${Math.round((s.reviewed / s.reviewable) * 100)} %` : "–"} sub={t(`${s.reviewed} z ${s.reviewable}`, `${s.reviewed} of ${s.reviewable}`)} />
        {review && <Tile label={t("Kontrola agentem", "Checked by the agent")} value={review.lessons ? `${Math.round((review.checked / review.lessons) * 100)} %` : "–"} sub={t(`${review.checked} z ${review.lessons} lekcí · ${review.open} otevřených nálezů`, `${review.checked} of ${review.lessons} lessons · ${review.open} open findings`)} warn={review.changed > 0 || review.open > 0} onClick={onOpenReview} />}
        <Tile label={t("Nezkoušené lekce", "Untested lessons")} value={stats.untested.length} warn={stats.untested.length > 0 && s.tests > 0} sub={t("v žádném testu", "in no test")} />
      </div>
      {issues.length > 0 && <div className="cv-card cv-warn tc-issues">{issues.map((x, i) => <div key={i} className={`tc-i ${x.severity}`}>{t(x.message.cs, x.message.en)}</div>)}</div>}
      <div className="od-grid">
        <section className="cv-card"><h3 className="od-h">{t("Obsah po tématech", "Content by topic")}</h3><Legend />{s.hidden > 0 && <button type="button" className="link od-hidlink" onClick={() => setBrowse({ hidden: true })}>{t(`Zobrazit skryté otázky (${s.hidden})`, `Show hidden questions (${s.hidden})`)}</button>}<TopicBars topics={stats.topics} lang={lang} onOpen={onOpen} /></section>
        <section className="cv-card"><h3 className="od-h">{t("Typy otázek", "Question types")}</h3><TypeBars types={stats.types} onPick={setBrowse} /><p className="mute od-p od-tip">{t("Kliknutím na typ zobrazíte jeho otázky.", "Click a type to see its questions.")}</p><h3 className="od-h">{t("Stavy kartiček a otázek", "States of cards and questions")}</h3><StateBar states={stats.states} /></section>
      </div>
      <section className="cv-card"><h3 className="od-h">{t("Testy kurzu", "Tests of the course")}</h3><p className="mute od-p">{t("Očekávaný počet otázek z každého tématu (odhad podle rozsahů a otázek v lekcích).", "Expected number of questions from each topic (estimated from the ranges and the questions in the lessons).")}</p><TestCards tests={stats.tests} topics={stats.topics} lang={lang} onOpen={onOpen} /></section>
      {stats.tests.length > 0 && <section className="cv-card"><h3 className="od-h">{t("Mapa pokrytí: lekce × testy", "Coverage map: lessons × tests")}</h3><CoverageMatrix stats={stats} lang={lang} onOpen={onOpen} sourcesById={sources} /></section>}
    </div>
  );
}
