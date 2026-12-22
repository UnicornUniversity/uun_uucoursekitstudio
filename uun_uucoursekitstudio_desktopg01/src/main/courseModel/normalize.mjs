// Remote uuCourseKit objects (dtoOut) → the local course model and back to the identity the app needs for publishing.
// The local model keeps business attributes only; technical ones go to `meta` (stored in .studio/remote.json).
// Read/write differences: see docs/phase0-findings.md.
import { stableStringify, hashOf } from "@uun/uustudio-core/store";

/** Kinds of the local model: folder on disk and uuCmd entity name. `course` is a single file. */
export const KINDS = {
  course: { file: "course.json" },
  block: { dir: "blocks" },
  topic: { dir: "topics" },
  lesson: { dir: "lessons" },
  knowledgeCard: { dir: "cards" },
  question: { dir: "questions" },
  test: { dir: "tests" },
};
export const ENTITY_KINDS = Object.keys(KINDS).filter((k) => k !== "course");

/** Attributes that belong to the server (versioning, territory, storage), not to the content. */
const TECHNICAL = new Set([
  "awid", "bid", "id", "sys", "predecessor", "commitTs", "commitUuIdentity", "rts", "rBid", "bbOid", "uuType", "artifactId",
  "uuEbcData", "uuEccData", "dtoOutType", "loadLessons", "createUuIdentity", "createTs", "sysData", "territoryData", "uuAppErrorMap",
]);
const META = ["id", "artifactId", "commitTs", "uuEbcData", "uuEccData"];

function split(obj) {
  const data = {}, meta = {};
  for (const [k, v] of Object.entries(obj ?? {})) {
    if (TECHNICAL.has(k)) { if (META.includes(k)) meta[k] = v; }
    else data[k] = v;
  }
  if (obj?.sys?.rev != null) meta.rev = obj.sys.rev;
  return { data, meta };
}

/** Stable JSON (sorted keys) — for hashes and diffs (in the core). */
export { stableStringify, hashOf };

/**
 * Normalizes what pull loaded into { model, meta, issues }:
 *   model = { course, block: {oid: e}, topic, lesson, knowledgeCard, question, test }
 *   meta  = { "<kind>/<oid>": { id, rev, commitTs, artifactId, uuEbcData, uuEccData } , "course": {...} }
 */
export function normalizeCourse({ branch, structure, lessonContents = [], tests = [], sources = null }) {
  const model = { course: null, block: {}, topic: {}, lesson: {}, knowledgeCard: {}, question: {}, test: {} };
  const meta = {};
  const put = (kind, obj, data) => { model[kind][obj.oid] = data; meta[`${kind}/${obj.oid}`] = split(obj).meta; };

  // course settings: branch/load → data.branchConfig.data; read names differ from write names
  const cfgObj = branch?.data?.branchConfig?.data ?? branch?.branchConfig?.data ?? {};
  const { data: cfg, meta: cfgMeta } = split(cfgObj);
  const { blockList, trialTestsOrder, ...rest } = cfg;
  model.course = { ...rest, blockOidList: blockList ?? cfg.blockOidList ?? [], trialTestOidList: trialTestsOrder ?? cfg.trialTestOidList ?? [] };
  if (sources) model.course.sources = sources; // the sources (Zdroje) as one uu5string, from their own document (courseSources.mjs)
  meta.course = { ...cfgMeta, branch: { id: branch?.data?.id, oid: branch?.data?.oid, code: branch?.data?.code, name: branch?.data?.name, state: branch?.data?.state, branchConfigOid: branch?.data?.branchConfigOid } };

  for (const b of structure?.blockList ?? []) {
    // the block's test comes along as a whole response (data, rts, rBid): rts is new on every load, so a block kept with it would look
    // changed in uuCourseKit after every download; the test itself is an entity of its own (tests), the block keeps testOid
    const { topicList = [], test: _test, ...block } = b; // eslint-disable-line no-unused-vars
    put("block", b, { ...split(block).data, topicOidList: topicList.map((t) => t.oid) });
    for (const t of topicList) {
      const { lessonList = [], ...topic } = t;
      put("topic", t, { ...split(topic).data, lessonOidList: lessonList.map((l) => l.oid) });
      for (const l of lessonList) put("lesson", l, split(l).data);
    }
  }

  for (const c of lessonContents) {
    if (c?.data?.oid && !model.lesson[c.data.oid]) put("lesson", c.data, split(c.data).data); // a lesson outside the structure
    for (const it of c?.lessonContentList ?? []) {
      if (it.type === "knowledgeCard") {
        const { type, lessonList, ...card } = split(it).data; // eslint-disable-line no-unused-vars
        put("knowledgeCard", it, { ...card, lessonOidList: lessonList ?? card.lessonOidList ?? [] });
      } else put("question", it, split(it).data);
    }
  }

  for (const t of tests) put("test", t, split(t).data);
  return { model, meta };
}

/**
 * { graphics: n } when an entity has n pictures and uuBml diagrams (in its texts, and the pictures of the answers of T04 / T05), else {}:
 * the tree filters the items with graphics and the editors move through them.
 */
function graphicsCount(e) {
  if (!e) return {};
  const inText = (JSON.stringify(e).match(/UuBml\.Draw\.Diagram|Uu5ImagingBricks\.Image/g) ?? []).length;
  const answers = e.type === "T04" || e.type === "T05" ? (e.answerList ?? []).length : 0;
  const n = inText + answers;
  return n ? { graphics: n } : {};
}

/** The ordered tree for the UI: blocks → topics → lessons (oids that are missing in the model are reported). */
export function courseTree(model) {
  const missing = [];
  const pick = (kind, oid) => { const e = model[kind]?.[oid]; if (!e) missing.push(`${kind}/${oid}`); return e; };
  const blocks = (model.course?.blockOidList ?? Object.keys(model.block)).map((oid) => pick("block", oid)).filter(Boolean).map((b) => ({
    ...b,
    topics: (b.topicOidList ?? []).map((oid) => pick("topic", oid)).filter(Boolean).map((t) => ({
      ...t,
      // each lesson with a summary of its cards and questions (for the tree and moving between them in the editors)
      lessons: (t.lessonOidList ?? []).map((oid) => pick("lesson", oid)).filter(Boolean).map((l) => ({
        ...l,
        items: (l.itemList ?? []).map((it) => { const e = model[it.type]?.[it.oid]; return { oid: it.oid, type: it.type, name: e?.name ?? null, state: e?.state ?? null, qtype: it.type === "question" ? e?.type ?? null : null, ...(it.type === "question" && e?.hiddenQuestion ? { hidden: true } : {}), ...graphicsCount(e) }; }),
      })),
    })),
  }));
  return { blocks, missing };
}

/** Entities of a model as a flat map "<kind>/<oid>" (course as "course") → data. */
export function entityMap(model) {
  const out = {};
  if (model.course) out.course = model.course;
  for (const kind of ENTITY_KINDS) for (const [oid, e] of Object.entries(model[kind] ?? {})) out[`${kind}/${oid}`] = e;
  return out;
}
