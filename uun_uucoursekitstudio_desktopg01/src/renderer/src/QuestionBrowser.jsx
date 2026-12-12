// Browsing the questions of the course by type (and hidden or not): a list in the order of the course and the question as the student
// sees it, with the correct answer shown. Opened from the overview (a click on a question type or on hidden questions).
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Dialog, Ico } from "@uun/uustudio-ui/ui.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import { QuestionPreview } from "./ItemPreview.jsx";
import { QUESTION_LABEL } from "./editors.jsx";

export default function QuestionBrowser({ dir, lang, initial = {}, onClose, onEdit }) {
  const [type, setType] = useState(initial.type ?? "");
  const [hidden, setHidden] = useState(initial.hidden ?? null); // null = all, true = hidden only, false = visible only
  const [list, setList] = useState(null);
  const [cur, setCur] = useState(0);
  useEffect(() => {
    setList(null);
    call("course:questions", dir, { ...(type ? { type } : {}), ...(hidden != null ? { hidden } : {}) }).then((l) => { setList(l); setCur(0); }, () => setList([]));
  }, [dir, type, hidden]);
  useEffect(() => {
    const k = (e) => { if (!list?.length || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; if (e.key === "ArrowDown" || e.key === "j") { e.preventDefault(); setCur((c) => Math.min(list.length - 1, c + 1)); } if (e.key === "ArrowUp" || e.key === "k") { e.preventDefault(); setCur((c) => Math.max(0, c - 1)); } };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [list]);
  const q = list?.[cur];
  const title = type ? `${type} · ${QUESTION_LABEL[type]}` : t("Otázky kurzu", "Questions of the course");
  return (
    <Dialog boxId="qbrowse" title={title} onClose={onClose}>
      <div className="qb-bar">
        <select className="field" value={type} onChange={(e) => setType(e.target.value)} aria-label={t("Typ otázky", "Question type")}>
          <option value="">{t("Všechny typy", "All types")}</option>
          {Object.entries(QUESTION_LABEL).map(([k, l]) => <option key={k} value={k}>{k} · {l}</option>)}
        </select>
        <span className="ef-seg" role="radiogroup">
          {[[null, t("Všechny", "All")], [false, t("Viditelné", "Visible")], [true, t("Skryté", "Hidden")]].map(([v, l]) => <button key={String(v)} type="button" role="radio" aria-checked={hidden === v} onClick={() => setHidden(v)}>{l}</button>)}
        </span>
        <span className="mute">{list ? `${plural(list.length, ["otázka", "otázky", "otázek"], ["question", "questions"])} · ${t("↑↓ procházení", "↑↓ to browse")}` : t("Načítám…", "Loading…")}</span>
      </div>
      <div className="qb">
        <div className="qb-list" role="listbox">
          {list?.map((x, i) => (
            <button key={x.data.oid} type="button" role="option" aria-selected={i === cur} className={`qb-row${i === cur ? " on" : ""}`} onClick={() => setCur(i)}>
              <span className="ct-kind question">{x.data.type}</span>
              {x.data.hiddenQuestion && <span className="ct-hid" title={t("Skrytá otázka", "Hidden question")}><Ico name="hidden" /></span>}
              <span className="qb-name">{lsiText(x.data.name, lang) || t("(bez názvu)", "(untitled)")}<small>{lsiText(x.topicName, lang)} › {lsiText(x.lessonName, lang)}</small></span>
            </button>
          ))}
          {list && !list.length && <p className="mute">{t("Žádná otázka tohoto typu.", "No question of this type.")}</p>}
        </div>
        <div className="qb-view">
          {q && (
            <>
              <div className="qb-head">
                <b>{lsiText(q.data.name, lang)}</b>
                <span className="grow" />
                <button type="button" onClick={() => onEdit(q.lessonOid, `question/${q.data.oid}`)}>{t("Upravit", "Edit")}</button>
              </div>
              <div className="ip-body uu5-content qb-prev" key={`${q.data.oid}#${lang}`}><QuestionPreview q={q.data} dir={dir} lang={lang} reveal /></div>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}
