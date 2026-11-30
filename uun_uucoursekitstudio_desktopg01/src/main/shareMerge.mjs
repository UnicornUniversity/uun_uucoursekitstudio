// Merging the check and the review marks when the shared data of a branch is downloaded (branchShare.mjs): two authors work on the
// same findings, so nothing of either side may be lost. Records are joined by their ids; where both sides have the same record, the
// one changed later wins (its time stamp), the comments of a finding are always joined. Pure, on parsed JSON.

const time = (x) => String(x ?? "");
const later = (a, b, stamp) => (time(stamp(b)) > time(stamp(a)) ? b : a);
/** The last change of a finding: its status, an edit of the proposal, or its creation. */
const findingStamp = (f) => [f?.statusAt, f?.acceptedAt, f?.rejectedAt, f?.editedAt, f?.at].map(time).sort().at(-1);

function byId(local = [], remote = [], pick) {
  const out = new Map(local.map((x) => [x.id, x]));
  for (const r of remote) out.set(r.id, out.has(r.id) ? pick(out.get(r.id), r) : r);
  return [...out.values()];
}
function byKey(local = {}, remote = {}, stamp = (v) => v?.at) {
  const out = { ...local };
  for (const [k, v] of Object.entries(remote ?? {})) out[k] = k in out ? later(out[k], v, stamp) : v;
  return out;
}

/** Two versions of .studio/audit.json → the merged one. */
export function mergeAudit(local, remote) {
  const l = local ?? {}, r = remote ?? {};
  const findings = byId(l.findings, r.findings, (a, b) => {
    const win = later(a, b, findingStamp);
    // an edit of the proposal made later than the status change of the other side is kept with the newer status
    const edit = time(b.editedAt) > time(a.editedAt) ? b : a;
    return edit === win ? win : { ...win, proposal: edit.proposal, newCard: edit.newCard, editedAt: edit.editedAt, editedBy: edit.editedBy, ...("originalProposal" in edit ? { originalProposal: edit.originalProposal } : {}) };
  });
  const comments = {};
  for (const id of new Set([...Object.keys(l.comments ?? {}), ...Object.keys(r.comments ?? {})])) {
    comments[id] = byId(l.comments?.[id], r.comments?.[id], (a, b) => b).sort((a, b) => time(a.at).localeCompare(time(b.at)));
  }
  // dismissed checks without a model: the side that decided later wins (also when it reopened one); older data without a time joins
  const dismissedAt = byKey(l.dismissedAt, r.dismissedAt);
  const dismissed = {};
  for (const id of new Set([...Object.keys(l.dismissed ?? {}), ...Object.keys(r.dismissed ?? {}), ...Object.keys(dismissedAt)])) {
    const v = r.dismissed?.[id] ?? l.dismissed?.[id] ?? true;
    if (dismissedAt[id] ? dismissedAt[id].on !== false : true) dismissed[id] = v;
  }
  const answers = {};
  for (const p of new Set([...Object.keys(l.answers ?? {}), ...Object.keys(r.answers ?? {})])) answers[p] = byKey(l.answers?.[p], r.answers?.[p]);
  return {
    ...l, ...r, version: Math.max(l.version ?? 1, r.version ?? 1),
    runs: byId(l.runs, r.runs, (a, b) => later(a, b, (x) => x.endedAt ?? x.at)).sort((a, b) => time(a.at).localeCompare(time(b.at))),
    findings, comments, dismissed, dismissedAt, answers,
    coverage: byKey(l.coverage, r.coverage), reviewed: byKey(l.reviewed, r.reviewed),
  };
}

/** Two versions of .studio/review.json (the marks of the author) → the merged one. A removed mark is not known, so a mark stays. */
export function mergeReview(local, remote) {
  return { ...(local ?? {}), ...(remote ?? {}), marks: byKey(local?.marks, remote?.marks) };
}

/** Two versions of .studio/notes.json (the comments on the course): per part of the course the later comment or removal wins. */
export function mergeNotes(local, remote) {
  const l = local ?? {}, r = remote ?? {}, notes = {}, removed = {};
  const keys = new Set([...Object.keys(l.notes ?? {}), ...Object.keys(r.notes ?? {}), ...Object.keys(l.removed ?? {}), ...Object.keys(r.removed ?? {})]);
  for (const k of keys) {
    const n = [l.notes?.[k], r.notes?.[k]].filter(Boolean).sort((a, b) => time(a.at).localeCompare(time(b.at))).at(-1);
    const gone = [l.removed?.[k], r.removed?.[k]].filter(Boolean).map(time).sort().at(-1);
    if (n && (!gone || time(n.at) > gone)) notes[k] = n; else if (gone) removed[k] = gone;
  }
  return { notes, removed };
}

/** The files merged instead of replaced, by their path in the project. */
export const MERGED = { ".studio/audit.json": mergeAudit, ".studio/review.json": mergeReview, ".studio/notes.json": mergeNotes };
