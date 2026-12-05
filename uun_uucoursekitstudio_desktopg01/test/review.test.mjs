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

test("the look of a text and what uuCourseKit changes when it saves are no change of a reviewed item; old marks still hold", async () => {
  const { fingerprint, fpMatches } = await import("../src/main/review.mjs");
  const { applyLayout } = await import("../src/main/courseModel/layout.mjs");
  const { createHash } = await import("node:crypto");
  const oldHash = (v) => createHash("sha1").update(JSON.stringify(v)).digest("hex").slice(0, 16);
  const card = { oid: "6b12b5f923f02eed2c5b9dcc", name: { cs: "Karta" }, task: { cs: "<uu5string/>Co je ADR?" }, solution: { cs: "<uu5string/>Řízení rychlosti<Uu5ImagingBricks.Image src=\"assets/a.png\"/>a dál." }, studyMaterial: null, state: "onReview" };
  const wrapped = applyLayout("knowledgeCard", card);
  assert.notEqual(wrapped.solution.cs, card.solution.cs);
  assert.equal(fingerprint(wrapped), fingerprint(card), "wrapping is not a change");
  assert.ok(fpMatches(oldHash({ ...card, state: undefined }), wrapped), "a mark of an earlier version (whole entity, plain texts) holds");
  const saved = { ...wrapped, solution: { cs: wrapped.solution.cs.replace("Řízení", "Řízení​").replace("<uu5string/>", "<uu5string />") }, studyMaterial: { cs: "" } };
  assert.equal(fingerprint(saved), fingerprint(card), "zero-width spaces, <uu5string /> and an empty LSI are no change");
  assert.notEqual(fingerprint({ ...card, task: { cs: "<uu5string/>Co je SF?" } }), fingerprint(card), "a change of the words is a change");
  assert.equal(fingerprint({ ...card, solution: { cs: "<uu5string/>Řízení rychlosti <Uu5ImagingBricks.Image src=\"assets/a.png\"/> a dál." } }), fingerprint(card), "spaces around a picture (the look trims them)");
});

test("a review holds when the look takes away the space before a diagram (a component with markup in its attributes)", async () => {
  const { fingerprint, fpMatches } = await import("../src/main/review.mjs");
  const diagram = '<UuBml.Draw.Diagram simpleMode=true value="<uu5json/>{\\"id\\":\\"d1\\"}"/>';
  const before = { oid: "c", name: { cs: "Karta" }, solution: { cs: `<uu5string/>Pole object nemusí být k dispozici. ${diagram} Konec.` } };
  const after = { ...before, solution: { cs: `<uu5string/>Pole object nemusí být k dispozici.${diagram}Konec.` } };
  assert.ok(fpMatches(fingerprint(before), after));
  assert.ok(!fpMatches(fingerprint(before), { ...before, solution: { cs: `<uu5string/>Jiný text. ${diagram}` } }));
});
