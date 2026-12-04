// The change of an item as the author reads it: the fields in words, the old value struck through and the new one in green (the answers of
// a question with what is correct). Used by a proposed fix of the check (AuditView) and by the review of changes (ChangeReview).
import React from "react";
import { t } from "./i18n.js";
import { lsiText } from "./api.js";

/** The fields of an item in words: the front and back of a card, the task and answers of a question… */
export const FIELD = {
  // texts
  name: t("název", "name"), title: t("titulek", "title"), desc: t("popis", "description"), intro: t("úvod", "introduction"), instruction: t("instrukce", "instruction"),
  solution: t("rub kartičky", "back of the card"), studyMaterial: t("studijní materiál", "study material"),
  successFeedback: t("zpětná vazba – správně", "feedback – correct"), errorFeedback: t("zpětná vazba – špatně", "feedback – wrong"), resultFeedback: t("zpětná vazba ve výsledku", "feedback in the result"),
  lessonStartDescription: t("text před lekcí", "text before a lesson"), testLimitStartDescription: t("text před testem s časem", "text before a timed test"), testQuestionLimitStartDescription: t("text před testem s počtem otázek", "text before a test with a question limit"),
  // a question
  type: t("typ otázky", "question type"), answerList: t("odpovědi", "answers"), correctAnswerIndexList: t("správné odpovědi", "correct answers"), correctAnswer: t("správně je", "correct is"),
  answersInOneColumn: t("odpovědi v jednom sloupci", "answers in one column"), answerIsMandatory: t("odpověď je povinná", "an answer is required"), answerType: t("druh odpovědi", "answer kind"),
  labelAnswers: t("označit odpovědi písmeny", "label the answers"), horizontal: t("vodorovně", "horizontal"), groupAnswers: t("seskupit odpovědi", "group the answers"),
  hiddenQuestion: t("skrytá otázka (jen v testech)", "hidden question (tests only)"), timeLimit: t("časový limit (s)", "time limit (s)"),
  taskLayout: t("rozvržení líce", "layout of the front"), solutionLayout: t("rozvržení rubu", "layout of the back"), state: t("stav", "state"),
  // a lesson, a test, the course
  minScoreToPass: t("minimum pro splnění (%)", "minimum to pass (%)"), minScoreToFullStar: t("minimum pro plnou hvězdu (%)", "minimum for a full star (%)"),
  category: t("kategorie", "category"), limitType: t("omezení testu", "test limit"), maxDuration: t("časový limit (s)", "time limit (s)"), maxQuestionNumber: t("počet otázek", "number of questions"),
  hideTest: t("nezobrazovat mezi zkušebními testy", "not among the trial tests"), priorityRanges: t("rozsahy otázek", "question ranges"), shuffleRanges: t("zamíchat rozsahy", "shuffle the ranges"),
  evaluateRanges: t("hodnotit po rozsazích", "evaluate by ranges"), displayActivityLog: t("zobrazit průběh", "show the activity log"), wrongAnswersShare: t("podíl chybných odpovědí", "share of wrong answers"),
  blockOid: t("blok", "block"), topicOid: t("téma", "topic"), testOid: t("checkpoint", "checkpoint"), image: t("obrázek", "picture"),
  finalTestOid: t("závěrečný test", "final test"), languages: t("jazyky", "languages"), primaryLanguage: t("hlavní jazyk", "primary language"), publishedLanguages: t("publikované jazyky", "published languages"),
  editingLanguage: t("jazyk úprav", "editing language"), structureType: t("typ struktury", "structure type"), certificate: t("certifikát", "certificate"), copyright: t("copyright", "copyright"),
  leadingAuthorList: t("hlavní autoři", "leading authors"), otherAuthorList: t("další autoři", "other authors"), technologyAuthorList: t("autoři technologie", "technology authors"),
  activityMaxDuration: t("aktivita: časový limit", "activity: time limit"), activityMaxStars: t("aktivita: počet hvězd", "activity: stars"), activityMinScoreToPass: t("aktivita: minimum pro splnění", "activity: minimum to pass"),
  activityMinScoreToFullStar: t("aktivita: minimum pro plnou hvězdu", "activity: minimum for a full star"), activityQuestionNumber: t("aktivita: počet otázek", "activity: number of questions"),
  logoList: t("loga", "logos"), backgroundFile: t("pozadí", "background"), fullBackgroundImageMap: t("obrázek pozadí", "background picture"), dimmedBackgroundImageMap: t("ztlumené pozadí", "dimmed background"),
  fullBackgroundColorConfig: t("barva pozadí", "background colour"), dimmedBackgroundColorConfig: t("barva ztlumeného pozadí", "dimmed background colour"), studyReportBackgroundImageData: t("pozadí studijní zprávy", "study report background"),
};
/** A field without a label of its own: its name in words ("answersInOneColumn" → "answers in one column"). */
const words = (k) => String(k).replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/Oid(List)?$/, "").toLowerCase().trim();
export const fieldName = (k, isCard) => (k === "task" ? (isCard ? t("líc kartičky", "front of the card") : t("zadání", "task")) : FIELD[k] ?? words(k));
export const QTYPE = {
  T01: t("Výběr do mezery", "Fill in the gap"), T02: t("Jedna správná odpověď", "One correct answer"), T03: t("Více správných odpovědí", "Multiple correct answers"),
  T04: t("Jeden správný obrázek", "One correct picture"), T05: t("Více správných obrázků", "Multiple correct pictures"), T06: t("Páry / trojice", "Pairs / triples"),
  T07: t("Seřazení", "Ordering"), T08: t("Pravda / nepravda", "True / false"), T09: t("Více mezer", "Multiple gaps"),
};
/** The value of a field in words: yes / no, the type of a question with its name, the rest as text. */
export function valueText(k, v, lang, names) {
  // a link to another part of the course (topicOid, blockOid, finalTestOid…): its name
  if (/Oid$/.test(k) && typeof v === "string" && names?.[v]) return lsiText(names[v].name, lang) || v;
  if (k === "correctAnswer") return v ? t("pravda", "true") : t("nepravda", "false");
  if (typeof v === "boolean") return v ? t("ano", "yes") : t("ne", "no");
  if (k === "type" && QTYPE[v]) return `${v} · ${QTYPE[v]}`;
  return plain(v, lang);
}
export const fieldList = (keys, isCard) => keys.map((k) => fieldName(k, isCard)).join(", ");

/** A readable text of any value of an entity (uu5string → text), for the diff of a proposal. */
export const plain = (v, lang) => {
  if (v == null) return "—";
  if (Array.isArray(v)) return v.map((x, i) => `${i + 1}. ${plain(x, lang)}`).join("\n");
  if (typeof v === "object") { const keys = Object.keys(v); if (keys.length && keys.every((k) => /^[a-z]{2}(-[a-z]{2})?$/.test(k))) return plain(v[lang] ?? Object.values(v).find(Boolean), lang); return keys.map((k) => `${k}: ${plain(v[k], lang)}`).join("; "); }
  return String(v).replace(/<uu5string\s*\/>/g, "").replace(/uu5String="((?:\\.|[^"\\])*)"/g, (_, x) => ` ${x} `).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
};


/**
 * The answers of a question with what is correct, by its type (as uuCourseKit stores it): T01/T02/T04 the first is correct, T03/T05
 * correctAnswerIndexList, T06 the rows are the right pairs, T07 the list is the right order, T09 the first option of each gap.
 */
export function Answers({ q, lang }) {
  const list = q.answerList ?? [];
  const txt = (a) => (a && typeof a === "object" && !Array.isArray(a) && ("desc" in a || "imageOid" in a) ? `[${t("obrázek", "picture")}] ${plain(a.desc, lang)}` : plain(a, lang));
  const mark = (ok) => <span className={`au-ok${ok ? " yes" : ""}`} aria-label={ok ? t("správně", "correct") : t("špatně", "wrong")}>{ok ? "✓" : "✗"}</span>;
  switch (q.type) {
    case "T03": case "T05": return <ul className="au-ans">{list.map((a, i) => <li key={i}>{mark((q.correctAnswerIndexList ?? []).includes(i))}{txt(a)}</li>)}</ul>;
    case "T06": return <ul className="au-ans">{list.map((row, i) => <li key={i}><span className="au-ok yes">✓</span>{row.map((x) => plain(x, lang)).join(" ↔ ")}</li>)}<li className="mute">{t("Každý řádek je správná dvojice.", "Each row is a correct pair.")}</li></ul>;
    case "T07": return <ol className="au-ans ord">{list.map((a, i) => <li key={i}><span className="au-ok yes">{i + 1}.</span>{txt(a)}</li>)}<li className="mute">{t("Toto je správné pořadí.", "This is the correct order.")}</li></ol>;
    case "T09": return <ul className="au-ans">{list.map((gap, gi) => <li key={gi} className="au-gap"><span className="au-dk">${gi + 1}</span>{gap.map((o, i) => <span key={i} className={`au-opt1${i === 0 ? " yes" : ""}`}>{i === 0 ? "✓ " : ""}{plain(o, lang)}</span>)}</li>)}</ul>;
    case "T08": return null;
    default: return <ul className="au-ans">{list.map((a, i) => <li key={i}>{mark(i === 0)}{txt(a)}</li>)}</ul>;
  }
}

export function Diff({ proposal, entity, lang, names }) {
  const type = proposal.type ?? entity?.type, isCard = !type;
  // the answers and their key are shown together: a change of the key alone shows the answers with the new key
  const answersChanged = "answerList" in proposal || "correctAnswerIndexList" in proposal;
  const rows = Object.entries(proposal).filter(([k]) => !(answersChanged && k === "correctAnswerIndexList") && !(answersChanged && k === "answerList"));
  return (
    <div className="au-diff">
      {answersChanged && type && (
        <div className="au-drow">
          <span className="au-dk">{FIELD.answerList}</span>
          <span className="au-old au-oldans">{entity ? <Answers q={entity} lang={lang} /> : "…"}</span>
          <span className="au-new"><Answers q={{ ...(entity ?? {}), type, ...proposal }} lang={lang} /></span>
        </div>
      )}
      {rows.map(([k, v]) => (
        <div key={k} className="au-drow">
          <span className="au-dk">{fieldName(k, isCard)}</span>
          <span className="au-old">{entity ? valueText(k, entity[k], lang, names) : "…"}</span>
          <span className="au-new">{valueText(k, v, lang, names)}</span>
        </div>
      ))}
    </div>
  );
}

const STRUCT = { itemList: t("položky lekce", "items of the lesson"), topicOidList: t("témata", "topics"), lessonOidList: t("lekce", "lessons"), blockOidList: t("bloky", "blocks"), usageList: t("použití v lekcích", "used in lessons"), trialTestOidList: t("cvičné testy", "trial tests") };
const SKIP = new Set(["sys", "rev", "commitTs", "uuEbcData", "uuEccData", "artifactId", "id", "oid"]);
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** A list of links (items of a lesson, lessons of a topic…) as names, in its order. */
function LinkList({ list, names, lang }) {
  return <ol className="au-ans ord">{(list ?? []).map((x, i) => { const oid = typeof x === "object" ? x.oid : x, kind = typeof x === "object" ? x.type : null; return <li key={i}><span className="au-ok yes">{i + 1}.</span>{lsiText(names?.[kind ? `${kind}/${oid}` : oid]?.name ?? names?.[oid]?.name, lang) || oid}</li>; })}</ol>;
}

/**
 * What changed on one item of the course between two versions: every changed field with the value before (struck through) and after;
 * the answers of a question together with what is correct; the links (items of a lesson…) as names. A new or removed item shows its
 * content. `names` { "<kind>/<oid>" | oid: { name } } names the linked items.
 */
export function ChangeDiff({ before, after, lang, names }) {
  if (!before && !after) return null;
  if (!before || !after) {
    const e = after ?? before, rows = Object.entries(e).filter(([k, v]) => !SKIP.has(k) && v != null && !(k in STRUCT) && k !== "state" && (typeof v !== "object" || Object.keys(v).length));
    return (
      <div className={`au-diff ${after ? "added" : "removed"}`}>
        {rows.map(([k, v]) => <div key={k} className="au-drow one"><span className="au-dk">{fieldName(k, !e.type)}</span><span className={after ? "au-new" : "au-old"}>{k === "answerList" && e.type ? <Answers q={e} lang={lang} /> : valueText(k, v, lang, names)}</span></div>)}
      </div>
    );
  }
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => !SKIP.has(k) && !same(before[k], after[k]));
  const struct = keys.filter((k) => k in STRUCT), fields = keys.filter((k) => !(k in STRUCT));
  const proposal = Object.fromEntries(fields.map((k) => [k, after[k] ?? null]));
  return (
    <>
      {fields.length > 0 && <Diff proposal={proposal} entity={before} lang={lang} names={names} />}
      {struct.map((k) => (
        <div key={k} className="au-diff"><div className="au-drow"><span className="au-dk">{STRUCT[k]}</span><span className="au-old au-oldans"><LinkList list={before[k]} names={names} lang={lang} /></span><span className="au-new"><LinkList list={after[k]} names={names} lang={lang} /></span></div></div>
      ))}
    </>
  );
}
