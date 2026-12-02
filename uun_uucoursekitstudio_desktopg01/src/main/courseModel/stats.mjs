// Numbers of a course for the overview: what it holds (per topic, types, states, hidden questions) and how its tests cover it —
// the expected share of each lesson in each test, the questions per topic, and the study materials a test draws from.
//
// The share of a lesson in a test is an estimate: a range takes priority % of the test, of it hiddenQuestionsShare % from hidden
// questions; within the range the visible part is spread over the lessons by their number of visible questions and the hidden part by
// their hidden ones (as if uuCourseKit drew evenly from the pool of the range).
import { lessonOrder, rangeLessons } from "./testCheck.mjs";
import { testKindOf, blockOfTest } from "./testKinds.mjs";

const live = (e) => e && e.state !== "closed";

function lessonCounts(model, lo) {
  const c = { cards: 0, visible: 0, hidden: 0 };
  for (const it of model.lesson[lo]?.itemList ?? []) {
    const e = model[it.type]?.[it.oid];
    if (!live(e)) continue;
    if (it.type === "knowledgeCard") c.cards++;
    else if (e.hiddenQuestion) c.hidden++;
    else c.visible++;
  }
  return c;
}

/** The expected share (0–100) of each lesson in a test: { [lessonOid]: { visible, hidden, total } } and the share that has no pool (lost). */
export function testShares(model, oid, order = lessonOrder(model), counts = null) {
  const t = model.test?.[oid], shares = {};
  let lost = 0;
  const cnt = counts ?? Object.fromEntries(order.map((l) => [l.oid, lessonCounts(model, l.oid)]));
  for (const r of t?.priorityRanges ?? []) {
    const lessons = rangeLessons(model, r, order), p = r.priority ?? 0, hs = (r.hiddenQuestionsShare ?? 0) / 100;
    const parts = [["visible", p * (1 - hs)], ["hidden", p * hs]];
    for (const [k, part] of parts) {
      if (!part) continue;
      const sum = lessons.reduce((s, lo) => s + (cnt[lo]?.[k] ?? 0), 0);
      if (!sum) { lost += part; continue; }
      for (const lo of lessons) {
        const v = (part * (cnt[lo]?.[k] ?? 0)) / sum;
        if (!v) continue;
        const s = (shares[lo] ??= { visible: 0, hidden: 0, total: 0 });
        s[k] += v; s.total += v;
      }
    }
  }
  return { shares, lost };
}

/**
 * The numbers of the whole course.
 * sources: [{ id, title, lessonOids }] · review: { [key]: "ok" | "changed" } · lessonExtras: { [lessonOid]: { findings, success } } (audit, persona)
 */
export function courseStats(model, { sources = [], review = {}, lessonExtras = {}, answers = null } = {}) {
  const order = lessonOrder(model);
  const counts = Object.fromEntries(order.map((l) => [l.oid, lessonCounts(model, l.oid)]));
  const cards = Object.values(model.knowledgeCard ?? {}).filter(live), questions = Object.values(model.question ?? {}).filter(live);
  // final test, checkpoints in the order of their blocks, trial tests in their order, exams, the rest
  const KIND_ORDER = ["finalTest", "checkpoint", "trialTest", "exam", "other"], blocks = model.course?.blockOidList ?? [], trial = model.course?.trialTestOidList ?? [];
  const tests = Object.values(model.test ?? {}).filter(live).sort((a, b) => KIND_ORDER.indexOf(testKindOf(model, a.oid)) - KIND_ORDER.indexOf(testKindOf(model, b.oid)) || blocks.indexOf(blockOfTest(model, a.oid)) - blocks.indexOf(blockOfTest(model, b.oid)) || trial.indexOf(a.oid) - trial.indexOf(b.oid));
  const byKind = {};
  for (const t of tests) { const k = testKindOf(model, t.oid); byKind[k] = (byKind[k] ?? 0) + 1; }
  const types = {}, states = {};
  for (const q of questions) types[q.type] = (types[q.type] ?? 0) + 1;
  for (const e of [...cards, ...questions]) { const s = e.state ?? "initial"; states[s] = (states[s] ?? 0) + 1; }
  const reviewable = [...cards.map((c) => `knowledgeCard/${c.oid}`), ...questions.map((q) => `question/${q.oid}`)];
  const reviewed = reviewable.filter((k) => review[k] === "ok").length;

  const topics = [];
  for (const l of order) {
    let t = topics.find((x) => x.oid === l.topicOid);
    if (!t) { t = { oid: l.topicOid, blockOid: l.blockOid, name: model.topic[l.topicOid]?.name ?? null, lessons: 0, cards: 0, visible: 0, hidden: 0 }; topics.push(t); }
    t.lessons++; t.cards += counts[l.oid].cards; t.visible += counts[l.oid].visible; t.hidden += counts[l.oid].hidden;
  }

  const sourcesOf = {};
  for (const s of sources) for (const lo of s.lessonOids ?? []) (sourcesOf[lo] ??= []).push(s.id);
  const lessons = order.map((l) => ({ oid: l.oid, topicOid: l.topicOid, blockOid: l.blockOid, name: model.lesson[l.oid].name, ...counts[l.oid], sources: sourcesOf[l.oid] ?? [], ...(lessonExtras[l.oid] ?? {}) }));

  const testCov = tests.map((t) => {
    const { shares, lost } = testShares(model, t.oid, order, counts);
    const n = t.maxQuestionNumber ?? 0;
    const perTopic = {};
    for (const [lo, s] of Object.entries(shares)) { const tp = order.find((x) => x.oid === lo)?.topicOid; perTopic[tp] = (perTopic[tp] ?? 0) + (s.total * n) / 100; }
    const weight = {};
    let unsourced = 0;
    for (const [lo, s] of Object.entries(shares)) {
      if (!(sourcesOf[lo] ?? []).length) unsourced += s.total;
      for (const id of sourcesOf[lo] ?? []) weight[id] = (weight[id] ?? 0) + s.total;
    }
    return {
      oid: t.oid, name: t.name, kind: testKindOf(model, t.oid), blockOid: blockOfTest(model, t.oid), hideTest: Boolean(t.hideTest), limitType: t.limitType ?? null,
      maxQuestionNumber: n, maxDuration: t.maxDuration ?? null, minScoreToPass: t.minScoreToPass ?? null, minScoreToFullStar: t.minScoreToFullStar ?? null,
      // the share of hidden questions the test is set to take (weighted by the ranges), whether the course has them or not
      hiddenShare: (t.priorityRanges ?? []).reduce((a, r) => a + ((r.priority ?? 0) * (r.hiddenQuestionsShare ?? 0)) / 100, 0),
      shares, lost, perTopic,
      sources: Object.entries(weight).map(([id, w]) => ({ id, title: sources.find((s) => s.id === id)?.title ?? id, weight: w })).sort((a, b) => b.weight - a.weight),
      unsourced,
      sim: answers ? simulateTest(model, t.oid, answers) : null,
    };
  });
  const testedBy = Object.fromEntries(order.map((l) => [l.oid, testCov.filter((t) => (t.shares[l.oid]?.total ?? 0) > 0).length]));

  return {
    totals: { blocks: (model.course?.blockOidList ?? []).length, topics: topics.length, lessons: order.length, cards: cards.length, questions: questions.length, hidden: questions.filter((q) => q.hiddenQuestion).length, tests: tests.length, sources: sources.length, reviewed, reviewable: reviewable.length },
    testsByKind: byKind, types, states, topics, lessons, tests: testCov, testedBy,
    untested: order.filter((l) => !testedBy[l.oid]).map((l) => l.oid),
    unsourced: order.filter((l) => !(sourcesOf[l.oid] ?? []).length).map((l) => l.oid),
  };
}

/**
 * A test taken by the persona many times: questions drawn from the ranges as uuCourseKit would (visible and hidden by the shares), each
 * answered as the persona answered it after studying. Returns { mean, pass, full, seconds, answered, runs } or null without answers.
 */
export function simulateTest(model, oid, answers, { runs = 400, seed = 7 } = {}) {
  const t = model.test?.[oid];
  if (!t || !answers) return null;
  const order = lessonOrder(model);
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const draw = (list, n) => { const a = [...list]; const out = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); return out; };
  const ranges = (t.priorityRanges ?? []).map((r) => {
    const lessons = rangeLessons(model, r, order), seen = new Set(), vis = [], hid = [];
    for (const lo of lessons) for (const it of model.lesson[lo]?.itemList ?? []) {
      const q = model.question?.[it.oid];
      if (it.type !== "question" || !live(q) || seen.has(it.oid) || !answers[it.oid]?.after) continue;
      seen.add(it.oid); (q.hiddenQuestion ? hid : vis).push(it.oid);
    }
    const total = Math.ceil(((t.maxQuestionNumber ?? 0) * (r.priority ?? 0)) / 100), hidden = Math.ceil((total * (r.hiddenQuestionsShare ?? 0)) / 100);
    return { vis, hid, nv: total - hidden, nh: hidden };
  });
  const answered = ranges.reduce((a, r) => a + r.vis.length + r.hid.length, 0);
  if (!answered) return null;
  let sum = 0, pass = 0, full = 0, secs = 0;
  for (let i = 0; i < runs; i++) {
    const qs = ranges.flatMap((r) => [...draw(r.vis, r.nv), ...draw(r.hid, r.nh)]);
    if (!qs.length) continue;
    const ok = qs.filter((q) => rnd() < (answers[q].after.credit ?? (answers[q].after.correct ? 1 : 0))).length, // a question counts by its credit (the chance this student gets it right)
      score = (ok * 100) / qs.length;
    sum += score; secs += qs.reduce((a, q) => a + (answers[q].after.seconds ?? 0), 0);
    if (score >= (t.minScoreToPass ?? 0)) pass++;
    if (score >= (t.minScoreToFullStar ?? 101)) full++;
  }
  return { mean: sum / runs, pass: pass / runs, full: full / runs, seconds: secs / runs, answered, runs };
}

/**
 * One run of a test as uuCourseKit would put it together, for the author to try it in the preview: the mandatory questions of the test
 * and of its ranges, then from each range its share of maxQuestionNumber drawn at random — visible and hidden questions by the share of
 * hidden ones. A range whose pool is too small gives what it has (`short` says by how much). Shuffled when the test shuffles.
 * → { questions: [{ oid, lessonOid, range }], short }
 */
export function drawTest(model, oid, { random = Math.random } = {}) {
  const t = model.test?.[oid];
  if (!t) return { questions: [], short: 0 };
  const order = lessonOrder(model), lessonOfQ = {};
  for (const l of order) for (const it of model.lesson[l.oid]?.itemList ?? []) if (it.type === "question" && !lessonOfQ[it.oid]) lessonOfQ[it.oid] = l.oid;
  const ok = (qo) => live(model.question?.[qo]);
  const picked = new Map(), take = (qo, range) => { if (ok(qo) && !picked.has(qo)) picked.set(qo, { oid: qo, lessonOid: lessonOfQ[qo] ?? null, range }); };
  const draw = (list, n) => { const a = list.filter((q) => !picked.has(q)); const out = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(random() * a.length), 1)[0]); return out; };
  for (const qo of t.mandatoryQuestionList ?? []) take(qo, null);
  let short = 0;
  (t.priorityRanges ?? []).forEach((r, i) => {
    for (const qo of r.mandatoryQuestionList ?? []) take(qo, i);
    const vis = [], hid = [], seen = new Set();
    for (const lo of rangeLessons(model, r, order)) for (const it of model.lesson[lo]?.itemList ?? []) {
      const q = model.question?.[it.oid];
      if (it.type !== "question" || !live(q) || seen.has(it.oid)) continue;
      seen.add(it.oid); (q.hiddenQuestion ? hid : vis).push(it.oid);
    }
    const total = Math.ceil(((t.maxQuestionNumber ?? 0) * (r.priority ?? 0)) / 100), nh = Math.ceil((total * (r.hiddenQuestionsShare ?? 0)) / 100);
    const already = [...picked.values()].filter((p) => p.range === i).length, need = Math.max(0, total - already);
    const h = draw(hid, Math.min(nh, need)), v = draw(vis, need - h.length);
    const got = [...h, ...v]; got.forEach((qo) => take(qo, i));
    short += Math.max(0, need - got.length);
  });
  let questions = [...picked.values()].slice(0, Math.max(t.maxQuestionNumber ?? picked.size, (t.mandatoryQuestionList ?? []).length));
  if (t.shuffleQuestions !== false) { const a = [...questions]; questions = []; while (a.length) questions.push(a.splice(Math.floor(random() * a.length), 1)[0]); }
  return { questions, short };
}
