// Undo / redo of the author's changes to the course (course:mutate): each change keeps the entities it touched as they were before
// and after it (null = the entity did not exist). Undo writes the "before" back, redo the "after". A change made meanwhile by
// someone else (the agent, a pull) to the same entities stops undo instead of overwriting it. Kept in memory, per course.
import { L } from "./uiLang.mjs";
import { hashOf } from "./courseModel/normalize.mjs";

const LIMIT = 100;

export function createHistory() {
  const stacks = new Map(); // dir → { undo: [], redo: [] }
  const of = (dir) => { if (!stacks.has(dir)) stacks.set(dir, { undo: [], redo: [] }); return stacks.get(dir); };
  const state = (dir) => { const s = of(dir); return { undo: s.undo.at(-1)?.label ?? null, redo: s.redo.at(-1)?.label ?? null }; };
  return {
    /** A change: `before` / `after` map key → entity | null for every touched key. */
    record(dir, label, before, after) {
      if (!Object.keys(before).length) return state(dir);
      const s = of(dir);
      s.undo.push({ label, before, after });
      if (s.undo.length > LIMIT) s.undo.shift();
      s.redo = [];
      return state(dir);
    },
    state,
    clear(dir) { stacks.delete(dir); },
    /**
     * Takes the change to undo (or redo) after checking that its entities are still as it left them; `current(key)` gives the entity
     * now. Returns { entry, write: key → entity | null } or throws.
     */
    take(dir, which, current) {
      const s = of(dir), from = which === "undo" ? s.undo : s.redo, to = which === "undo" ? s.redo : s.undo;
      const entry = from.at(-1);
      if (!entry) throw Object.assign(new Error(which === "undo" ? L("Není co vrátit.", "Nothing to undo.") : L("Není co zopakovat.", "Nothing to redo.")), { code: "nothing" });
      const expect = which === "undo" ? entry.after : entry.before, write = which === "undo" ? entry.before : entry.after;
      const moved = Object.keys(expect).filter((k) => (expect[k] == null ? current(k) != null : current(k) == null || hashOf(current(k)) !== hashOf(expect[k])));
      if (moved.length) { s.undo = []; s.redo = []; throw new Error(L(`„${entry.label}“ už nejde ${which === "undo" ? "vrátit" : "zopakovat"}: položky se mezitím změnily jinde (agent, stažení).`, `“${entry.label}” can no longer be ${which === "undo" ? "undone" : "redone"}: the items have changed elsewhere since (the agent, a pull).`)); }
      from.pop(); to.push(entry);
      return { entry, write };
    },
  };
}
