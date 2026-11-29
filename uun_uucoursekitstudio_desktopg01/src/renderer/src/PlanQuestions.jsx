// The questions of the agent answered visually, as in uu5Mock Studio (planView.js renderQuestions: .plan-qs, .plan-q, .plan-opt …):
// options to pick (one, or several), "Jiné…" for an own answer, and a button that sends the answers so the agent updates the plan.
import React from "react";
import { t } from "./i18n.js";

/** `answers` { [id]: { choices: [label], other } }, `onChange(answers)`, `onSend()`. */
export default function PlanQuestions({ questions, answers = {}, onChange, onSend, busy, compact = false, readOnly = false }) {
  const done = questions.filter((q) => answers[q.id]?.choices?.length || answers[q.id]?.other?.trim()).length;
  const set = (id, a) => onChange({ ...answers, [id]: a });
  function pick(q, label) {
    const a = answers[q.id] ?? { choices: [], other: "" };
    if (q.multiSelect) set(q.id, { ...a, choices: a.choices.includes(label) ? a.choices.filter((c) => c !== label) : [...a.choices, label] });
    else set(q.id, { choices: a.choices[0] === label ? [] : [label], other: "" }); // one answer: picking clears "Jiné"
  }
  return (
    <div className={`plan-qs${compact ? " compact" : ""}`}>
      <div className="plan-qhead"><b>{t("Otázky agenta", "Agent's questions")}</b><span className="mute">{t(`${done} z ${questions.length} zodpovězeno`, `${done} of ${questions.length} answered`)}</span></div>
      {questions.map((q) => {
        const a = answers[q.id] ?? { choices: [], other: "" };
        return (
          <fieldset key={q.id} className="plan-q" disabled={readOnly}>
            <legend className="plan-ql">{q.header && <span className="qh">{q.header}</span>}{q.question}</legend>
            <div className="plan-opts" role={q.multiSelect ? "group" : "radiogroup"}>
              {q.options.map((o) => {
                const on = a.choices.includes(o.label);
                return (
                  <button key={o.label} type="button" role={q.multiSelect ? "checkbox" : "radio"} aria-checked={on} className={`plan-opt${on ? " on" : ""}`} onClick={() => pick(q, o.label)}>
                    <span className="ob" aria-hidden="true">{on ? "✓" : ""}</span>
                    <span className="ot"><b>{o.label}</b>{o.description && <small>{o.description}</small>}</span>
                  </button>
                );
              })}
            </div>
            <input className="plan-other field" placeholder={t("Jiné…", "Other…")} value={a.other ?? ""} onChange={(e) => set(q.id, { choices: q.multiSelect ? a.choices : [], other: e.target.value })} aria-label={t(`Jiná odpověď: ${q.question}`, `Other answer: ${q.question}`)} />
          </fieldset>
        );
      })}
      {!readOnly && <button type="button" className="pa-wide primary" disabled={busy || !done} onClick={onSend}>{t("Upravit plán podle odpovědí", "Update plan from answers")}</button>}
    </div>
  );
}
