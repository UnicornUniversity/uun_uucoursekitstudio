// The ranges of a test (priorityRanges, 1–10): from–to lesson, the share of the test, the share of hidden questions, picked questions.
// Each range shows how many questions the test takes from it and how many visible and hidden questions its lessons hold.
import React from "react";
import { useState } from "uu5g05";
import { lsiText } from "./api.js";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";

const lessonLabel = (l, lang) => `${lsiText(l.topicName, lang)} › ${lsiText(l.name, lang)}`;

function Need({ need, have, label }) {
  const bad = need > have, thin = !bad && need > 0 && have < need * 2;
  return <span className={`tr-need${bad ? " bad" : thin ? " thin" : ""}`} title={t("potřeba / k dispozici", "needed / available")}>{label} {need}/{have}</span>;
}

function QuestionPick({ label, value = [], options, onChange, lang }) {
  const [open, setOpen] = useState(false);
  const toggle = (oid) => onChange(value.includes(oid) ? value.filter((x) => x !== oid) : value.length >= 10 ? value : [...value, oid]);
  return (
    <div className="tr-pick">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}><Ico name={open ? "chevD" : "chevR"} />{label} ({value.length}/10)</button>
      {open && (
        <div className="tr-qlist">
          {options.length === 0 && <span className="mute">{t("V rozsahu nejsou otázky.", "No questions in the range.")}</span>}
          {options.map(([oid, q]) => (
            <label key={oid} className="tr-q">
              <input type="checkbox" checked={value.includes(oid)} onChange={() => toggle(oid)} disabled={!value.includes(oid) && value.length >= 10} />
              <span className="ct-kind question">{q.type}</span>{q.hidden && <span className="tr-hid" title={t("Skrytá otázka", "Hidden question")}>{t("skrytá", "hidden")}</span>}
              <span>{lsiText(q.name, lang) || t("(bez názvu)", "(untitled)")}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

export default function TestRangesEditor({ test, info, lang, evaluate, onChange, onAuto }) {
  const ranges = test.priorityRanges ?? [];
  const order = info?.order ?? [];
  const opts = [[null, "—"], ...order.map((l) => [l.oid, lessonLabel(l, lang)])];
  const sum = ranges.reduce((s, r) => s + (r.priority ?? 0), 0);
  const set = (i, patch) => onChange(ranges.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const add = () => onChange([...ranges, { label: null, startPoint: null, endPoint: null, priority: Math.max(0, 100 - sum), mandatoryQuestionList: [], questionList: [], shuffleQuestions: true, hiddenQuestionsShare: ranges[0]?.hiddenQuestionsShare ?? null }]);
  const remove = (i) => onChange(ranges.filter((_, j) => j !== i));
  const questionsIn = (i) => {
    const lessons = new Set(info?.ranges?.[i]?.lessons ?? []);
    return Object.entries(info?.questions ?? {}).filter(([, q]) => q.lessons.some((l) => lessons.has(l)));
  };
  return (
    <div className="tr">
      <p className="ef-help">{t("Rozsah = souvislý úsek lekcí kurzu. Podíl říká, kolik % otázek testu z něj pochází (součet 100 %). Skryté otázky student v lekcích nevidí – podíl skrytých určuje, kolik % otázek rozsahu jsou skryté.", "A range = a continuous run of lessons. The share says what % of the test's questions come from it (sum 100 %). Students never see hidden questions in lessons – the hidden share sets what % of the range's questions are hidden.")}</p>
      {ranges.map((r, i) => {
        const ri = info?.ranges?.[i];
        return (
          <div key={i} className="tr-row cv-card">
            <div className="tr-head">
              <b>{t(`Rozsah ${i + 1}`, `Range ${i + 1}`)}</b>
              <input className="field tr-label" placeholder={t("Popisek (nepovinný)", "Label (optional)")} value={r.label?.[lang] ?? ""} onChange={(e) => set(i, { label: e.target.value ? { ...(r.label ?? {}), [lang]: e.target.value } : null })} />
              <span className="grow" />
              {ri && <><Need need={ri.need.visible} have={ri.pool.visible} label={t("viditelné", "visible")} /><Need need={ri.need.hidden} have={ri.pool.hidden} label={t("skryté", "hidden")} /></>}
              <button type="button" className="icon" disabled={ranges.length <= 1} onClick={() => remove(i)} title={t("Odebrat rozsah", "Remove range")}><Ico name="trash" /></button>
            </div>
            <div className="tr-grid">
              <label className="ef"><span className="ef-label">{t("Od lekce", "From lesson")}</span><select className="field" value={r.startPoint ?? ""} onChange={(e) => set(i, { startPoint: e.target.value || null })}>{opts.map(([v, l]) => <option key={String(v)} value={v ?? ""}>{l}</option>)}</select></label>
              <label className="ef"><span className="ef-label">{t("Do lekce", "To lesson")}</span><select className="field" value={r.endPoint ?? ""} onChange={(e) => set(i, { endPoint: e.target.value || null })}>{opts.map(([v, l]) => <option key={String(v)} value={v ?? ""}>{l}</option>)}</select></label>
              <label className="ef"><span className="ef-label">{t("Podíl testu (%)", "Share of test (%)")}</span><input className="field" type="number" min={0} max={100} value={r.priority ?? ""} onChange={(e) => set(i, { priority: e.target.value === "" ? null : Number(e.target.value) })} /></label>
              <label className="ef"><span className="ef-label">{t("Skryté otázky (%)", "Hidden questions (%)")}</span><input className="field" type="number" min={0} max={100} value={r.hiddenQuestionsShare ?? ""} placeholder="0" onChange={(e) => set(i, { hiddenQuestionsShare: e.target.value === "" || e.target.value === "0" ? null : Number(e.target.value) })} /></label>
              {evaluate && <label className="ef"><span className="ef-label">{t("Minimum ke splnění (%)", "Minimum to pass (%)")}</span><input className="field" type="number" min={1} max={100} value={r.minScoreToPass ?? ""} onChange={(e) => set(i, { minScoreToPass: e.target.value === "" ? null : Number(e.target.value) })} /></label>}
              {evaluate && <label className="ef"><span className="ef-label">{t("Minimum na výbornou (%)", "Minimum for excellent (%)")}</span><input className="field" type="number" min={1} max={100} value={r.minScoreToFullStar ?? ""} onChange={(e) => set(i, { minScoreToFullStar: e.target.value === "" ? null : Number(e.target.value) })} /></label>}
            </div>
            <div className="tr-foot">
              {ri && <span className="mute">{t(`${ri.lessons.length} lekcí · test z rozsahu bere ${ri.need.total} otázek`, `${ri.lessons.length} lessons · the test takes ${ri.need.total} questions from the range`)}</span>}
              <label className="tr-inl"><input type="checkbox" checked={r.shuffleQuestions !== false} onChange={(e) => set(i, { shuffleQuestions: e.target.checked })} />{t("Míchat otázky", "Shuffle questions")}</label>
            </div>
            <QuestionPick label={t("Povinné otázky", "Mandatory questions")} value={r.mandatoryQuestionList} options={questionsIn(i)} lang={lang} onChange={(v) => set(i, { mandatoryQuestionList: v })} />
            <QuestionPick label={t("Vybrané otázky (jen z nich)", "Selected questions (only these)")} value={r.questionList} options={questionsIn(i)} lang={lang} onChange={(v) => set(i, { questionList: v })} />
          </div>
        );
      })}
      <div className="tr-bar">
        <button type="button" disabled={ranges.length >= 10} onClick={add}><Ico name="plus" />{t("Přidat rozsah", "Add range")}</button>
        {onAuto && <button type="button" onClick={onAuto} title={t("Rozdělit lekce testu na rozsahy po tématech, podíly podle počtu otázek", "Split the lessons of the test into ranges by topics, shares by the number of questions")}>{t("Rozdělit po tématech", "Split by topics")}</button>}
        <span className="grow" />
        <span className={`tr-sum${sum === 100 ? "" : " bad"}`}>{t(`Součet podílů: ${sum} %`, `Sum of shares: ${sum} %`)}</span>
      </div>
    </div>
  );
}
