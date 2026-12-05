// The review of a course: which cards, questions and lessons the author went through and found right (.studio/review.json).
// A mark keeps a fingerprint of the entity: once the entity changes (the author or the agent edited it), the mark no longer holds.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { STUDIO_DIR } from "./courseStore.mjs";
import { unlayout } from "./courseModel/layout.mjs";

const FILE = "review.json";
const hash = (v) => createHash("sha1").update(JSON.stringify(v ?? null)).digest("hex").slice(0, 16);
const deep = (v, f) => (Array.isArray(v) ? v.map((x) => deep(x, f)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x, f)])) : typeof v === "string" ? f(v) : v);
const noState = (e) => (e && typeof e === "object" ? { ...e, state: undefined } : e);
/** A text as it reads: without the look (unlayout), the <uu5string/> mark and what uuCourseKit adds when it saves (zero-width spaces). */
const textOfV1 = (s) => unlayout(s).replace(/\u200b/g, "").replace(/^\s*<uu5string\s*\/>/, "").replace(/\s+/g, " ").replace(/ ?(<[^<>]*>) ?/g, "$1").trim(); // the look trims the spaces around pictures
// …and around components whose attributes hold markup (a diagram: value="<uu5json/>…"), which the tag pattern above cannot see
const textOf = (s) => textOfV1(s).replace(/ (?=<[A-Z])/g, "").replace(/\/> /g, "/>");
/** Empty texts (an LSI with empty languages, "") are no text: uuCourseKit gives back { cs: "" } for what was null. */
function neutral(v, tf = textOf) {
  if (typeof v === "string") { const t = tf(v); return t === "" ? null : t; }
  if (Array.isArray(v)) return v.map((x) => neutral(x, tf));
  if (v && typeof v === "object") {
    const out = {};
    for (const [k, x] of Object.entries(v)) { const n = neutral(x, tf); if (n !== null && n !== undefined && !(typeof n === "object" && !Array.isArray(n) && !Object.keys(n).length)) out[k] = n; }
    return out;
  }
  return v;
}
/**
 * What an entity says, without its state, the look of its texts and what uuCourseKit changes when it saves them: publishing what was
 * reviewed, wrapping its texts in the look of uuCourseKit (Section + Block, font sizes) or downloading it back must not undo a review or
 * make a finding stale.
 */
export const fingerprint = (e) => hash(neutral(noState(e)));
/**
 * Does a fingerprint made earlier still hold for the entity? Also the fingerprints of earlier versions of the Studio: the whole entity
 * (before the state was left out) and the texts as they were before the look wrapped them (plain, with or without <uu5string/>).
 */
export function fpMatches(fp, e) {
  if (!fp) return false;
  if (fp === fingerprint(e)) return true;
  // made before the spaces around components were left out: as it was then, also with the space the look took away before a component
  const spacedV1 = (s) => textOfV1(unlayout(s).replace(/([^\s>"])(<[A-Z])/g, "$1 $2"));
  if (fp === hash(neutral(noState(e), textOfV1)) || fp === hash(neutral(noState(e), spacedV1))) return true;
  const unwrapped = deep(e, unlayout), plain = deep(e, (s) => { const u = unlayout(s); return u === s ? s : u.replace(/^<uu5string\/>/, ""); });
  return [e, unwrapped, plain].some((x) => fp === hash(noState(x)) || fp === hash(x));
}
const holds = fpMatches;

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
