import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { reviewState, setReviewed } from "../src/main/review.mjs";

test("a review mark holds until the entity changes", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "ckreview-"));
  const q = { oid: "a", name: { cs: "Otázka" } };
  await setReviewed(dir, "question/a", q, true);
  assert.deepEqual(await reviewState(dir, { "question/a": q }), { "question/a": "ok" });
  assert.deepEqual(await reviewState(dir, { "question/a": { ...q, name: { cs: "Jiná" } } }), { "question/a": "changed" });
  assert.deepEqual(await reviewState(dir, {}), {});
  await setReviewed(dir, "question/a", q, false);
  assert.deepEqual(await reviewState(dir, { "question/a": q }), {});
});
