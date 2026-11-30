// The comments of the authors on the course as it is (blocks, topics, lessons, cards, questions: what should change where), written in
// the preview and on the Structure tab (.studio/notes.json). They go to the agent with the next message and are cleared then; they are
// part of the review report and travel to the other authors with the shared data of the branch (merged: shareMerge.mjs mergeNotes).
// { notes: { [key]: { note, label, where, at, by } }, removed: { [key]: at } } — `removed` keeps a cleared comment from coming back
// with a merge of an older copy.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { STUDIO_DIR } from "./courseStore.mjs";

const FILE = "notes.json";
const empty = () => ({ notes: {}, removed: {} });

export async function readNotesFile(dir) {
  try { const v = JSON.parse(await readFile(path.join(dir, STUDIO_DIR, FILE), "utf8")); return { notes: v?.notes ?? {}, removed: v?.removed ?? {} }; } catch { return empty(); }
}
/** Written only when it changes (an unchanged file keeps the shared data of the branch up to date). */
async function write(dir, v) {
  const file = path.join(dir, STUDIO_DIR, FILE), text = JSON.stringify(v, null, 2);
  if ((await readFile(file, "utf8").catch(() => null)) === text) return;
  if (!Object.keys(v.notes).length && !Object.keys(v.removed).length && !(await readFile(file, "utf8").catch(() => null))) return; // nothing to keep
  await mkdir(path.join(dir, STUDIO_DIR), { recursive: true });
  await writeFile(file, text);
}

let chain = Promise.resolve();
const serial = (fn) => (chain = chain.then(fn, fn));

/** Sets (or, with an empty text, removes) the comment of one part of the course. → the notes. */
export function setNoteFile(dir, key, text, meta = {}, by = null) {
  return serial(async () => {
    const v = await readNotesFile(dir), t = String(text ?? "").trim().slice(0, 4000), now = new Date().toISOString();
    if (t) { v.notes[key] = { ...v.notes[key], ...pick(meta), note: t, at: now, ...(by ? { by } : {}) }; delete v.removed[key]; }
    else if (v.notes[key]) { delete v.notes[key]; v.removed[key] = now; }
    await write(dir, v);
    return v.notes;
  });
}
const pick = (m) => ({ ...(m?.label != null ? { label: String(m.label).slice(0, 300) } : {}), ...(m?.where != null ? { where: String(m.where).slice(0, 300) } : {}) });

/** Removes the given comments (all when `keys` is not given): they were sent to the agent. */
export function clearNotesFile(dir, keys = null) {
  return serial(async () => {
    const v = await readNotesFile(dir), now = new Date().toISOString();
    for (const k of keys ?? Object.keys(v.notes)) if (v.notes[k]) { delete v.notes[k]; v.removed[k] = now; }
    await write(dir, v);
    return v.notes;
  });
}

/** Comments brought over from the window's own storage (older versions kept them there): added where the file has none. */
export function importNotes(dir, notes) {
  return serial(async () => {
    const v = await readNotesFile(dir), now = new Date().toISOString();
    for (const [k, n] of Object.entries(notes ?? {})) if (n?.note && !v.notes[k] && !v.removed[k]) v.notes[k] = { ...pick(n), note: String(n.note).slice(0, 4000), at: now };
    await write(dir, v);
    return v.notes;
  });
}
