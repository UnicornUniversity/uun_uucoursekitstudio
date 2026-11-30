// Two authors work on the same check: the downloaded data merges with the local one instead of replacing it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeAudit, mergeReview } from "../src/main/shareMerge.mjs";

const f = (id, extra = {}) => ({ id, key: `question/${id}`, status: "open", at: "2026-11-01T10:00:00Z", proposal: { name: { cs: id } }, ...extra });

test("findings: both sides kept, the later status wins, an edit made later than the other side's status is kept", () => {
  const local = { findings: [f("a", { status: "accepted", acceptedAt: "2026-11-02T10:00:00Z", statusAt: "2026-11-02T10:00:00Z" }), f("b"), f("mine")] };
  const remote = { findings: [f("a", { status: "rejected", rejectedAt: "2026-11-03T10:00:00Z", statusAt: "2026-11-03T10:00:00Z" }), f("b", { editedAt: "2026-11-04T10:00:00Z", proposal: { name: { cs: "edited" } } }), f("theirs")] };
  const m = mergeAudit(local, remote);
  const by = Object.fromEntries(m.findings.map((x) => [x.id, x]));
  assert.deepEqual(Object.keys(by).sort(), ["a", "b", "mine", "theirs"]);
  assert.equal(by.a.status, "rejected", "the later decision wins");
  assert.equal(by.b.proposal.name.cs, "edited");
  // my later accept keeps their earlier edit of the proposal
  const m2 = mergeAudit({ findings: [f("c", { status: "accepted", statusAt: "2026-11-05T10:00:00Z" })] }, { findings: [f("c", { editedAt: "2026-11-04T10:00:00Z", proposal: { name: { cs: "e2" } } })] });
  assert.equal(m2.findings[0].status, "accepted");
  assert.equal(m2.findings[0].proposal.name.cs, "e2");
});

test("comments of both authors are joined in time order; runs, reviewed lessons and coverage by the later record", () => {
  const local = { comments: { a: [{ id: "1", at: "2026-11-01T09:00:00Z", text: "mine" }] }, runs: [{ id: "r1", at: "2026-11-01T08:00:00Z" }], reviewed: { L1: { at: "2026-11-01T00:00:00Z", fps: { x: "1" } } } };
  const remote = { comments: { a: [{ id: "2", at: "2026-11-01T08:00:00Z", text: "theirs" }], b: [{ id: "3", at: "2026-11-02T00:00:00Z", text: "new" }] }, runs: [{ id: "r2", at: "2026-11-02T08:00:00Z" }], reviewed: { L1: { at: "2026-11-03T00:00:00Z", fps: { x: "2" } }, L2: { at: "2026-11-03T00:00:00Z", fps: {} } } };
  const m = mergeAudit(local, remote);
  assert.deepEqual(m.comments.a.map((c) => c.text), ["theirs", "mine"]);
  assert.equal(m.comments.b.length, 1);
  assert.deepEqual(m.runs.map((r) => r.id), ["r1", "r2"]);
  assert.equal(m.reviewed.L1.fps.x, "2");
  assert.ok(m.reviewed.L2);
});

test("dismissed checks without a model: the later decision wins, also a reopening", () => {
  const local = { dismissed: { "auto:a": true }, dismissedAt: { "auto:a": { at: "2026-11-01T00:00:00Z", on: true } } };
  const remote = { dismissed: {}, dismissedAt: { "auto:a": { at: "2026-11-02T00:00:00Z", on: false } } };
  assert.deepEqual(mergeAudit(local, remote).dismissed, {});
  assert.deepEqual(mergeAudit({ dismissed: { "auto:b": true } }, { dismissed: { "auto:c": "replaced" } }).dismissed, { "auto:b": true, "auto:c": "replaced" });
});

test("review marks: both authors' marks, the later one of the same item", () => {
  const m = mergeReview({ marks: { a: { fp: "1", at: "2026-11-01" }, b: { fp: "1", at: "2026-11-05" } } }, { marks: { b: { fp: "2", at: "2026-11-02" }, c: { fp: "3", at: "2026-11-03" } } });
  assert.deepEqual(Object.keys(m.marks).sort(), ["a", "b", "c"]);
  assert.equal(m.marks.b.fp, "1");
});

test("comments on the course: both authors' kept, a later removal (sent to the agent) is not undone by an older copy", async () => {
  const { mergeNotes } = await import("../src/main/shareMerge.mjs");
  const m = mergeNotes(
    { notes: { "lesson/a": { note: "A", at: "2026-11-01" } }, removed: { "lesson/b": "2026-11-05" } },
    { notes: { "lesson/b": { note: "old", at: "2026-11-02" }, "question/c": { note: "C", at: "2026-11-03" } }, removed: {} },
  );
  assert.deepEqual(Object.keys(m.notes).sort(), ["lesson/a", "question/c"]);
  assert.equal(m.removed["lesson/b"], "2026-11-05");
  assert.equal(mergeNotes({ notes: {}, removed: { x: "2026-11-01" } }, { notes: { x: { note: "new", at: "2026-11-09" } } }).notes.x.note, "new", "a newer comment after the removal stays");
});
