import test from "node:test";
import assert from "node:assert/strict";
import { sameUu5, uu5Canon } from "../src/renderer/src/uu5Same.js";

// a description as uuCourseKit keeps it and as the visual editor wrote it back after it was only opened (no change of the text)
const BASE = '<uu5string /><p style="<uu5json />{\\"textAlign\\":\\"left\\",\\"margin\\":\\"12px 0px\\"}" nestingLevel="box">Kurz o sítích.</p><p><i>uuCourse Sítě: LoRaWAN, <br />verze 1.0, prosinec 2026. </i></p>';
const EDITOR = '<uu5string /><p nestingLevel="box" style="<uu5json/>{\\"margin\\":\\"12px 0px\\",\\"textAlign\\":\\"left\\"}">Kurz o sítích.</p><p><i>uuCourse Sítě: LoRaWAN, ​</i><br/><i>verze 1.0, prosinec 2026. ​</i></p>';

test("a text the editor only wrote in its own way is the same", () => {
  assert.ok(sameUu5(BASE, EDITOR));
  assert.equal(uu5Canon(BASE), uu5Canon(EDITOR));
});

test("a real change of the text or its look is a change", () => {
  assert.ok(!sameUu5(BASE, EDITOR.replace("Kurz o sítích.", "Kurz o sítích LoRaWAN.")));
  assert.ok(!sameUu5(BASE, EDITOR.replace("<i>verze", "<b>verze").replace("2026. ​</i>", "2026. ​</b>")));
  assert.ok(!sameUu5(BASE, EDITOR.replace("12px 0px", "8px 0px")));
  assert.ok(!sameUu5(BASE, EDITOR.replace('nestingLevel="box" ', "")));
  // a non-breaking space inside the text stays one (it keeps words together)
  assert.ok(!sameUu5("<p>v praxi</p>", "<p>v praxi</p>"));
  assert.ok(sameUu5("<p>konec </p>", "<p>konec </p>"));
});

test("an empty text and the bare uu5string mark are the same", () => {
  assert.ok(sameUu5("", "<uu5string/>"));
  assert.ok(!sameUu5("", "<uu5string/>x"));
});
