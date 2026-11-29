// The course as it is, drawn like the reading view of a plan (blocks → topics → a grid of lesson cards with their cards and
// questions), where the author comments on any part: what should change there. The comments go to the agent (structureNotes.js).
import React from "react";
import { useState } from "uu5g05";
import { lsiText } from "./api.js";
import { setNote, notesList } from "./structureNotes.js";

const plural = (n, one, few, many) => `${n} ${n === 1 ? one : n > 1 && n < 5 ? few : many}`;
const ITEM_SHORT = (it) => (it.type === "knowledgeCard" ? "K" : it.qtype ?? "?");

function Comment({ dir, k, meta, note, open, setOpen }) {
  if (!open && !note) return null;
  return open
    ? <textarea className="pv-comment-in" autoFocus rows={2} placeholder="Komentář pro agenta: co tu změnit, proč…" defaultValue={note ?? ""}
        onBlur={(e) => { setNote(dir, k, e.target.value, meta); setOpen(false); }}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.blur(); if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } }} />
    : <p className="pv-comment" role="button" tabIndex={0} title="Upravit komentář" onClick={() => setOpen(true)}>{note}</p>;
}
const CommentBtn = ({ on, onClick, always }) => (
  <button type="button" className={`pv-cbtn${on ? " on" : ""}${always ? " always" : ""}`} title="Okomentovat: co tu změnit" aria-label="Okomentovat" onClick={(e) => { e.stopPropagation(); onClick(); }}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H6l-3 3V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z" /></svg>
  </button>
);

function LessonCard({ dir, l, n, where, notes, lang, onOpen, onOpenItem }) {
  const [open, setOpen] = useState(null); // the key whose comment is being written
  const items = l.items ?? [], lk = `lesson/${l.oid}`, name = lsiText(l.name, lang) || "(bez názvu)";
  const cards = items.filter((i) => i.type === "knowledgeCard").length, qs = items.length - cards;
  return (
    <article className={`pv-lesson${notes[lk] ? " has-c" : ""}`} id={`sv-${l.oid}`}>
      <header>
        <span className="pv-num">{n}</span>
        <h4><button type="button" className="sv-link" title="Otevřít lekci" onClick={() => onOpen(lk)}>{name}</button></h4>
        <CommentBtn on={Boolean(notes[lk])} onClick={() => setOpen(lk)} />
      </header>
      <Comment dir={dir} k={lk} meta={{ label: name, where }} note={notes[lk]?.note} open={open === lk} setOpen={(v) => setOpen(v ? lk : null)} />
      <ul className="pv-items">
        {items.map((it) => {
          const ik = `${it.type}/${it.oid}`, iname = lsiText(it.name, lang) || "(bez názvu)";
          return (
            <li key={ik} className={notes[ik] ? "has-c" : ""}>
              <span className={`pv-t ${it.type === "knowledgeCard" ? "card" : "q"}`}>{ITEM_SHORT(it)}</span>
              <span className="pv-in">
                <button type="button" className="sv-link" title="Otevřít" onClick={() => onOpenItem(l.oid, ik)}>{iname}</button>
                <Comment dir={dir} k={ik} meta={{ label: iname, where: `lekce ${name}` }} note={notes[ik]?.note} open={open === ik} setOpen={(v) => setOpen(v ? ik : null)} />
              </span>
              <CommentBtn on={Boolean(notes[ik])} onClick={() => setOpen(ik)} />
            </li>
          );
        })}
        {!items.length && <li className="pv-empty mute">Zatím bez kartiček a otázek</li>}
      </ul>
      <footer className="mute">{[cards && plural(cards, "kartička", "kartičky", "kartiček"), qs && plural(qs, "otázka", "otázky", "otázek")].filter(Boolean).join(" · ") || "zatím bez obsahu"}</footer>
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
export default function StructureView({ dir, tree, lang, notes, onOpen, onOpenItem, onSend, canSend }) {
  const count = notesList(notes).length;
  let n = 0;
  return (
    <div className="sv">
      <div className="sv-bar">
        <span className="mute">{count ? `${plural(count, "komentář", "komentáře", "komentářů")} pro agenta: pošlou se s příští zprávou v chatu, nebo hned tlačítkem.` : "Bublinou u bloku, tématu, lekce, kartičky nebo otázky napíšete, co se tam má změnit. Agent dostane komentáře s příští zprávou."}</span>
        <span className="grow" />
        {count > 0 && canSend && (
          <>
            <button type="button" onClick={() => onSend(true)} title="Agent nejdřív navrhne plán změn; nic se nezmění, dokud ho neschválíte">Naplánovat změny</button>
            <button type="button" className="primary" onClick={() => onSend(false)} title="Agent rovnou upraví kurz podle komentářů">Upravit podle komentářů</button>
          </>
        )}
      </div>
      <div className="pvw">
        {tree.blocks.map((b, bi) => {
          const bk = `block/${b.oid}`, bname = lsiText(b.name, lang) || "(bez názvu)";
          return (
            <section key={bk} className="pv-block">
              <Head dir={dir} k={bk} meta={{ label: bname }} note={notes[bk]?.note} className="pv-bh">
                <span className="pv-bk">Blok {bi + 1}</span><button type="button" className="sv-link" onClick={() => onOpen(bk)}>{bname}</button>
              </Head>
              {b.topics.map((t) => {
                const tk = `topic/${t.oid}`, tname = lsiText(t.name, lang) || "(bez názvu)";
                return (
                  <div key={tk} className="pv-topic">
                    <Head dir={dir} k={tk} meta={{ label: tname, where: `blok ${bname}` }} note={notes[tk]?.note} className="pv-th">
                      <button type="button" className="sv-link" onClick={() => onOpen(tk)}>{tname}</button><span className="mute">{plural(t.lessons.length, "lekce", "lekce", "lekcí")}</span>
                    </Head>
                    <div className="pv-grid">
                      {t.lessons.map((l) => <LessonCard key={l.oid} dir={dir} l={l} n={++n} where={`${bname} › ${tname}`} notes={notes} lang={lang} onOpen={onOpen} onOpenItem={onOpenItem} />)}
                      {!t.lessons.length && <div className="pv-empty mute">Téma zatím nemá lekce</div>}
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })}
        {!tree.blocks.length && <div className="pv-empty mute">Kurz zatím nemá strukturu. Požádejte agenta v režimu Plán o její návrh.</div>}
      </div>
    </div>
  );
}
