import { test } from "node:test";
import assert from "node:assert/strict";
import { materialSections, sectionKey, sectionCoverage, sectionList } from "../src/main/coverage.mjs";

const TEXT = `# Makroekonomie

## Vítejte

### null

Úvodní text knihy.

## Úvod do makroekonomie

### null

Makroekonomie zkoumá ekonomiku jako celek.

### Hrubý domácí produkt

HDP je hodnota statků a služeb.

### Míra inflace

Inflace je růst cenové hladiny.

## Obsah
`;

test("sections of an offline copy: pages and their sections, `### null` belongs to its page", () => {
  const s = materialSections(TEXT);
  assert.deepEqual(s.map((x) => [x.n, x.level, x.page, x.title, x.chars > 0]), [
    [1, 2, null, "Vítejte", true],
    [2, 2, null, "Úvod do makroekonomie", true],
    [3, 3, "Úvod do makroekonomie", "Hrubý domácí produkt", true],
    [4, 3, "Úvod do makroekonomie", "Míra inflace", true],
    [5, 2, null, "Obsah", false],
  ]);
  assert.match(sectionList(s), /^\[3\] Úvod do makroekonomie › Hrubý domácí produkt$/m);
  assert.match(sectionList(s), /^\[5\] Obsah \(heading only\)$/m);
});

test("coverage by lessons: keyed by heading (survives renumbering), removed lessons do not count, a page counts via its sections", () => {
  const secs = materialSections(TEXT);
  const byLesson = { l1: { sections: [sectionKey("src_a", secs[2])] }, gone: { sections: [sectionKey("src_a", secs[3])] } };
  const [m] = sectionCoverage([{ id: "src_a", title: "Makro", text: TEXT }], byLesson, ["l1", "l2"]);
  const by = Object.fromEntries(m.sections.map((x) => [x.title, x]));
  assert.deepEqual(by["Hrubý domácí produkt"].lessons, ["l1"]);
  assert.deepEqual(by["Míra inflace"].lessons, []); // the lesson that covered it is no longer in the course
  assert.equal(by["Úvod do makroekonomie"].viaSections, true);
  assert.equal(by["Vítejte"].viaSections, undefined);
});

test("staleCoverage: lessons checked before a material was downloaded again", async () => {
  const { staleCoverage } = await import("../src/main/coverage.mjs");
  const sources = [
    { id: "book", title: "Makroekonomie", text: "text/book.md", addedAt: "2026-11-30T14:02:45Z", fetchedAt: "2026-12-01T12:00:31Z" },
    { id: "file", title: "Skripta", text: "text/file.md", addedAt: "2026-11-01T10:00:00Z" },
    { id: "link", title: "Jen online", addedAt: "2026-12-01T13:00:00Z" }, // no text: not offered to the check
  ];
  const byLesson = { a: { at: "2026-12-01T11:36:00Z" }, b: { at: "2026-12-01T12:05:00Z" }, gone: { at: "2026-12-01T11:00:00Z" } };
  const r = staleCoverage(sources, byLesson, ["a", "b"]);
  assert.deepEqual(r.lessons, ["a"]);
  assert.deepEqual(r.materials.map((m) => m.id), ["book"]);
  assert.deepEqual(staleCoverage(sources, { b: byLesson.b }).lessons, []);
});
