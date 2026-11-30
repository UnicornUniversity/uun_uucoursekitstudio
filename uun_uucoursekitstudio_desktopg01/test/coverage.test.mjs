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
