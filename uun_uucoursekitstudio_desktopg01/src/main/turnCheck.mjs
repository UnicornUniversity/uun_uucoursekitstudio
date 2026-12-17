// The check after a request of the agent (agentSession.mjs), as in uuBookKit Studio: what the request changed in the course is held to
// the rules. Two parts, in one round of the same conversation before the request ends:
//  - the checks that need no model (auditHeuristics.mjs, the same as in Check): only what the request newly broke on what it changed;
//  - a review of the rules by the agent itself: it goes through the cards, questions and lessons it changed rule by rule (what the app
//    cannot check: the type of a question, the task, the feedback, the style), and fixes what breaks them.
// What stays after that is said to the author.
import { L } from "@uun/uustudio-core/uiLang";
import { heuristicFindings } from "./auditHeuristics.mjs";
import { plainText, lsiOf } from "./audit.mjs";

const KINDS = ["course", "block", "topic", "lesson", "knowledgeCard", "question", "test"];
const LABEL = { course: "course", block: "block", topic: "topic", lesson: "lesson", knowledgeCard: "card", question: "question", test: "test" };
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const short = (s, n = 70) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

/** What names an entity for the agent: a card or a question by its task, the rest by its name. */
function labelOf(kind, e, lang) {
  const name = plainText(lsiOf(e?.name, lang));
  if (kind === "question" || kind === "knowledgeCard") return short(plainText(lsiOf(e?.task, lang)) || name);
  return short(name);
}

/** The entities the request added or changed (not removed), in a stable order: [{ kind, oid, key, label }]. */
export function changedEntities(before, after, lang = "cs") {
  const out = [];
  for (const kind of KINDS) {
    if (kind === "course") {
      if (after?.course && !same(before?.course, after.course)) out.push({ kind, oid: after.course.oid ?? "course", key: "course", label: labelOf(kind, after.course, lang) });
      continue;
    }
    for (const [oid, e] of Object.entries(after?.[kind] ?? {})) {
      if (!same(before?.[kind]?.[oid], e)) out.push({ kind, oid, key: `${kind}/${oid}`, label: labelOf(kind, e, lang) });
    }
  }
  return out;
}

/**
 * What the request newly broke on what it changed, by the checks without a model (warnings and errors, not notes; not the ones the
 * author dismissed; not the ones that were there before the request): [{ key, kind, oid, label, claim }].
 */
export function turnFindings({ before, after, lang = "cs", dismissed = {} }) {
  const changed = new Map(changedEntities(before, after, lang).map((e) => [e.key, e]));
  if (!changed.size) return [];
  const was = new Set(heuristicFindings(before ?? {}, lang).map((f) => f.id));
  return heuristicFindings(after, lang)
    .filter((f) => f.severity !== "info" && changed.has(f.key) && !was.has(f.id) && !dismissed[f.id])
    .map((f) => ({ ...changed.get(f.key), id: f.id, claim: f.claim }));
}

/** The review of the rules for what the request changed, or "" (nothing of the content changed). */
export function rulesReviewPrompt(changed, { limit = 40 } = {}) {
  const list = changed ?? [];
  if (!list.length) return "";
  const shown = list.slice(0, limit);
  return [
    "[Check of the app — the rules of the course. Before you finish, go through what you changed in this request rule by rule (the rules of all courses and of this course in your instructions; rules_get gives them).]",
    "What you changed:",
    ...shown.map((e) => `- ${LABEL[e.kind]} ${e.oid}${e.label ? ` "${e.label}"` : ""}`),
    ...(list.length > shown.length ? [`- … and ${list.length - shown.length} more`] : []),
    "Read each of them (entity_get, lesson_get) and check every rule that concerns it: the type of a question, the task and the instruction, the answers and distractors, the feedback, the front and back of a card, the order and number of items of a lesson, the formatting, pictures and their source, the language. Fix only what breaks a rule, with the course-studio tools; change nothing that keeps them and nothing the author did not ask for. Where you broke a rule because its wording is unclear, make it more exact with rules_update. Then say in one sentence what you fixed (with the ids of the rules), or that the changes keep the rules.",
  ].join("\n");
}

/** The message to the agent: what the checks without a model found on what it changed. */
export function findingsPrompt(found) {
  if (!found?.length) return "";
  return [
    "[Check of the app — the automatic checks of Check on what you changed in this request. Fix this now with the course-studio tools before you finish.]",
    ...found.map((f) => `- ${LABEL[f.kind]} ${f.oid}${f.label ? ` "${f.label}"` : ""}: ${f.claim}`),
    "Where a finding is right as it is (the author asked for it), leave it and say why.",
  ].join("\n");
}

const plural = (n, one, few, many) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);

/** One line for the author: what the check found (`fixing` = the agent was asked to fix it) or what stayed after the fix. */
export function findingsNote(found, { fixing }) {
  const n = found?.length ?? 0;
  if (!n) return fixing ? L("Kontrola pravidel: agent prochází, co změnil, podle pravidel kurzu.", "Rules check: the agent is going through what it changed against the rules of the course.") : "";
  const where = [...new Set(found.map((f) => f.label || f.oid))].slice(0, 3).join(", ");
  return fixing
    ? L(`Kontrola pravidel: ${n} ${plural(n, "nález", "nálezy", "nálezů")} automatické kontroly (${where}). Agent je teď opraví a projde změny podle pravidel kurzu.`, `Rules check: ${n} finding${n === 1 ? "" : "s"} of the automatic check (${where}). The agent is fixing them and going through its changes against the rules.`)
    : L(`Po kontrole zůstalo: ${n} ${plural(n, "nález", "nálezy", "nálezů")} automatické kontroly (${where}). Najdete ${n === 1 ? "ho" : "je"} v Kontrole.`, `Left after the check: ${n} finding${n === 1 ? "" : "s"} of the automatic check (${where}). See Check.`);
}

/** Two usages of one request in one (the usage of Codex is per request: the check adds its own). */
export function addUsage(a, b) {
  if (!a?.perRequest || !b?.perRequest) return b ?? a ?? null;
  const models = { ...a.models };
  for (const [m, u] of Object.entries(b.models ?? {})) models[m] = { in: (models[m]?.in ?? 0) + (u.in ?? 0), out: (models[m]?.out ?? 0) + (u.out ?? 0) };
  return { ...b, in: a.in + b.in, out: a.out + b.out, cacheRead: (a.cacheRead ?? 0) + (b.cacheRead ?? 0), cacheWrite: (a.cacheWrite ?? 0) + (b.cacheWrite ?? 0), models };
}
