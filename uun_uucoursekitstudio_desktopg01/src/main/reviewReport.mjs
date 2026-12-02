// The review report of a course: how far the course is reviewed and what is left to do, lesson by lesson. Pure (no files): the API
// reads the model, the check (.studio/audit.json) and the marks of the author (.studio/review.json) and passes them here.
//   agent   — the fact review of the agent per lesson: "checked" (nothing changed since), "changed" (an item changed since) or "unchecked";
//   manual  — the cards and questions the author marked as reviewed: ok / changed after the mark / all of them;
//   findings — the findings of the check per lesson by status (the checks without a model: errors and warnings, while not dismissed).
import { courseTree, entityMap } from "./courseModel/normalize.mjs";
import { withStatus, lessonReviewState } from "./audit.mjs";

const OPEN = new Set(["open", "stale"]);
const itemKeys = (lesson) => (lesson.itemList ?? []).filter((it) => it.type === "question" || it.type === "knowledgeCard").map((it) => `${it.type}/${it.oid}`);

/**
 * `audit` as readAudit gives it, `marks` { [key]: "ok" | "changed" } (reviewState), `auto` the findings of the checks without a model.
 * → { totals, blocks: [{ oid, name, topics: [{ oid, name, lessons: [lesson] }] }], findings }, lesson: { oid, name, agent, at,
 *   manual: { ok, changed, total }, findings: { open, accepted, rejected, comments }, notes: [comment on the course] };
 *   findings carry `lessonOids`; `notes` { [key]: { note, label, where, at, by } } the comments on the course (notes.mjs).
 */
export function buildReport(model, audit, marks = {}, auto = [], notes = {}) {
  const entities = entityMap(model), tree = courseTree(model);
  const lessonsOf = (key) => { const [kind, oid] = key.split("/"); const e = model[kind]?.[oid]; return kind === "question" ? (e?.usageList ?? []).filter((u) => u.type === "lesson").map((u) => u.oid) : e?.lessonOidList ?? []; };
  const dismissed = audit.dismissed ?? {};
  // the checks without a model count only as errors and warnings (the informative ones stay on the Fact review tab), as in lessonExtras
  const autoNow = auto.filter((f) => f.severity !== "info").map((f) => (dismissed[f.id] ? { ...f, status: dismissed[f.id] === "replaced" ? "replaced" : "rejected" } : f));
  const findings = [...withStatus(audit.findings ?? [], entities), ...autoNow].filter((f) => f.status !== "replaced" && f.status !== "gone" && f.status !== "cleared" && f.status !== "retired")
    .map((f) => ({ ...f, lessonOids: f.data?.lessonOid && !lessonsOf(f.key).length ? [f.data.lessonOid] : lessonsOf(f.key) }));
  // the comments of the authors on the course: by the lesson of their part (a lesson, its card or question), the rest apart
  const noteList = Object.entries(notes ?? {}).filter(([, n]) => n?.note).map(([key, n]) => ({ key, ...n, lessonOids: key.startsWith("lesson/") ? [key.slice(7)] : /^(question|knowledgeCard)\//.test(key) ? lessonsOf(key) : [] }));
  const totals = { notes: noteList.length, lessons: 0, checked: 0, changed: 0, unchecked: 0, items: 0, manualOk: 0, manualChanged: 0, open: 0, accepted: 0, rejected: 0, comments: 0, lastReviewAt: null };
  for (const f of findings) {
    if (OPEN.has(f.status)) totals.open++; else if (f.status === "accepted") totals.accepted++; else if (f.status === "rejected") totals.rejected++;
    totals.comments += f.comments?.length ?? 0;
  }
  const blocks = tree.blocks.map((b) => ({
    oid: b.oid, name: b.name,
    topics: b.topics.map((tp) => ({
      oid: tp.oid, name: tp.name,
      lessons: tp.lessons.map((l) => {
        const rec = audit.reviewed?.[l.oid] ?? null, agent = lessonReviewState(model, l.oid, rec);
        const keys = itemKeys(l).filter((k) => entities[k] && entities[k].state !== "closed");
        const manual = { ok: keys.filter((k) => marks[k] === "ok").length, changed: keys.filter((k) => marks[k] === "changed").length, total: keys.length };
        const mine = findings.filter((f) => f.lessonOids.includes(l.oid));
        const count = { open: mine.filter((f) => OPEN.has(f.status)).length, accepted: mine.filter((f) => f.status === "accepted").length, rejected: mine.filter((f) => f.status === "rejected").length, comments: mine.reduce((a, f) => a + (f.comments?.length ?? 0), 0) };
        totals.lessons++; totals[agent]++; totals.items += manual.total; totals.manualOk += manual.ok; totals.manualChanged += manual.changed;
        if (rec?.at && (!totals.lastReviewAt || rec.at > totals.lastReviewAt)) totals.lastReviewAt = rec.at;
        return { oid: l.oid, name: l.name, agent, at: rec?.at ?? null, manual, findings: count, notes: noteList.filter((n) => n.lessonOids.includes(l.oid)) };
      }),
    })),
  }));
  return { totals, blocks, findings, otherNotes: noteList.filter((n) => !n.lessonOids.length) };
}
