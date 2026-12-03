// Publish: the local changes of a course go to its branch in uuCourseKit.
//  1. compare  — three ways per entity: the state of the last pull (base, .studio/remote.json), the working state (local) and the branch now
//                (remote): create | update | delete | incoming | conflict.
//  2. plan     — the uuCmd calls in an order that respects the references (parents before children, children before the lists that
//                order them), with local ids (local:…) replaced by the oids uuCourseKit gives.
//  3. execute  — one call after another; a failure stops the rest and keeps what was done.
// See docs/coursekit-model.md for the commands and their dtoIn.
import { L as tr } from "../uiLang.mjs";
import { entityMap, hashOf, ENTITY_KINDS } from "../courseModel/normalize.mjs";
import { fieldChanges } from "../snapshots.mjs";
import { backgroundOps } from "../courseBackground.mjs";
import { IMAGE_KINDS, localImagesOf, fieldsWithImages, withImageUrls, entityFileUrl } from "../inlineImages.mjs";

const isLocal = (oid) => /^local:/.test(String(oid ?? ""));
const keyOf = (kind, oid) => (kind === "course" ? "course" : `${kind}/${oid}`);

/**
 * Differences between the working state and the branch, seen from the last pull.
 * base: { [key]: { hash, rev } } (remote.json entities) · local, remote: models · returns [{ key, kind, oid, status, fields }]
 */
export function compare({ base = {}, local, remote }) {
  const L = entityMap(local), R = entityMap(remote), out = [];
  const keys = [...new Set([...Object.keys(base), ...Object.keys(L), ...Object.keys(R)])].sort();
  for (const key of keys) {
    const [kind, oid = null] = key.split("/");
    const b = base[key], l = L[key], r = R[key];
    const hl = l && hashOf(l), hr = r && hashOf(r);
    const push = (status, fields = []) => out.push({ key, kind, oid, status, fields, name: (l ?? r)?.name ?? null });
    if (l && isLocal(oid)) { push("create"); continue; }
    if (!b) {
      if (l && r) { if (hl !== hr) push("update", fieldChanges(r, l)); }
      else if (l) push("remoteDeleted");
      else if (r) push("incoming", []);
      continue;
    }
    const lc = l ? hl !== b.hash : true, rc = r ? hr !== b.hash : true;
    if (!l && !r) continue;
    if (!l) { push(rc ? "conflict" : "delete"); continue; } // deleted here (and changed there: a conflict)
    if (!r) { push(lc ? "conflict" : "remoteDeleted"); continue; } // deleted there
    if (!lc && !rc) continue;
    if (lc && !rc) push("update", fieldChanges(r, l));
    else if (!lc && rc) push("incoming", fieldChanges(l, r));
    else if (hl !== hr) push("conflict", fieldChanges(r, l));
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
    // the local pictures of answers (imageFile) are uploaded by addImage, never sent in the dtoIn
    if (Array.isArray(dto.answerList)) dto.answerList = dto.answerList.map((a) => (a && typeof a === "object" && !Array.isArray(a) && "imageFile" in a ? (({ imageFile, ...rest }) => rest)(a) : a)); // eslint-disable-line no-unused-vars
    if (create && (data.type === "T04" || data.type === "T05")) delete dto.answerList; // the answers of image questions come with their images (addImage)
  }
  if (kind === "test" && create && !["checkpoint", "finalTest"].includes(dto.category)) delete dto.category;
  if (kind === "course") {
    if (dto.trialTestOidList) { dto.trialTestsOrder = dto.trialTestOidList; delete dto.trialTestOidList; }
    if (!dto.blockOidList?.length) delete dto.blockOidList;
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

  // 1–2. new entities, parents first; lists left out
  const creates = push.filter((c) => c.action === "create" || c.action === "recreate");
  for (const kind of CREATE_ORDER) for (const c of creates.filter((x) => x.kind === kind)) {
    const data = L[c.key];
    add({ label: label(tr("Vytvořit", "Create"), c), kind, key: c.key, cmd: `${CMD[kind]}/createToBid`, creates: c.oid, ...(kind === "topic" && data.image ? { file: data.image } : {}), dto: (idMap) => toDtoIn(kind, data, { bid, create: true, idMap }) });
    if (data.state && data.state !== "initial") add({ label: label(tr("Nastavit stav", "Set state"), c), kind, key: c.key, cmd: `${CMD[kind]}/setStateByBidAndOid`, dto: (idMap) => ({ bid, oid: resolveRefs(c.oid, idMap), state: data.state }) });
  }
  // 3. updates (with the lists): new parents get their ordered children here, changed entities their content
  const updatedKeys = new Set(push.filter((c) => c.action === "update").map((c) => c.key));
  const needsListUpdate = creates.filter((c) => LISTS[c.kind] && (L[c.key][LISTS[c.kind][0]] ?? []).length).map((c) => c.key);
  for (const kind of ["knowledgeCard", "question", "lesson", "topic", "block"]) {
    for (const key of [...new Set([...updatedKeys, ...needsListUpdate])].filter((k) => k.startsWith(`${kind}/`))) {
      const c = changes.find((x) => x.key === key), data = L[key];
      // only the state changed: setState below is enough (updateByBidAndOid does not take the state)
      if (updatedKeys.has(key) && c.fields?.length && c.fields.every((f) => f === "state")) continue;
      // a new picture of a topic goes with its update (the binary field image); created topics sent theirs with the create
      const file = kind === "topic" && data.image && updatedKeys.has(key) && c.fields?.includes("image") ? data.image : null;
      add({ label: `${label(updatedKeys.has(key) ? tr("Upravit", "Update") : tr("Seřadit obsah", "Reorder content"), c)}${file ? tr(" + obrázek", " + picture") : ""}`, kind, key, cmd: `${CMD[kind]}/updateByBidAndOid`, ...(file ? { file } : {}), dto: (idMap) => toDtoIn(kind, { ...data, oid: resolveRefs(data.oid, idMap) }, { bid, idMap }) });
    }
  }
  // states of the entities that were there before (a new one got its state right after it was created)
  for (const c of push.filter((x) => (x.action === "update") && x.fields?.includes("state"))) {
    const state = L[c.key]?.state;
    if (!state || state === "initial") continue;
    if (state === "closed") add({ label: label(tr("Uzavřít", "Close"), c), kind: c.kind, key: c.key, cmd: `${CMD[c.kind]}/setStateClosedByBidAndOid`, dto: () => ({ bid, oid: c.oid }) });
    else add({ label: `${label(tr("Nastavit stav", "Set state"), c)} → ${state}`, kind: c.kind, key: c.key, cmd: `${CMD[c.kind]}/setStateByBidAndOid`, dto: () => ({ bid, oid: c.oid, state }) });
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
  // tests reference lessons and questions: after them
  for (const c of push.filter((x) => x.kind === "test" && (x.action === "create" || x.action === "update"))) {
    const data = L[c.key];
    add({ label: label(c.action === "create" ? tr("Vytvořit", "Create") : tr("Upravit", "Update"), c), kind: "test", key: c.key, cmd: c.action === "create" ? "test/createToBid" : "test/updateByBidAndOid", creates: c.action === "create" ? c.oid : undefined, dto: (idMap) => toDtoIn("test", data, { bid, create: c.action === "create", idMap }) });
  }
  // blocks whose checkpoint was created just now: the link to it
  const newTests = new Set(push.filter((x) => x.kind === "test" && x.action === "create").map((x) => x.oid));
  for (const b of Object.values(local.block ?? {}).filter((x) => newTests.has(x.testOid))) {
    const c = { kind: "block", name: b.name };
    add({ label: label(tr("Napojit checkpoint", "Link checkpoint"), c), kind: "block", key: `block/${b.oid}`, cmd: "block/updateByBidAndOid", dto: (idMap) => toDtoIn("block", { ...b, oid: resolveRefs(b.oid, idMap) }, { bid, idMap }) });
  }
  // the course settings last of the content: the order of the blocks, the final test and the trial tests
  if (updatedKeys.has("course") || creates.some((c) => c.kind === "block") || [local.course?.finalTestOid, ...(local.course?.trialTestOidList ?? [])].some((o) => newTests.has(o))) {
    add({ label: tr("Upravit nastavení kurzu", "Update course settings"), kind: "course", key: "course", cmd: "branch/updateConfig", dto: (idMap) => toDtoIn("course", L.course, { bid, idMap, configOid }) });
  }
  // a new background of the course: one picture per variant and size (or its removal), each its own updateConfig
  if (updatedKeys.has("course")) {
    const VAR = { full: tr("plné", "full"), dimmed: tr("ztlumené", "dimmed") };
    for (const b of backgroundOps(L.course, { bid, configOid })) {
      add({ label: `${b.remove ? tr("Odebrat pozadí", "Remove background") : tr("Nahrát pozadí", "Upload background")} (${VAR[b.variant]}, ${b.size})`, kind: "course", key: "course", cmd: b.cmd, ...(b.file ? { file: b.file, field: b.field } : {}), dto: () => b.dto });
    }
  }
  // pictures inside the texts (Uu5ImagingBricks.Image with src="assets/…"): into the attachments of the entity, then its texts point to them
  for (const c of push.filter((x) => IMAGE_KINDS.includes(x.kind) && x.action !== "delete")) {
    const data = L[c.key], files = localImagesOf(inlineFieldsOf(c.kind, data));
    if (!files.length) continue;
    add({ label: `${label(tr("Nahrát obrázky v textu", "Upload pictures in the text"), c)} (${files.length})`, kind: c.kind, key: c.key, cmd: `${CMD[c.kind]}/ebc/collection/createFileByBidAndOid`,
      inline: { kind: c.kind, files, data }, dto: (idMap) => ({ bid, oid: resolveRefs(c.oid, idMap) }) });
  }
  // 4. deletes: uuCourseKit deletes only closed entities — close, then delete; children first
  for (const kind of DELETE_ORDER) for (const c of push.filter((x) => x.action === "delete" && x.kind === kind)) {
    add({ label: label(tr("Uzavřít", "Close"), c), kind, key: c.key, cmd: `${CMD[kind]}/setStateClosedByBidAndOid`, dto: () => ({ bid, oid: c.oid }) });
    add({ label: label("Smazat", c), kind, key: c.key, cmd: `${CMD[kind]}/deleteByBidAndOid`, dto: () => ({ bid, oid: c.oid }) });
  }
  return { ops, blocked };
}

/** The fields of an entity whose pictures in the text are uploaded (the answers of T04 / T05 have their own pictures: addImage). */
function inlineFieldsOf(kind, data) {
  const out = {};
  for (const k of fieldsWithImages(data)) if (PICK[kind]?.includes(k) && !(kind === "question" && k === "answerList" && (data.type === "T04" || data.type === "T05"))) out[k] = data[k];
  return out;
}

/** Uploads the pictures of the texts of an entity and updates the texts with their addresses in uuCourseKit. */
async function uploadInline(client, { kind, files, data }, { bid, oid }, readImage) {
  const collectionOid = await client.attachmentsOf(kind, bid, oid), urls = {};
  for (const rel of files) urls[rel] = entityFileUrl(client.baseUri, kind, { bid, oid, fileOid: await client.uploadEntityFile(kind, bid, oid, collectionOid, await readImage(rel)) });
  const fields = withImageUrls(inlineFieldsOf(kind, data), urls);
  if (Array.isArray(fields.answerList)) fields.answerList = fields.answerList.map((a) => (a && typeof a === "object" && !Array.isArray(a) && "imageFile" in a ? (({ imageFile, ...rest }) => rest)(a) : a)); // eslint-disable-line no-unused-vars
  return client.post(`${kind}/updateByBidAndOid`, { bid, oid, ...clean(fields) });
}

/** Runs the plan: { done: [op ids], idMap, failed: { op, error } | null }. */
export async function execute(ops, client, { onProgress = () => {}, readImage = async () => { throw new Error("No reader of pictures."); } } = {}) {
  const idMap = {}, done = [];
  for (const [i, op] of ops.entries()) {
    onProgress({ step: "publish", done: i, total: ops.length, label: op.label });
    try {
      const dto = op.dto(idMap);
      const r = op.inline ? await uploadInline(client, op.inline, dto, readImage)
        : op.upload
        ? await client.addQuestionImage(dto.bid, dto.oid, { language: op.upload.language, index: op.upload.index, desc: op.upload.desc ?? undefined, image: await readImage(op.upload.file) })
        : op.file ? await client.postFile(op.cmd, dto, { ...(await readImage(op.file)), field: op.field ?? "image" })
        : await client.post(op.cmd, dto);
      if (op.creates) {
        const oid = r?.data?.oid ?? r?.oid;
        if (!oid) throw new Error(`${op.cmd} did not return the oid of the new entity.`);
        idMap[op.creates] = oid;
      }
      done.push(op.id);
    } catch (e) {
      return { done, idMap, failed: { op: { id: op.id, label: op.label, cmd: op.cmd }, error: String(e?.message ?? e), code: e?.code ?? null } };
    }
  }
  onProgress({ step: "publish", done: ops.length, total: ops.length });
  return { done, idMap, failed: null };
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
import { readAsset } from "../assets.mjs";

/**
 * What a publish would do now: { changes, ops: [{ id, label, cmd }], blocked }. Reads the branch, writes nothing.
 */
export async function previewPublish({ dir, client, resolutions = {}, onProgress = () => {} }) {
  const project = await readProject(dir), bid = project?.course?.bid;
  if (!bid) throw new Error("The project is not linked to a course branch.");
  const [local, remoteState] = await Promise.all([readModel(dir), readRemote(dir)]);
  if (!remoteState) throw new Error("Download the course first: publishing compares with the last download.");
  const remote = await fetchRemote(client, bid, onProgress);
  const changes = compare({ base: remoteState.entities, local, remote: remote.model });
  const { ops, blocked } = planOps({ changes, local, bid, configOid: local.course?.oid ?? remote.meta.course?.branch?.branchConfigOid, resolutions });
  const warnings = [];
  for (const c of changes.filter((x) => x.status === "create" && x.kind === "question")) {
    const q = local.question[c.oid];
    if (q?.type === "T04" || q?.type === "T05") (q.answerList ?? []).forEach((a, i) => { if (!a?.imageOid && !Object.values(a?.imageFile ?? {}).some(Boolean)) warnings.push({ key: c.key, message: tr(`Odpověď ${i + 1} otázky „${Object.values(q.name ?? {}).find(Boolean) ?? ""}“ nemá obrázek: v uuCourseKit se nevytvoří.`, `Answer ${i + 1} of the question “${Object.values(q.name ?? {}).find(Boolean) ?? ""}” has no picture: it will not be created in uuCourseKit.`) }); });
  }
  if (localImagesOf(local.course).length && changes.some((c) => c.key === "course")) warnings.push({ key: "course", message: tr("Obrázky v textech nastavení kurzu se nenahrají: kurz nemá vlastní úložiště příloh. Vložte je do kartiček, otázek nebo popisů lekcí.", "Pictures in the texts of the course settings are not uploaded: the course has no attachments of its own. Put them into cards, questions or lesson descriptions.") });
  return { changes, ops: ops.map(({ id, label, cmd, key }) => ({ id, label, cmd, key })), blocked, warnings, plan: ops, local };
}

/**
 * Publishes the working state. Conflicts must be resolved (resolutions). A snapshot is made first. After a full success the course is
 * downloaded again (the working state = the branch); after a failure the new entities keep the oids they got, so a retry continues.
 */
export async function publishCourse({ dir, client, resolutions = {}, onProgress = () => {}, now = () => new Date() }) {
  const pre = await previewPublish({ dir, client, resolutions, onProgress });
  if (pre.blocked.length) return { ok: false, blocked: pre.blocked, changes: pre.changes };
  if (!pre.plan.length) return { ok: true, nothing: true, changes: pre.changes };
  const snapshot = await createSnapshot(dir, { kind: "before-publish", label: `before publish (${pre.plan.length} operations)`, now: now() });
  const result = await execute(pre.plan, client, { onProgress, readImage: (file) => readAsset(dir, file) });
  if (result.failed) {
    await writeModel(dir, applyIdMap(pre.local, result.idMap));
    return { ok: false, failed: result.failed, done: result.done.length, total: pre.plan.length, snapshot: snapshot.id, idMap: result.idMap };
  }
  onProgress({ step: "refresh" });
  const pulled = await pull({ dir, client, onProgress, now, trackIncoming: false });
  return { ok: true, done: result.done.length, total: pre.plan.length, snapshot: snapshot.id, idMap: result.idMap, pulledAt: pulled.pulledAt, issues: pulled.issues };
}
