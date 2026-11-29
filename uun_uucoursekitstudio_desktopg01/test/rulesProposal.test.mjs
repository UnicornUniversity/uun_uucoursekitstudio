import { test } from "node:test";
import assert from "node:assert/strict";
import { extractRulesProposal, bySection } from "../src/renderer/src/rulesProposal.js";

test("the rules the agent proposes from a guide are read from the course-rules block", () => {
  const a = "Navrhuji 3 pravidla.\n\n```course-rules\n{ \"scope\": \"course\", \"rules\": [ { \"section\": \"Otázky\", \"text\": \"Lekce má 7–12 otázek.\" }, { \"section\": \"Kartičky\", \"text\": \"  2–3 kartičky  na lekci \", \"replaces\": \"R-002\" }, { \"section\": \"Otázky\", \"text\": \"\" } ] }\n```\nHotovo.";
  const p = extractRulesProposal(a);
  assert.equal(p.scope, "course");
  assert.deepEqual(p.rules.map((r) => r.text), ["Lekce má 7–12 otázek.", "2–3 kartičky na lekci"]);
  assert.equal(p.rules[1].replaces, "R-002");
  assert.equal(p.text, "Navrhuji 3 pravidla.\n\nHotovo.");
  assert.deepEqual(bySection(p.rules).map(([s, l]) => [s, l.length]), [["Otázky", 1], ["Kartičky", 1]]);
  assert.equal(extractRulesProposal("bez bloku"), null);
  assert.equal(extractRulesProposal("```course-rules\n{nejde}\n```"), null);
});
