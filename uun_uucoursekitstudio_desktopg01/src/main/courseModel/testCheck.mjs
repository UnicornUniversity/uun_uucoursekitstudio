// What a test can draw its questions from and whether it is set up so that it works. No model calls: plain counting over the local model.
//
// A range of a test (priorityRanges[i]) covers the lessons from startPoint to endPoint in the order of the course. A test of N questions
// takes ceil(N × priority / 100) of them from a range; hiddenQuestionsShare % of those are hidden questions (question.hiddenQuestion),
// which students never see in the lessons. The range must hold enough visible and hidden questions, or the test repeats or fails.
import { testKindOf, blockOfTest } from "./testKinds.mjs";

/** The lessons of the course in order: [{ oid, topicOid, blockOid, index }]. */
export function lessonOrder(model) {
  const out = [];
  for (const bo of model.course?.blockOidList ?? Object.keys(model.block ?? {})) {
    const b = model.block?.[bo];
    if (!b) continue;
    for (const to of b.topicOidList ?? []) {
      const t = model.topic?.[to];
      if (!t) continue;
      for (const lo of t.lessonOidList ?? []) if (model.lesson?.[lo]) out.push({ oid: lo, topicOid: to, blockOid: bo, index: out.length });
    }
  }
  return out;
}

/** The lesson oids a range covers (empty when a point is missing or not a lesson of the course). */
export function rangeLessons(model, range, order = lessonOrder(model)) {
  const a = order.findIndex((l) => l.oid === range?.startPoint), b = order.findIndex((l) => l.oid === range?.endPoint);
  if (a < 0 || b < 0) return [];
  return order.slice(Math.min(a, b), Math.max(a, b) + 1).map((l) => l.oid);
}

const live = (q) => q && q.state !== "closed";
/** The questions of lessons: { visible: [oid], hidden: [oid] } (a question shared between lessons counts once). */
export function poolOf(model, lessonOids) {
  const seen = new Set(), visible = [], hidden = [];
  for (const lo of lessonOids) for (const it of model.lesson?.[lo]?.itemList ?? []) {
    if (it.type !== "question" || seen.has(it.oid)) continue;
    const q = model.question?.[it.oid];
    if (!live(q)) continue;
    seen.add(it.oid);
    (q.hiddenQuestion ? hidden : visible).push(it.oid);
  }
  return { visible, hidden };
}

/** Questions a test takes from a range: { total, hidden, visible }. With a time limit the number is the most it can show. */
export function rangeNeeds(test, range) {
  const total = Math.ceil(((test.maxQuestionNumber ?? 0) * (range.priority ?? 0)) / 100);
  const hidden = Math.ceil((total * (range.hiddenQuestionsShare ?? 0)) / 100);
  return { total, hidden, visible: total - hidden };
}

/** Each range of a test with its lessons, pool and needs. */
export function testRanges(model, oid, order = lessonOrder(model)) {
  const t = model.test?.[oid];
  if (!t) return [];
  return (t.priorityRanges ?? []).map((r, i) => {
    const lessons = rangeLessons(model, r, order), pool = poolOf(model, lessons), need = rangeNeeds(t, r);
    return { index: i, range: r, lessons, pool: { visible: pool.visible.length, hidden: pool.hidden.length }, need };
  });
}

const W = (cs, en) => ({ cs, en });
const issue = (severity, code, message, extra = {}) => ({ severity, code, message, ...extra });

/** Problems of one test: [{ severity: error|warning|info, code, message: { cs, en }, range? }]. */
export function checkTest(model, oid, order = lessonOrder(model)) {
  const t = model.test?.[oid];
  if (!t) return [];
  const out = [], ranges = t.priorityRanges ?? [];
  const kind = testKindOf(model, oid);
  if (!ranges.length) out.push(issue("error", "noRanges", W("Test nemá žádný rozsah lekcí.", "The test has no range of lessons.")));
  const sum = ranges.reduce((s, r) => s + (r.priority ?? 0), 0);
  if (ranges.length && sum !== 100) out.push(issue("error", "prioritySum", W(`Součet podílů rozsahů je ${sum} %, musí být 100 %.`, `The shares of the ranges add up to ${sum} %, they must make 100 %.`)));
  if (t.minScoreToPass != null && t.minScoreToFullStar != null && t.minScoreToFullStar < t.minScoreToPass) out.push(issue("error", "thresholds", W("Skóre pro výbornou je nižší než skóre pro splnění.", "The score for excellent is below the score to pass.")));
  if (t.limitType === "testLimit" && !t.maxDuration) out.push(issue("error", "noDuration", W("Test s limitem na test nemá nastavenou maximální dobu.", "A test with a limit per test has no max duration.")));
  if (t.limitType !== "testLimit" && !t.maxQuestionNumber) out.push(issue("error", "noCount", W("Test s limitem na otázku nemá nastavený počet otázek.", "A test with a limit per question has no number of questions.")));

  const blockLessons = kind === "checkpoint" ? new Set(order.filter((l) => l.blockOid === blockOfTest(model, oid)).map((l) => l.oid)) : null;
  let hiddenNeeded = 0, timeSum = 0, timeCount = 0;
  for (const r of testRanges(model, oid, order)) {
    const n = r.index + 1;
    if (!r.range.startPoint || !r.range.endPoint) { out.push(issue("error", "rangePoints", W(`Rozsah ${n} nemá začátek nebo konec.`, `Range ${n} has no start or end.`), { range: r.index })); continue; }
    if (!r.lessons.length) { out.push(issue("error", "rangeLessons", W(`Rozsah ${n} ukazuje na lekce, které v kurzu nejsou.`, `Range ${n} points to lessons that are not in the course.`), { range: r.index })); continue; }
    const a = order.findIndex((l) => l.oid === r.range.startPoint), b = order.findIndex((l) => l.oid === r.range.endPoint);
    // uuCourseKit takes the lessons from the start to the end: a range that starts after its end has no lessons there
    if (a > b) out.push(issue("error", "rangeOrder", W(`Rozsah ${n} začíná za svým koncem (lekce se přeuspořádaly): v uuCourseKit nemá žádné lekce ani otázky.`, `Range ${n} starts after its end (the lessons were reordered): in uuCourseKit it has no lessons or questions.`), { range: r.index }));
    if (blockLessons && r.lessons.some((l) => !blockLessons.has(l))) out.push(issue("warning", "rangeOutsideBlock", W(`Rozsah ${n} checkpointu sahá mimo lekce jeho bloku.`, `Range ${n} of the checkpoint reaches outside the lessons of its block.`), { range: r.index }));
    if (r.need.visible > r.pool.visible) out.push(issue("error", "fewVisible", W(`Rozsah ${n}: test z něj bere ${r.need.visible} viditelných otázek, k dispozici je ${r.pool.visible}.`, `Range ${n}: the test takes ${r.need.visible} visible questions from it, there are ${r.pool.visible}.`), { range: r.index, need: r.need.visible, have: r.pool.visible }));
    else if (r.need.visible && r.pool.visible < r.need.visible * 2) out.push(issue("info", "smallVisible", W(`Rozsah ${n}: jen ${r.pool.visible} viditelných otázek na ${r.need.visible} v testu – při opakování uvidí student stejné otázky.`, `Range ${n}: only ${r.pool.visible} visible questions for ${r.need.visible} in the test – a student who repeats it sees the same ones.`), { range: r.index }));
    if (r.need.hidden > r.pool.hidden) out.push(issue("error", "fewHidden", W(`Rozsah ${n}: test z něj bere ${r.need.hidden} skrytých otázek, k dispozici je ${r.pool.hidden}.`, `Range ${n}: the test takes ${r.need.hidden} hidden questions from it, there are ${r.pool.hidden}.`), { range: r.index, need: r.need.hidden, have: r.pool.hidden }));
    hiddenNeeded += r.need.hidden;
    for (const qo of [...(r.range.mandatoryQuestionList ?? []), ...(r.range.questionList ?? [])]) {
      const inRange = r.lessons.some((lo) => (model.lesson[lo]?.itemList ?? []).some((it) => it.oid === qo));
      if (!model.question?.[qo]) out.push(issue("error", "missingQuestion", W(`Rozsah ${n} vybírá otázku, která v kurzu není.`, `Range ${n} picks a question that is not in the course.`), { range: r.index }));
      else if (!inRange) out.push(issue("warning", "questionOutside", W(`Rozsah ${n} vybírá otázku mimo své lekce.`, `Range ${n} picks a question outside its lessons.`), { range: r.index }));
    }
    for (const lo of r.lessons) for (const it of model.lesson[lo]?.itemList ?? []) { const q = model.question?.[it.oid]; if (it.type === "question" && live(q) && q.timeLimit) { timeSum += q.timeLimit; timeCount++; } }
  }
  if (kind === "exam" && !hiddenNeeded && ranges.length) out.push(issue("info", "examWithoutHidden", W("Skrytý test (zkouška) nepoužívá skryté otázky – obsahuje jen otázky, které student zná z lekcí.", "The hidden test (exam) uses no hidden questions – only questions the students know from the lessons.")));
  if (timeCount && t.maxQuestionNumber && t.maxDuration) {
    const expect = Math.round((timeSum / timeCount) * t.maxQuestionNumber);
    if (t.limitType !== "testLimit" && expect > t.maxDuration) out.push(issue("warning", "tooShort", W(`Otázky mají dohromady limit asi ${Math.round(expect / 60)} min, test trvá ${Math.round(t.maxDuration / 60)} min.`, `The questions take about ${Math.round(expect / 60)} min by their limits, the test lasts ${Math.round(t.maxDuration / 60)} min.`)));
  }
  return out;
}

/** Problems of the tests of the course as a whole: { [testOid]: issues, course: issues }. */
export function checkTests(model) {
  const order = lessonOrder(model), out = { course: [] };
  for (const oid of Object.keys(model.test ?? {})) out[oid] = checkTest(model, oid, order);
  for (const bo of model.course?.blockOidList ?? []) {
    const b = model.block?.[bo];
    if (b && !b.testOid && (b.topicOidList ?? []).length) out.course.push(issue("warning", "blockWithoutCheckpoint", W(`Blok „${Object.values(b.name ?? {}).find(Boolean) ?? ""}“ nemá checkpoint.`, `Block “${Object.values(b.name ?? {}).find(Boolean) ?? ""}” has no checkpoint.`), { key: `block/${bo}` }));
  }
  if (order.length && !model.course?.finalTestOid) out.course.push(issue("warning", "noFinalTest", W("Kurz nemá závěrečný test.", "The course has no final test.")));
  // hidden questions no test can show
  const usesHidden = new Set();
  for (const oid of Object.keys(model.test ?? {})) for (const r of testRanges(model, oid, order)) if (r.range.hiddenQuestionsShare) for (const lo of r.lessons) usesHidden.add(lo);
  const orphan = Object.values(model.question ?? {}).filter((q) => live(q) && q.hiddenQuestion && !(q.usageList ?? []).some((u) => u.type === "lesson" && usesHidden.has(u.oid)));
  if (orphan.length) out.course.push(issue("warning", "unusedHidden", W(`${orphan.length} skrytých otázek nezobrazí žádný test (jejich lekce nejsou v rozsahu se skrytými otázkami).`, `${orphan.length} hidden questions are shown by no test (their lessons are in no range with hidden questions).`), { keys: orphan.map((q) => `question/${q.oid}`) }));
  return out;
}

/** Hidden questions missing for the ranges of a test, spread over the lessons of each range by their size: [{ lessonOid, missing }]. */
export function hiddenShortfall(model, oid) {
  const out = new Map();
  for (const r of testRanges(model, oid)) {
    let missing = r.need.hidden - r.pool.hidden;
    if (missing <= 0) continue;
    const lessons = r.lessons;
    for (let i = 0; missing > 0; i = (i + 1) % lessons.length, missing--) out.set(lessons[i], (out.get(lessons[i]) ?? 0) + 1);
  }
  return [...out].map(([lessonOid, n]) => ({ lessonOid, missing: n }));
}
