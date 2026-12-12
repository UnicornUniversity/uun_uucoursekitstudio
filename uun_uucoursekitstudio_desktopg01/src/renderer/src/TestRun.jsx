// Try a test in the preview as a student would take it: the questions drawn by the rules of the test (course:drawTest — its ranges, the
// share of hidden questions, the mandatory questions), the time limit of the whole test counting down, one question after another,
// and at the end the score against the threshold of the test with every question marked right or wrong. "Draw again" makes a new run.
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { QuestionPreview } from "./ItemPreview.jsx";
import { TEST_KIND } from "./TestSlots.jsx";
import { t as tr, plural } from "@uun/uustudio-ui/i18n.js";

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, s % 60)).padStart(2, "0")}`;

export default function TestRun({ dir, oid, lang, onOpenTest, onBack }) {
  const [run, setRun] = useState(null); // the drawn test
  const [err, setErr] = useState("");
  const [i, setI] = useState(0);
  const [results, setResults] = useState({}); // index → true | false
  const [left, setLeft] = useState(null); // seconds of the whole test
  const [done, setDone] = useState(false);
  const [qLeft, setQLeft] = useState(null); // seconds of the current question (a test limited per question)
  const start = useCallback(() => {
    setRun(null); setErr(""); setI(0); setResults({}); setDone(false);
    call("course:drawTest", dir, oid).then((r) => { setRun(r); setLeft(r.limitType === "testLimit" && r.maxDuration ? r.maxDuration : null); }, (e) => setErr(e.message));
  }, [dir, oid]);
  useEffect(start, [start]);
  useEffect(() => {
    if (left == null || done) return;
    if (left <= 0) { setDone(true); return; }
    const id = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [left, done]);

  // a test limited per question: each question has its own time; when it runs out, the question counts as unanswered and the next one comes
  const perQuestion = run?.limitType === "questionLimit" ? run.questions[i]?.data?.timeLimit ?? null : null;
  useEffect(() => { setQLeft(perQuestion && !done ? perQuestion : null); }, [i, run, done]);
  useEffect(() => {
    if (qLeft == null || done || (run && i in results)) return;
    if (qLeft <= 0) { if (i + 1 >= run.questions.length) setDone(true); else setI(i + 1); return; }
    const id = setTimeout(() => setQLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [qLeft, done, results]);

  if (err) return <div className="cp-run"><p className="err">{err}</p></div>;
  if (!run) return <div className="cp-run"><p className="mute">{tr("Losuji otázky podle pravidel testu…", "Drawing questions by the rules of the test…")}</p></div>;
  const qs = run.questions, n = qs.length, answered = Object.keys(results).length, right = Object.values(results).filter(Boolean).length;
  const score = n ? Math.round((right * 100) / n) : 0, passed = run.minScoreToPass == null || score >= run.minScoreToPass;
  const head = (
    <div className="cp-run-head">
      <span className="cp-test-ico" aria-hidden="true">{run.kind === "finalTest" ? "★" : "✓"}</span>
      <div className="cp-test-t"><small>{TEST_KIND[run.kind] ?? "Test"} · {tr("zkušební průchod", "trial run")}</small><b>{lsiText(run.name, lang) || tr("(bez názvu)", "(untitled)")}</b>
        <span className="mute">{plural(n, ["otázka", "otázky", "otázek"], ["question", "questions"])}{run.maxQuestionNumber && n < run.maxQuestionNumber ? tr(` z ${run.maxQuestionNumber} (málo otázek v rozsazích)`, ` of ${run.maxQuestionNumber} (too few questions in the ranges)`) : ""}{run.minScoreToPass != null ? tr(` · splnění ${run.minScoreToPass} %`, ` · pass ${run.minScoreToPass} %`) : ""}</span></div>
      <span className="grow" />
      {qLeft != null && !done && !(i in results) && <span className={`cp-run-clock${qLeft < 10 ? " low" : ""}`} title={tr("Zbývající čas na tuto otázku", "Time left for this question")}><Ico name="clock" />{clock(qLeft)}</span>}
      {left != null && !done && <span className={`cp-run-clock${left < 60 ? " low" : ""}`} title={tr("Zbývající čas testu", "Time left for the test")}><Ico name="clock" />{clock(left)}</span>}
      {!done && <span className="cp-run-n">{Math.min(i + 1, n)} / {n}</span>}
    </div>
  );
  if (!n) return <div className="cp-run">{head}<div className="cv-card cv-warn">{tr("Podle pravidel testu nejde vylosovat žádnou otázku: rozsahy nemají otázky. Zkontrolujte test v editoru.", "No question can be drawn by the rules of the test: its ranges have no questions. Check the test in the editor.")}</div><div className="cp-run-act"><button type="button" onClick={() => onOpenTest(oid)}>{tr("Otevřít test v editoru", "Open the test in the editor")}</button></div></div>;

  if (done) return (
    <div className="cp-run">
      {head}
      <div className={`cv-card cp-run-res ${passed ? "ok" : "bad"}`}>
        <b className="cp-run-score">{score} %</b>
        <div><b>{passed ? tr("Splněno", "Passed") : tr("Nesplněno", "Not passed")}</b><span className="mute">{tr(`${right} z ${n} správně`, `${right} of ${n} right`)}{answered < n ? tr(` · ${n - answered} bez odpovědi`, ` · ${n - answered} unanswered`) : ""}{run.minScoreToFullStar != null && score >= run.minScoreToFullStar ? tr(" · plný počet hvězd", " · full stars") : ""}</span></div>
      </div>
      <div className="cp-run-act">
        <button type="button" className="quiet" onClick={onBack}>{tr("Zpět na kurz", "Back to the course")}</button>
        <span className="grow" />
        <button type="button" onClick={() => onOpenTest(oid)}>{tr("Otevřít test v editoru", "Open the test in the editor")}</button>
        <button type="button" className="primary" onClick={start}><Ico name="sync" />{tr("Losovat znovu", "Draw again")}</button>
      </div>
      <ol className="cp-run-list">
        {qs.map((q, k) => <li key={q.oid} className={results[k] === true ? "ok" : results[k] === false ? "bad" : "none"}><span aria-hidden="true">{results[k] === true ? "✓" : results[k] === false ? "✗" : "–"}</span><span className="cp-run-q">{q.data?.type} · {lsiText(q.data?.name, lang) || tr("(bez názvu)", "(untitled)")}{q.data?.hiddenQuestion ? <small className="mute"> · {tr("skrytá", "hidden")}</small> : null}</span></li>)}
      </ol>
    </div>
  );

  const q = qs[i];
  return (
    <div className="cp-run">
      {head}
      <div className="cp-run-bar" aria-hidden="true"><i style={{ width: `${(answered / n) * 100}%` }} /></div>
      <div className="cp-sheet ip-body uu5-content" key={`${q.oid}#${i}#${lang}`}>
        <QuestionPreview q={{ ...q.data, oid: q.oid }} dir={dir} lang={lang} exam onChecked={(ok) => setResults((r) => ({ ...r, [i]: ok }))} />
      </div>
      <div className="cp-run-act">
        <button type="button" className="quiet" onClick={() => setDone(true)}>{tr("Ukončit test", "End the test")}</button>
        <span className="grow" />
        <button type="button" className={i in results ? "primary" : ""} onClick={() => (i + 1 >= n ? setDone(true) : setI(i + 1))}>{i + 1 >= n ? tr("Vyhodnotit", "See the result") : i in results ? tr("Další otázka", "Next question") : tr("Přeskočit", "Skip")}</button>
      </div>
    </div>
  );
}
