// The review of a course: which cards, questions and lessons the author went through and found right (.studio/review.json).
// A mark keeps a fingerprint of the entity: once the entity changes (the author or the agent edited it), the mark no longer holds.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { STUDIO_DIR } from "./courseStore.mjs";

const FILE = "review.json";
const hash = (v) => createHash("sha1").update(JSON.stringify(v ?? null)).digest("hex").slice(0, 16);
/** The content of an entity without its state: publishing what was reviewed must not undo the review. */
export const fingerprint = (e) => hash(e && typeof e === "object" ? { ...e, state: undefined } : e);
const holds = (fp, e) => fp === fingerprint(e) || fp === hash(e); // marks made before the state was left out

/** The raw marks: { [key]: { fp, at } } (also of entities that are gone: a removal can be marked as reviewed too). */
export const readMarks = async (dir) => (await readRaw(dir)).marks;
async function readRaw(dir) {
  try { const v = JSON.parse(await readFile(path.join(dir, STUDIO_DIR, FILE), "utf8")); return v && typeof v.marks === "object" ? v : { marks: {} }; } catch { return { marks: {} }; }
}

/** { [key]: "ok" | "changed" } of the marked entities of `entities` ({ key: data }); unmarked keys are left out. */
export async function reviewState(dir, entities) {
  const { marks } = await readRaw(dir), out = {};
  for (const [key, m] of Object.entries(marks)) if (entities[key]) out[key] = holds(m.fp, entities[key]) ? "ok" : "changed";
  return out;
}

/** Marks (ok = true) or unmarks one entity as reviewed; `by` { name, uuIdentity } is who reviewed it (shared with the colleagues). */
export async function setReviewed(dir, key, entity, ok, by = null) {
  const raw = await readRaw(dir);
  if (ok) raw.marks[key] = { fp: fingerprint(entity), at: new Date().toISOString(), ...(by?.uuIdentity || by?.name ? { by } : {}) }; else delete raw.marks[key];
  await mkdir(path.join(dir, STUDIO_DIR), { recursive: true });
  await writeFile(path.join(dir, STUDIO_DIR, FILE), JSON.stringify(raw, null, 2));
}
