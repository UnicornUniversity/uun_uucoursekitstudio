import { test } from "node:test";
import assert from "node:assert/strict";
import { searchCourse, plain } from "../src/main/courseModel/search.mjs";

const model = {
  course: { name: { cs: "Bezdrátové sítě" }, blockOidList: ["b1"] },
  block: { b1: { name: { cs: "Základy" }, topicOidList: ["t1"] } },
  topic: { t1: { name: { cs: "Rádio" }, lessonOidList: ["l1", "l2"] } },
  lesson: {
    l1: { name: { cs: "Kdy zařízení přijímá povely" }, itemList: [{ type: "knowledgeCard", oid: "k1" }, { type: "question", oid: "q1" }] },
    l2: { name: { cs: "Brána EMBER" }, itemList: [{ type: "question", oid: "q1" }, { type: "question", oid: "q2" }] },
  },
  knowledgeCard: { k1: { name: { cs: "Třídy B a C" }, task: { cs: "<uu5string/><UU5.Bricks.P>Třída <b>B</b> otevírá přijímací okna</UU5.Bricks.P>" } } },
  question: {
    q1: { type: "T02", name: { cs: "Zpožděný povel" }, task: { cs: "Kdy dorazí povel?" }, answerList: [{ cs: "Hned" }, { cs: "Po uplinku" }] },
    q2: { type: "T08", hiddenQuestion: true, name: { cs: "Port 8080" }, task: { cs: "ChirpStack poslouchá na portu 8080." } },
  },
  test: { x1: { name: { cs: "Závěrečný test" }, desc: { cs: "Celý kurz" } } },
};

test("plain strips uu5string markup", () => {
  assert.equal(plain("<uu5string/><UU5.Bricks.P>Třída <b>B</b> &amp; C</UU5.Bricks.P>"), "Třída B & C");
});

test("search matches all words without case and diacritics, in course order, with a snippet of the matching field", () => {
  const r = searchCourse(model, "prijimaci TRIDA");
  assert.equal(r.total, 1);
  assert.deepEqual({ ...r.hits[0], snippet: undefined }, { key: "knowledgeCard/k1", kind: "knowledgeCard", oid: "k1", lessonOid: "l1", name: "Třídy B a C", field: "task", snippet: undefined, inName: false });
  assert.match(r.hits[0].snippet, /přijímací okna/);
});

test("a shared question is listed once, under its first lesson; answers, hidden questions and tests are searched", () => {
  assert.deepEqual(searchCourse(model, "uplinku").hits.map((h) => [h.key, h.lessonOid, h.field]), [["question/q1", "l1", "answerList"]]);
  assert.deepEqual(searchCourse(model, "8080").hits.map((h) => [h.key, h.hidden, h.type]), [["question/q2", true, "T08"]]);
  assert.deepEqual(searchCourse(model, "povel").hits.map((h) => h.key), ["lesson/l1", "question/q1"]);
  assert.deepEqual(searchCourse(model, "kurz").hits.map((h) => h.key), ["test/x1"]);
  assert.deepEqual(searchCourse(model, "  ").hits, []);
});
