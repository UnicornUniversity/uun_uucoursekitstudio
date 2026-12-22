// Publish: the local changes of a course go to its branch in uuCourseKit.
//  1. compare  — three ways per entity: the state of the last pull (base, .studio/remote.json), the working state (local) and the branch now
//                (remote): create | update | delete | incoming | conflict.
//  2. plan     — the uuCmd calls in an order that respects the references (parents before children, children before the lists that
//                order them), with local ids (local:…) replaced by the oids uuCourseKit gives.
//  3. execute  — one call after another; a failure stops the rest and keeps what was done.
// See docs/coursekit-model.md for the commands and their dtoIn.
import { L as tr } from "@uun/uustudio-core/uiLang";
import { gapSigns } from "../courseModel/layout.mjs";
import { entityMap, hashOf, ENTITY_KINDS } from "../courseModel/normalize.mjs";
import { fieldChanges } from "../snapshots.mjs";
import { backgroundOps } from "../courseBackground.mjs";
import { IMAGE_KINDS, localImagesOf, fieldsWithImages, withImageUrls, entityFileUrl } from "../inlineImages.mjs";
import { writeSources } from "../courseSources.mjs";
import { publishLogo } from "./publishLogo.mjs";
import { logoChanges } from "../courseLogo.mjs";
import { validateEntity } from "../courseModel/schemas.mjs";

const isLocal = (oid) => /^local:/.test(String(oid ?? ""));
const keyOf = (kind, oid) => (kind === "course" ? "course" : `${kind}/${oid}`);

/**
 * Differences between the working state and the branch, seen from the last pull.
 * base: { [key]: { hash, rev } } (remote.json entities) · local, remote: models · returns [{ key, kind, oid, status, fields }]
 */
/** An object without empty values (null, "", false, [], {}): uuCourseKit leaves out what the studio keeps as empty, and the reverse. */
const dropEmpty = (v) => {
  if (Array.isArray(v)) return v.map(dropEmpty);
  if (!v || typeof v !== "object") return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) { const y = dropEmpty(x); if (y == null || y === "" || y === false || (Array.isArray(y) && !y.length) || (typeof y === "object" && !Array.isArray(y) && !Object.keys(y).length)) continue; out[k] = y; }
  return out;
};
/**
 * Whether publishing `l` over `r` would change anything in uuCourseKit: what it sends (the dtoIn and the state) compared, not the whole
 * entity, which uuCourseKit returns in its own form (a block with its whole test, empty fields left out…).
 */
export function sameForPublish(kind, l, r) {
  if (kind === "course" || !l || !r) return false;
  try {
    // only what an update would send: a field the studio does not have is not sent, so uuCourseKit keeps its own value
    const dl = { ...toDtoIn(kind, l, { bid: "" }), state: l.state ?? "initial" }, dr = { ...toDtoIn(kind, r, { bid: "" }), state: r.state ?? "initial" };
    // a new picture to upload: always a change (that a stopped publish uploaded this very one, `sent` of compare says; a picture the
    // topic has in uuCourseKit says nothing, it may be the one the new picture replaces)
    if (kind === "topic" && typeof l.image === "string" && /^assets\//.test(l.image)) return false;
    if (IMAGE_KINDS.includes(kind) && localImagesOf(inlineFieldsOf(kind, l)).length) return false; // pictures in the text not uploaded yet
    const eq = (a, b) => JSON.stringify(dropEmpty({ v: a })) === JSON.stringify(dropEmpty({ v: b }));
    return Object.keys(dl).filter((k) => k !== "bid").every((k) => eq(dl[k], dr[k]));
  } catch { return false; } // a reference to an entity not created yet: it is a change
}

export function compare({ base = {}, local, remote, created = new Set(), sent = {} }) {
  const L = entityMap(local), R = entityMap(remote), out = [];
  const keys = [...new Set([...Object.keys(base), ...Object.keys(L), ...Object.keys(R)])].sort();
  for (const key of keys) {
    const [kind, oid = null] = key.split("/");
    const b = base[key], l = L[key], r = R[key];
    const hl = l && hashOf(l), hr = r && hashOf(r);
    const push = (status, fields = []) => out.push({ key, kind, oid, status, fields, name: (l ?? r)?.name ?? null });
    // a stopped publish sent this content already (all its operations went through): not sent again until it changes here
    const update = (fields) => { if (!(sent[key] && sent[key] === hl)) push("update", fields); };
    if (l && isLocal(oid)) { push("create"); continue; }
    if (!b) {
      // a topic a stopped publish created went with its picture: the picture still named by its local file is in uuCourseKit already
      if (l && r) { if (hl !== hr && !sameForPublish(kind, l, r)) update(fieldChanges(r, l)); }
      // created by a publish that stopped before it linked the entity into the structure: uuCourseKit has it, the download cannot see it
      else if (l) { if (created.has(oid)) update(fieldChanges({}, l)); else push("remoteDeleted"); } // every field: its state too
      else if (r) push("incoming", []);
      continue;
    }
    const lc = l ? hl !== b.hash : true, rc = r ? hr !== b.hash : true;
    if (!l && !r) continue;
    if (!l) { push(rc ? "conflict" : "delete"); continue; } // deleted here (and changed there: a conflict)
    if (!r) { push(lc ? "conflict" : "remoteDeleted"); continue; } // deleted there
    if (!lc && !rc) continue;
    if (lc && !rc) { if (!sameForPublish(kind, l, r)) update(fieldChanges(r, l)); }
    else if (!lc && rc) push("incoming", fieldChanges(l, r));
    else if (hl !== hr && !sameForPublish(kind, l, r)) push("conflict", fieldChanges(r, l)); // changed on both sides to the same: nothing to decide
  }
  return out;
}

// ---- dtoIn of the commands -------------------------------------------------------------------------------
const PICK = {
  block: ["name", "desc", "testOid", "topicOidList", "responsiblePerson"],
  topic: ["name", "desc", "blockOid", "lessonOidList", "responsiblePerson"],
  lesson: ["name", "desc", "topicOid", "itemList", "minScoreToPass", "minScoreToFullStar", "startDesc", "studyMaterial", "responsiblePerson"],
  knowledgeCard: ["name", "task", "solution", "taskLayout", "solutionLayout", "lessonOidList", "studyMaterial", "responsiblePerson"],
  question: ["name", "instruction", "task", "usageList", "timeLimit", "successFeedback", "errorFeedback", "resultFeedback", "hiddenQuestion", "layout", "studyMaterial", "responsiblePerson", "isForCompetition",
    "answerList", "answersInOneColumn", "correctAnswerIndexList", "answerIsMandatory", "fillImages", "groupAnswers", "horizontal", "labelAnswers", "correctAnswer", "answerType"],
  test: ["name", "desc", "responsiblePerson", "blockOid", "category", "limitType", "displayActivityLog", "hideTest", "maxDuration", "wrongAnswersShare", "minScoreToPass", "minScoreToFullStar", "shuffleRanges", "maxQuestionNumber", "evaluateRanges", "priorityRanges"],
  course: ["name", "desc", "title", "intro", "structureType", "blockOidList", "activityQuestionNumber", "activityMaxDuration", "activityMinScoreToPass", "activityMinScoreToFullStar", "activityMaxStars",
    "lessonStartDescription", "testLimitStartDescription", "testQuestionLimitStartDescription", "certificate", "copyright", "finalTestOid", "fullBackgroundColorConfig", "dimmedBackgroundColorConfig",
    "languages", "publishedLanguages", "primaryLanguage", "uuFlsBaseUri", "uuFlsProductKey", "leadingAuthorList", "otherAuthorList", "technologyAuthorList", "logoList", "trialTestOidList"],
};
/** Lists that order children: left out when the entity is created (the children do not exist yet), set by the update after. */
const LISTS = { block: ["topicOidList"], topic: ["lessonOidList"], lesson: ["itemList"], course: ["blockOidList", "trialTestOidList"] };
const LANG = /^[a-z]{2}(-[a-z]{2})?$/;

/** No nulls (dtoIn validations refuse them), LSI maps without empty languages, empty maps out. */
export function clean(v) {
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === "object") {
    const keys = Object.keys(v), lsi = keys.length && keys.every((k) => LANG.test(k));
    const out = {};
    for (const [k, x] of Object.entries(v)) {
      if (x === null || x === undefined) continue;
      if (lsi && typeof x === "string" && !x.trim()) continue;
      const c = clean(x);
      if (c && typeof c === "object" && !Array.isArray(c) && !Object.keys(c).length) continue;
      out[k] = c;
    }
    return out;
  }
  return v;
}

/** Local ids → oids in the references of a dtoIn; an id that was not created yet is an error. */
export function resolveRefs(v, idMap) {
  if (typeof v === "string" && isLocal(v)) { if (!idMap[v]) throw new Error(`${v} has not been created in uuCourseKit yet.`); return idMap[v]; }
  if (Array.isArray(v)) return v.map((x) => resolveRefs(x, idMap));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolveRefs(x, idMap)]));
  return v;
}

export function toDtoIn(kind, data, { bid, create = false, idMap = {}, configOid } = {}) {
  const dto = {};
  for (const k of PICK[kind]) if (data[k] !== undefined && !(create && LISTS[kind]?.includes(k))) dto[k] = data[k];
  if (kind === "question") {
    if (create) dto.type = data.type;
    // a gap written by the visual editor as &#36;1 is sent as $1 (uuCourseKit: "A task must contain exactly one $1 sign.")
    if ((data.type === "T01" || data.type === "T09") && dto.task && typeof dto.task === "object") dto.task = Object.fromEntries(Object.entries(dto.task).map(([l, s]) => [l, gapSigns(s)]));
    // the local pictures of answers (imageFile) are uploaded by addImage, never sent in the dtoIn
    if (Array.isArray(dto.answerList)) dto.answerList = dto.answerList.map((a) => (a && typeof a === "object" && !Array.isArray(a) && "imageFile" in a ? (({ imageFile, ...rest }) => rest)(a) : a)); // eslint-disable-line no-unused-vars
    if (create && (data.type === "T04" || data.type === "T05")) delete dto.answerList; // the answers of image questions come with their images (addImage)
  }
  if (kind === "test" && create && !["checkpoint", "finalTest"].includes(dto.category)) delete dto.category;
  if (kind === "course") {
    if (dto.trialTestOidList) { dto.trialTestsOrder = dto.trialTestOidList; delete dto.trialTestOidList; }
    // the order of the blocks is written as blockList (read as blockList too); blockOidList is ignored by branch/updateConfig
    if (dto.blockOidList?.length) dto.blockList = dto.blockOidList;
    delete dto.blockOidList;
    if (!dto.trialTestsOrder?.length) delete dto.trialTestsOrder;
  }
  // a block points to its checkpoint, which is created after the blocks: the link waits for the test (planOps links it after)
  if (kind === "block" && isLocal(dto.testOid) && !idMap[dto.testOid]) delete dto.testOid;
  const out = clean(resolveRefs(dto, idMap));
  for (const [k, v] of Object.entries(out)) if (Array.isArray(v) && !v.length && (LISTS[kind]?.includes(k) || k === "lessonOidList" || k === "usageList")) delete out[k];
  if (kind === "course") return { bid, oid: configOid, ...out };
  return { bid, ...(create ? {} : { oid: data.oid }), ...out };
}

// ---- plan ----------------------------------------------------------------------------------------------------
const CMD = { block: "block", topic: "topic", lesson: "lesson", knowledgeCard: "knowledgeCard", question: "question", test: "test" };
const CREATE_ORDER = ["block", "topic", "lesson", "knowledgeCard", "question"];
const DELETE_ORDER = ["question", "knowledgeCard", "test", "lesson", "topic", "block"];

/**
 * The calls for the changes. `resolutions`: { [key]: "mine" | "theirs" } decides the conflicts (an unresolved conflict stops the plan).
 * Returns { ops: [{ id, label, kind, key, cmd, method, dto: (idMap) => dtoIn, creates? }], blocked: [keys] }.
 */
export function planOps({ changes, local, bid, configOid, resolutions = {} }) {
  const L = entityMap(local);
  const blocked = changes.filter((c) => c.status === "conflict" && !resolutions[c.key]).map((c) => c.key);
  const want = (c) => c.status === "create" || c.status === "update" || c.status === "delete" || (c.status === "conflict" && resolutions[c.key] === "mine") || (c.status === "remoteDeleted" && resolutions[c.key] === "mine");
  const push = changes.filter(want).map((c) => ({ ...c, action: c.status === "conflict" ? (L[c.key] ? "update" : "delete") : c.status === "remoteDeleted" ? "recreate" : c.status }));
  const ops = [];
  const add = (op) => ops.push({ id: ops.length + 1, ...op });
  const label = (verb, c) => `${verb} ${c.kind}${c.name ? ` „${Object.values(c.name).find(Boolean) ?? ""}“` : ""}`;

  // the states go after every change of the content: uuCourseKit edits nothing passive (an update, a picture in the text, an answer's picture)
  const stateOps = [];
  // 1–2. new entities, parents first; lists left out
  const creates = push.filter((c) => c.action === "create" || c.action === "recreate");
  const needsListUpdate = creates.filter((c) => LISTS[c.kind] && (L[c.key][LISTS[c.kind][0]] ?? []).length).map((c) => c.key);
  for (const kind of CREATE_ORDER) for (const c of creates.filter((x) => x.kind === kind)) {
    const data = L[c.key];
    // a new topic with lessons is updated right after (its lessons): its picture goes with that update, not twice
    const file = kind === "topic" && data.image && !needsListUpdate.includes(c.key) ? data.image : null;
    add({ label: label(tr("Vytvořit", "Create"), c), kind, key: c.key, cmd: `${CMD[kind]}/createToBid`, creates: c.oid, ...(file ? { file } : {}), dto: (idMap) => toDtoIn(kind, data, { bid, create: true, idMap }) });
    if (data.state && data.state !== "initial") stateOps.push({ label: label(tr("Nastavit stav", "Set state"), c), kind, key: c.key, cmd: `${CMD[kind]}/setStateByBidAndOid`, dto: (idMap) => ({ bid, oid: resolveRefs(c.oid, idMap), state: data.state }) });
  }
  // 3. updates (with the lists): new parents get their ordered children here, changed entities their content
  const updatedKeys = new Set(push.filter((c) => c.action === "update").map((c) => c.key));
  for (const kind of ["knowledgeCard", "question", "lesson", "topic", "block"]) {
    for (const key of [...new Set([...updatedKeys, ...needsListUpdate])].filter((k) => k.startsWith(`${kind}/`))) {
      const c = changes.find((x) => x.key === key), data = L[key];
      // only the state changed: setState below is enough (updateByBidAndOid does not take the state)
      if (updatedKeys.has(key) && c.fields?.length && c.fields.every((f) => f === "state")) continue;
      // uuCourseKit unlinks the picture of a topic from every update that comes without it, even an update of the name alone (tried on
      // a course 2026-12-04; imageOid in the dtoIn does not keep it). So every update of a topic sends its picture (the binary field
      // image): the new local one, or the one the topic has in uuCourseKit (keepImage). Each upload is a new file in the topic's
      // collection, so topics are updated only when something of theirs changed (everythingElse leaves them out).
      const file = kind === "topic" && typeof data.image === "string" && data.image ? data.image : null;
      const keepImage = kind === "topic" && !file && data.imageOid && !isLocal(data.oid) ? data.imageOid : null;
      const pic = file && (!updatedKeys.has(key) || c?.fields?.includes("image")) ? tr(" + obrázek", " + picture") : file || keepImage ? tr(" (s obrázkem)", " (with its picture)") : "";
      add({ label: `${label(updatedKeys.has(key) ? tr("Upravit", "Update") : tr("Seřadit obsah", "Reorder content"), c)}${pic}`, kind, key, cmd: `${CMD[kind]}/updateByBidAndOid`, ...(file ? { file } : {}), ...(keepImage ? { keepImage } : {}), dto: (idMap) => toDtoIn(kind, { ...data, oid: resolveRefs(data.oid, idMap) }, { bid, idMap }) });
    }
  }
  // states of the entities that were there before (after the pictures below, with the states of the new ones)
  for (const c of push.filter((x) => (x.action === "update") && x.fields?.includes("state"))) {
    const state = L[c.key]?.state;
    if (!state || state === "initial") continue;
    if (state === "closed") stateOps.push({ label: label(tr("Uzavřít", "Close"), c), kind: c.kind, key: c.key, cmd: `${CMD[c.kind]}/setStateClosedByBidAndOid`, dto: () => ({ bid, oid: c.oid }) });
    else stateOps.push({ label: `${label(tr("Nastavit stav", "Set state"), c)} → ${state}`, kind: c.kind, key: c.key, cmd: `${CMD[c.kind]}/setStateByBidAndOid`, dto: () => ({ bid, oid: c.oid, state }) });
  }
  // pictures of answers of T04 / T05: the question exists now (created or updated above)
  for (const c of push.filter((x) => x.kind === "question" && x.action !== "delete")) {
    const data = L[c.key];
    if (data?.type !== "T04" && data?.type !== "T05") continue;
    (data.answerList ?? []).forEach((a, index) => {
      for (const [language, file] of Object.entries(a?.imageFile ?? {})) {
        if (!file) continue;
        add({ label: `${label(tr("Nahrát obrázek", "Upload picture"), c)} (${index + 1}, ${language})`, kind: "question", key: c.key, cmd: "question/addImageByBidAndOid",
          upload: { file, language, index, desc: a.desc?.[language] ?? null, oid: c.oid }, dto: (idMap) => ({ bid, oid: resolveRefs(c.oid, idMap), language, index }) });
      }
    });
  }
  // pictures inside the texts (Uu5ImagingBricks.Image with src="assets/…"): into the attachments of the entity, then its texts point to
  // them. Before the states (a passive question takes no picture); those of tests after the tests are created.
  const inlineOps = (c) => {
    const data = L[c.key], files = localImagesOf(inlineFieldsOf(c.kind, data));
    if (!files.length) return;
    // the whole entity goes with the texts (uuCourseKit validates the update as a whole: a question without its answerList is invalid);
    // a topic only its texts: a whole update without its picture would unlink it
    const full = c.kind === "topic" ? null : (idMap, fields) => toDtoIn(c.kind, { ...data, ...fields, oid: resolveRefs(data.oid, idMap) }, { bid, idMap });
    add({ label: `${label(tr("Nahrát obrázky v textu", "Upload pictures in the text"), c)} (${files.length})`, kind: c.kind, key: c.key, cmd: `${CMD[c.kind]}/ebc/collection/createFileToBid`,
      inline: { kind: c.kind, files, data, full }, dto: (idMap) => ({ bid, oid: resolveRefs(c.oid, idMap) }) });
  };
  const withPictures = push.filter((x) => IMAGE_KINDS.includes(x.kind) && x.action !== "delete");
  for (const c of withPictures.filter((x) => x.kind !== "test")) inlineOps(c);
  for (const op of stateOps) add(op);
  // tests reference lessons and questions: after them
  for (const c of push.filter((x) => x.kind === "test" && (x.action === "create" || x.action === "update"))) {
    // a checkpoint needs its block (uuCourseKit checkpointIsNotValid); a downloaded test has no blockOid, the block holds testOid
    const own = L[c.key], blockOid = own?.blockOid ?? (own?.category === "checkpoint" ? Object.values(local.block ?? {}).find((x) => x.testOid === c.oid)?.oid : undefined);
    const data = blockOid && !own.blockOid ? { ...own, blockOid } : own;
    add({ label: label(c.action === "create" ? tr("Vytvořit", "Create") : tr("Upravit", "Update"), c), kind: "test", key: c.key, cmd: c.action === "create" ? "test/createToBid" : "test/updateByBidAndOid", creates: c.action === "create" ? c.oid : undefined, dto: (idMap) => toDtoIn("test", data, { bid, create: c.action === "create", idMap }) });
  }
  // blocks whose checkpoint was created just now: the link to it
  const newTests = new Set(push.filter((x) => x.kind === "test" && x.action === "create").map((x) => x.oid));
  for (const b of Object.values(local.block ?? {}).filter((x) => newTests.has(x.testOid))) {
    const c = { kind: "block", name: b.name };
    add({ label: label(tr("Napojit checkpoint", "Link checkpoint"), c), kind: "block", key: `block/${b.oid}`, cmd: "block/updateByBidAndOid", dto: (idMap) => toDtoIn("block", { ...b, oid: resolveRefs(b.oid, idMap) }, { bid, idMap }) });
  }
  // the course settings last of the content: the order of the blocks, the final test and the trial tests
  let courseOp = null;
  // the sources (Zdroje) are a document of their own (courseSources.mjs): a change of them alone needs no branch/updateConfig
  const courseChange = push.find((c) => c.key === "course" && c.action === "update");
  const onlySources = (f) => f === "sources" || f.startsWith("sources.");
  // a course downloaded before the app knew the sources has no `sources` at all: that is not "no sources", uuCourseKit keeps its own
  const sourcesChanged = Boolean(courseChange) && L.course != null && "sources" in L.course && (!courseChange.fields?.length || courseChange.fields.some(onlySources));
  const settingsChanged = Boolean(courseChange) && !(courseChange.fields?.length && courseChange.fields.every(onlySources));
  if (settingsChanged || creates.some((c) => c.kind === "block") || [local.course?.finalTestOid, ...(local.course?.trialTestOidList ?? [])].some((o) => newTests.has(o))) {
    // a test of the category finalTest is the final test already: uuCourseKit refuses to add it again (branch/updateConfig/testIsUsed)
    const course = L[`test/${L.course?.finalTestOid}`]?.category === "finalTest" ? { ...L.course, finalTestOid: undefined } : L.course;
    courseOp = { label: tr("Upravit nastavení kurzu", "Update course settings"), kind: "course", key: "course", cmd: "branch/updateConfig", dto: (idMap) => toDtoIn("course", course, { bid, idMap, configOid }) };
  }
  // a new background of the course: one picture per variant and size (or its removal), each its own updateConfig
  const bgOps = []; // after the settings, at the end too
  if (updatedKeys.has("course")) {
    const VAR = { full: tr("plné", "full"), dimmed: tr("ztlumené", "dimmed") };
    for (const b of backgroundOps(L.course, { bid, configOid })) {
      bgOps.push({ label: `${b.remove ? tr("Odebrat pozadí", "Remove background") : tr("Nahrát pozadí", "Upload background")} (${VAR[b.variant]}, ${b.size})`, kind: "course", key: "course", cmd: b.cmd, ...(b.file ? { file: b.file, field: b.field } : {}), dto: () => b.dto });
    }
  }
  for (const c of withPictures.filter((x) => x.kind === "test")) inlineOps(c);
  // 4. deletes: uuCourseKit deletes only closed entities — close, then delete; children first
  for (const kind of DELETE_ORDER) for (const c of push.filter((x) => x.action === "delete" && x.kind === kind)) {
    add({ label: label(tr("Uzavřít", "Close"), c), kind, key: c.key, cmd: `${CMD[kind]}/setStateClosedByBidAndOid`, dto: () => ({ bid, oid: c.oid }), deletes: c.key });
    add({ label: label("Smazat", c), kind, key: c.key, cmd: `${CMD[kind]}/deleteByBidAndOid`, dto: () => ({ bid, oid: c.oid }), deletes: c.key });
  }
  // 5. the settings of the course last: the order of the blocks then names only the blocks that stay
  if (courseOp) add(courseOp);
  if (sourcesChanged) add({ label: tr("Upravit zdroje kurzu", "Update the sources of the course"), kind: "course", key: "course", cmd: "branch/ecc/section/updateByOid", sources: { text: L.course?.sources ?? null }, dto: () => ({ bid }) });
  for (const op of bgOps) add(op);
  return { ops, blocked };
}

/** The fields of an entity whose pictures in the text are uploaded (the answers of T04 / T05 have their own pictures: addImage). */
function inlineFieldsOf(kind, data) {
  const out = {};
  for (const k of fieldsWithImages(data)) if (PICK[kind]?.includes(k) && !(kind === "question" && k === "answerList" && (data.type === "T04" || data.type === "T05"))) out[k] = data[k];
  return out;
}

/** Uploads the pictures of the texts of an entity and updates the texts with their addresses in uuCourseKit. */
async function uploadInline(client, { kind, files, data, full }, { bid, oid }, readImage, keepImage, idMap) {
  const collectionOid = await client.attachmentsOf(kind, bid, oid), urls = {};
  for (const rel of files) {
    const img = await readImage(rel), fileOid = await client.uploadEntityFile(kind, bid, oid, collectionOid, img);
    await keepImage(fileOid, img); // the text now points to uuCourseKit: the picture stays at hand under its new id (the agent, the editors)
    urls[rel] = entityFileUrl(client.baseUri, kind, { bid, oid, fileOid });
  }
  const fields = withImageUrls(inlineFieldsOf(kind, data), urls);
  if (full) return client.post(`${kind}/updateByBidAndOid`, { ...full(idMap, fields), bid, oid });
  if (Array.isArray(fields.answerList)) fields.answerList = fields.answerList.map((a) => (a && typeof a === "object" && !Array.isArray(a) && "imageFile" in a ? (({ imageFile, ...rest }) => rest)(a) : a)); // eslint-disable-line no-unused-vars
  return client.post(`${kind}/updateByBidAndOid`, { bid, oid, ...clean(fields) });
}

/** Runs the plan: { done: [op ids], idMap, failed: { op, error } | null }. */
export async function execute(ops, client, { onProgress = () => {}, readImage = async () => { throw new Error("No reader of pictures."); }, keepImage = async () => {}, readKept = (dto, imageOid) => client.getEntityFile("topic", dto.bid, dto.oid, imageOid) } = {}) {
  const idMap = {}, done = [];
  const fail = (op, e) => ({ done, idMap, failed: { op: { id: op.id, label: op.label, cmd: op.cmd, key: op.key }, error: String(e?.message ?? e), code: e?.code ?? null, status: e?.status ?? null, errorMap: e?.errorMap ?? null } });
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    if (op.deletes) {
      // the deletes (close, then delete, per entity): an entity still used by another one that is deleted too (a question by its
      // lesson) waits until that one is gone; the order of the kinds alone does not say who uses whom
      let j = i; while (j < ops.length && ops[j].deletes) j++;
      const r = await runDeletes(ops.slice(i, j), client, done, (label) => onProgress({ step: "publish", done: done.length, total: ops.length, label }));
      if (r) return fail(r.op, r.error);
      i = j - 1; continue;
    }
    onProgress({ step: "publish", done: i, total: ops.length, label: op.label });
    try {
      const dto = op.dto(idMap);
      const run = async () => op.sources ? await writeSources(client, dto.bid, op.sources.text)
        : op.inline ? await uploadInline(client, op.inline, dto, readImage, keepImage, idMap)
        : op.upload
        ? await client.addQuestionImage(dto.bid, dto.oid, { language: op.upload.language, index: op.upload.index, desc: op.upload.desc ?? undefined, image: await readImage(op.upload.file) })
        : op.file ? await client.postFile(op.cmd, dto, { ...(await readImage(op.file)), field: op.field ?? "image" })
        : op.keepImage ? await client.postFile(op.cmd, dto, { ...(await keptImage(dto, op.keepImage, readKept)), field: "image" })
        : await client.post(op.cmd, dto);
      const r = await inEditableState(client, op, dto, run);
      if (op.creates) {
        const oid = r?.data?.oid ?? r?.oid;
        if (!oid) throw new Error(`${op.cmd} did not return the oid of the new entity.`);
        idMap[op.creates] = oid;
      }
      done.push(op.id);
    } catch (e) {
      // the whole answer of uuCourseKit: its message alone ("identity") does not say what to fix
      return fail(op, e);
    }
  }
  onProgress({ step: "publish", done: ops.length, total: ops.length });
  return { done, idMap, failed: null };
}

/**
 * Runs `run`; when uuCourseKit refuses it for the state of the entity (a passive question takes no picture in its text, no answer
 * picture, no update: uuBusinessBrickObjectIsNotInCorrectState with paramMap { state, allowedStateList }), the entity goes to
 * underConstruction for the call and back to its state after it (also when the call fails again).
 */
export async function inEditableState(client, op, dto, run) {
  try { return await run(); } catch (e) {
    const [code, entry] = Object.entries(e?.errorMap ?? {}).find(([k]) => /ObjectIsNotInCorrectState$/.test(k)) ?? [];
    const state = entry?.paramMap?.state, allowed = entry?.paramMap?.allowedStateList ?? [];
    if (!code || !state || state === "closed" || !CMD[op.kind] || !dto?.oid || !allowed.includes("underConstruction")) throw e;
    await client.post(`${CMD[op.kind]}/setStateByBidAndOid`, { bid: dto.bid, oid: dto.oid, state: "underConstruction" });
    try { return await run(); } finally {
      await client.post(`${CMD[op.kind]}/setStateByBidAndOid`, { bid: dto.bid, oid: dto.oid, state });
    }
  }
}

/** The picture a topic has in uuCourseKit, sent with its update (without it the update unlinks the picture). */
async function keptImage(dto, imageOid, readKept) {
  let r = null;
  try { r = await readKept(dto, imageOid); } catch { /* reported below */ }
  if (!r?.data?.length) throw new Error(tr(`Obrázek tématu se nepodařilo načíst (${imageOid}): bez něj by ho úprava v uuCourseKit odpojila. Zkuste to znovu.`, `The picture of the topic could not be read (${imageOid}): without it the update would unlink it in uuCourseKit. Try again.`));
  const ext = /png/.test(r.type ?? "") ? "png" : /svg/.test(r.type ?? "") ? "svg" : /webp/.test(r.type ?? "") ? "webp" : /gif/.test(r.type ?? "") ? "gif" : "jpg";
  return { name: `${imageOid}.${ext}`, type: r.type ?? "image/png", data: Buffer.isBuffer(r.data) ? r.data : Buffer.from(r.data) };
}

/** uuCourseKit refuses to close an entity something still uses (questionIsInUse, testIsUsed, …). */
const inUse = (e) => /(InUse|IsUsed|InUsage)$/i.test(String(e?.code ?? "")) || /in use|is used/i.test(String(e?.message ?? ""));

/**
 * Runs the delete operations (pairs close + delete of one entity) in rounds: an entity refused as in use waits for the next round,
 * after the others are deleted. Stops when a round deletes nothing more. Returns null, or { op, error } of the first failure.
 */
async function runDeletes(ops, client, done, progress) {
  let pending = [...new Set(ops.map((o) => o.deletes))];
  const of = (key) => ops.filter((o) => o.deletes === key);
  while (pending.length) {
    const waiting = []; let firstInUse = null;
    for (const key of pending) {
      let refused = null;
      for (const op of of(key)) {
        if (done.includes(op.id)) continue;
        progress(op.label);
        try { await client.post(op.cmd, op.dto({})); done.push(op.id); }
        catch (e) { if (inUse(e)) { refused = { op, error: e }; break; } return { op, error: e }; }
      }
      if (refused) { waiting.push(key); firstInUse ??= refused; }
    }
    if (waiting.length === pending.length) return firstInUse; // nothing moved: it is used by something that stays
    pending = waiting;
  }
  return null;
}

/** Local ids replaced by oids in the whole model (files of new entities are renamed by writing the model again). */
export function applyIdMap(model, idMap) {
  if (!Object.keys(idMap).length) return model;
  const swap = (v) => (typeof v === "string" && idMap[v] ? idMap[v] : Array.isArray(v) ? v.map(swap) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)])) : v);
  const out = { course: swap(model.course) };
  for (const kind of ENTITY_KINDS) out[kind] = Object.fromEntries(Object.values(model[kind] ?? {}).map((e) => { const s = swap(e); return [s.oid, s]; }));
  return out;
}

export { keyOf, isLocal };

// ---- the whole publish ------------------------------------------------------------------------------------
import { readModel, writeModel, readProject, readRemote } from "../courseStore.mjs";
import { createSnapshot } from "../snapshots.mjs";
import { fetchRemote, pull } from "./pull.mjs";
import { readAsset, cachedImage, saveAsset } from "../assets.mjs";
import { carryStudioData, deriveIdMap, swapIds as swapIdsIn } from "../idRemap.mjs";
import { listSnapshots, readSnapshotModel } from "../snapshots.mjs";
import { readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { STUDIO_DIR } from "../courseStore.mjs";
import { selectChanges, withoutPending, pendingOf, keptOf, changeTree } from "./selection.mjs";
import { mergeModels } from "./sync.mjs";

// The oids a publish that stopped has already created in uuCourseKit (.studio/published.json): until a publish goes through, they are
// sent as updates, not taken for entities deleted in uuCourseKit (and created a second time).
const createdFile = (dir) => path.join(dir, STUDIO_DIR, "published.json");
/** What sent content a stopped publish recorded: { [key]: hash of the entity sent } (all its operations went through). */
export async function readSent(dir) { try { return JSON.parse(await readFile(createdFile(dir), "utf8")).sent ?? {}; } catch { return {}; } }
export async function readCreated(dir, local, remoteState) {
  try { return new Set(JSON.parse(await readFile(createdFile(dir), "utf8")).oids ?? []); } catch { /* none recorded */ }
  // a publish of an older version that stopped (it recorded nothing): what became oids since the snapshot before it, after the last download
  // (it may have been run again: every run since the download created some)
  const out = new Set();
  for (const snap of (await listSnapshots(dir)).filter((x) => x.kind === "before-publish" && (!remoteState?.pulledAt || x.createdAt > remoteState.pulledAt))) {
    for (const oid of Object.values(deriveIdMap(await readSnapshotModel(dir, snap.id), local))) out.add(oid);
  }
  return out;
}

/**
 * Publishing everything, not only the changes (on request, e.g. after the look of texts changed): every entity that is here and in
 * uuCourseKit and has no change of its own is sent as an update too. What changed only in uuCourseKit (incoming) is not overwritten.
 */
export function everythingElse(changes, local, remote) {
  const L = entityMap(local), R = entityMap(remote), has = new Set(changes.map((c) => c.key));
  // not the topics: an update of a topic uploads its picture again (uuCourseKit would unlink it otherwise), each time a new file
  return Object.keys(L).filter((key) => key in R && !has.has(key) && !key.startsWith("topic/") && !isLocal(key.split("/")[1] ?? null)).sort()
    .map((key) => { const [kind, oid = null] = key.split("/"); return { key, kind, oid, status: "update", fields: [], name: L[key]?.name ?? null, full: true }; });
}

/**
 * What a publish would do now: { changes, ops: [{ id, label, cmd }], blocked }. Reads the branch, writes nothing.
 */
export async function previewPublish({ dir, client, resolutions = {}, onProgress = () => {}, full = false, only = null }) {
  const project = await readProject(dir), bid = project?.course?.bid;
  if (!bid) throw new Error("The project is not linked to a course branch.");
  const [local, remoteState] = await Promise.all([readModel(dir), readRemote(dir)]);
  if (!remoteState) throw new Error("Download the course first: publishing compares with the last download.");
  const remote = await fetchRemote(client, bid, onProgress);
  const created = await readCreated(dir, local, remoteState), sent = await readSent(dir);
  const changes = compare({ base: remoteState.entities, local, remote: remote.model, created, sent });
  if (full) changes.push(...everythingElse(changes, local, remote.model));
  // a part of the changes (only: the picked keys): what they need is added, references to new entities left for later wait too;
  // only the conflicts in the part must be decided: an undecided one outside it stays a conflict after the download (publishCourse)
  const selection = Array.isArray(only) ? selectChanges(changes, only, local, remote.model) : null;
  const sending = selection ? changes.filter((c) => selection.keys.has(c.key)) : changes;
  const view = selection ? withoutPending(local, pendingOf(changes, selection.keys), { kept: keptOf(changes, selection.keys), remote: remote.model }) : local;
  const configOid = local.course?.oid ?? remote.meta.course?.branch?.branchConfigOid;
  const { ops, blocked } = planOps({ changes: sending, local: view, bid, configOid, resolutions });
  const warnings = [];
  // an item uuCourseKit would refuse (e.g. a vertical order with 6 items) stops the publish at it: say so before it starts
  const LE = entityMap(local);
  for (const c of sending.filter((x) => x.status !== "delete" && x.status !== "remoteDeleted")) {
    const e = LE[c.key], v = e && validateEntity(c.kind, e);
    if (v && !v.ok) warnings.push({ key: c.key, message: tr(`„${Object.values(e.name ?? {}).find(Boolean) ?? c.key}“ uuCourseKit nepřijme a publikace se u něj zastaví: ${v.issues.map((i) => i.message).join("; ")}.`, `uuCourseKit will refuse “${Object.values(e.name ?? {}).find(Boolean) ?? c.key}” and publishing stops at it: ${v.issues.map((i) => i.message).join("; ")}.`) });
  }
  for (const c of changes.filter((x) => x.status === "create" && x.kind === "question")) {
    const q = local.question[c.oid];
    if (q?.type === "T04" || q?.type === "T05") (q.answerList ?? []).forEach((a, i) => { if (!a?.imageOid && !Object.values(a?.imageFile ?? {}).some(Boolean)) warnings.push({ key: c.key, message: tr(`Odpověď ${i + 1} otázky „${Object.values(q.name ?? {}).find(Boolean) ?? ""}“ nemá obrázek: v uuCourseKit se nevytvoří.`, `Answer ${i + 1} of the question “${Object.values(q.name ?? {}).find(Boolean) ?? ""}” has no picture: it will not be created in uuCourseKit.`) }); });
  }
  if (localImagesOf(local.course).length && changes.some((c) => c.key === "course")) warnings.push({ key: "course", message: tr("Obrázky v textech nastavení kurzu se nenahrají: kurz nemá vlastní úložiště příloh. Vložte je do kartiček, otázek nebo popisů lekcí.", "Pictures in the texts of the course settings are not uploaded: the course has no attachments of its own. Put them into cards, questions or lesson descriptions.") });
  const logoCh = await logoChanges(dir);
  const logoOp = logoCh && (!Array.isArray(only) || only.includes("logo")) ? [{ id: "logo", label: tr("Logo kurzu", "Course logo"), cmd: "sys/uuAppWorkspace/productInfo/setLogo", key: "logo" }] : [];
  return { changes, ops: [...ops.map(({ id, label, cmd, key }) => ({ id, label, cmd, key })), ...logoOp], logo: logoCh ? { fields: logoCh.fields } : null, blocked, warnings, plan: ops, local, created, sent,
    tree: changeTree(changes, local, remote.model), ...(selection ? { selected: [...selection.keys], added: selection.added, view } : {}) };
}

// A topic updated without its picture loses it in uuCourseKit (imageOid empty, the file still in its collection): planOps sends the
// picture with every update. The pictures of the topics are kept in .studio/images before a publish (the updates read them from there);
// a topic that lost its picture all the same gets it back as a new local picture (assets/), uploaded by the next publish, and the
// window says so.
async function cacheTopicPictures(dir, client, local, bid) {
  if (!bid) return;
  for (const t of Object.values(local.topic ?? {})) {
    if (!t.imageOid || isLocal(t.oid)) continue;
    try { await cachedImage(dir, t.imageOid, () => client.getEntityFile("topic", bid, t.oid, t.imageOid)); } catch { /* not restorable: it is reported */ }
  }
}
/** Topics that had a picture in uuCourseKit before the publish and have none after it: [{ key, name, restored }]. */
async function restoreLostTopicPictures(dir, before) {
  const model = await readModel(dir), out = [];
  for (const [oid, t] of Object.entries(model.topic ?? {})) {
    const was = before.topic?.[oid];
    if (!was?.imageOid || t.imageOid || t.image || was.image) continue;
    let restored = false;
    try {
      const img = await cachedImage(dir, was.imageOid, async () => { throw new Error("not cached"); });
      const rel = await saveAsset(dir, img, Object.values(t.name ?? {}).find(Boolean) ?? "topic");
      model.topic[oid] = { ...t, image: rel }; restored = true;
    } catch { /* the picture was not kept */ }
    out.push({ key: `topic/${oid}`, name: t.name ?? null, restored });
  }
  if (out.some((x) => x.restored)) await writeModel(dir, model);
  return out;
}

/**
 * Publishes the working state. Conflicts must be resolved (resolutions). A snapshot is made first. After a full success the course is
 * downloaded again (the working state = the branch); after a failure the new entities keep the oids they got, so a retry continues.
 */
export async function publishCourse({ dir, client, resolutions = {}, onProgress = () => {}, now = () => new Date(), full = false, only = null, renderLogo = null }) {
  const pre = await previewPublish({ dir, client, resolutions, onProgress, full, only });
  if (pre.blocked.length) return { ok: false, blocked: pre.blocked, changes: pre.changes };
  const logoWanted = !!pre.logo && (!Array.isArray(only) || only.includes("logo")); // a partial publish sends the logo only when it is picked
  const sendLogo = () => (logoWanted ? publishLogo({ dir, client, renderLogo }) : null);
  if (!pre.plan.length && !logoWanted) return { ok: true, nothing: true, changes: pre.changes };
  if (!pre.plan.length) {
    const logo = await sendLogo();
    return { ok: true, done: logo?.ok ? 1 : 0, total: 1, keys: [], logo };
  }
  const snapshot = await createSnapshot(dir, { kind: "before-publish", label: `before publish (${pre.plan.length} operations)`, now: now() });
  await cacheTopicPictures(dir, client, pre.local, (await readProject(dir))?.course?.bid);
  const result = await execute(pre.plan, client, { onProgress, readImage: (file) => readAsset(dir, file),
    keepImage: (fileOid, img) => cachedImage(dir, fileOid, async () => img).catch(() => {}),
    readKept: (dto, imageOid) => cachedImage(dir, imageOid, () => client.getEntityFile("topic", dto.bid, dto.oid, imageOid)) });
  if (result.failed) {
    await writeFile(path.join(dir, STUDIO_DIR, "publish-error.json"), JSON.stringify({ at: now().toISOString(), done: result.done.length, total: pre.plan.length, ...result.failed }, null, 2)).catch(() => {});
    const after = applyIdMap(pre.local, result.idMap), A = entityMap(after), doneIds = new Set(result.done), sent = { ...pre.sent };
    // the entities all of whose operations went through: a retry does not send them again (the course settings always go again)
    for (const key of new Set(pre.plan.map((o) => o.key))) {
      const k = swapIdsIn(key, result.idMap);
      if (k !== "course" && A[k] && pre.plan.filter((o) => o.key === key).every((o) => doneIds.has(o.id))) sent[k] = hashOf(A[k]);
    }
    await writeFile(createdFile(dir), JSON.stringify({ oids: [...new Set([...pre.created, ...Object.values(result.idMap)])], sent }, null, 2));
    await writeModel(dir, after);
    await carryStudioData(dir, result.idMap, pre.local, after); // review marks, Check and comments follow the new oids
    // the logo waits for the next publish: its message would hide the error that stopped this one
    return { ok: false, failed: result.failed, done: result.done.length, total: pre.plan.length, snapshot: snapshot.id, idMap: result.idMap };
  }
  await rm(createdFile(dir), { force: true });
  onProgress({ step: "refresh" });
  // published as it is here; a parent sent without the new items that wait (its list shortened) stays a local change for them
  const V = entityMap(pre.view ?? pre.local), L0 = entityMap(pre.local);
  const published = new Set(pre.plan.map((o) => o.key).filter((k) => V[k] === L0[k] || JSON.stringify(V[k]) === JSON.stringify(L0[k])).map((k) => swapIdsIn(k, result.idMap)));
  // sent, but not as it is here: a parent sent without the items that wait. uuCourseKit has what was just sent, so the version here
  // stays a local change on top of it (the item that waits still has to go), never a conflict with the shorter list
  const sentShort = new Set(pre.plan.map((o) => swapIdsIn(o.key, result.idMap)).filter((k) => !published.has(k)));
  let merge = null;
  if (pre.selected) {
    // a part was published: the rest of the local changes stays on top of the branch (with the new oids of what was created now);
    // what was published is taken as uuCourseKit has it now
    await writeModel(dir, applyIdMap(pre.local, result.idMap));
    merge = async (remoteModel, working, remoteBefore) => {
      const [created, sent] = [await readCreated(dir, working, remoteBefore), await readSent(dir)];
      const changes = compare({ base: remoteBefore.entities, local: working, remote: remoteModel, created, sent }).filter((c) => !published.has(c.key));
      // a conflict left undecided (outside the part) keeps the version here and its old base: the next publish shows it as a conflict again
      const undecided = changes.filter((c) => c.status === "conflict" && !resolutions[c.key] && !sentShort.has(c.key)).map((c) => c.key);
      const mine = Object.fromEntries([...undecided, ...sentShort].map((k) => [k, "mine"]));
      const merged = mergeModels({ changes, local: working, remote: remoteModel, resolutions: { ...resolutions, ...mine } });
      return { ...merged, keepBase: undecided };
    };
  }
  const pulled = await pull({ dir, client, onProgress, now, trackIncoming: false, merge });
  // published, but not downloaded again: the comparison would show what went as changes (or conflicts) until the next download
  if (!pulled.ok) return { ok: true, done: result.done.length, total: pre.plan.length, keys: [...new Set(pre.plan.map((o) => swapIdsIn(o.key, result.idMap)))].sort(), snapshot: snapshot.id, idMap: result.idMap, notDownloaded: pulled.blocked ?? true, logo: await sendLogo() };
  const lostPictures = await restoreLostTopicPictures(dir, pre.local);
  await carryStudioData(dir, result.idMap, pre.local, await readModel(dir)); // what was reviewed before the publish stays reviewed
  const keys = [...new Set(pre.plan.map((o) => swapIdsIn(o.key, result.idMap)))].sort(); // what went to uuCourseKit (the journal records it)
  const logo = await sendLogo();
  return { ok: true, done: result.done.length, total: pre.plan.length + (logoWanted ? 1 : 0), logo, keys, snapshot: snapshot.id, idMap: result.idMap, pulledAt: pulled.pulledAt, issues: pulled.issues, ...(lostPictures.length ? { lostPictures } : {}) };
}
