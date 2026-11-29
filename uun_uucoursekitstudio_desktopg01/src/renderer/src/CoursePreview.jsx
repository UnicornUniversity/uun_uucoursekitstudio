// Preview and review of the course over the whole window: the course as a student meets it in uuCourseKit (the course menu with
// the tiles of topics and their pictures, the lessons of a topic, a lesson item by item: a card to flip, a question to answer and
// check) and, in the Review mode, a panel where the author marks what is right, comments on what should change (the comments of
// structureNotes.js: they go to the agent) or opens the editor.
import React from "react";
import { useState, useEffect, useRef, useCallback } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Ico, useToast } from "./ui.jsx";
import CourseTile from "./CourseTile.jsx";
import { QuestionPreview, StudentCard } from "./ItemPreview.jsx";
import { QUESTION_LABEL } from "./editors.jsx";
import { setNote, notesList } from "./structureNotes.js";

const POS_KEY = (dir) => `ckstudio.preview:${String(dir).split(/[\\/]/).pop()}`;
const plural = (n, one, few, many) => `${n} ${n === 1 ? one : n > 1 && n < 5 ? few : many}`;
const plain = (v, lang) => lsiText(v, lang).replace(/<uu5string\s*\/>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const itemKey = (it) => `${it.type}/${it.oid}`;
const kindLabel = (it) => (it.type === "knowledgeCard" ? "Kartička" : `${it.qtype ?? it.data?.type ?? ""} · ${QUESTION_LABEL[it.qtype ?? it.data?.type] ?? "otázka"}`);
const TAGS = ["Chybná správná odpověď", "Nejasné zadání", "Překlep / gramatika", "Slabý distraktor", "Chybí obrázek", "Příliš těžké", "Příliš snadné", "Neodpovídá cíli lekce"];

function TopicPicture({ dir, t, lang }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let live = true;
    if (t.imageOid) call("assets:remote", dir, "topic", t.oid, t.imageOid).then((u) => live && setUrl(u), () => {});
    return () => { live = false; };
  }, [dir, t.oid, t.imageOid]);
  const name = lsiText(t.name, lang) || "?";
  if (url) return <img className="cp-pic" src={url} alt="" />;
  // no picture yet: a calm placeholder with the initials (uuCourseKit shows the topic picture here)
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return <div className="cp-pic none" style={{ "--h": hue }} title="Téma zatím nemá obrázek"><span>{name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}</span></div>;
}

/** Reviewed / all and comments of a list of keys. */
function progress(keys, review, notes) {
  return { all: keys.length, ok: keys.filter((k) => review[k] === "ok").length, changed: keys.filter((k) => review[k] === "changed").length, notes: keys.filter((k) => notes[k]).length };
}
function Progress({ p, small }) {
  if (!p.all) return null;
  return (
    <span className={`cp-prog${small ? " small" : ""}`} title={`Zrevidováno ${p.ok} z ${p.all}${p.changed ? `, ${p.changed} změněno po revizi` : ""}`}>
      <i style={{ "--p": `${(100 * p.ok) / p.all}%` }} /><span>{p.ok}/{p.all}</span>{p.notes > 0 && <b className="cp-nc">💬 {p.notes}</b>}
    </span>
  );
}

/** A comment of the author on a part of the course (the same comments as on the Structure tab). */
function CommentBox({ dir, k, meta, note, placeholder = "Co tu upravit?", withTags }) {
  const [text, setText] = useState(note ?? "");
  useEffect(() => setText(note ?? ""), [k, note]);
  const save = (v) => setNote(dir, k, v, meta);
  return (
    <div className="cp-cbox">
      <textarea className="field" rows={3} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => text.trim() !== (note ?? "") && save(text)}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(text); e.currentTarget.blur(); } }} aria-label="Komentář" />
      {withTags && (
        <div className="cp-tags">{TAGS.map((t) => <button key={t} type="button" onClick={() => { const v = text.trim() ? `${text.trim()}; ${t.toLowerCase()}` : t; setText(v); save(v); }}>{t}</button>)}</div>
      )}
      {note && <div className="cp-csaved mute">Uloženo · pošle se agentovi s příští zprávou<button type="button" className="cp-x" onClick={() => { setText(""); save(""); }}>Smazat</button></div>}
    </div>
  );
}

/** `start` = the view to open; `onEdit(lessonOid, key)` opens an editor (the preview remembers where it was). */
export default function CoursePreview({ dir, course, lang, languages, onLang, notes, onClose, onEdit }) {
  const tree = course.tree;
  const toast = useToast();
  const [at, setAt] = useState(() => { try { return JSON.parse(localStorage.getItem(POS_KEY(dir))) ?? { view: "home" }; } catch { return { view: "home" }; } });
  const [mode, setMode] = useState(() => { try { return localStorage.getItem("ckstudio.previewMode") ?? "view"; } catch { return "view"; } });
  const [review, setReview] = useState({});
  const [logo, setLogo] = useState(null);
  const [lesson, setLesson] = useState(null); // { oid, items: [{ type, oid, data }] }
  const body = useRef(null);
  useEffect(() => { try { localStorage.setItem(POS_KEY(dir), JSON.stringify(at)); localStorage.setItem("ckstudio.previewMode", mode); } catch { /* per viewer */ } }, [at, mode, dir]);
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
  const index = Math.min(at.index ?? 0, Math.max(items.length - 1, 0));
  const cur = items[index] ?? null;
  const curKey = cur ? itemKey(cur) : null;
  const lessonIdx = lessons.findIndex((l) => l.oid === at.lessonOid);
  const go = (i) => {
    if (i >= 0 && i < items.length) return setAt({ ...at, index: i });
    const next = lessons[lessonIdx + (i < 0 ? -1 : 1)];
    if (next) setAt({ view: "lesson", topicOid: next.topic.oid, lessonOid: next.oid, index: i < 0 ? 9999 : 0 });
  };
  const mark = useCallback(async (key, ok) => {
    try { setReview(await call("review:set", dir, key, ok)); } catch (e) { toast(e.message, { err: true }); }
  }, [dir, toast]);
  /** The next item no one reviewed yet (from the current place on), across lessons. */
  function nextUnreviewed() {
    const order = lessons.flatMap((l) => (l.items ?? []).map((it, i) => ({ l, i, k: itemKey(it) })));
    const from = order.findIndex((o) => o.l.oid === at.lessonOid && o.i === index);
    const hit = [...order.slice(from + 1), ...order.slice(0, from + 1)].find((o) => review[o.k] !== "ok");
    if (!hit) return toast("Všechny položky kurzu jsou zrevidované.");
    setAt({ view: "lesson", topicOid: hit.l.topic.oid, lessonOid: hit.l.oid, index: hit.i });
  }
  const okAndNext = async () => { if (!curKey) return; await mark(curKey, true); go(index + 1); };

  useEffect(() => {
    const k = (e) => {
      if (e.target.closest?.("input,textarea,select,[contenteditable]") || document.querySelector("[aria-modal=true]")) return;
      if (e.key === "Escape") { e.stopPropagation(); if (at.view === "lesson") setAt({ view: "topic", topicOid: at.topicOid }); else if (at.view === "topic") setAt({ view: "home" }); else onClose(); }
      else if (at.view === "lesson" && e.key === "ArrowRight") go(index + 1);
      else if (at.view === "lesson" && e.key === "ArrowLeft") go(index - 1);
      else if (at.view === "lesson" && mode === "review" && e.key.toLowerCase() === "r" && !e.metaKey && !e.ctrlKey) { e.preventDefault(); okAndNext(); }
      else if (at.view === "lesson" && mode === "review" && e.key.toLowerCase() === "c" && !e.metaKey && !e.ctrlKey) { e.preventDefault(); document.querySelector(".cp-review textarea")?.focus(); }
      else return;
    };
    document.addEventListener("keydown", k, true);
    return () => document.removeEventListener("keydown", k, true);
  });

  const courseName = lsiText(course.course?.name, lang) || course.project?.name;
  const bg = course.course?.fullBackgroundColorConfig ?? course.course?.dimmedBackgroundColorConfig;
  const heroStyle = bg?.mainColor ? { "--hero": bg.mainColor, "--hero2": bg.gradient?.secondColor ?? bg.mainColor, color: bg.textTone === "dark" ? "#1b1f24" : "#fff" } : undefined;
  const crumbs = (
    <nav className="cp-crumbs" aria-label="Kde jste">
      <button type="button" onClick={() => setAt({ view: "home" })}>Přehled kurzu</button>
      {topic && <><span>›</span><button type="button" onClick={() => setAt({ view: "topic", topicOid: topic.oid })}>{lsiText(topic.name, lang)}</button></>}
      {at.view === "lesson" && lessonInfo && <><span>›</span><b>{lsiText(lessonInfo.name, lang)}</b></>}
    </nav>
  );

  return (
    <section id="coursepreview" className={`mode-${mode}`} aria-label="Náhled kurzu">
      <header className="pcv-head cp-head">
        <div className="pcv-titles">
          <span className="pcv-k">{mode === "review" ? "Revize kurzu" : "Náhled kurzu"} · tak ho uvidí student</span>
          <h2 className="pcv-name">{courseName}</h2>
        </div>
        <div className="pcv-ctl">
          <span className="cp-total"><Progress p={total} /><small className="mute">zrevidováno</small></span>
          {languages.length > 1 && <div className="tbgroup" role="radiogroup" aria-label="Jazyk">{languages.map((l) => <button key={l} type="button" role="radio" aria-checked={lang === l} className={lang === l ? "on" : ""} onClick={() => onLang(l)}><span>{l}</span></button>)}</div>}
          <div className="tbgroup" role="radiogroup" aria-label="Režim">
            <button type="button" role="radio" aria-checked={mode === "view"} className={mode === "view" ? "on" : ""} onClick={() => setMode("view")}><Ico name="eye" /><span>Prohlížet</span></button>
            <button type="button" role="radio" aria-checked={mode === "review"} className={mode === "review" ? "on" : ""} onClick={() => setMode("review")}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11l3 3 8-8" /><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg><span>Revidovat</span></button>
          </div>
          {mode === "review" && <div className="tbgroup"><button type="button" onClick={nextUnreviewed} title="Další nezrevidovaná položka" aria-label="Další nezrevidovaná položka"><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h12" /><path d="M13 6l6 6-6 6" /></svg><span>Další nezrevidovaná</span></button></div>}
          <button type="button" className="dlg-x icon" title="Zavřít (Esc)" aria-label="Zavřít" onClick={onClose}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" /></svg></button>
        </div>
      </header>

      <div className="cp-body" ref={body}>
        {at.view === "home" && (
          <div className="cp-home">
            <div className="cp-hero" style={heroStyle}>
              {logo ? <div className="cp-logo"><CourseTile logo={logo} fallbackTitle={courseName} lang={lang} /></div> : null}
              <div className="cp-hero-t"><span>Kurz</span><h1>{courseName}</h1>{plain(course.course?.desc, lang) && <p>{plain(course.course?.desc, lang)}</p>}</div>
            </div>
            {tree.blocks.map((b) => (
              <section key={b.oid} className="cp-block">
                <h3>{lsiText(b.name, lang) || "(bez názvu)"}<small className="mute">{plural(b.topics.length, "téma", "témata", "témat")}</small></h3>
                <div className="cp-tiles">
                  {b.topics.map((t) => {
                    const p = progress(t.lessons.flatMap(keysOfLesson).filter((k) => !k.startsWith("lesson/")), review, notes);
                    return (
                      <button key={t.oid} type="button" className="cp-tile" onClick={() => setAt({ view: "topic", topicOid: t.oid })}>
                        <TopicPicture dir={dir} t={t} lang={lang} />
                        <b>{lsiText(t.name, lang) || "(bez názvu)"}</b>
                        <small className="mute">{plural(t.lessons.length, "lekce", "lekce", "lekcí")}{notes[`topic/${t.oid}`] ? " · 💬" : ""}</small>
                        {mode === "review" && <Progress p={p} small />}
                        <span className="cp-tbtn">Detail tématu</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
            {!tree.blocks.length && <p className="mute">Kurz zatím nemá strukturu.</p>}
          </div>
        )}

        {at.view === "topic" && topic && (
          <div className="cp-topic">
            {crumbs}
            <div className="cp-thead"><TopicPicture dir={dir} t={topic} lang={lang} /><div><h2>{lsiText(topic.name, lang)}</h2><span className="mute">{plural(topic.lessons.length, "lekce", "lekce", "lekcí")}</span></div></div>
            {mode === "review" && <CommentBox dir={dir} k={`topic/${topic.oid}`} meta={{ label: lsiText(topic.name, lang), where: `blok ${lsiText(topic.block.name, lang)}` }} note={notes[`topic/${topic.oid}`]?.note} placeholder="Komentář k tématu: název, pořadí lekcí, obrázek…" />}
            <div className="cp-lessons">
              {topic.lessons.map((l) => {
                const its = l.items ?? [], cards = its.filter((i) => i.type === "knowledgeCard").length;
                const p = progress(its.map(itemKey), review, notes);
                return (
                  <article key={l.oid} className={`cp-lesson${review[`lesson/${l.oid}`] === "ok" ? " done" : ""}`}>
                    <div className="cp-lmain">
                      <h3><button type="button" className="sv-link" onClick={() => setAt({ view: "lesson", topicOid: topic.oid, lessonOid: l.oid, index: 0 })}>{lsiText(l.name, lang) || "(bez názvu)"}</button>{notes[`lesson/${l.oid}`] && <span title={notes[`lesson/${l.oid}`].note}> 💬</span>}</h3>
                      {plain(l.desc, lang) && <p>{plain(l.desc, lang)}</p>}
                      <div className="cp-lmeta mute"><span>{plural(its.length - cards, "otázka", "otázky", "otázek")}</span><span>{plural(cards, "kartička", "kartičky", "kartiček")}</span>{mode === "review" && <Progress p={p} small />}</div>
                    </div>
                    <button type="button" className="cp-go" disabled={!its.length} onClick={() => setAt({ view: "lesson", topicOid: topic.oid, lessonOid: l.oid, index: 0 })}>{mode === "review" ? "Revidovat lekci" : "Projít lekci"}</button>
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
                <button type="button" className="icon" aria-label="Předchozí" title="Předchozí (←)" disabled={index === 0 && lessonIdx <= 0} onClick={() => go(index - 1)}>‹</button>
                <span>{items.length ? `${index + 1} / ${items.length}` : "—"}</span>
                <button type="button" className="icon" aria-label="Další" title="Další (→)" disabled={index >= items.length - 1 && lessonIdx >= lessons.length - 1} onClick={() => go(index + 1)}>›</button>
              </div>
              <div className="cp-stage">
                {!lesson ? <p className="mute">Načítám lekci…</p> : !cur ? <p className="mute">Lekce zatím nemá kartičky ani otázky.</p> : !cur.data ? <p className="mute">Položka chybí.</p>
                  : <div className="cp-sheet ip-body uu5-content" key={`${curKey}#${lang}`}>{cur.type === "knowledgeCard" ? <StudentCard card={cur.data} lang={lang} onContinue={() => go(index + 1)} /> : <QuestionPreview q={{ ...cur.data, oid: cur.oid }} dir={dir} lang={lang} />}</div>}
              </div>
              <div className="cp-dots" role="tablist" aria-label="Položky lekce">
                {items.map((it, i) => {
                  const k = itemKey(it);
                  return <button key={k} type="button" role="tab" aria-selected={i === index} className={`${i === index ? "on" : ""} ${review[k] ?? ""}${notes[k] ? " noted" : ""} ${it.type === "knowledgeCard" ? "card" : "q"}`} title={`${i + 1}. ${lsiText(it.data?.name, lang)}${review[k] === "ok" ? " · zrevidováno" : review[k] === "changed" ? " · změněno po revizi" : ""}${notes[k] ? ` · 💬 ${notes[k].note}` : ""}`} onClick={() => setAt({ ...at, index: i })}>{it.type === "knowledgeCard" ? "K" : i + 1}</button>;
                })}
              </div>
            </div>
            {mode === "review" && cur && (
              <aside className="cp-review" aria-label="Revize položky">
                <div className="cp-rk mute">{kindLabel({ ...cur, qtype: cur.data?.type })}</div>
                <h3>{lsiText(cur.data?.name, lang) || "(bez názvu)"}</h3>
                <div className={`cp-state ${review[curKey] ?? "none"}`}>{review[curKey] === "ok" ? "✓ Zrevidováno" : review[curKey] === "changed" ? "⚠ Změněno po revizi: projděte znovu" : "Zatím nezrevidováno"}</div>
                <div className="cp-ract">
                  {review[curKey] === "ok"
                    ? <button type="button" onClick={() => mark(curKey, false)}>Zrušit značku</button>
                    : <button type="button" className="primary" onClick={okAndNext} title="Označit jako v pořádku a jít na další (R)">✓ V pořádku <kbd>R</kbd></button>}
                  <button type="button" onClick={() => onEdit(at.lessonOid, curKey)} title="Otevřít v editoru; náhled si pamatuje, kde jste"><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>Upravit</button>
                </div>
                <label className="cp-lab">Komentář pro agenta <kbd>C</kbd></label>
                <CommentBox dir={dir} k={curKey} meta={{ label: lsiText(cur.data?.name, lang), where: `lekce ${lsiText(lessonInfo.name, lang)}` }} note={notes[curKey]?.note} withTags />
                <hr />
                <div className="cp-rk mute">Lekce</div>
                <h4>{lsiText(lessonInfo.name, lang)}</h4>
                <Progress p={progress((lessonInfo.items ?? []).map(itemKey), review, notes)} />
                <CommentBox dir={dir} k={`lesson/${lessonInfo.oid}`} meta={{ label: lsiText(lessonInfo.name, lang), where: `${lsiText(lessonInfo.topic.block.name, lang)} › ${lsiText(lessonInfo.topic.name, lang)}` }} note={notes[`lesson/${lessonInfo.oid}`]?.note} placeholder="Komentář k celé lekci: pořadí, chybějící témata, počet otázek…" />
                <p className="cp-hint mute">{notesList(notes).length ? `${plural(notesList(notes).length, "komentář", "komentáře", "komentářů")} čeká na odeslání agentovi: napište mu v chatu, nebo použijte tlačítka na záložce Struktura.` : "Komentáře se pošlou agentovi s příští zprávou v chatu."}</p>
              </aside>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
