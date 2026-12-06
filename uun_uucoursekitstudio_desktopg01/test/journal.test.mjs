import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { recordChange, recordPublish, readJournal, journalEntry, objectOf, remapJournal, pruneJournal, journalDir, MERGE_WITHIN } from "../src/main/journal.mjs";

const fresh = () => mkdtemp(path.join(tmpdir(), "journal-"));
const me = { name: "Autor", uuIdentity: "1-1" }, other = { name: "Kolega", uuIdentity: "2-2" };
const q = (text, oid = "q1") => ({ oid, name: { cs: "Otázka" }, task: { cs: text } });
const at = (ms) => new Date(Date.UTC(2026, 11, 6, 10) + ms);

test("records who changed what, keeps the contents once and nothing when nothing counts changed", async () => {
  const dir = await fresh();
  const e = await recordChange(dir, { source: "edit", label: "Úprava otázky", by: me, before: { "question/q1": q("a") }, after: { "question/q1": q("b") }, now: at(0) });
  assert.equal(e.items.length, 1);
  assert.deepEqual(e.items[0].fields, ["task.cs"]);
  assert.equal(e.items[0].change, "changed");
  assert.deepEqual(await objectOf(dir, e.items[0].before), q("a"));
  assert.deepEqual(await objectOf(dir, e.items[0].after), q("b"));
  assert.equal(await recordChange(dir, { source: "edit", by: me, before: { "question/q1": q("b") }, after: { "question/q1": q("b") } }), null);
  await recordChange(dir, { source: "agent", by: me, before: { "question/q1": q("b") }, after: { "question/q1": null }, now: at(1000) });
  // q("b") again: still one file for it
  assert.equal((await readdir(path.join(journalDir(dir), "objects"))).length, 2);
  const { entries } = await readJournal(dir);
  assert.deepEqual(entries.map((x) => x.source), ["agent", "edit"]);
  assert.equal(entries[0].items[0].change, "removed");
});

test("edits of the same group within two minutes are one entry; another author, a pause or another source start a new one", async () => {
  const dir = await fresh();
  const g = "edit:1-1:question/q1";
  await recordChange(dir, { source: "edit", by: me, group: g, mergeWithin: MERGE_WITHIN, before: { "question/q1": q("a") }, after: { "question/q1": q("b") }, now: at(0) });
  await recordChange(dir, { source: "edit", by: me, group: g, mergeWithin: MERGE_WITHIN, before: { "question/q1": q("b") }, after: { "question/q1": q("c") }, now: at(60e3) });
  let { entries } = await readJournal(dir);
  assert.equal(entries.length, 1);
  assert.deepEqual(await objectOf(dir, entries[0].items[0].before), q("a"));
  assert.deepEqual(await objectOf(dir, entries[0].items[0].after), q("c"));
  await recordChange(dir, { source: "edit", by: me, group: g, mergeWithin: MERGE_WITHIN, before: { "question/q1": q("c") }, after: { "question/q1": q("d") }, now: at(60e3 + MERGE_WITHIN + 1) });
  await recordChange(dir, { source: "edit", by: other, group: "edit:2-2:question/q1", mergeWithin: MERGE_WITHIN, before: { "question/q1": q("d") }, after: { "question/q1": q("e") }, now: at(60e3 + MERGE_WITHIN + 2) });
  ({ entries } = await readJournal(dir));
  assert.equal(entries.length, 3);
  assert.deepEqual(entries.map((e) => e.by.uuIdentity), ["2-2", "1-1", "1-1"]);
});

test("an agent turn is one entry however long; edited back to the start it disappears", async () => {
  const dir = await fresh();
  await recordChange(dir, { source: "agent", by: me, group: "agent:t1", before: { "question/q1": q("a") }, after: { "question/q1": q("b") }, now: at(0) });
  await recordChange(dir, { source: "agent", by: me, group: "agent:t1", before: { "lesson/l1": null }, after: { "lesson/l1": { oid: "l1", name: { cs: "L" } } }, now: at(10 * MERGE_WITHIN) });
  let { entries } = await readJournal(dir);
  assert.equal(entries.length, 1);
  assert.deepEqual(entries[0].items.map((i) => i.key), ["lesson/l1", "question/q1"]);
  await recordChange(dir, { source: "agent", by: me, group: "agent:t1", before: { "question/q1": q("b"), "lesson/l1": { oid: "l1", name: { cs: "L" } } }, after: { "question/q1": q("a"), "lesson/l1": null }, now: at(11 * MERGE_WITHIN) });
  ({ entries } = await readJournal(dir));
  assert.equal(entries.length, 0);
});

test("filters by item, source and author; the item history has only its items", async () => {
  const dir = await fresh();
  await recordChange(dir, { source: "edit", by: me, before: { "question/q1": q("a"), "question/q2": q("a", "q2") }, after: { "question/q1": q("b"), "question/q2": q("b", "q2") }, now: at(0) });
  await recordChange(dir, { source: "pull", by: other, before: { "question/q2": q("b", "q2") }, after: { "question/q2": q("c", "q2") }, now: at(1) });
  const one = await readJournal(dir, { keys: ["question/q1"] });
  assert.equal(one.entries.length, 1);
  assert.deepEqual(one.entries[0].items.map((i) => i.key), ["question/q1"]);
  assert.equal((await readJournal(dir, { source: "pull" })).entries.length, 1);
  assert.equal((await readJournal(dir, { by: "1-1" })).entries.length, 1);
  const lim = await readJournal(dir, { limit: 1 });
  assert.equal(lim.entries.length, 1);
  assert.equal(lim.more, true);
  assert.equal((await journalEntry(dir, one.entries[0].id)).items.length, 2);
});

test("a publish is recorded with the items as they went; it is never merged", async () => {
  const dir = await fresh();
  await recordChange(dir, { source: "edit", by: me, group: "g", before: { "question/q1": q("a") }, after: { "question/q1": q("b") }, now: at(0) });
  const p = await recordPublish(dir, { label: "Publikace", by: me, entities: { "question/q1": q("b") }, now: at(1) });
  assert.equal(p.items[0].change, "published");
  assert.equal(p.items[0].before, p.items[0].after);
  await recordChange(dir, { source: "edit", by: me, group: "g", before: { "question/q1": q("b") }, after: { "question/q1": q("c") }, now: at(2) });
  assert.deepEqual((await readJournal(dir)).entries.map((e) => e.source), ["edit", "publish", "edit"]);
});

test("after a publish the history of a new item goes on under its oid, its contents too", async () => {
  const dir = await fresh();
  const local = { oid: "local:ab12", name: { cs: "Nová" }, lessonOidList: ["local:cd34"] };
  await recordChange(dir, { source: "edit", by: me, before: { "knowledgeCard/local:ab12": null }, after: { "knowledgeCard/local:ab12": local }, now: at(0) });
  await recordChange(dir, { source: "edit", by: me, before: { "question/q1": q("a") }, after: { "question/q1": q("b") }, now: at(1) });
  const moved = await remapJournal(dir, { "local:ab12": "0123456789abcdef01234567", "local:cd34": "fedcba9876543210fedcba98" });
  assert.equal(moved, 1);
  const { entries } = await readJournal(dir, { keys: ["knowledgeCard/0123456789abcdef01234567"] });
  assert.equal(entries.length, 1);
  assert.deepEqual(await objectOf(dir, entries[0].items[0].after), { oid: "0123456789abcdef01234567", name: { cs: "Nová" }, lessonOidList: ["fedcba9876543210fedcba98"] });
});

test("prune drops old entries and the contents nobody needs, at most once a day", async () => {
  const dir = await fresh();
  await recordChange(dir, { source: "edit", by: me, before: { "question/q1": q("old") }, after: { "question/q1": q("older") }, now: new Date("2026-01-01T00:00:00Z") });
  await recordChange(dir, { source: "edit", by: me, before: { "question/q1": q("a") }, after: { "question/q1": q("b") }, now: new Date("2026-12-01T00:00:00Z") });
  await recordChange(dir, { source: "edit", by: me, before: { "question/q2": q("a", "q2") }, after: { "question/q2": q("c", "q2") }, now: new Date("2026-12-02T00:00:00Z") });
  const r = await pruneJournal(dir, { now: new Date("2026-12-06T00:00:00Z") });
  assert.equal(r.removed, 1);
  assert.equal(r.objects, 2);
  assert.equal((await readJournal(dir)).entries.length, 2);
  assert.equal(await pruneJournal(dir, { now: new Date("2026-12-06T05:00:00Z") }), null);
});

test("a broken line of the log (a crash while writing) does not break the journal", async () => {
  const dir = await fresh();
  await recordChange(dir, { source: "edit", by: me, before: { "question/q1": q("a") }, after: { "question/q1": q("b") }, now: at(0) });
  await recordChange(dir, { source: "edit", by: me, before: { "question/q1": q("b") }, after: { "question/q1": q("c") }, now: at(1) });
  const file = path.join(journalDir(dir), "log.jsonl");
  await writeFile(file, `${await readFile(file, "utf8")}{"id":"brok`);
  assert.equal((await readJournal(dir)).entries.length, 2);
});
