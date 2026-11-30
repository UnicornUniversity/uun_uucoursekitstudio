// The preview of a knowledge card or a question as a student meets it in the lesson: the rendered uu5strings, the answers to pick
// (shuffled, as uuCourseKit shows them), "Check" with the feedback of the question. It works on the editor's draft, so unsaved
// changes are seen too.
import React from "react";
import { useState, useEffect, useMemo } from "uu5g05";
import { call } from "./api.js";
import { Dialog, Ico } from "./ui.jsx";
import { Uu5Preview, getLsi } from "./fields.jsx";
import { t } from "./i18n.js";

/** A stable shuffle of 0..n-1 (the same order while the dialog is open; a new one with "Again"). */
function shuffled(n, seed) {
  const idx = Array.from({ length: n }, (_, i) => i);
  let s = seed;
  for (let i = n - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor((s / 233280) * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return idx;
}
const U = ({ v, lang }) => <Uu5Preview text={getLsi(v, lang)} bare />;
const plainText = (v, lang) => getLsi(v, lang).replace(/<[^>]+>/g, "").trim();

function AnswerPicture({ dir, qOid, answer, lang }) {
  const [url, setUrl] = useState(null);
  const local = answer?.imageFile?.[lang], remote = answer?.imageOid?.[lang];
  useEffect(() => {
    let live = true;
    const p = local ? call("assets:read", dir, local) : remote ? call("assets:remote", dir, "question", qOid, remote) : null;
    p?.then((u) => live && setUrl(u), () => {});
    return () => { live = false; };
  }, [dir, qOid, local, remote]);
  return url ? <img src={url} alt={plainText(answer.desc, lang)} /> : <span className="mute">{local || remote ? t("Načítám…", "Loading…") : t("Bez obrázku", "No picture")}</span>;
}

/**
 * The pieces of a task around its gaps ($1…$n). A task of plain text with simple formatting is cut as uu5string; a task wrapped in bricks
 * (Uu5Bricks.Section, a rich text block…) cannot be cut inside a tag, so its text is cut instead: [{ text, uu5 }].
 */
const TAG = /<\/?[A-Za-z][\w.]*(?:\s+[\w-]+(?:=(?:'[^']*'|"(?:\\.|[^"\\])*"|[^\s>]+))?)*\s*\/?>/g;
/** The text of a uu5string with bricks: every tag goes (with its attributes, even a style with ">" in it), nested uu5String texts stay. */
function richText(s) {
  return String(s ?? "").replace(TAG, (tag) => {
    const inner = [...tag.matchAll(/uu5String="((?:\\.|[^"\\])*)"/g)].map((m) => richText(m[1].replace(/\\"/g, '"'))).join(" ");
    return inner ? ` ${inner} ` : " ";
  }).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}
function gapParts(task, lang, re) {
  const raw = String(getLsi(task, lang)).replace(/^<uu5string\s*\/>/, "");
  if (!/<[A-Z][\w.]*[\s/>]/.test(raw)) return raw.split(re).map((p) => ({ text: p, uu5: true }));
  return richText(raw).split(re).map((p) => ({ text: p, uu5: false }));
}
const GapText = ({ part }) => (part.uu5 ? <Uu5Preview text={`<uu5string/>${part.text}`} bare inline /> : part.text);

/** Task with $1…$n replaced by selects (T01, T09). */
function Cloze({ task, options, picks, setPick, checked, lang, seed }) {
  const parts = gapParts(task, lang, /(\$\d+)/);
  return (
    <div className="ip-cloze">
      {parts.map((part, i) => {
        const p = part.text, m = /^\$(\d+)$/.exec(p);
        if (!m) return p ? <span key={i}><GapText part={part} /></span> : null;
        const g = Number(m[1]) - 1, opts = options[g] ?? [];
        const order = shuffled(opts.length, seed + g);
        const state = checked ? (picks[g] === 0 ? "ok" : "bad") : "";
        return (
          <select key={i} className={`ip-gap ${state}`} value={picks[g] ?? ""} disabled={checked} onChange={(e) => setPick(g, Number(e.target.value))} aria-label={t(`Mezera ${g + 1}`, `Gap ${g + 1}`)}>
            <option value="" disabled>…</option>
            {order.map((o) => <option key={o} value={o}>{plainText(opts[o], lang)}</option>)}
          </select>
        );
      })}
    </div>
  );
}

function QuestionBody({ q, dir, lang, seed, answer, setAnswer, checked }) {
  const al = q.answerList ?? [];
  const order = useMemo(() => shuffled(al.length, seed), [al.length, seed]);
  const correctSet = new Set(q.type === "T03" || q.type === "T05" ? q.correctAnswerIndexList ?? [] : [0]);
  const mark = (i, picked) => (!checked ? "" : correctSet.has(i) ? "ok" : picked ? "bad" : "");
  switch (q.type) {
    case "T01": {
      // as uuCourseKit shows it: an empty box in the sentence, the options as tiles below; a picked option fills the box
      const parts = gapParts(q.task, lang, /(\$1)/);
      return (
        <>
          <div className="ip-cloze ip-task">
            {parts.map((part, i) => (part.text === "$1"
              ? <span key={i} className={`ip-slot ${answer != null ? "full" : ""} ${checked ? (answer === 0 ? "ok" : "bad") : ""}`} aria-label={t("Mezera", "Gap")}>{answer != null ? plainText(al[answer], lang) : "\u00a0"}</span>
              : part.text ? <span key={i}><GapText part={part} /></span> : null))}
          </div>
          <div className={`ip-answers ${q.answersInOneColumn ? "one" : ""}`}>
            {order.map((i) => (
              <button key={i} type="button" className={`ip-ans ip-opt ${answer === i ? "on" : ""} ${mark(i, answer === i)}`} disabled={checked} aria-pressed={answer === i} onClick={() => setAnswer(answer === i ? null : i)}>
                <U v={al[i]} lang={lang} />
              </button>
            ))}
          </div>
        </>
      );
    }
    case "T09": return <Cloze task={q.task} options={al} picks={answer ?? []} setPick={(g, v) => { const a = [...(answer ?? [])]; a[g] = v; setAnswer(a); }} checked={checked} lang={lang} seed={seed} />;
    case "T02": case "T03": {
      const multi = q.type === "T03", sel = new Set(multi ? answer ?? [] : answer != null ? [answer] : []);
      return (
        <div className={`ip-answers ${q.answersInOneColumn ? "one" : ""}`}>
          {order.map((i) => (
            <label key={i} className={`ip-ans ${sel.has(i) ? "on" : ""} ${mark(i, sel.has(i))}`}>
              <input type={multi ? "checkbox" : "radio"} name="ip" checked={sel.has(i)} disabled={checked} onChange={() => setAnswer(multi ? (sel.has(i) ? [...sel].filter((x) => x !== i) : [...sel, i]) : i)} />
              <U v={al[i]} lang={lang} />
            </label>
          ))}
        </div>
      );
    }
    case "T04": case "T05": {
      const multi = q.type === "T05", sel = new Set(multi ? answer ?? [] : answer != null ? [answer] : []);
      return (
        <div className="ip-images">
          {order.map((i) => (
            <button key={i} type="button" className={`ip-img ${sel.has(i) ? "on" : ""} ${mark(i, sel.has(i))} ${q.fillImages ? "fill" : ""}`} disabled={checked} aria-pressed={sel.has(i)}
              onClick={() => setAnswer(multi ? (sel.has(i) ? [...sel].filter((x) => x !== i) : [...sel, i]) : i)}>
              <AnswerPicture dir={dir} qOid={q.oid} answer={al[i]} lang={lang} />
              {plainText(al[i]?.desc, lang) && <span className="ip-img-d"><U v={al[i].desc} lang={lang} /></span>}
            </button>
          ))}
        </div>
      );
    }
    case "T06": {
      const cols = al[0]?.length ?? 2;
      const others = Array.from({ length: cols - 1 }, (_, c) => shuffled(al.length, seed + 7 * (c + 1)));
      const picks = answer ?? {};
      return (
        <div className="ip-pairs">
          {al.map((row, r) => (
            <div key={r} className="ip-pair">
              <div className="ip-cell"><U v={row[0]} lang={lang} /></div>
              {others.map((ord, c) => {
                const k = `${r}:${c + 1}`, v = picks[k];
                return (
                  <select key={c} className={`ip-gap ${checked ? (v === r ? "ok" : "bad") : ""}`} value={v ?? ""} disabled={checked} onChange={(e) => setAnswer({ ...picks, [k]: Number(e.target.value) })}>
                    <option value="" disabled>{t("Vyberte…", "Choose…")}</option>
                    {ord.map((o) => <option key={o} value={o}>{plainText(al[o][c + 1], lang)}</option>)}
                  </select>
                );
              })}
            </div>
          ))}
        </div>
      );
    }
    case "T07": {
      const list = answer ?? order;
      const move = (i, d) => { const l = [...list]; const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; setAnswer(l); };
      const label = (i) => (q.labelAnswers === "numbers" ? `${i + 1}.` : q.labelAnswers === "letters" ? `${String.fromCharCode(65 + i)})` : null);
      return (
        <div className={`ip-order ${q.horizontal ? "h" : ""}`}>
          {list.map((a, i) => (
            <div key={a} className={`ip-ord ${checked ? (a === i ? "ok" : "bad") : ""}`}>
              {label(i) && <span className="mute">{label(i)}</span>}
              <U v={al[a]} lang={lang} />
              {!checked && <span className="ip-ord-t"><button type="button" className="icon" aria-label={t("Posunout dříve", "Move earlier")} disabled={i === 0} onClick={() => move(i, -1)}>{q.horizontal ? "←" : "↑"}</button><button type="button" className="icon" aria-label={t("Posunout později", "Move later")} disabled={i === list.length - 1} onClick={() => move(i, 1)}>{q.horizontal ? "→" : "↓"}</button></span>}
            </div>
          ))}
        </div>
      );
    }
    case "T08": {
      const look = q.answerType ?? "text";
      const yesNo = /^(cs|sk)/.test(lang ?? "") ? ["Pravda", "Nepravda"] : ["True", "False"]; // in the language of the course, as the student sees it
      const L = { text: yesNo, icon: ["✓", "✕"], emoticon: ["🙂", "🙁"] }[look] ?? yesNo;
      return (
        <div className="ip-yesno">
          {[true, false].map((v, i) => (
            <button key={String(v)} type="button" className={`ip-yn ${answer === v ? "on" : ""} ${checked ? (q.correctAnswer === v ? "ok" : answer === v ? "bad" : "") : ""}`} disabled={checked} aria-pressed={answer === v} onClick={() => setAnswer(v)}>{L[i]}</button>
          ))}
        </div>
      );
    }
    default: return <p className="mute">{t(`Náhled pro typ ${q.type} zatím neumím.`, `Preview of type ${q.type} isn’t available yet.`)}</p>;
  }
}

function isCorrect(q, a) {
  const al = q.answerList ?? [];
  switch (q.type) {
    case "T01": case "T02": case "T04": return a === 0;
    case "T03": case "T05": { const c = [...(q.correctAnswerIndexList ?? [])].sort().join(); return [...(a ?? [])].sort().join() === c; }
    case "T09": return al.every((_, g) => (a ?? [])[g] === 0);
    case "T06": return al.every((row, r) => row.slice(1).every((_, c) => a?.[`${r}:${c + 1}`] === r));
    case "T07": return (a ?? []).every((x, i) => x === i) && (a ?? []).length === al.length;
    case "T08": return a === q.correctAnswer;
    default: return false;
  }
}
const answered = (q, a) => (q.type === "T07" ? true : Array.isArray(a) ? a.some((x) => x != null) : a != null && (typeof a !== "object" || Object.keys(a).length > 0));

/** The right answer of a question in the shape of a student's answer (shown marked as checked). */
function solutionOf(q) {
  const al = q.answerList ?? [];
  switch (q.type) {
    case "T01": case "T02": case "T04": return 0;
    case "T03": case "T05": return [...(q.correctAnswerIndexList ?? [])];
    case "T09": return al.map(() => 0);
    case "T06": return Object.fromEntries(al.flatMap((row, r) => row.slice(1).map((_, c) => [`${r}:${c + 1}`, r])));
    case "T07": return al.map((_, i) => i);
    case "T08": return q.correctAnswer;
    default: return null;
  }
}

/** `reveal`: open with the right answer marked (the review), the author can still try it. */
/** `exam`: a question of a test run — no answer key and no second try; `onChecked(ok)` tells the test how it went. */
export function QuestionPreview({ q, dir, lang, reveal = false, exam = false, onChecked }) {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1000) + 1);
  const [answer, setAnswer] = useState(null);
  const [checked, setChecked] = useState(false);
  const [showKey, setShowKey] = useState(reveal);
  const ok = checked && isCorrect(q, q.type === "T07" ? answer ?? shuffled((q.answerList ?? []).length, seed) : answer);
  const again = () => { setAnswer(null); setChecked(false); setShowKey(false); setSeed((s) => s + 1); };
  const gaps = q.type === "T01" || q.type === "T09";
  return (
    <div className="ip-q">
      {plainText(q.instruction, lang) && <div className="ip-instr"><U v={q.instruction} lang={lang} /></div>}
      {!gaps && <div className="ip-task"><U v={q.task} lang={lang} /></div>}
      {showKey
        ? <QuestionBody q={q} dir={dir} lang={lang} seed={seed} answer={solutionOf(q)} setAnswer={() => {}} checked />
        : <QuestionBody q={q} dir={dir} lang={lang} seed={seed} answer={answer} setAnswer={setAnswer} checked={checked} />}
      {showKey && (plainText(q.successFeedback, lang) || plainText(q.errorFeedback, lang)) && (
        <div className="ip-fbs">
          {plainText(q.successFeedback, lang) && <div className="ip-fb ok"><b>{t("Zpětná vazba – správně", "Feedback – correct")}</b><U v={q.successFeedback} lang={lang} /></div>}
          {plainText(q.errorFeedback, lang) && <div className="ip-fb bad"><b>{t("Zpětná vazba – špatně", "Feedback – wrong")}</b><U v={q.errorFeedback} lang={lang} /></div>}
        </div>
      )}
      {!showKey && checked && (
        <div className={`ip-fb ${ok ? "ok" : "bad"}`}>
          <b>{ok ? t("Správně", "Correct") : t("Špatně", "Wrong")}</b>
          {plainText(ok ? q.successFeedback : q.errorFeedback, lang) && <U v={ok ? q.successFeedback : q.errorFeedback} lang={lang} />}
        </div>
      )}
      <div className="ip-actions">
        {showKey ? <span className="ip-keynote">{t("Vyznačena správná odpověď", "The right answer is marked")}</span> : q.timeLimit ? <span className="mute">{t(`Časový limit ${q.timeLimit} s`, `Time limit ${q.timeLimit} s`)}</span> : null}
        <span className="grow" />
        {exam ? (!checked && <button type="button" className="primary" disabled={!answered(q, answer)} onClick={() => { setChecked(true); onChecked?.(isCorrect(q, q.type === "T07" ? answer ?? shuffled((q.answerList ?? []).length, seed) : answer)); }}>{t("Odpovědět", "Answer")}</button>)
          : <>
            {showKey ? <button type="button" onClick={again}>{t("Vyzkoušet jako student", "Try as a student")}</button>
              : <button type="button" className="ip-show" onClick={() => setShowKey(true)}>{t("Ukázat řešení", "Show answer")}</button>}
            {!showKey && (checked ? <button type="button" onClick={again}><Ico name="undo" />{t("Znovu", "Again")}</button>
              : <button type="button" className="primary" disabled={!answered(q, answer)} onClick={() => setChecked(true)}>{t("Zkontrolovat", "Check")}</button>)}
          </>}
      </div>
    </div>
  );
}

function CardPreview({ card, lang }) {
  const [side, setSide] = useState("task");
  return (
    <div className="ip-card">
      <div className="ip-seg ef-seg" role="radiogroup" aria-label={t("Strana kartičky", "Card side")}>
        {[["task", t("Líc (zadání)", "Front (task)")], ["solution", t("Rub (řešení)", "Back (solution)")], ["both", t("Obě", "Both")]].map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={side === v} onClick={() => setSide(v)}>{l}</button>)}
      </div>
      <div className={`ip-faces ${side}`}>
        {side !== "solution" && <div className="ip-face"><span className="ip-face-k">{t("Zadání", "Task")}</span><U v={card.task} lang={lang} /></div>}
        {side !== "task" && <div className="ip-face sol"><span className="ip-face-k">{t("Řešení", "Solution")}</span><U v={card.solution} lang={lang} /></div>}
      </div>
      {side === "task" && <div className="ip-actions"><span className="grow" /><button type="button" className="primary" onClick={() => setSide("solution")}>{t("Zobrazit řešení", "Show solution")}</button></div>}
    </div>
  );
}

/** A knowledge card as uuCourseKit shows it to a student: the task, "click to flip", then the solution and Continue. */
export function StudentCard({ card, lang, onContinue }) {
  const [flipped, setFlipped] = useState(false);
  return (
    <div className={`sc-card${flipped ? " flipped" : ""}`}>
      <div className="sc-face uu5-content">{flipped
        ? <U v={plainText(card.solution, lang) ? card.solution : card.task} lang={lang} />
        : <><h2 className="sc-name">{getLsi(card.name, lang)}</h2>{plainText(card.solution, lang) && plainText(card.task, lang) && <U v={card.task} lang={lang} />}</>}</div>
      <div className="ip-actions">
        {flipped ? <button type="button" onClick={() => setFlipped(false)}>{t("Zpět na zadání", "Back to task")}</button> : <span className="mute">{t("Přeskočit", "Skip")}</span>}
        <span className="grow" />
        {flipped ? <button type="button" className="primary" onClick={onContinue}>{t("Pokračovat", "Continue")}</button>
          : <button type="button" className="sc-flip" onClick={() => setFlipped(true)}><Ico name="sync" />{t("Klikněte pro otočení kartičky", "Click to flip the card")}</button>}
      </div>
    </div>
  );
}

/** The preview dialog. `kind` is "question" or "knowledgeCard"; `data` is the editor's draft. */
export default function ItemPreview({ kind, data, dir, lang, onClose }) {
  const title = getLsi(data.name, lang) || t("(bez názvu)", "(untitled)");
  return (
    <Dialog boxId="itemprev" title={t(`Náhled: ${title}`, `Preview: ${title}`)} onClose={onClose}>
      <p className="mute ip-note">{t(`Takhle položku uvidí student v lekci (jazyk ${lang}). Náhled ukazuje i neuložené změny.`, `This is how a student will see the item in the lesson (language ${lang}). The preview includes unsaved changes.`)}</p>
      <div className="ip-body uu5-content">
        {kind === "question" ? <QuestionPreview q={data} dir={dir} lang={lang} /> : <CardPreview card={data} lang={lang} />}
      </div>
    </Dialog>
  );
}
