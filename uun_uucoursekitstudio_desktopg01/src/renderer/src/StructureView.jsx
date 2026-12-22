// The course as it is, drawn like the reading view of a plan (blocks → topics → a grid of lesson cards with their cards and
// questions), where the author comments on any part: what should change there. The comments go to the agent (structureNotes.js).
import React from "react";
import { useState } from "uu5g05";
import { lsiText } from "./api.js";
import { setNote, notesList } from "./structureNotes.js";
import { t as tr, plural } from "@uun/uustudio-ui/i18n.js";
import CourseFlow from "./CourseFlow.jsx";
import { dragProps } from "./dragItem.js";

const ITEM_SHORT = (it) => (it.type === "knowledgeCard" ? "KC" : it.qtype ?? "?");

function Comment({ dir, k, meta, note, open, setOpen }) {
  if (!open && !note) return null;
  return open
    ? <textarea className="pv-comment-in" autoFocus rows={2} placeholder={tr("Komentář pro agenta: co tu změnit, proč…", "Comment for the agent: what to change here, and why…")} defaultValue={note ?? ""}
        onBlur={(e) => { setNote(dir, k, e.target.value, meta); setOpen(false); }}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.currentTarget.blur(); } if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } }} />
    : <p className="pv-comment" role="button" tabIndex={0} title={tr("Upravit komentář", "Edit comment")} onClick={() => setOpen(true)}>{note}</p>;
}
const CommentBtn = ({ on, onClick, always }) => (
  <button type="button" className={`pv-cbtn${on ? " on" : ""}${always ? " always" : ""}`} title={tr("Okomentovat: co tu změnit", "Comment: what to change here")} aria-label={tr("Okomentovat", "Comment")} onClick={(e) => { e.stopPropagation(); onClick(); }}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H6l-3 3V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z" /></svg>
  </button>
);

function LessonCard({ dir, l, n, where, notes, lang, onOpen, onOpenItem }) {
  const [open, setOpen] = useState(null); // the key whose comment is being written
  const items = l.items ?? [], lk = `lesson/${l.oid}`, name = lsiText(l.name, lang) || tr("(bez názvu)", "(untitled)");
  const cards = items.filter((i) => i.type === "knowledgeCard").length, qs = items.length - cards;
  return (
    <article className={`pv-lesson${notes[lk] ? " has-c" : ""}`} id={`sv-${l.oid}`}>
      <header>
        <span className="pv-num">{n}</span>
        <h4><button type="button" className="link" title={tr("Otevřít lekci", "Open lesson")} onClick={() => onOpen(lk)} {...dragProps({ key: lk, kind: tr("Lekce", "Lesson"), name, where })}>{name}</button></h4>
        <CommentBtn on={Boolean(notes[lk])} onClick={() => setOpen(lk)} />
      </header>
      <Comment dir={dir} k={lk} meta={{ label: name, where }} note={notes[lk]?.note} open={open === lk} setOpen={(v) => setOpen(v ? lk : null)} />
      <ul className="pv-items">
        {items.map((it) => {
          const ik = `${it.type}/${it.oid}`, iname = lsiText(it.name, lang) || tr("(bez názvu)", "(untitled)");
          return (
            <li key={ik} className={notes[ik] ? "has-c" : ""}>
              <span className={`pv-t ${it.type === "knowledgeCard" ? "card" : "q"}`}>{ITEM_SHORT(it)}</span>
              <span className="pv-in">
                <button type="button" className="link" title={tr("Otevřít", "Open")} onClick={() => onOpenItem(l.oid, ik)} {...dragProps({ key: ik, kind: it.type === "knowledgeCard" ? tr("Kartička", "Card") : tr(`Otázka ${it.qtype ?? ""}`.trim(), `Question ${it.qtype ?? ""}`.trim()), name: iname, where: tr(`lekce ${name}`, `lesson ${name}`) })}>{iname}</button>
                <Comment dir={dir} k={ik} meta={{ label: iname, where: tr(`lekce ${name}`, `lesson ${name}`) }} note={notes[ik]?.note} open={open === ik} setOpen={(v) => setOpen(v ? ik : null)} />
              </span>
              <CommentBtn on={Boolean(notes[ik])} onClick={() => setOpen(ik)} />
            </li>
          );
        })}
        {!items.length && <li className="pv-empty mute">{tr("Zatím bez kartiček a otázek", "No cards or questions yet")}</li>}
      </ul>
      <footer className="mute">{[cards && plural(cards, ["kartička", "kartičky", "kartiček"], ["card", "cards"]), qs && plural(qs, ["otázka", "otázky", "otázek"], ["question", "questions"])].filter(Boolean).join(" · ") || tr("zatím bez obsahu", "no content yet")}</footer>
    </article>
  );
}

/** A heading of a block or topic with its comment. */
function Head({ dir, k, meta, note, className, children }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className={`sv-head ${className}${note ? " has-c" : ""}`}>{children}<CommentBtn on={Boolean(note)} onClick={() => setOpen(true)} /></div>
      <div className="sv-hc"><Comment dir={dir} k={k} meta={meta} note={note} open={open} setOpen={setOpen} /></div>
    </>
  );
}

/** `onSend(plan)` sends the comments to the agent (plan = in Plan mode); `onOpen(key)`, `onOpenItem(lessonOid, key)` open editors. */
export default function StructureView({ dir, tree, tests = [], testIssues = {}, lang, notes, onOpen, onOpenItem, onSend, canSend, onAddTest }) {
  const count = notesList(notes).length;
  let n = 0;
  return (
    <div className="sv">
      {tree.blocks.length > 0 && <CourseFlow tree={tree} tests={tests} issues={testIssues} lang={lang} onOpen={onOpen} onAddTest={onAddTest} />}
      <div className="sv-bar">
        <span className="mute">{count ? tr(`${plural(count, ["komentář", "komentáře", "komentářů"], ["comment", "comments"])} pro agenta: pošlou se s příští zprávou v chatu, nebo hned tlačítkem.`, `${plural(count, ["komentář", "komentáře", "komentářů"], ["comment", "comments"])} for the agent: sent with your next chat message, or right away with a button.`) : tr("Bublinou u bloku, tématu, lekce, kartičky nebo otázky napíšete, co se tam má změnit. Agent dostane komentáře s příští zprávou.", "Use the bubble next to a block, topic, lesson, card or question to say what should change there. The agent gets the comments with your next message.")}</span>
        <span className="grow" />
        {count > 0 && canSend && (
          <>
            <button type="button" onClick={() => onSend(true)} title={tr("Agent nejdřív navrhne plán změn; nic se nezmění, dokud ho neschválíte", "The agent proposes a plan first; nothing changes until you approve it")}>{tr("Naplánovat změny", "Plan changes")}</button>
            <button type="button" className="primary" onClick={() => onSend(false)} title={tr("Agent rovnou upraví kurz podle komentářů", "The agent edits the course right away based on the comments")}>{tr("Upravit podle komentářů", "Apply comments")}</button>
          </>
        )}
      </div>
      <div className="pvw">
        {tree.blocks.map((b, bi) => {
          const bk = `block/${b.oid}`, bname = lsiText(b.name, lang) || tr("(bez názvu)", "(untitled)");
          return (
            <section key={bk} className="pv-block">
              <Head dir={dir} k={bk} meta={{ label: bname }} note={notes[bk]?.note} className="pv-bh">
                <span className="pv-bk">{tr(`Blok ${bi + 1}`, `Block ${bi + 1}`)}</span><button type="button" className="link" onClick={() => onOpen(bk)} {...dragProps({ key: bk, kind: tr("Blok", "Block"), name: bname })}>{bname}</button>
              </Head>
              {b.topics.map((t, ti) => {
                const tk = `topic/${t.oid}`, tname = lsiText(t.name, lang) || tr("(bez názvu)", "(untitled)");
                return (
                  <div key={tk} className="pv-topic">
                    <Head dir={dir} k={tk} meta={{ label: tname, where: tr(`blok ${bname}`, `block ${bname}`) }} note={notes[tk]?.note} className="pv-th">
                      <span className="pv-bk pv-tk">{tr(`Téma ${bi + 1}.${ti + 1}`, `Topic ${bi + 1}.${ti + 1}`)}</span><button type="button" className="link" onClick={() => onOpen(tk)} {...dragProps({ key: tk, kind: tr("Téma", "Topic"), name: tname, where: tr(`blok ${bname}`, `block ${bname}`) })}>{tname}</button><span className="mute">{plural(t.lessons.length, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])}</span>
                    </Head>
                    <div className="pv-grid">
                      {t.lessons.map((l) => <LessonCard key={l.oid} dir={dir} l={l} n={++n} where={`${bname} › ${tname}`} notes={notes} lang={lang} onOpen={onOpen} onOpenItem={onOpenItem} />)}
                      {!t.lessons.length && <div className="pv-empty mute">{tr("Téma zatím nemá lekce", "This topic has no lessons yet")}</div>}
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })}
        {!tree.blocks.length && <div className="pv-empty mute">{tr("Kurz zatím nemá strukturu. Požádejte agenta v režimu Plán o její návrh.", "The course has no structure yet. Ask the agent in Plan mode to propose one.")}</div>}
      </div>
    </div>
  );
}
