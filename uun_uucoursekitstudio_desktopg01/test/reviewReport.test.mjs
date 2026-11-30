// The review report: the state of each lesson from the fingerprints the fact review saw, and its Markdown.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildReport } from "../src/main/reviewReport.mjs";
import { lessonFps } from "../src/main/audit.mjs";
import { normalizeCourse } from "../src/main/courseModel/normalize.mjs";
import { reportMarkdown, reportHtml, lessonVerdict, findingText } from "../src/renderer/src/reviewText.js";
import { remoteCourse, OID } from "./fixtures/remoteCourse.mjs";

const fresh = () => { const r = remoteCourse(); return normalizeCourse({ branch: r.branch, structure: r.structure, lessonContents: Object.values(r.lessonContents), tests: r.tests }).model; };
const lessonOf = (r, oid) => r.blocks.flatMap((b) => b.topics.flatMap((t) => t.lessons)).find((l) => l.oid === oid);

test("checked, changed after the check, unchecked; the marks of the author and the findings per lesson", () => {
  const m = fresh();
  const audit = { findings: [{ id: "f", key: `question/${OID.q1}`, origin: "fact", status: "open", fp: "zz", severity: "error", category: "factual", claim: "x", comments: [{ id: "c", at: "2026-11-01T00:00:00Z", by: { name: "B" }, text: "Opravit" }] }], dismissed: {}, reviewed: { [OID.lesson1]: { at: "2026-11-01T00:00:00Z", fps: lessonFps(m, OID.lesson1) } } };
  let r = buildReport(m, audit, { [`question/${OID.q1}`]: "ok", [`question/${OID.q2}`]: "changed" });
  const l1 = lessonOf(r, OID.lesson1);
  assert.equal(l1.agent, "checked");
  assert.deepEqual(l1.manual, { ok: 1, changed: 1, total: 3 });
  assert.equal(l1.findings.open, 1, "a stale finding counts as open");
  assert.equal(lessonOf(r, OID.lesson2).agent, "unchecked");
  assert.equal(r.totals.comments, 1);
  m.question[OID.q2] = { ...m.question[OID.q2], name: { cs: "jinak" } };
  r = buildReport(m, audit, {});
  assert.equal(lessonOf(r, OID.lesson1).agent, "changed");
  // the state of an item is not a change of its content
  const m2 = fresh();
  m2.question[OID.q1] = { ...m2.question[OID.q1], state: "onReview" };
  assert.equal(lessonOf(buildReport(m2, audit, {}), OID.lesson1).agent, "checked");
});

test("Markdown: summary, the lessons, the open findings with comments; a finding for the agent carries the comments", () => {
  const m = fresh();
  const f = { id: "f", key: `question/${OID.q1}`, origin: "fact", status: "open", fp: "zz", severity: "error", category: "factual", claim: "Tvrzení", explanation: "Proč", comments: [{ id: "c", at: "2026-11-01T00:00:00Z", by: { name: "B" }, text: "Opravit" }] };
  const r = { ...buildReport(m, { findings: [f], dismissed: {}, reviewed: {} }, {}), names: {}, courseName: "Kurz", at: "2026-11-30T10:00:00Z" };
  const md = reportMarkdown(r, { lang: "cs" });
  assert.match(md, /^# Report revize – Kurz/);
  assert.match(md, /\| Zlomky \|/);
  assert.match(md, /Tvrzení/);
  assert.match(md, /> B \(2026-11-01 00:00\): Opravit/);
  assert.match(findingText(f), /Komentáře autorů:\n- B/);
});

test("the informative checks without a model stay out of the report; their errors and warnings count", () => {
  const m = fresh();
  const auto = [{ id: "auto:a", key: `question/${OID.q1}`, origin: "auto", status: "open", severity: "info", category: "other", claim: "i" }, { id: "auto:b", key: `question/${OID.q2}`, origin: "auto", status: "open", severity: "warning", category: "other", claim: "w" }];
  const r = buildReport(m, { findings: [], dismissed: {}, reviewed: {} }, {}, auto);
  assert.deepEqual(r.findings.map((f) => f.id), ["auto:b"]);
  assert.equal(r.totals.open, 1);
});

test("PDF page: every lesson with its result, the findings (open and resolved) with the fix as text and the comments, escaped", () => {
  const m = fresh();
  const open = { id: "f", key: `question/${OID.q1}`, origin: "fact", status: "open", fp: "zz", severity: "error", category: "factual", claim: "Tvrzení <b>", proposal: { name: { cs: "<uu5string/>Nový <strong>název</strong>" } }, comments: [{ id: "c", at: "2026-11-01T00:00:00Z", by: { name: "B" }, text: "Opravit" }] };
  const done = { id: "g", key: `question/${OID.q2}`, origin: "fact", status: "rejected", fp: "yy", severity: "warning", category: "ambiguous", claim: "Zamítnuté" };
  const r = { ...buildReport(m, { findings: [open, done], dismissed: {}, reviewed: { [OID.lesson2]: { at: "2026-11-01T00:00:00Z", fps: lessonFps(m, OID.lesson2) } } }, {}, [], { [`lesson/${OID.lesson1}`]: { note: "Doplnit příklad", label: "Lekce", at: "2026-11-02T00:00:00Z", by: { name: "C" } } }), names: {}, courseName: "Kurz", at: "2026-11-30T10:00:00Z" };
  const html = reportHtml(r, { lang: "cs" });
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /Report revize – Kurz/);
  assert.match(html, /Tvrzení &lt;b&gt;/, "texts are escaped");
  assert.match(html, /name: Nový název/, "the proposed fix as plain text");
  assert.match(html, /Zamítnuté/, "resolved findings are in the PDF too");
  assert.match(html, /Opravit/);
  assert.match(html, /Doplnit příklad/);
  assert.equal(lessonVerdict(lessonOf(r, OID.lesson1)).text, "K opravě (1)");
  assert.equal(lessonVerdict(lessonOf(r, OID.lesson2)).tone, "ok");
  assert.doesNotMatch(reportHtml(r, { lang: "cs", onlyOpen: true }), /Zamítnuté/);
});
