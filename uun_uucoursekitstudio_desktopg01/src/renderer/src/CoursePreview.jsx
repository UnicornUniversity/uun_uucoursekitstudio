// Preview and review of the course over the whole window: the course as a student meets it in uuCourseKit (the course menu with
// the tiles of topics and their pictures, the lessons of a topic, a lesson item by item: a card to flip, a question to answer and
// check) and, in the Review mode, a panel where the author marks what is right, comments on what should change (the comments of
// structureNotes.js: they go to the agent) or opens the editor.
import React from "react";
import { TEST_KIND, testSummary } from "./TestSlots.jsx";
import TestRun from "./TestRun.jsx";
import { useState, useEffect, useRef, useCallback } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import CourseLogo from "./CourseLogo.jsx";
import { useCourseBackground, backgroundStyle } from "./CourseBackground.jsx";
import { QuestionPreview, StudentCard } from "./ItemPreview.jsx";
import { useTopicPicture } from "./TopicImage.jsx";
import { QUESTION_LABEL } from "./editors.jsx";
import { notesList } from "./structureNotes.js";
import { CommentBox } from "./ItemComment.jsx";
import { t as tr, plural } from "@uun/uustudio-ui/i18n.js";
import { plainText as uu5Plain } from "../../main/courseModel/layout.mjs";

const plain = (v, lang) => uu5Plain(lsiText(v, lang));
const itemKey = (it) => `${it.type}/${it.oid}`;
const isHiddenQ = (it) => it.type === "question" && !!(it.hidden ?? it.data?.hiddenQuestion); // tests only: the student never meets it in a lesson
const kindLabel = (it) => (it.type === "knowledgeCard" ? tr("Kartička", "Card") : `${it.qtype ?? it.data?.type ?? ""} · ${QUESTION_LABEL[it.qtype ?? it.data?.type] ?? tr("otázka", "question")}`);

function TopicPicture({ dir, t, lang }) {
  const url = useTopicPicture(dir, t); // a new picture (assets/) first, else the one in uuCourseKit
  const name = lsiText(t.name, lang) || "?";
  if (url) return <img className="cp-pic" src={url} alt="" />;
  // no picture yet: a calm placeholder with the initials (uuCourseKit shows the topic picture here)
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return <div className="cp-pic none" style={{ "--h": hue }} title={tr("Téma zatím nemá obrázek", "This topic has no image yet")}><span>{name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}</span></div>;
}

/** Reviewed / all and comments of a list of keys. */
function progress(keys, review, notes) {
  return { all: keys.length, ok: keys.filter((k) => review[k] === "ok").length, changed: keys.filter((k) => review[k] === "changed").length, notes: keys.filter((k) => notes[k]).length };
}
function Progress({ p, small }) {
  if (!p.all) return null;
  return (
    <span className={`cp-prog${small ? " small" : ""}`} title={tr(`Zrevidováno ${p.ok} z ${p.all}${p.changed ? `, ${p.changed} změněno po revizi` : ""}`, `Reviewed ${p.ok} of ${p.all}${p.changed ? `, ${p.changed} changed after review` : ""}`)}>
      <i style={{ "--p": `${(100 * p.ok) / p.all}%` }} /><span>{p.ok}/{p.all}</span>{p.notes > 0 && <b className="cp-nc">💬 {p.notes}</b>}
    </span>
  );
}


/** `start` = where to open ({ view: home | topic | lesson, topicOid, lessonOid, index }); `onEdit(lessonOid, key)` opens an editor (the preview remembers where it was). */
/**
 * A test where the student meets it on the course page: the checkpoint at the end of its block, the final test at the end of the
 * course. A click opens the test in the editor. A missing one is shown too (dashed), so the author sees the gap.
 */
function TestStop({ test, missing, onOpen, onTry, lang }) {
  if (!test) return <div className="cp-test miss"><span className="cp-test-ico" aria-hidden="true">!</span><span className="cp-test-t"><small>{missing[0]}</small><span className="mute">{missing[1]}</span></span></div>;
  return (
    <div className={`cp-test ${test.kind}`}>
      <span className="cp-test-ico" aria-hidden="true">{test.kind === "finalTest" ? "★" : "✓"}</span>
      <span className="cp-test-t"><small>{TEST_KIND[test.kind]}</small><b>{lsiText(test.name, lang) || tr("(bez názvu)", "(untitled)")}</b><span className="mute">{testSummary(test)}</span></span>
      <button type="button" onClick={() => onOpen(test.oid)} title={tr("Otevřít test v editoru", "Open the test in the editor")}>{tr("Otevřít v editoru", "Open in the editor")}</button>
      <button type="button" className="primary" onClick={() => onTry(test.oid)} title={tr("Vylosovat otázky podle pravidel testu a projít ho jako student", "Draw the questions by the rules of the test and take it as a student")}>{tr("Vyzkoušet test", "Try the test")}</button>
    </div>
  );
}

/** Where the author stopped reviewing a course (this computer): { lessonOid, index }; Continue review in the tree starts from there. */
export const reviewPlaceKey = (dir) => `ckstudio.reviewAt.${dir}`;

export default function CoursePreview({ start, startMode = null, dir, course, lang, languages, onLang, notes, onClose, onEdit, onOpenTest }) {
  const tree = course.tree;
  const toast = useToast();
  const [at, setAt] = useState(() => start ?? { view: "home" }); // opens at what is selected in the editors (CourseScreen previewStart)
  const [mode, setMode] = useState(() => { if (startMode) return startMode; try { return localStorage.getItem("ckstudio.previewMode") ?? "view"; } catch { return "view"; } });
  const [review, setReview] = useState({});
  const [logo, setLogo] = useState(null);
  const bgInfo = useCourseBackground(dir, course);
  const [lesson, setLesson] = useState(null); // { oid, items: [{ type, oid, data }] }
  const body = useRef(null);
  useEffect(() => { try { localStorage.setItem("ckstudio.previewMode", mode); } catch { /* per viewer */ } }, [mode]);
  useEffect(() => { call("review:get", dir).then(setReview, () => {}); call("course:logo", dir).then(setLogo, () => {}); }, [dir, course]);

  const topics = tree.blocks.flatMap((b) => b.topics.map((t) => ({ ...t, block: b })));
  const lessons = topics.flatMap((t) => t.lessons.map((l) => ({ ...l, topic: t })));
  const topic = topics.find((t) => t.oid === at.topicOid) ?? null;
  const lessonInfo = lessons.find((l) => l.oid === at.lessonOid) ?? null;
  const keysOfLesson = (l) => [`lesson/${l.oid}`, ...(l.items ?? []).map(itemKey)];
  const allItemKeys = lessons.flatMap((l) => (l.items ?? []).map(itemKey));
  const total = progress(allItemKeys, review, notes);

  useEffect(() => {
    if (at.view !== "lesson" || !at.lessonOid) { setLesson(null); return; }
    let live = true;
    call("course:lesson", dir, at.lessonOid).then((r) => live && setLesson({ oid: at.lessonOid, lesson: r.lesson, items: r.items }), (e) => toast(e.message, { err: true }));
    return () => { live = false; };
  }, [dir, at.view, at.lessonOid, course]);
  useEffect(() => { body.current?.scrollTo?.(0, 0); }, [at.view, at.topicOid, at.lessonOid]);

  const items = lesson && lesson.oid === at.lessonOid ? lesson.items : [];
  // View only shows the lesson as the student meets it: without the hidden questions (they appear in tests only). Review shows
  // them all, marked. `at.index` stays an index into the whole lesson, so switching the mode keeps the place.
  const shown = items.map((_, i) => i).filter((i) => mode === "review" || !isHiddenQ(items[i]));
  const want = at.index ?? 0;
  const after = shown.findIndex((i) => i >= want);
  const pos = !shown.length ? -1 : after >= 0 ? after : shown.length - 1; // a hidden one asked for in View only: the next shown
  const index = pos >= 0 ? shown[pos] : 0;
  const cur = pos >= 0 ? items[index] ?? null : null;
  const curKey = cur ? itemKey(cur) : null;
  const lessonIdx = lessons.findIndex((l) => l.oid === at.lessonOid);
  const go = (step) => {
    const p = pos + step;
    if (p >= 0 && p < shown.length) return setAt({ ...at, index: shown[p] });
    const next = lessons[lessonIdx + (step < 0 ? -1 : 1)];
    if (next) setAt({ view: "lesson", topicOid: next.topic.oid, lessonOid: next.oid, index: step < 0 ? 9999 : 0 });
  };
  const mark = useCallback(async (key, ok) => {
    try { setReview(await call("review:set", dir, key, ok)); } catch (e) { toast(e.message, { err: true }); }
  }, [dir, toast]);
  // the place in the review, so the author can come back to it from the tree (Continue review)
  useEffect(() => {
    if (mode !== "review" || at.view !== "lesson" || !at.lessonOid || !cur) return;
    try { localStorage.setItem(reviewPlaceKey(dir), JSON.stringify({ lessonOid: at.lessonOid, index })); } catch { /* per viewer */ }
  }, [dir, mode, at.view, at.lessonOid, index, cur]);
  const okAndNext = async () => { if (!curKey) return; await mark(curKey, true); go(1); };

  useEffect(() => {
    const k = (e) => {
      if (e.target.closest?.("input,textarea,select,[contenteditable]") || document.querySelector("[aria-modal=true]")) return;
      if (e.key === "Escape") {
        // one level up: a lesson → its topic, a topic or a test → the course overview; only from the overview the preview closes
        e.stopPropagation();
        if (at.view === "lesson" && topic) setAt({ view: "topic", topicOid: topic.oid });
        else if (at.view !== "home") setAt({ view: "home" });
        else onClose();
      }
      else if (at.view === "lesson" && e.key === "ArrowRight") go(1);
      else if (at.view === "lesson" && e.key === "ArrowLeft") go(-1);
      else if (at.view === "lesson" && mode === "review" && e.key.toLowerCase() === "r" && !e.metaKey && !e.ctrlKey) { e.preventDefault(); okAndNext(); }
      else if (at.view === "lesson" && mode === "review" && e.key.toLowerCase() === "c" && !e.metaKey && !e.ctrlKey) { e.preventDefault(); document.querySelector(".cp-review textarea")?.focus(); }
      else return;
    };
    document.addEventListener("keydown", k, true);
    return () => document.removeEventListener("keydown", k, true);
  });

  const courseName = lsiText(course.course?.name, lang) || course.project?.name;
  // the background of the course as uuStudyEngine shows it: full on the course pages, dimmed while studying (lessons, tests)
  const look = bgInfo?.full?.look;
  const heroStyle = look?.mainColor ? { "--hero": look.gradient?.firstColor ?? look.mainColor, "--hero2": look.gradient?.secondColor ?? look.mainColor, color: look.textTone === "dark" ? "#1b1f24" : "#fff" } : undefined;
  const pageVariant = bgInfo?.[at.view === "home" || at.view === "topic" ? "full" : "dimmed"];
  const pageBg = pageVariant ? backgroundStyle(pageVariant) : undefined;
  const crumbs = (
    <nav className="cp-crumbs" aria-label={tr("Kde jste", "You are here")}>
      <button type="button" onClick={() => setAt({ view: "home" })}>{tr("Přehled kurzu", "Course overview")}</button>
      {topic && <><span>›</span><button type="button" onClick={() => setAt({ view: "topic", topicOid: topic.oid })}>{lsiText(topic.name, lang)}</button></>}
      {at.view === "lesson" && lessonInfo && <><span>›</span><b>{lsiText(lessonInfo.name, lang)}</b></>}
      {at.view === "test" && <><span>›</span><b>{lsiText(course.tests?.find((x) => x.oid === at.testOid)?.name, lang) || "Test"}</b></>}
    </nav>
  );

  return (
    <section id="coursepreview" className={`mode-${mode}${pageBg ? ` has-bg bg-${pageVariant.look?.textTone === "dark" ? "dark" : "light"}` : ""}`} style={pageBg} aria-label={mode === "review" ? tr("Revize kurzu", "Course review") : tr("Náhled kurzu", "Course preview")}>
      {/* as the presenting mode of uu5Mock Studio: the whole window, the controls float in the top right corner */}
      <div id="fsctl">
        <span className="cp-total" title={tr("Zrevidované kartičky a otázky kurzu", "Reviewed cards and questions of the course")}><Progress p={total} /></span>
        {languages.length > 1 && <select className="cp-lang" value={lang} onChange={(e) => onLang(e.target.value)} aria-label={tr("Jazyk", "Language")}>{languages.map((l) => <option key={l} value={l}>{l}</option>)}</select>}
        <button id="fsmode" type="button" className={mode === "review" ? "on" : ""} aria-pressed={mode === "review"} aria-label={mode === "review" ? tr("Jen prohlížet", "View only") : tr("Revidovat", "Review")} data-tip={mode === "review" ? tr("Jen prohlížet", "View only") : tr("Revidovat", "Review")} data-key="" onClick={() => setMode(mode === "review" ? "view" : "review")}>
          {mode === "review" ? <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11l3 3 8-8" /><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg> : <Ico name="eye" />}
        </button>
        <button id="fsclose" type="button" aria-label={tr("Ukončit náhled", "Exit preview")} data-tip={tr("Ukončit náhled", "Exit preview")} data-key="Esc" onClick={onClose}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><polyline points="4 14 10 14 10 20" /><polyline points="20 10 14 10 14 4" /><line x1="14" y1="10" x2="21" y2="3" /><line x1="3" y1="21" x2="10" y2="14" /></svg></button>
      </div>

      <div className="cp-body" ref={body}>
        {at.view === "home" && (
          <div className="cp-home">
            <div className="cp-hero" style={heroStyle}>
              {logo ? <div className="cp-logo"><CourseLogo logo={logo} type="16x9" className="plogo" fallbackTitle={courseName} lang={lang} /></div> : null}
              <div className="cp-hero-t"><span>{tr("Kurz", "Course")}</span><h1>{courseName}</h1>{plain(course.course?.desc, lang) && <p>{plain(course.course?.desc, lang)}</p>}</div>
            </div>
            {tree.blocks.map((b) => (
              <section key={b.oid} className="cp-block">
                <h3>{lsiText(b.name, lang) || tr("(bez názvu)", "(untitled)")}<small className="mute">{plural(b.topics.length, ["téma", "témata", "témat"], ["topic", "topics"])}</small></h3>
                <div className="cp-tiles">
                  {b.topics.map((t) => {
                    const p = progress(t.lessons.flatMap(keysOfLesson).filter((k) => !k.startsWith("lesson/")), review, notes);
                    return (
                      <button key={t.oid} type="button" className="cp-tile" onClick={() => setAt({ view: "topic", topicOid: t.oid })}>
                        <TopicPicture dir={dir} t={t} lang={lang} />
                        <b>{lsiText(t.name, lang) || tr("(bez názvu)", "(untitled)")}</b>
                        <small className="mute">{plural(t.lessons.length, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])}{notes[`topic/${t.oid}`] ? " · 💬" : ""}</small>
                        {mode === "review" && <Progress p={p} small />}
                        <span className="cp-tbtn">{tr("Detail tématu", "Topic details")}</span>
                      </button>
                    );
                  })}
                </div>
                <TestStop test={(course.tests ?? []).find((x) => x.kind === "checkpoint" && x.blockOid === b.oid)} missing={[tr("Checkpoint bloku", "Checkpoint of the block"), tr("Blok zatím nemá checkpoint.", "The block has no checkpoint yet.")]} onOpen={onOpenTest} onTry={(oid) => setAt({ view: "test", testOid: oid })} lang={lang} />
              </section>
            ))}
            {tree.blocks.length > 0 && (
              <section className="cp-block cp-final">
                <TestStop test={(course.tests ?? []).find((x) => x.kind === "finalTest")} missing={[tr("Závěrečný test", "Final test"), tr("Kurz zatím nemá závěrečný test.", "The course has no final test yet.")]} onOpen={onOpenTest} onTry={(oid) => setAt({ view: "test", testOid: oid })} lang={lang} />
              </section>
            )}
            {!tree.blocks.length && <p className="mute">{tr("Kurz zatím nemá strukturu.", "The course has no structure yet.")}</p>}
          </div>
        )}

        {at.view === "test" && <TestRun dir={dir} oid={at.testOid} lang={lang} onOpenTest={onOpenTest} onBack={() => setAt({ view: "home" })} />}

        {at.view === "topic" && topic && (
          <div className="cp-topic">
            {crumbs}
            <div className="cp-thead"><TopicPicture dir={dir} t={topic} lang={lang} /><div><h2>{lsiText(topic.name, lang)}</h2><span className="mute">{plural(topic.lessons.length, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])}</span></div></div>
            {mode === "review" && <CommentBox dir={dir} k={`topic/${topic.oid}`} meta={{ label: lsiText(topic.name, lang), where: tr(`blok ${lsiText(topic.block.name, lang)}`, `block ${lsiText(topic.block.name, lang)}`) }} note={notes[`topic/${topic.oid}`]?.note} placeholder={tr("Komentář k tématu: název, pořadí lekcí, obrázek…", "Comment on the topic: name, lesson order, image…")} />}
            <div className="cp-lessons">
              {topic.lessons.map((l) => {
                const all = l.items ?? [], hid = all.filter(isHiddenQ).length, its = mode === "review" ? all : all.filter((i) => !isHiddenQ(i)), cards = its.filter((i) => i.type === "knowledgeCard").length;
                const p = progress(its.map(itemKey), review, notes);
                return (
                  <article key={l.oid} className={`cp-lesson${review[`lesson/${l.oid}`] === "ok" ? " done" : ""}`}>
                    <div className="cp-lmain">
                      <h3><button type="button" className="link" onClick={() => setAt({ view: "lesson", topicOid: topic.oid, lessonOid: l.oid, index: 0 })}>{lsiText(l.name, lang) || tr("(bez názvu)", "(untitled)")}</button>{notes[`lesson/${l.oid}`] && <span title={notes[`lesson/${l.oid}`].note}> 💬</span>}</h3>
                      {plain(l.desc, lang) && <p>{plain(l.desc, lang)}</p>}
                      <div className="cp-lmeta mute"><span>{plural(its.length - cards, ["otázka", "otázky", "otázek"], ["question", "questions"])}{mode === "review" && hid > 0 ? tr(` (z toho ${hid} skryt${hid === 1 ? "á" : hid < 5 ? "é" : "ých"})`, ` (${hid} hidden)`) : ""}</span><span>{plural(cards, ["kartička", "kartičky", "kartiček"], ["card", "cards"])}</span>{mode === "review" && <Progress p={p} small />}</div>
                    </div>
                    <button type="button" className="cp-go" disabled={!its.length} onClick={() => setAt({ view: "lesson", topicOid: topic.oid, lessonOid: l.oid, index: 0 })}>{mode === "review" ? tr("Revidovat lekci", "Review lesson") : tr("Projít lekci", "Go through lesson")}</button>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {at.view === "lesson" && lessonInfo && (
          <div className="cp-lessonview">
            <div className="cp-stagecol">
              {crumbs}
              <div className="cp-nav">
                <button type="button" className="icon" aria-label={tr("Předchozí", "Previous")} title={tr("Předchozí (←)", "Previous (←)")} disabled={pos <= 0 && lessonIdx <= 0} onClick={() => go(-1)}><Ico name="back" /></button>
                <span>{pos >= 0 ? `${pos + 1} / ${shown.length}` : "—"}</span>
                <button type="button" className="icon" aria-label={tr("Další", "Next")} title={tr("Další (→)", "Next (→)")} disabled={pos >= shown.length - 1 && lessonIdx >= lessons.length - 1} onClick={() => go(1)}><Ico name="chevR" /></button>
              </div>
              <div className="cp-stage">
                {!lesson ? <p className="mute">{tr("Načítám lekci…", "Loading lesson…")}</p> : !cur ? <p className="mute">{items.length ? tr("Lekce má jen skryté otázky: student je potká jen v testech. Ukáže je režim revize.", "The lesson has hidden questions only: the student meets them in tests only. Review mode shows them.") : tr("Lekce zatím nemá kartičky ani otázky.", "This lesson has no cards or questions yet.")}</p> : !cur.data ? <p className="mute">{tr("Položka chybí.", "The item is missing.")}</p>
                  : <>{isHiddenQ(cur) && <div className="cp-hidq" role="note"><Ico name="hidden" />{tr("Skrytá otázka – student ji v lekci neuvidí, objeví se jen v testech.", "Hidden question – the student does not see it in the lesson, it appears in tests only.")}</div>}<div className="cp-sheet ip-body uu5-content" key={`${curKey}#${lang}`}>{cur.type === "knowledgeCard" ? <StudentCard card={cur.data} lang={lang} onContinue={() => go(1)} spaceFlips /> : <QuestionPreview q={{ ...cur.data, oid: cur.oid }} dir={dir} lang={lang} reveal={mode === "review"} key={mode} />}</div></>}
              </div>
              <div className="cp-dots" role="tablist" aria-label={tr("Položky lekce", "Lesson items")}>
                {shown.map((i, p) => {
                  const it = items[i], k = itemKey(it), hid = isHiddenQ(it);
                  return <button key={k} type="button" role="tab" aria-selected={i === index} className={`${i === index ? "on" : ""} ${review[k] ?? ""}${notes[k] ? " noted" : ""}${hid ? " hid" : ""} ${it.type === "knowledgeCard" ? "card" : "q"}`} title={`${p + 1}. ${lsiText(it.data?.name, lang)}${hid ? tr(" · skrytá otázka", " · hidden question") : ""}${review[k] === "ok" ? tr(" · zrevidováno", " · reviewed") : review[k] === "changed" ? tr(" · změněno po revizi", " · changed after review") : ""}${notes[k] ? ` · 💬 ${notes[k].note}` : ""}`} onClick={() => setAt({ ...at, index: i })}>{it.type === "knowledgeCard" ? "KC" : p + 1}</button>;
                })}
              </div>
            </div>
            {mode === "review" && cur && (
              <aside className="cp-review" aria-label={tr("Revize položky", "Item review")}>
                <div className="cp-rk mute">{kindLabel({ ...cur, qtype: cur.data?.type })}{isHiddenQ(cur) && <span className="cp-hidbadge" title={tr("Skrytá otázka – jen v testech", "Hidden question – tests only")}><Ico name="hidden" />{tr("Skrytá", "Hidden")}</span>}</div>
                <h3>{lsiText(cur.data?.name, lang) || tr("(bez názvu)", "(untitled)")}</h3>
                <div className={`cp-state ${review[curKey] ?? "none"}`}>{review[curKey] === "ok" ? tr("✓ Zrevidováno", "✓ Reviewed") : review[curKey] === "changed" ? tr("⚠ Změněno po revizi: projděte znovu", "⚠ Changed after review: check again") : tr("Zatím nezrevidováno", "Not reviewed yet")}</div>
                <div className="cp-ract">
                  {review[curKey] === "ok"
                    ? <button type="button" onClick={() => mark(curKey, false)}>{tr("Zrušit značku", "Remove mark")}</button>
                    : <button type="button" className="primary" onClick={okAndNext} title={tr("Označit jako v pořádku a jít na další (R)", "Mark as OK and go to the next one (R)")}>{tr("✓ V pořádku", "✓ OK")} <kbd>R</kbd></button>}
                  <button type="button" onClick={() => onEdit(at.lessonOid, curKey)} title={tr("Otevřít v editoru; náhled si pamatuje, kde jste", "Open in the editor; the preview remembers where you were")}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>{tr("Upravit", "Edit")}</button>
                </div>
                <label className="cp-lab">{tr("Komentář pro agenta", "Comment for the agent")} <kbd>C</kbd></label>
                <CommentBox dir={dir} k={curKey} meta={{ label: lsiText(cur.data?.name, lang), where: tr(`lekce ${lsiText(lessonInfo.name, lang)}`, `lesson ${lsiText(lessonInfo.name, lang)}`) }} note={notes[curKey]?.note} withTags />
                <hr />
                <div className="cp-rk mute">{tr("Lekce", "Lesson")}</div>
                <h4>{lsiText(lessonInfo.name, lang)}</h4>
                <Progress p={progress((lessonInfo.items ?? []).map(itemKey), review, notes)} />
                <CommentBox dir={dir} k={`lesson/${lessonInfo.oid}`} meta={{ label: lsiText(lessonInfo.name, lang), where: `${lsiText(lessonInfo.topic.block.name, lang)} › ${lsiText(lessonInfo.topic.name, lang)}` }} note={notes[`lesson/${lessonInfo.oid}`]?.note} placeholder={tr("Komentář k celé lekci: pořadí, chybějící témata, počet otázek…", "Comment on the whole lesson: order, missing topics, number of questions…")} />
                <p className="cp-hint mute">{notesList(notes).length ? tr(`${plural(notesList(notes).length, ["komentář", "komentáře", "komentářů"], ["comment", "comments"])} čeká na odeslání agentovi: napište mu v chatu, nebo použijte tlačítka na záložce Struktura.`, `${plural(notesList(notes).length, ["komentář", "komentáře", "komentářů"], ["comment", "comments"])} waiting to be sent to the agent: write to it in the chat, or use the buttons on the Structure tab.`) : tr("Komentáře se pošlou agentovi s příští zprávou v chatu.", "Comments are sent to the agent with your next chat message.")}</p>
              </aside>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
