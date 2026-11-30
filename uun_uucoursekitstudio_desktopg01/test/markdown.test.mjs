import { test } from "node:test";
import assert from "node:assert/strict";

globalThis.localStorage ??= { getItem: () => null, setItem: () => {} };
const { markdown } = await import("../src/renderer/src/markdown.js");

test("chat markdown draws a GFM table with alignment and inline formatting", () => {
  const html = markdown("Úvod\n\n| Lekce | Duplicita |\n|---|:-:|\n| *Brána* | **Rámec** |\n| Server |\n\nKonec");
  assert.match(html, /<div class="md-table"><table><thead><tr><th>Lekce<\/th><th style="text-align:center">Duplicita<\/th>/);
  assert.match(html, /<td><em>Brána<\/em><\/td><td style="text-align:center"><strong>Rámec<\/strong><\/td>/);
  assert.match(html, /<tr><td>Server<\/td><td style="text-align:center"><\/td><\/tr>/); // a short row is padded
  assert.match(html, /<p>Konec<\/p>$/);
});

test("chat markdown keeps a line with a pipe but no separator as text, and escapes cells", () => {
  assert.equal(markdown("a | b je text"), "<p>a | b je text</p>");
  assert.match(markdown("| <b> |\n|---|\n| x |"), /<th>&lt;b&gt;<\/th>/);
});
