// The check of a course (.studio/audit.json): findings of the fact review and of the persona test, the answers of the persona, and the
// personas (.studio/personas.json). A finding keeps the fingerprint of its entity: once the entity is edited, an open finding is stale.
// Also the pure parts the runner needs: plain text of uu5string, questions without their key for the persona (blind) and the scoring of
// the persona's answers against the key — the correctness is decided here, never by a model.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { STUDIO_DIR } from "./courseStore.mjs";
import { fingerprint, fpMatches } from "./review.mjs";

const FILE = "audit.json", PERSONAS = "personas.json";
const fileOf = (dir, f) => path.join(dir, STUDIO_DIR, f);
export const newId = () => randomBytes(5).toString("hex");

export const CATEGORIES = ["factual", "outdated", "wrongAnswer", "ambiguous", "weakDistractor", "notCovered", "language", "duplicate", "tooEasy", "guessable", "tooHard", "bloom", "time", "other", "translation"];
export const SEVERITIES = ["error", "warning", "info"];

// ---- store -------------------------------------------------------------------------------------------------------
// coverage: { [lessonOid]: { sourceIds, sections, note, runId, at } }; reviewed: { [lessonOid]: { runId, at, fps: { [itemKey]: fp } } } (the fact review)
const empty = () => ({ version: 1, runs: [], findings: [], answers: {}, dismissed: {}, coverage: {}, reviewed: {} });
export async function readAudit(dir) {
  try { const v = JSON.parse(await readFile(fileOf(dir, FILE), "utf8")); return { ...empty(), ...v }; } catch { return empty(); }
}
async function writeAudit(dir, a) {
  await mkdir(path.join(dir, STUDIO_DIR), { recursive: true });
  await writeFile(fileOf(dir, FILE), JSON.stringify(a, null, 2));
}
/** Read – change – write, one after another per folder (tools of the agent record findings while the runner records progress). */
const locks = new Map();
export function updateAudit(dir, fn) {
  // written only when something changed: a write that changes nothing would still make the shared data look changed since the upload
  const run = async () => { const a = await readAudit(dir), before = JSON.stringify(a); const r = await fn(a); if (JSON.stringify(a) !== before) await writeAudit(dir, a); return r; };
  const next = (locks.get(dir) ?? Promise.resolve()).then(run, run);
  locks.set(dir, next.catch(() => {}));
  return next;
}

/**
 * Rejects ("not a problem") or reopens findings by their ids, in one write; a check without a model (`auto:…`) is dismissed by its id.
 * `note` is added to each as a comment of `by` (why it is not a problem). Returns { changed, missing } (ids).
 */
export function setFindingStatus(dir, ids, status, by = { name: null, uuIdentity: null }, note = "") {
  const now = new Date().toISOString(), body = String(note ?? "").trim().slice(0, 4000), reject = status === "rejected";
  return updateAudit(dir, (a) => {
    const changed = [], missing = [];
    for (const id of [...new Set([].concat(ids).map(String))]) {
      if (id.startsWith("auto:")) { if (reject) a.dismissed[id] = true; else delete a.dismissed[id]; (a.dismissedAt ??= {})[id] = { at: now, by, on: reject }; }
      else {
        const f = a.findings.find((x) => x.id === id);
        if (!f) { missing.push(id); continue; }
        // reopened after a new review closed it: the author keeps it open, a later review does not close it again
        if (f.status === "cleared" && !reject) { f.keepOpen = true; delete f.clearedBy; delete f.clearedAt; }
        f.status = reject ? "rejected" : "open";
        Object.assign(f, { statusAt: now, statusBy: by });
        if (reject) f.rejectedAt = now; else delete f.rejectedAt;
      }
      if (body) ((a.comments ??= {})[id] ??= []).push({ id: newId(), at: now, by, text: body });
      changed.push(id);
    }
    return { changed, missing };
  });
}

/** A finding of the agent or of the persona test, with the fingerprint of its entity now. */
export function makeFinding(entity, { runId, key, category, severity = "warning", claim = "", explanation = "", sources = [], proposal = null, newCard = null, origin = "fact", data }) {
  return {
    id: newId(), runId, key, origin, fp: fingerprint(entity), at: new Date().toISOString(),
    category: CATEGORIES.includes(category) ? category : "other", severity: SEVERITIES.includes(severity) ? severity : "warning",
    claim: String(claim ?? "").slice(0, 2000), explanation: String(explanation ?? "").slice(0, 4000),
    sources: (sources ?? []).slice(0, 8).map((s) => (typeof s === "string" ? { url: s } : { url: String(s?.url ?? ""), title: s?.title ? String(s.title) : undefined })).filter((s) => s.url),
    proposal: proposal && Object.keys(proposal).length ? proposal : null, status: "open", ...(data ? { data } : {}),
    ...(newCard ? { newCard: { lessonOid: newCard.lessonOid, name: String(newCard.name ?? ""), task: String(newCard.task ?? ""), solution: String(newCard.solution ?? "") } } : {}),
  };
}

/**
 * Tidies the open findings of the review in place: for each item and kind of problem the newest proposed fix stays open; an older
 * proposal and an open finding without a proposal (whose fix was asked for) are marked "replaced". Returns whether anything changed.
 */
export function supersede(findings) {
  let changed = false;
  const groups = new Map();
  for (const f of findings) if (f.origin === "fact" && f.status === "open") { const k = `${f.key}|${f.category}`; (groups.get(k) ?? groups.set(k, []).get(k)).push(f); }
  for (const list of groups.values()) {
    const withFix = list.filter((f) => f.proposal || f.newCard).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    if (!withFix.length) continue;
    const keep = withFix[0];
    for (const f of list) if (f !== keep && (f.proposal || f.newCard || String(f.at) <= String(keep.at))) { Object.assign(f, { status: "replaced", replacedBy: [keep.id] }); changed = true; }
  }
  return changed;
}

/**
 * After a new review of a whole lesson: an older open finding of its items whose item has changed since (it is stale) and which the new
 * review did not report again (the same item and kind of problem) was most likely fixed by the edit: it is marked "cleared". A finding
 * of an unchanged item stays open (a review that misses it once does not prove it is gone). Returns whether anything changed.
 */
export function clearUnrepeated(findings, { runId, keys, entities, at = new Date().toISOString() }) {
  const inLesson = new Set(keys), repeated = new Set(findings.filter((f) => f.runId === runId && f.origin === "fact").map((f) => `${f.key}|${f.category}`));
  let changed = false;
  for (const f of findings) {
    if (f.origin !== "fact" || f.status !== "open" || f.keepOpen || f.runId === runId || !inLesson.has(f.key) || repeated.has(`${f.key}|${f.category}`)) continue;
    const e = entities[f.key];
    if (!e || fpMatches(f.fp, e)) continue;
    Object.assign(f, { status: "cleared", clearedBy: runId, clearedAt: at });
    changed = true;
  }
  return changed;
}

/** The fingerprints of the cards and questions of a lesson (what the fact review saw): { [itemKey]: fp }. */
export function lessonFps(model, lessonOid) {
  const out = {};
  for (const it of model.lesson?.[lessonOid]?.itemList ?? []) {
    const e = model[it.type]?.[it.oid];
    if (e && e.state !== "closed" && (it.type === "question" || it.type === "knowledgeCard")) out[`${it.type}/${it.oid}`] = fingerprint(e);
  }
  return out;
}

/** Where the fact review of a lesson stands: "checked" (nothing changed since), "changed" (an item changed, came or went) or "unchecked". */
export function lessonReviewState(model, lessonOid, rec) {
  if (!rec?.fps) return "unchecked";
  const now = lessonFps(model, lessonOid);
  for (const k of Object.keys(now)) if (!(k in rec.fps)) return "changed";
  for (const [k, fp] of Object.entries(rec.fps)) { const [kind, oid] = k.split("/"); if (!(k in now) || !fpMatches(fp, model[kind]?.[oid])) return "changed"; }
  return "checked";
}

/** Findings with their current status: an open finding whose entity changed (or is gone) is "stale". */
export function withStatus(findings, entities) {
  return findings.map((f) => {
    if (f.status !== "open") return f;
    if (!entities[f.key]) return { ...f, status: "gone" }; // the item was removed from the course: nothing left to fix
    return !fpMatches(f.fp, entities[f.key]) ? { ...f, status: "stale" } : f;
  });
}

// ---- personas ------------------------------------------------------------------------------------------------------
export const DEFAULT_PERSONAS = [
  {
    id: "nmgr-swi-1", name: "1. ročník NMgr. – Softwarové inženýrství",
    background: "Bakalář v informatice. Zná počítačové sítě na úrovni TCP/IP a modelu OSI, programuje v Pythonu a Javě, umí pracovat s REST API a databázemi. S rádiovou technikou, elektronikou ani IoT prakticky nepracoval; fyziku zná ze střední školy a základního kurzu.",
    goal: "Porozumět principům, umět technologii zvolit a navrhnout jednoduché řešení.",
    targetBloom: ["understand", "apply", "analyze"], targetSuccess: [0.6, 0.85],
  },
  {
    id: "bc-1", name: "1. ročník Bc. – informatika",
    background: "Absolvent gymnázia, základy programování, sítě zná jen jako uživatel. Odborné pojmy z oboru teprve poznává.",
    goal: "Získat přehled a základní pojmy.",
    targetBloom: ["remember", "understand"], targetSuccess: [0.55, 0.85],
  },
];
export async function readPersonas(dir) {
  try { const v = JSON.parse(await readFile(fileOf(dir, PERSONAS), "utf8")); return Array.isArray(v) && v.length ? v : DEFAULT_PERSONAS; } catch { return DEFAULT_PERSONAS; }
}
export async function writePersonas(dir, list) {
  const clean = (Array.isArray(list) ? list : []).slice(0, 20).map((p) => ({
    id: String(p.id || newId()), name: String(p.name ?? "").slice(0, 200), background: String(p.background ?? "").slice(0, 4000), goal: String(p.goal ?? "").slice(0, 1000),
    targetBloom: Array.isArray(p.targetBloom) ? p.targetBloom.filter((b) => BLOOM.includes(b)) : [], targetSuccess: Array.isArray(p.targetSuccess) && p.targetSuccess.length === 2 ? p.targetSuccess.map((x) => Math.max(0, Math.min(1, Number(x) || 0))) : [0.6, 0.85],
  })).filter((p) => p.name);
  await mkdir(path.join(dir, STUDIO_DIR), { recursive: true });
  await writeFile(fileOf(dir, PERSONAS), JSON.stringify(clean, null, 2));
  return clean;
}
export const BLOOM = ["remember", "understand", "apply", "analyze", "evaluate", "create"];

// ---- texts ---------------------------------------------------------------------------------------------------------
const ENT = { "&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
/** Plain text of a uu5string (texts nested in uu5String attributes of bricks too). */
export function plainText(v) {
  let s = String(v ?? "");
  // nested rich texts: uu5String="<uu5string/>…" (with escaped quotes) → their content
  // a tag (its attributes quoted, values may hold < >) with a uu5String attribute is replaced by the text of that attribute
  const ATTR = `\\s+[\\w-]+=(?:"(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*')`;
  const TAG = new RegExp(`<[\\w.]+(?:${ATTR})*?\\s+uu5String=(["'])((?:\\\\.|(?!\\1).)*)\\1(?:${ATTR})*\\s*\\/?>`, "gi");
  for (let i = 0; i < 4 && /uu5String=/i.test(s); i++) s = s.replace(TAG, (_, __, inner) => ` ${inner.replace(/\\(["'])/g, "$1")} `);
  s = s.replace(/<uu5string\s*\/>/gi, "").replace(/<uu5json\s*\/>[^"']*/gi, "");
  s = s.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h\d)>/gi, "\n").replace(/<[^>]+>/g, " ");
  s = s.replace(/&[a-z#0-9]+;/gi, (m) => ENT[m] ?? m);
  return s.replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}
export const lsiOf = (v, lang) => (v && typeof v === "object" ? v[lang] ?? Object.values(v).find((x) => x) ?? "" : v ?? "");

// ---- blind questions for the persona ---------------------------------------------------------------------------------
/** A deterministic shuffle (the same question is shuffled the same way in both passes, so the answers compare). */
function shuffled(n, seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const L = "ABCDEFGHIJ";

/**
 * A question as the student sees it, without its key: { id, text, how } for the prompt and { key } kept by the runner.
 * `how` tells the persona the form of the answer.
 */
export function blindQuestion(q, lang, id) {
  const T = (v) => plainText(lsiOf(v, lang));
  const head = [T(q.instruction), q.type === "T01" || q.type === "T09" ? "" : T(q.task)].filter(Boolean).join("\n");
  const ans = q.answerList ?? [];
  const opt = (a) => (a && typeof a === "object" && !Array.isArray(a) && ("desc" in a || "imageOid" in a) ? `[picture] ${T(a.desc)}` : T(a));
  switch (q.type) {
    case "T01": case "T02": case "T04": case "T03": case "T05": {
      const order = shuffled(ans.length, `${q.oid}`);
      const lines = order.map((orig, i) => `${L[i]}) ${opt(ans[orig])}`);
      const multi = q.type === "T03" || q.type === "T05";
      const body = q.type === "T01" ? `${T(q.task).replace(/\$1/g, "____")}` : "";
      return { id, text: [head, body, ...lines].filter(Boolean).join("\n"), how: multi ? "all correct letters, e.g. \"A,C\"" : "one letter, e.g. \"B\"", key: { type: q.type, order, correct: multi ? [...(q.correctAnswerIndexList ?? [])].sort() : [0] } };
    }
    case "T06": {
      const cols = (ans[0] ?? []).length;
      const rows = ans.map((r, i) => `${i + 1}. ${T(r[0])}`);
      const orders = [];
      const extra = [];
      for (let c = 1; c < cols; c++) {
        const order = shuffled(ans.length, `${q.oid}:${c}`);
        orders.push(order);
        extra.push(order.map((orig, i) => `${c === 1 ? L[i] : L[i].toLowerCase()}) ${T(ans[orig][c])}`).join("\n"));
      }
      return { id, text: [head, rows.join("\n"), ...extra].filter(Boolean).join("\n\n"), how: cols === 3 ? "every row with its two matches, e.g. \"1-B-a, 2-A-c\"" : "every row with its match, e.g. \"1-B, 2-A\"", key: { type: q.type, orders } };
    }
    case "T07": {
      const order = shuffled(ans.length, `${q.oid}`);
      return { id, text: [head, ...order.map((orig, i) => `${L[i]}) ${T(ans[orig])}`)].filter(Boolean).join("\n"), how: "the letters in the correct order, e.g. \"C,A,B\"", key: { type: q.type, order } };
    }
    case "T08":
      return { id, text: [head, `Statement: ${T(q.task)}`].filter(Boolean).join("\n"), how: "\"true\" or \"false\"", key: { type: q.type, correct: Boolean(q.correctAnswer) } };
    case "T09": {
      const orders = ans.map((g, gi) => shuffled(g.length, `${q.oid}:${gi}`));
      const gaps = ans.map((g, gi) => `Gap ${gi + 1}: ${orders[gi].map((orig, i) => `${L[i]}) ${T(g[orig])}`).join("  ")}`);
      return { id, text: [head, T(q.task).replace(/\$(\d+)/g, (_, n) => `[gap ${n}]`), ...gaps].filter(Boolean).join("\n"), how: "a letter for every gap in order, e.g. \"B,A\"", key: { type: q.type, orders } };
    }
    default: return { id, text: head, how: "your answer", key: { type: q.type } };
  }
}

const letters = (s) => String(s ?? "").toUpperCase().match(/[A-J]/g) ?? [];
/** Whether the persona's answer is correct by the key of blindQuestion. */
export function scoreAnswer(key, answer) {
  const a = String(answer ?? "").trim();
  switch (key?.type) {
    case "T01": case "T02": case "T04": { const l = letters(a); return l.length === 1 && key.order[L.indexOf(l[0])] === 0; }
    case "T03": case "T05": { const got = [...new Set(letters(a).map((x) => key.order[L.indexOf(x)]))].filter((x) => x != null).sort(); return got.length > 0 && got.join() === key.correct.join(); }
    case "T07": { const got = letters(a).map((x) => key.order[L.indexOf(x)]); return got.length === key.order.length && got.every((v, i) => v === i); }
    case "T08": return /^(true|pravda|ano|yes)$/i.test(a) ? key.correct === true : /^(false|nepravda|ne|no)$/i.test(a) ? key.correct === false : false;
    case "T09": { const got = letters(a); return got.length === key.orders.length && got.every((x, gi) => key.orders[gi][L.indexOf(x)] === 0); }
    case "T06": {
      const rows = {};
      for (const m of a.matchAll(/(\d+)\s*[-:]\s*([A-Ja-j])(?:\s*[-:]\s*([A-Ja-j]))?/g)) rows[Number(m[1]) - 1] = [m[2], m[3]].filter(Boolean);
      const n = key.orders[0]?.length ?? 0;
      if (Object.keys(rows).length !== n) return false;
      for (let r = 0; r < n; r++) for (let c = 0; c < key.orders.length; c++) { const x = rows[r]?.[c]; if (!x || key.orders[c][L.indexOf(x.toUpperCase())] !== r) return false; }
      return true;
    }
    default: return false;
  }
}

// ---- the persona before studying ------------------------------------------------------------------------------------
/** Whether the persona already knew what a question asks before studying: the model behind it cannot forget what it knows, so it
 *  only judges the student's knowledge and the answer counts by that. */
export const KNOWS = ["yes", "partly", "no"];
/**
 * The answer of the persona before studying as stored: knows "no" – the model's own answer is kept apart (own), the answer is a guess
 * and correct only where the wording gives it away (the control run); "partly": the confidence at most 0.5; "yes" (or missing,
 * older answers): as given. What it counts for in the success is beforeCredit.
 */
export function beforeAnswer(raw, naive) {
  if (raw.knows === "no") return { ...raw, own: raw.answer, ownCorrect: raw.correct, answer: wordingGuess(naive) ? naive.answer : "", correct: wordingGuess(naive), confidence: Math.min(raw.confidence ?? 0, 0.25), guessed: true };
  if (raw.knows === "partly") return { ...raw, confidence: Math.min(raw.confidence ?? 0, 0.5) };
  return raw;
}

const fact = (n) => (n <= 1 ? 1 : n * fact(n - 1));
/** The chance to hit the right answer of a question by a blind guess (0–1). */
export function guessChance(q) {
  const ans = q?.answerList ?? [], n = ans.length;
  switch (q?.type) {
    case "T01": case "T02": case "T04": return n ? 1 / n : 0;
    case "T03": case "T05": return n ? 1 / (2 ** n - 1) : 0;
    case "T07": return n ? 1 / fact(n) : 0;
    case "T08": return 0.5;
    case "T09": return ans.reduce((p, g) => p * (g?.length ? 1 / g.length : 0), 1);
    case "T06": { const cols = (ans[0] ?? []).length; return n ? (1 / fact(n)) ** Math.max(1, cols - 1) : 0; }
    default: return 0;
  }
}

/**
 * What an answer before studying counts for in the success (0–1). The model behind the persona knows the subject and cannot forget
 * it – neither as the persona nor in the control run – so its own correctness counts only where the student knows the matter:
 * yes – as answered; partly – half of a right answer (at least the chance); no – the wording gives it away (the control run) or the
 * chance of a blind guess. Older answers without knows count as answered.
 */
export function beforeCredit(r, chance = 0) {
  const b = r?.before;
  if (!b) return 0;
  if (!b.knows || b.knows === "yes") return b.correct ? 1 : 0;
  if (wordingGuess(r.naive)) return 1;
  if (b.knows === "partly") return b.correct ? Math.max(0.5, chance) : chance;
  return chance;
}

/**
 * What an answer after studying counts for (0–1). Having just read the cards, the model answers nearly everything; a student who
 * studied them once does not. So the persona also estimates the likelihood that this student answers right a few days after
 * studying (likelihood), and a right answer counts by it – never below what the student managed before studying. A wrong answer
 * even with the cards in front of it: the cards do not carry it, so what the student managed before studying. Older answers without
 * likelihood count as answered.
 */
export function afterCredit(r, chance = 0) {
  const a = r?.after;
  if (!a) return 0;
  if (a.likelihood == null) return a.correct ? 1 : 0;
  const base = beforeCredit(r, chance);
  return a.correct ? Math.max(a.likelihood, base) : base;
}

// ---- results of the persona ----------------------------------------------------------------------------------------
/**
 * Findings from the answers of a persona to the questions of a lesson: too easy (right before studying with confidence), not covered /
 * too hard (wrong after studying), ambiguous (wrong after studying with high confidence), Bloom level off the target, time over the limit.
 * answers: { [questionOid]: { before?, after?, bloom?, difficulty?, note? } } — before / after: { correct, confidence, seconds, answer, reasoning }
 */
/** The kinds of hint the control run without knowledge answers from; only the clues in the wording make a question guessable. */
export const CLUES = ["repeatedWords", "outlier", "absolute", "grammar", "duplicates", "reasoning", "none"];
export const WORDING_CLUES = ["repeatedWords", "outlier", "absolute", "grammar", "duplicates"];
const CLUE_TEXT = { repeatedWords: "možnost opakuje slova otázky", outlier: "jedna možnost se od ostatních zjevně liší", absolute: "absolutní slova (vždy, nikdy, jen) vylučují ostatní možnosti", grammar: "jen jedna možnost gramaticky sedí", duplicates: "možnosti se překrývají nebo vylučují, zbývá jedna" };
/** A control answer that gives a question away by its wording: right, from a clue in the wording, with confidence. */
export const wordingGuess = (n) => Boolean(n?.correct && WORDING_CLUES.includes(n.clue) && (n.confidence ?? 0) >= 0.6);

/**
 * "Guessable" findings of the first version of the control run (without the kind of clue, so also answers worked out by reasoning,
 * which is no flaw of the question) that are still open: retired. Returns whether anything changed.
 */
export function retireOldGuessable(findings) {
  let changed = false;
  for (const f of findings) if (f.category === "guessable" && f.status === "open" && !f.data?.clue) { Object.assign(f, { status: "retired", retiredAt: new Date().toISOString() }); changed = true; }
  return changed;
}

export function personaFindings(answers, model, persona) {
  const out = [];
  for (const [oid, r] of Object.entries(answers)) {
    const q = model.question?.[oid];
    if (!q) continue;
    const key = `question/${oid}`;
    const base = { key, origin: "persona", data: { personaId: persona.id } };
    // the control run without knowledge got it right from the wording: a flaw of the question, whatever the persona knows
    // (only from a clue in the wording: an answer worked out by reasoning is what the student may well do, not a flaw)
    const guessable = wordingGuess(r.naive);
    if (guessable) out.push({ ...base, data: { ...base.data, clue: r.naive.clue }, category: "guessable", severity: "info", claim: `Odpověď prozradí formulace: ${CLUE_TEXT[r.naive.clue]}.`, explanation: r.naive.reasoning ?? "" });
    if (!guessable && r.before?.correct && (r.before.confidence ?? 0) >= 0.7 && !q.hiddenQuestion) out.push({ ...base, category: "tooEasy", severity: "info", claim: "Persona odpověděla správně a jistě už před studiem lekce.", explanation: r.before.reasoning ?? "" });
    if (r.after && !r.after.correct) {
      const sure = (r.after.confidence ?? 0) >= 0.7;
      out.push({ ...base, category: sure ? "ambiguous" : q.hiddenQuestion ? "notCovered" : "tooHard", severity: sure ? "warning" : "info",
        claim: sure ? `Persona po studiu s jistotou zvolila jinou odpověď (${r.after.answer}).` : q.hiddenQuestion ? "Persona skrytou otázku po studiu lekce nezodpověděla – ověřte, že lekce učí, co otázka zkouší." : "Persona otázku po studiu lekce nezodpověděla.",
        explanation: r.after.reasoning ?? "" });
    }
    if (r.bloom && persona.targetBloom?.length && !persona.targetBloom.includes(r.bloom)) out.push({ ...base, category: "bloom", severity: "info", claim: `Úroveň „${r.bloom}“ je mimo cíl persony (${persona.targetBloom.join(", ")}).`, explanation: r.note ?? "" });
    const sec = r.after?.seconds ?? r.before?.seconds;
    if (sec && q.timeLimit && sec > q.timeLimit) out.push({ ...base, category: "time", severity: "info", claim: `Odhad času ${sec} s je nad limitem otázky ${q.timeLimit} s.`, explanation: "" });
  }
  return out;
}

/** Success of the persona per lesson from the newest answers: { [lessonOid]: { naive, before, after, n } } (shares 0–1; naive is the
 * share of questions the control run without knowledge got from a clue in the wording, null for answers without the kind of clue). */
export function personaSuccess(answers, model) {
  const out = {};
  for (const [oid, r] of Object.entries(answers ?? {})) {
    for (const u of model.question?.[oid]?.usageList ?? []) {
      if (u.type !== "lesson") continue;
      const o = (out[u.oid] ??= { naive: 0, before: 0, after: 0, nn: 0, nb: 0, na: 0 });
      if (r.naive?.clue) { o.nn++; if (wordingGuess(r.naive)) o.naive++; } // the share given away by the wording (answers of the first version, without clue, do not count)
      if (r.before) { o.nb++; o.before += beforeCredit(r, guessChance(model.question[oid])); }
      if (r.after) { o.na++; o.after += r.after.credit ?? afterCredit(r, guessChance(model.question[oid])); }
    }
  }
  return Object.fromEntries(Object.entries(out).map(([k, o]) => [k, { naive: o.nn ? o.naive / o.nn : null, before: o.nb ? o.before / o.nb : null, after: o.na ? o.after / o.na : null, n: Math.max(o.na, o.nb) }]));
}

/** The key of a blind question as letters, for the evaluator (who sees the question as the student does, with the right answer). */
export function correctLetters(key) {
  switch (key?.type) {
    case "T01": case "T02": case "T04": return L[key.order.indexOf(0)];
    case "T03": case "T05": return key.correct.map((c) => L[key.order.indexOf(c)]).sort().join(",");
    case "T07": return key.order.map((_, i) => L[key.order.indexOf(i)]).join(",");
    case "T08": return String(key.correct);
    case "T09": return key.orders.map((o) => L[o.indexOf(0)]).join(",");
    case "T06": return key.orders[0].map((_, r) => `${r + 1}-${key.orders.map((o, c) => (c === 0 ? L[o.indexOf(r)] : L[o.indexOf(r)].toLowerCase())).join("-")}`).join(", ");
    default: return "";
  }
}
