// Comments of the authors on the course as it is (blocks, topics, lessons, cards, questions): what should change where. They are
// written in the preview and on the Structure tab (like the comments of a plan) and go to the agent with the next message, then they are
// cleared. Kept in the project (.studio/notes.json, main/notes.mjs): they are part of the review report and travel to the other authors
// with the shared data of the branch. The window keeps a copy per course, so reading them is immediate.
import { useState, useEffect } from "uu5g05";
import { t as tr } from "@uun/uustudio-ui/i18n.js";
import { call, on } from "./api.js";

const nameOf = (dir) => String(dir ?? "").split(/[\\/]/).pop();
const legacyKey = (dir) => `ckstudio.notes:${nameOf(dir)}`; // where older versions kept them (this computer only)
const cache = new Map(); // course name → { [key]: note }
const loaded = new Set();
const subs = new Set();
const tell = (dir) => { for (const fn of subs) fn(dir); };

async function load(dir) {
  try {
    let notes = await call("notes:get", dir);
    // comments written by an older version in this window: moved into the project once
    let old = null;
    try { old = JSON.parse(localStorage.getItem(legacyKey(dir))); } catch { /* none */ }
    if (old && typeof old === "object" && Object.keys(old).length) { notes = await call("notes:import", dir, old); try { localStorage.removeItem(legacyKey(dir)); } catch { /* per viewer */ } }
    cache.set(nameOf(dir), notes ?? {});
  } catch { cache.set(nameOf(dir), cache.get(nameOf(dir)) ?? {}); }
  loaded.add(nameOf(dir));
  tell(dir);
}
try { on("notes:changed", (p) => { if (p?.dir) load(p.dir); }); } catch { /* outside the app (tests) */ }

/** { [entityKey]: { note, label, where, at, by } } — entityKey e.g. "lesson/<oid>". */
export function readNotes(dir) {
  if (!loaded.has(nameOf(dir))) { loaded.add(nameOf(dir)); load(dir); }
  return cache.get(nameOf(dir)) ?? {};
}
/** Sets (or, with an empty note, removes) the comment of one part of the course. */
export function setNote(dir, key, note, meta = {}) {
  const notes = { ...readNotes(dir) }, t = String(note ?? "").trim();
  if (t) notes[key] = { ...notes[key], ...meta, note: t }; else delete notes[key];
  cache.set(nameOf(dir), notes); tell(dir); // at once in the window; the file follows
  call("notes:set", dir, key, t, meta).catch(() => load(dir));
}
/** The comments were sent to the agent: removed (only those sent, when `keys` is given). */
export const clearNotes = (dir, keys) => {
  const notes = { ...readNotes(dir) };
  for (const k of keys ?? Object.keys(notes)) delete notes[k];
  cache.set(nameOf(dir), notes); tell(dir);
  call("notes:clear", dir, keys ?? null).catch(() => load(dir));
};

/** The comments of the course, kept in step with every change (any component of the window, a download of the shared data). */
export function useNotes(dir) {
  const [notes, setNotes] = useState(() => readNotes(dir));
  useEffect(() => {
    setNotes(readNotes(dir));
    const fn = (d) => { if (nameOf(d) === nameOf(dir)) setNotes(cache.get(nameOf(dir)) ?? {}); };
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
