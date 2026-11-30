import { test } from "node:test";
import assert from "node:assert/strict";
import { splitNextStep } from "../src/renderer/src/nextStep.js";

test("the next step leaves the answer and is cleaned up", () => {
  assert.deepEqual(splitNextStep("Hotovo, lekce má 3 kartičky.\n<next-step>„Přidej k lekci 6 otázek“</next-step>"), { body: "Hotovo, lekce má 3 kartičky.", next: "Přidej k lekci 6 otázek" });
  assert.deepEqual(splitNextStep("Bez návrhu."), { body: "Bez návrhu.", next: null });
});

test("a tag that has only started is hidden while the answer streams in", () => {
  assert.equal(splitNextStep("Hotovo.\n<next-st").body, "Hotovo.");
  assert.equal(splitNextStep("Hotovo.\n<next-step>Přidej ot").body, "Hotovo.");
  assert.equal(splitNextStep("Hotovo.\n<next-step>Přidej ot").next, null);
});
