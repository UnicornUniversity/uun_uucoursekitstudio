// The coverage of the course by its tests: lessons (grouped by topics) × tests, each cell the expected share of the test's questions
// taken from the lesson (an estimate from the ranges and the pools of questions), with the study materials of each lesson.
// Colouring: the share in the test, or the open findings of the review / the success of the persona when they exist.
import React from "react";
import { useState } from "uu5g05";
import { lsiText } from "./api.js";
import { t } from "@uun/uustudio-ui/i18n.js";
import { HoverTip } from "@uun/uustudio-ui/ui.jsx";

const KIND = { checkpoint: t("Checkpoint", "Checkpoint"), finalTest: t("Závěrečný", "Final"), trialTest: t("Zkušební", "Trial"), exam: t("Zkouška", "Exam"), other: t("Test", "Test") };
const pct = (v) => (v >= 9.95 ? Math.round(v) : v >= 0.05 ? v.toFixed(1) : "0");

export default function CoverageMatrix({ stats, lang, onOpen, sourcesById = {} }) {
  const [mode, setMode] = useState("share");
  const [tip, setTip] = useState(null);
  const [testSel, setTestSel] = useState(null);
  if (!stats) return null;
  const tests = stats.tests;
  const hasFindings = stats.lessons.some((l) => l.findings != null), hasPersona = stats.lessons.some((l) => l.success != null);
  const max = Math.max(1, ...tests.flatMap((te) => Object.values(te.shares).map((s) => s.total)));
  const cellStyle = (te, l) => {
    const s = te.shares[l.oid]?.total ?? 0;
    if (!s) return {};
    if (mode === "findings" && l.findings) return { background: `color-mix(in srgb, var(--viz-bad) ${Math.min(80, 15 + l.findings * 12)}%, transparent)` };
    if (mode === "persona" && l.success != null) return { background: `color-mix(in srgb, ${l.success < 0.5 ? "var(--viz-bad)" : "var(--viz-seq)"} ${Math.round(20 + 50 * (l.success < 0.5 ? 1 - l.success : l.success))}%, transparent)` };
    return { background: `color-mix(in srgb, var(--viz-seq) ${Math.round(12 + (68 * s) / max)}%, transparent)` };
  };
  const topics = stats.topics.map((tp) => ({ ...tp, lessons: stats.lessons.filter((l) => l.topicOid === tp.oid) }));
  const sel = tests.find((x) => x.oid === testSel);
  return (
    <div className="cm">
      <div className="cm-bar">
        <span className="ef-label">{t("Barvy buněk", "Cell colours")}</span>
        <span className="ef-seg" role="radiogroup">
          <button type="button" role="radio" aria-checked={mode === "share"} onClick={() => setMode("share")}>{t("Podíl v testu", "Share in test")}</button>
          <button type="button" role="radio" aria-checked={mode === "findings"} disabled={!hasFindings} title={hasFindings ? "" : t("Zatím neproběhla věcná revize", "No fact review yet")} onClick={() => setMode("findings")}>{t("Nálezy revize", "Review findings")}</button>
          <button type="button" role="radio" aria-checked={mode === "persona"} disabled={!hasPersona} title={hasPersona ? "" : t("Zatím neproběhl test personou", "No persona test yet")} onClick={() => setMode("persona")}>{t("Úspěšnost persony", "Persona success")}</button>
        </span>
        <span className="mute cm-note">{t("Podíl je odhad: rozsah testu se rozdělí mezi lekce podle počtu jejich viditelných a skrytých otázek.", "The share is an estimate: a test range is split over its lessons by their visible and hidden questions.")}</span>
      </div>
      <div className="cm-scroll">
        <table className="cm-t">
          <thead>
            <tr>
              <th className="cm-lesson cm-hl">{t("Lekce", "Lesson")}</th>
              <th className="cm-hn" title={t("Studijní materiály lekce", "Study materials of the lesson")}>{t("Mat.", "Mat.")}</th>
              <th className="cm-hn" title={t("Viditelné + skryté otázky", "Visible + hidden questions")}>{t("Otázky", "Qs")}</th>
              {tests.map((te) => (
                <th key={te.oid} className={`cm-test${testSel === te.oid ? " on" : ""}`}>
                  <button type="button" onClick={() => setTestSel(testSel === te.oid ? null : te.oid)} title={`${KIND[te.kind]}: ${lsiText(te.name, lang)}${te.maxQuestionNumber ? t(` · ${te.maxQuestionNumber} otázek`, ` · ${te.maxQuestionNumber} questions`) : ""}`}>
                    <span className={`cm-kind ${te.kind}`}>{KIND[te.kind]}</span>
                    <span className="cm-tn">{lsiText(te.name, lang) || t("(bez názvu)", "(untitled)")}</span>
                  </button>
                </th>
              ))}
              <th className="cm-hn" title={t("Kolik testů lekci zkouší", "How many tests examine the lesson")}>{t("Testů", "Tests")}</th>
            </tr>
          </thead>
          <tbody>
            {topics.map((tp) => (
              <React.Fragment key={tp.oid}>
                {/* the topic: its name, then under each test the expected number of its questions from the topic (in the test's own column) */}
                <tr className="cm-topic">
                  <td className="cm-lesson"><button type="button" className="link" onClick={() => onOpen?.(`topic/${tp.oid}`)}>{lsiText(tp.name, lang)}</button></td>
                  <td /><td />
                  {tests.map((te) => <td key={te.oid} className={`cm-tq${testSel === te.oid ? " on" : ""}`} title={t(`${lsiText(te.name, lang)}: z tématu ≈ ${(te.perTopic[tp.oid] ?? 0).toFixed(1)} otázek`, `${lsiText(te.name, lang)}: ≈ ${(te.perTopic[tp.oid] ?? 0).toFixed(1)} questions from the topic`)}>{te.perTopic[tp.oid] ? `≈ ${te.perTopic[tp.oid].toFixed(1)} ${t("ot.", "q")}` : ""}</td>)}
                  <td />
                </tr>
                {tp.lessons.map((l) => (
                  <tr key={l.oid} className={stats.testedBy[l.oid] ? "" : "cm-untested"}>
                    <td className="cm-lesson"><button type="button" className="link" onClick={() => onOpen?.(`lesson/${l.oid}`)}>{lsiText(l.name, lang)}</button></td>
                    <td className={l.sources.length ? "cm-n" : "cm-n cm-miss"} title={l.sources.map((id) => sourcesById[id] ?? id).join("\n") || t("Lekce nemá studijní materiál", "The lesson has no study material")}>{l.sources.length || "–"}</td>
                    <td className="cm-n">{l.visible}{l.hidden ? <span className="cm-h"> +{l.hidden}</span> : null}</td>
                    {tests.map((te) => {
                      const s = te.shares[l.oid];
                      return (
                        <td key={te.oid} className={`cm-c${testSel === te.oid ? " on" : ""}`} style={cellStyle(te, l)}
                          onMouseEnter={(e) => s && setTip({ x: e.clientX, y: e.clientY, te, l, s })} onMouseLeave={() => setTip(null)}>
                          {s ? `${pct(s.total)} %` : ""}
                        </td>
                      );
                    })}
                    <td className={`cm-n${stats.testedBy[l.oid] ? "" : " cm-miss"}`}>{stats.testedBy[l.oid] || "0"}</td>
                  </tr>
                ))}
              </React.Fragment>
            ))}
            <tr className="cm-sum">
              <td className="cm-lesson">{t("Bez poolu (ztraceno)", "No pool (lost)")}</td><td /><td />
              {tests.map((te) => <td key={te.oid} className={`cm-n${te.lost > 0.05 ? " cm-miss" : ""}`}>{te.lost > 0.05 ? `${pct(te.lost)} %` : "–"}</td>)}
              <td />
            </tr>
          </tbody>
        </table>
      </div>
      {tip && (
        <HoverTip x={tip.x} y={tip.y}>
          <b>{lsiText(tip.l.name, lang)}</b> · {lsiText(tip.te.name, lang)}
          <div>{t(`Podíl v testu ${pct(tip.s.total)} % ≈ ${((tip.s.total * tip.te.maxQuestionNumber) / 100).toFixed(1)} otázek`, `Share ${pct(tip.s.total)} % ≈ ${((tip.s.total * tip.te.maxQuestionNumber) / 100).toFixed(1)} questions`)}</div>
          {tip.s.hidden > 0 && <div className="mute">{t(`z toho skryté ${pct(tip.s.hidden)} %`, `hidden ${pct(tip.s.hidden)} %`)}</div>}
          {tip.l.findings != null && <div className="mute">{t(`Otevřené nálezy revize: ${tip.l.findings}`, `Open review findings: ${tip.l.findings}`)}</div>}
          {tip.l.success != null && <div className="mute">{t(`Úspěšnost persony po studiu: ${Math.round(tip.l.success * 100)} %`, `Persona success after studying: ${Math.round(tip.l.success * 100)} %`)}</div>}
        </HoverTip>
      )}
      {sel && (
        <div className="cv-card cm-detail">
          <b>{lsiText(sel.name, lang)}</b>
          <div className="mute">{t(`Z čeho test zkouší (váha = podíl otázek testu z lekcí, které materiál pokrývá):`, `What the test draws from (weight = share of the test's questions from lessons the material covers):`)}</div>
          {sel.sources.length ? (
            <ul className="cm-src">{sel.sources.map((s) => <li key={s.id}><span className="cm-w"><span style={{ width: `${Math.min(100, s.weight)}%` }} /></span>{s.title} <span className="mute">{pct(s.weight)} %</span></li>)}</ul>
          ) : <div className="mute">{t("Lekce testu nemají přiřazené materiály (záložka Materiály → pokrytí lekcí).", "The lessons of the test have no materials (Materials tab → lesson coverage).")}</div>}
          {sel.unsourced > 0.05 && <div className="cm-warn">{t(`${pct(sel.unsourced)} % otázek testu je z lekcí bez studijního materiálu.`, `${pct(sel.unsourced)} % of the test's questions come from lessons without study material.`)}</div>}
          <button type="button" onClick={() => onOpen?.(`test/${sel.oid}`)}>{t("Otevřít test", "Open test")}</button>
        </div>
      )}
    </div>
  );
}
