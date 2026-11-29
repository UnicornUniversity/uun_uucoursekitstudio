// Comments of the author on the course as it is (blocks, topics, lessons, cards, questions): what should change where. They are
// written in the overview of the structure (like the comments of a plan) and go to the agent with the next message, then they are
// cleared. Kept per course in this computer (localStorage), so they survive a restart until they are sent.
import { useState, useEffect } from "uu5g05";
import { t as tr } from "./i18n.js";

const keyOf = (dir) => `ckstudio.notes:${String(dir ?? "").split(/[\\/]/).pop()}`;
const subs = new Set();

/** { [entityKey]: { note, label, where } } — entityKey e.g. "lesson/<oid>". */
export function readNotes(dir) {
  try { const v = JSON.parse(localStorage.getItem(keyOf(dir))); return v && typeof v === "object" ? v : {}; } catch { return {}; }
}
function write(dir, notes) {
  try { localStorage.setItem(keyOf(dir), JSON.stringify(notes)); } catch { /* per viewer */ }
  for (const fn of subs) fn(dir);
}
/** Sets (or, with an empty note, removes) the comment of one part of the course. */
export function setNote(dir, key, note, meta = {}) {
  const notes = { ...readNotes(dir) }, t = String(note ?? "").trim();
  if (t) notes[key] = { ...notes[key], ...meta, note: t }; else delete notes[key];
  write(dir, notes);
}
export const clearNotes = (dir) => write(dir, {});

/** The comments of the course, kept in step with every change (any component of the window). */
export function useNotes(dir) {
  const [notes, setNotes] = useState(() => readNotes(dir));
  useEffect(() => {
    setNotes(readNotes(dir));
    const fn = (d) => { if (keyOf(d) === keyOf(dir)) setNotes(readNotes(dir)); };
    subs.add(fn);
    return () => subs.delete(fn);
  }, [dir]);
  return notes;
}

const KIND_CS = { block: tr("Blok", "Block"), topic: tr("Téma", "Topic"), lesson: tr("Lekce", "Lesson"), knowledgeCard: tr("Kartička", "Card"), question: tr("Otázka", "Question") };

/** The list for the agent and for the chat: [{ key, label, note }] in the order of the course. */
export function notesList(notes) {
  return Object.entries(notes ?? {}).map(([key, v]) => ({ key, label: `${KIND_CS[key.split("/")[0]] ?? tr("Položka", "Item")} ${tr("„", "“")}${v.label || tr("(bez názvu)", "(untitled)")}“${v.where ? ` (${v.where})` : ""}`, note: v.note }));
}

/** What the agent reads: each part of the course with its key (for entity_get / lesson_get) and the comment on it. */
export function notesMessage(list) {
  if (!list?.length) return "";
  const lines = list.map((n) => `- ${n.label} [${n.key}]: ${n.note}`).join("\n");
  return tr(
    `Moje komentáře ke stávající struktuře kurzu (co se kde má změnit; klíč v hranatých závorkách najdeš nástroji course_outline / entity_get / lesson_get):\n${lines}`,
    `My comments on the current structure of the course (what should change where; find the key in square brackets with the tools course_outline / entity_get / lesson_get):\n${lines}`,
  );
}
