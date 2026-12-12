// The preview of a knowledge card or a question as a student meets it in the lesson: the rendered uu5strings, the answers to pick
// (shuffled, as uuCourseKit shows them), "Check" with the feedback of the question. It works on the editor's draft, so unsaved
// changes are seen too.
import React from "react";
import { useState, useEffect, useMemo } from "uu5g05";
import { call } from "./api.js";
import { Dialog, Ico } from "@uun/uustudio-ui/ui.jsx";
import { Uu5Preview, getLsi } from "./fields.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { plainText as uu5Plain } from "../../main/courseModel/layout.mjs";

/** A stable shuffle of 0..n-1 (the same order while the dialog is open; a new one with "Again"). */
function shuffled(n, seed) {
  const idx = Array.from({ length: n }, (_, i) => i);
  let s = seed;
  for (let i = n - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor((s / 233280) * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return idx;
}
const U = ({ v, lang }) => <Uu5Preview text={getLsi(v, lang)} bare />;
const plainText = (v, lang) => uu5Plain(getLsi(v, lang));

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

/**
 * Task with $1…$n as empty boxes (T09), as uuCourseKit shows it: one box is active, the options of that box are tiles below; a picked
 * option fills the box and the next empty one becomes active ("Další políčko" moves on too). A filled box clicked is active again.
 */
function Cloze({ task, options, picks, setPick, checked, lang, seed, gap, setGap }) {
  const parts = gapParts(task, lang, /(\$\d+)/);
  const opts = options[gap] ?? [], order = shuffled(opts.length, seed + gap);
  const nextEmpty = (from, p) => { for (let k = 1; k <= options.length; k++) { const g = (from + k) % options.length; if (p[g] == null) return g; } return from; };
  return (
    <>
      <div className="ip-cloze ip-task">
        {parts.map((part, i) => {
          const m = /^\$(\d+)$/.exec(part.text);
          if (!m) return part.text ? <span key={i}><GapText part={part} /></span> : null;
          const g = Number(m[1]) - 1, v = picks[g];
          return (
            <button key={i} type="button" className={`ip-slot ${v != null ? "full" : ""} ${!checked && g === gap ? "on" : ""} ${checked ? (v === 0 ? "ok" : "bad") : ""}`} disabled={checked} onClick={() => setGap(g)} aria-label={t(`Políčko ${g + 1}`, `Box ${g + 1}`)}>
              {v != null ? plainText(options[g]?.[v], lang) : "\u00a0"}
            </button>
          );
        })}
      </div>
      {!checked && (
        <div className="ip-chips">
          {order.map((o) => (
            <button key={`${gap}-${o}`} type="button" className={`ip-chip ${picks[gap] === o ? "on" : ""}`} aria-pressed={picks[gap] === o} onClick={() => { const p = [...picks]; p[gap] = o; setPick(gap, o); setGap(nextEmpty(gap, p)); }}>
              <U v={opts[o]} lang={lang} />
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function QuestionBody({ q, dir, lang, seed, answer, setAnswer, checked, gap = 0, setGap = () => {} }) {
  const [sel, setSel] = useState([]); // T06: the tiles picked for the next pair / triple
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
    case "T09": return <Cloze task={q.task} options={al} picks={answer ?? []} setPick={(g, v) => { const a = [...(answer ?? [])]; a[g] = v; setAnswer(a); }} checked={checked} lang={lang} seed={seed} gap={gap} setGap={setGap} />;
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
      // as uuCourseKit shows it: all the tiles mixed; picking one tile of each column makes a pair (triple), a made one goes back by a click
      const cols = al[0]?.length ?? 2, picks = answer ?? {};
      const tiles = shuffled(al.length * cols, seed).map((n) => ({ r: Math.floor(n / cols), c: n % cols }));
      const groups = al.map((_, r0) => (Array.from({ length: cols - 1 }, (_, c) => picks[`${r0}:${c + 1}`]).every((x) => x != null) ? [r0, ...Array.from({ length: cols - 1 }, (_, c) => picks[`${r0}:${c + 1}`])] : null))
        .map((g, r0) => g && { r0, rows: g }).filter(Boolean);
      const used = new Set(groups.flatMap((g) => g.rows.map((r, c) => `${r}:${c}`)));
      const pick = ({ r, c }) => {
        const next = [...sel.filter((x) => x.c !== c && !(x.r === r && x.c === c)), ...(sel.some((x) => x.r === r && x.c === c) ? [] : [{ r, c }])];
        if (next.length < cols) return setSel(next);
        const by = Object.fromEntries(next.map((x) => [x.c, x.r]));
        setAnswer({ ...picks, ...Object.fromEntries(Array.from({ length: cols - 1 }, (_, c) => [`${by[0]}:${c + 1}`, by[c + 1]])) });
        setSel([]);
      };
      const unpair = (r0) => setAnswer(Object.fromEntries(Object.entries(picks).filter(([k]) => !k.startsWith(`${r0}:`))));
      const ok = (g) => g.rows.every((r) => r === g.r0);
      return (
        <>
          {tiles.some((x) => !used.has(`${x.r}:${x.c}`)) && (
            <div className="ip-chips">
              {tiles.filter((x) => !used.has(`${x.r}:${x.c}`)).map((x) => {
                const on = sel.some((y) => y.r === x.r && y.c === x.c);
                return <button key={`${x.r}:${x.c}`} type="button" className={`ip-chip ${on ? "on" : ""}`} disabled={checked} aria-pressed={on} onClick={() => pick(x)}><U v={al[x.r][x.c]} lang={lang} /></button>;
              })}
            </div>
          )}
          {groups.length > 0 && (
            <div className="ip-groups">
              {groups.map((g) => (
                <button key={g.r0} type="button" className={`ip-group ${checked ? (ok(g) ? "ok" : "bad") : ""}`} disabled={checked} title={checked ? undefined : t("Rozpojit", "Separate")} onClick={() => unpair(g.r0)}>
                  {g.rows.map((r, c) => <span key={c} className="ip-chip in"><U v={al[r][c]} lang={lang} /></span>)}
                </button>
              ))}
            </div>
          )}
        </>
      );
    }
    case "T07": {
      // as uuCourseKit shows it: the tiles above, numbered boxes below; a tile goes into the first empty box, a filled box gives it back
      const slots = Array.from({ length: al.length }, (_, i) => answer?.[i] ?? null), placed = new Set(slots.filter((x) => x != null));
      const label = (i) => (q.labelAnswers === "letters" ? `${String.fromCharCode(65 + i)})` : `${i + 1}.`);
      const put = (a) => { const l = [...slots]; l[l.indexOf(null)] = a; setAnswer(l); };
      const take = (i) => { const l = [...slots]; l[i] = null; setAnswer(l); };
      return (
        <>
          {order.some((a) => !placed.has(a)) && (
            <div className="ip-chips">
              {order.filter((a) => !placed.has(a)).map((a) => <button key={a} type="button" className="ip-chip" disabled={checked} onClick={() => put(a)}><U v={al[a]} lang={lang} /></button>)}
            </div>
          )}
          <div className={`ip-slots ${q.horizontal ? "h" : ""}`}>
            {slots.map((a, i) => (
              <div key={i} className="ip-slotrow">
                <span className="ip-slotno">{label(i)}</span>
                <button type="button" className={`ip-drop ${a != null ? "full" : ""} ${checked ? (a === i ? "ok" : "bad") : ""}`} disabled={checked || a == null} onClick={() => take(i)}>
                  {a != null && <U v={al[a]} lang={lang} />}
                </button>
              </div>
            ))}
          </div>
        </>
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
const answered = (q, a) => (q.type === "T07" ? Array.isArray(a) && a.length === (q.answerList ?? []).length && a.every((x) => x != null) : Array.isArray(a) ? a.some((x) => x != null) : a != null && (typeof a !== "object" || Object.keys(a).length > 0));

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
  const [gap, setGap] = useState(0); // T09: the active box
  const ok = checked && isCorrect(q, answer);
  const again = () => { setAnswer(null); setChecked(false); setShowKey(false); setGap(0); setSeed((s) => s + 1); };
  const boxes = q.type === "T09" ? (q.answerList ?? []).length : 0;
  const gaps = q.type === "T01" || q.type === "T09";
  return (
    <div className="ip-q">
      {plainText(q.instruction, lang) && <div className="ip-instr"><U v={q.instruction} lang={lang} /></div>}
      {!gaps && <div className="ip-task"><U v={q.task} lang={lang} /></div>}
      {showKey
        ? <QuestionBody key="key" q={q} dir={dir} lang={lang} seed={seed} answer={solutionOf(q)} setAnswer={() => {}} checked />
        : <QuestionBody key={seed} q={q} dir={dir} lang={lang} seed={seed} answer={answer} setAnswer={setAnswer} checked={checked} gap={gap} setGap={setGap} />}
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
        {!showKey && !checked && boxes > 1 && <button type="button" className="ip-next" onClick={() => setGap((g) => (g + 1) % boxes)}>{t("Další políčko", "Next box")}</button>}
        {exam ? (!checked && <button type="button" className="primary" disabled={!answered(q, answer)} onClick={() => { setChecked(true); onChecked?.(isCorrect(q, answer)); }}>{t("Odpovědět", "Answer")}</button>)
          : <>
            {showKey ? <button type="button" onClick={again}>{t("Vyzkoušet jako student", "Try as a student")}</button>
              : <button type="button" className="ip-show" onClick={() => setShowKey(true)}>{t("Ukázat řešení", "Show answer")}</button>}
            {!showKey && (checked ? <button type="button" onClick={again}><Ico name="undo" />{t("Znovu", "Again")}</button>
              : <button type="button" className="primary" disabled={!answered(q, answer)} onClick={() => setChecked(true)}>{t("Ověřit odpověď", "Check answer")}</button>)}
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

/**
 * A knowledge card as uuCourseKit shows it to a student: the task (its name only when it has none), "click to flip", then the solution
 * and Continue.
 * `spaceFlips`: Space turns the card over and back (the course preview and the review, where one card is shown at a time).
 */
export function StudentCard({ card, lang, onContinue, spaceFlips = false }) {
  const [flipped, setFlipped] = useState(false);
  useEffect(() => {
    if (!spaceFlips) return;
    const k = (e) => {
      if (e.key !== " " || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.target.closest?.("input,textarea,select,[contenteditable]") || document.querySelector("[aria-modal=true]")) return;
      e.preventDefault(); // not a click of the focused button, nor a scroll
      e.stopPropagation();
      setFlipped((f) => !f);
    };
    document.addEventListener("keydown", k, true);
    return () => document.removeEventListener("keydown", k, true);
  }, [spaceFlips]);
  return (
    <div className={`sc-card${flipped ? " flipped" : ""}`}>
      <div className="sc-face uu5-content">{flipped
        ? <U v={plainText(card.solution, lang) ? card.solution : card.task} lang={lang} />
        : plainText(card.task, lang) ? <U v={card.task} lang={lang} /> : <h2 className="sc-name">{getLsi(card.name, lang)}</h2>}</div>
      <div className="ip-actions">
        {flipped ? <button type="button" onClick={() => setFlipped(false)} title={spaceFlips ? t("Mezerník", "Space") : undefined}>{t("Zpět na zadání", "Back to task")}</button> : <span className="mute">{t("Přeskočit", "Skip")}</span>}
        <span className="grow" />
        {flipped ? <button type="button" className="primary" onClick={onContinue}>{t("Pokračovat", "Continue")}</button>
          : <button type="button" className="sc-flip" onClick={() => setFlipped(true)} title={spaceFlips ? t("Mezerník", "Space") : undefined}><Ico name="sync" />{t("Klikněte pro otočení kartičky", "Click to flip the card")}</button>}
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
