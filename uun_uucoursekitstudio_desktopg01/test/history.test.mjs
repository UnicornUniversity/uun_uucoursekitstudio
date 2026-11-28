import { test } from "node:test";
import assert from "node:assert/strict";
import { createHistory } from "../src/main/history.mjs";

test("undo writes the entities back as they were, redo as they became", () => {
  const h = createHistory();
  const now = { "question/q1": null };
  h.record("/c", "Smazání otázky", { "question/q1": { oid: "q1", n: 1 } }, { "question/q1": null });
  assert.deepEqual(h.state("/c"), { undo: "Smazání otázky", redo: null });
  const u = h.take("/c", "undo", (k) => now[k]);
  assert.deepEqual(u.write, { "question/q1": { oid: "q1", n: 1 } });
  now["question/q1"] = { oid: "q1", n: 1 };
  assert.deepEqual(h.state("/c"), { undo: null, redo: "Smazání otázky" });
  assert.deepEqual(h.take("/c", "redo", (k) => now[k]).write, { "question/q1": null });
});

test("a change made elsewhere stops undo instead of being overwritten", () => {
  const h = createHistory();
  h.record("/c", "Úprava", { "lesson/l": { oid: "l", v: 1 } }, { "lesson/l": { oid: "l", v: 2 } });
  assert.throws(() => h.take("/c", "undo", () => ({ oid: "l", v: 3 })), /mezitím změnily/);
  assert.throws(() => h.take("/c", "undo", () => null), /Není co vrátit/);
});

test("a new change clears redo", () => {
  const h = createHistory();
  h.record("/c", "A", { k: 1 }, { k: 2 });
  h.take("/c", "undo", () => 2);
  h.record("/c", "B", { k: 1 }, { k: 3 });
  assert.equal(h.state("/c").redo, null);
});
