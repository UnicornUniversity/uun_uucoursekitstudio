import { test } from "node:test";
import assert from "node:assert/strict";
import { addRule, nextRuleId, TEMPLATE } from "../src/main/rules.mjs";
import { parseRules, editItem, countRules } from "../src/renderer/src/rulesDoc.js";

test("rules get ids and go to their section", () => {
  let { out, id } = addRule(TEMPLATE, "Cílová skupina: žáci 10–11 let", null, "R");
  assert.equal(id, "R-001");
  ({ out, id } = addRule(out, "Otázky T04 jen s fotkami", "Lekce: Úvod", "R"));
  assert.equal(id, "R-002");
  assert.match(out, /## Obecné\n\n- R-001 Cílová skupina: žáci 10–11 let\n\n## Lekce: Úvod\n\n- R-002 Otázky T04 jen s fotkami\n$/);
  assert.equal(countRules(out), 2);
  const line = parseRules(out).find((l) => l.id === "R-001").i;
  assert.match(editItem(out, line, "Žáci 12 let"), /- R-001 Žáci 12 let/);
  assert.equal(nextRuleId("- G-009 x", "G"), "G-010");
});
