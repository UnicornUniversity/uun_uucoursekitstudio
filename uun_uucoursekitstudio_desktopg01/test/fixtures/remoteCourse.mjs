// A small course in the shape uuCourseKit g02 returns it (dtoOut of branch/load, branch/loadStructure,
// lesson/loadContentByBidAndOid, test/listByBid). Content is made up; shapes follow docs/phase0-findings.md.
export const AWID = "b8f667b40a6134f85ba3b9d4bddc916f";
export const BID = "6b0551d16f27388da5d2053c";
export const BASE = `https://uuapp.plus4u.net/uu-coursekit-maing02/${AWID}`;
export const URL_WITH_BID = `${BASE}/courseMenu?bid=${BID}`;

const o = (n) => n.toString(16).padStart(24, "0"); // fake oids
export const OID = { block: o(1), topic1: o(2), topic2: o(3), lesson1: o(4), lesson2: o(5), lesson3: o(6), card1: o(7), q1: o(8), q2: o(9), q3: o(10), test1: o(11), branch: o(12), config: o(13) };

const tech = (oid, rev = 1) => ({ awid: AWID, bid: BID, oid, id: o(1000 + parseInt(oid, 16)), sys: { cts: "2026-11-20T10:00:00.000Z", mts: "2026-11-20T10:00:00.000Z", rev }, commitTs: "2026-11-20T10:00:00.000Z", commitUuIdentity: "1-1", predecessor: `${o(999)}<`, artifactId: o(2000 + parseInt(oid, 16)), uuEbcData: { uuBbMainCollectionOid: o(3000) }, uuEccData: { documentOid: o(4000) } });

export function remoteCourse() {
  const lesson = (oid, topicOid, name, itemList) => ({ ...tech(oid), state: "published", name: { cs: name }, desc: { cs: `<uu5string/>${name}` }, topicOid, itemList, minScoreToPass: 60, minScoreToFullStar: 90, startDesc: null, studyMaterial: null, createUuIdentity: "1-1", createTs: "2026-01-01T00:00:00.000Z" });
  const l1 = lesson(OID.lesson1, OID.topic1, "Zlomky", [{ oid: OID.card1, type: "knowledgeCard" }, { oid: OID.q1, type: "question" }, { oid: OID.q2, type: "question" }]);
  const l2 = lesson(OID.lesson2, OID.topic1, "Desetinná čísla", [{ oid: OID.q2, type: "question" }]);
  const l3 = lesson(OID.lesson3, OID.topic2, "Procenta", [{ oid: OID.q3, type: "question" }]);
  const card1 = { ...tech(OID.card1), type: "knowledgeCard", state: "published", name: { cs: "Co je zlomek" }, task: { cs: "<uu5string/>Co je zlomek?" }, solution: { cs: "<uu5string/>Část celku." }, taskLayout: null, solutionLayout: null, studyMaterial: { cs: null }, lessonList: [OID.lesson1], dtoOutType: "full" };
  const q = (oid, extra) => ({ ...tech(oid), state: "published", name: { cs: "Otázka" }, instruction: { cs: "<uu5string/>Vyber" }, usageList: [{ oid: OID.lesson1, type: "lesson" }], timeLimit: 60, hiddenQuestion: false, isForCompetition: false, layout: null, ...extra });
  const q1 = q(OID.q1, { type: "T02", task: { cs: "<uu5string/>Kolik je 1/2 + 1/2?" }, answerList: [{ cs: "1" }, { cs: "2" }, { cs: "1/4" }], answersInOneColumn: false });
  const q2 = q(OID.q2, { type: "T01", task: { cs: "Polovina je 0,$1" }, answerList: [{ cs: "5" }, { cs: "2" }], usageList: [{ oid: OID.lesson1, type: "lesson" }, { oid: OID.lesson2, type: "lesson" }] });
  const q3 = q(OID.q3, { type: "T08", task: { cs: "<uu5string/>50 % je polovina." }, correctAnswer: true, answerType: "text", usageList: [{ oid: OID.lesson3, type: "lesson" }] });
  const topic = (oid, name, lessonList) => ({ ...tech(oid), state: "published", name: { cs: name }, desc: null, blockOid: OID.block, imageOid: o(5000), dtoOutType: "full", loadLessons: true, lessonList });
  const content = (l, items) => ({ data: { ...l, uuEccData: { documentOid: o(4000), mainPageOid: o(4001), pageList: [] } }, rBid: BID, rts: "2026-11-28T00:00:00.000Z", sysData: {}, territoryData: {}, uuBranch: {}, lessonContentList: items, uuAppErrorMap: {} });
  return {
    branch: {
      data: {
        awid: AWID, code: "test", name: { cs: "Testovací větev" }, state: "active", sys: { rev: 3 }, branchConfigOid: OID.config, oid: OID.branch, id: BID, artifactId: o(6000),
        branchConfig: { data: { ...tech(OID.config), name: { cs: "Matematika 6" }, desc: { cs: "<uu5string/>Kurz" }, title: { cs: "Matematika" }, intro: { cs: "Úvod" }, structureType: "closed", languages: ["cs", "en"], publishedLanguages: ["cs"], primaryLanguage: "cs", blockList: [OID.block], trialTestsOrder: [], activityQuestionNumber: 15, activityMaxDuration: 900, activityMinScoreToPass: 60, activityMinScoreToFullStar: 90, activityMaxStars: 3, leadingAuthorList: [{ name: "Autor", uuIdentity: "1-1", role: { cs: "Autor" } }], otherAuthorList: [], technologyAuthorList: [], logoList: [], finalTestOid: OID.test1, uuFlsBaseUri: null, uuFlsProductKey: null }, rts: "x", rBid: BID },
      },
      sysData: {}, territoryData: {}, uuAppErrorMap: {},
    },
    structure: {
      blockList: [{ ...tech(OID.block), state: "published", name: { cs: "Čísla" }, desc: null, responsiblePerson: null, testOid: null, topicList: [topic(OID.topic1, "Zlomky a desetinná čísla", [l1, l2]), topic(OID.topic2, "Procenta", [l3])] }],
      finalTest: null, uuAppErrorMap: {},
    },
    lessonContents: { [OID.lesson1]: content(l1, [card1, q1, q2]), [OID.lesson2]: content(l2, [q2]), [OID.lesson3]: content(l3, [q3]) },
    tests: [{ ...tech(OID.test1), name: { cs: "Závěrečný test" }, desc: null, responsiblePerson: null, category: "finalTest", limitType: "testLimit", displayActivityLog: true, hideTest: false, maxDuration: 600, wrongAnswersShare: 30, minScoreToPass: 60, minScoreToFullStar: 90, shuffleRanges: true, maxQuestionNumber: 10, evaluateRanges: false, testMenuOrder: 1, priorityRanges: [{ startPoint: OID.lesson1, endPoint: OID.lesson3, priority: 100, label: null, mandatoryQuestionList: [], questionList: [], shuffleQuestions: true, hiddenQuestionsShare: 30 }] }],
  };
}

/** A client with the API of courseKitClient serving `remote` (a remoteCourse() that tests may change). */
export function fakeClient(remote = remoteCourse(), calls = []) {
  const log = (n, a) => { calls.push([n, ...a]); };
  return {
    calls,
    loadBranch: async (...a) => (log("loadBranch", a), structuredClone(remote.branch)),
    loadStructure: async (...a) => (log("loadStructure", a), structuredClone(remote.structure)),
    loadLessonContent: async (bid, oid) => (log("loadLessonContent", [bid, oid]), structuredClone(remote.lessonContents[oid])),
    listTests: async (...a) => (log("listTests", a), structuredClone(remote.tests)),
    getLogo: async () => (log("getLogo", []), { title: { cs: "Matematika 6" }, subtitle: { cs: "" }, imageUri: `${BASE}/public/assets/default-logo.svg`, spec: "course", background: { from: "#083da8", to: "#0094dd", direction: "bottomRight" } }),
    getBinary: async (url) => (log("getBinary", [url]), { type: "image/svg+xml", data: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>') }),
  };
}
