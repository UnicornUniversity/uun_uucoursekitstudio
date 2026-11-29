import { test } from "node:test";
import assert from "node:assert/strict";
import { packRules, readRulesPackage, mergeRules, rulesOf, renumber } from "../src/main/rulesShare.mjs";

const G = "# Pravidla pro všechny kurzy\n\n## Obecné\n\n- G-001 Piš česky.\n- G-002 Krátké věty.\n\n## Otázky\n\n- G-003 Nejvýše 5 odpovědí.\n";

test("export and import of a zip keeps the rules and the scope", async () => {
  const buf = await packRules({ scope: "global", text: G, title: "Moje pravidla", appVersion: "0.1.3" });
  const p = await readRulesPackage(buf, "x.zip");
  assert.equal(p.scope, "global"); assert.equal(p.count, 3); assert.equal(p.title, "Moje pravidla"); assert.equal(p.text, G);
});

test("a plain md with rules is imported; other files are refused", async () => {
  const p = await readRulesPackage(Buffer.from(G), "GLOBAL_RULES.md");
  assert.equal(p.scope, "global"); assert.equal(p.count, 3);
  await assert.rejects(readRulesPackage(Buffer.from("just text"), "a.txt"), /no rules/);
});

test("merge adds only the missing rules into their sections with new ids", () => {
  const mine = "# Pravidla\n\n## Obecné\n\n- G-001 Krátké věty.\n";
  const r = mergeRules(mine, G, "G");
  assert.equal(r.added, 2); assert.equal(r.skipped, 1);
  assert.deepEqual(rulesOf(r.out).map((x) => x.section), ["Obecné", "Obecné", "Otázky"]);
  assert.match(r.out, /- G-002 Piš česky\./); assert.match(r.out, /## Otázky\n\n- G-003 Nejvýše 5 odpovědí\./);
});

test("renumber gives the ids of the target scope", () => {
  assert.match(renumber(G, "R"), /- R-001 Piš česky\.\n- R-002 Krátké věty\.[\s\S]*- R-003 Nejvýše/);
});
