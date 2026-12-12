// The comment of an author for the agent on one part of the course (a card, a question, a lesson, a topic): written in the preview,
// on the Structure tab or in the editor of a card or question; kept in structureNotes and sent to the agent with the next chat message.
import React from "react";
import { useState, useEffect } from "uu5g05";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { setNote, useNotes } from "./structureNotes.js";

/** Quick reasons a click adds to the comment. */
export const TAGS = [
  t("Chybná správná odpověď", "Wrong correct answer"), t("Nejasné zadání", "Unclear wording"), t("Překlep / gramatika", "Typo / grammar"), t("Slabý distraktor", "Weak distractor"),
  t("Chybí obrázek", "Missing image"), t("Příliš těžké", "Too hard"), t("Příliš snadné", "Too easy"), t("Neodpovídá cíli lekce", "Doesn’t fit the lesson goal"),
];

/** A comment of the author on a part of the course (the same comments as on the Structure tab). */
export function CommentBox({ dir, k, meta, note, placeholder = t("Co tu upravit?", "What should change here?"), withTags, autoFocus }) {
  const [text, setText] = useState(note ?? "");
  useEffect(() => setText(note ?? ""), [k, note]);
  const save = (v) => setNote(dir, k, v, meta);
  return (
    <div className="cp-cbox">
      <textarea className="field" rows={3} autoFocus={autoFocus} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => text.trim() !== (note ?? "") && save(text)}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); save(text); e.currentTarget.blur(); } }} aria-label={t("Komentář", "Comment")} />
      {withTags && (
        <div className="cp-tags">{TAGS.map((t) => <button key={t} type="button" onClick={() => { const v = text.trim() ? `${text.trim()}; ${t.toLowerCase()}` : t; setText(v); save(v); }}>{t}</button>)}</div>
      )}
      {note && <div className="cp-csaved mute">{t("Uloženo · pošle se agentovi s příští zprávou", "Saved · sent to the agent with your next message")}<button type="button" className="cp-x" onClick={() => { setText(""); save(""); }}>{t("Smazat", "Delete")}</button></div>}
    </div>
  );
}

/**
 * The comment in an editor (card, question, lesson, topic, block): a "Comment" button for the tools of the editor and the box under its head. The box
 * is shown while a comment is saved, or after the button opens it.
 */
export function useItemComment(dir, k, meta, { withTags = true, placeholder } = {}) {
  const notes = useNotes(dir);
  const note = notes[k]?.note;
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [k]);
  const shown = open || Boolean(note);
  const button = (
    <button type="button" className={note ? "on" : ""} aria-pressed={shown} onClick={() => setOpen(note ? true : !open)}
      title={note ? t(`Komentář pro agenta: ${note}`, `Comment for the agent: ${note}`) : t("Napsat agentovi, co tu upravit; pošle se s příští zprávou v chatu", "Tell the agent what to change here; sent with your next chat message")}>
      <Ico name="comment" />{t("Komentovat", "Comment")}
    </button>
  );
  const box = shown && (
    <div className="cv-card ed-note">
      <label className="cp-lab">{t("Komentář pro agenta", "Comment for the agent")}</label>
      <CommentBox dir={dir} k={k} meta={meta} note={note} withTags={withTags} {...(placeholder ? { placeholder } : {})} autoFocus={open && !note} />
      {!note && <div className="cp-csaved mute">{t("Pošle se agentovi s příští zprávou v chatu (Enter uloží)", "Sent to the agent with your next chat message (Enter saves)")}<button type="button" className="cp-x" onClick={() => setOpen(false)}>{t("Zavřít", "Close")}</button></div>}
    </div>
  );
  return { button, box };
}
