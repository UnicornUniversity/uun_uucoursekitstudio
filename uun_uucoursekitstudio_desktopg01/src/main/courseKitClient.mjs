// Calls of uuCourseKit g02 commands (see docs/coursekit-model.md). Reading is GET with query parameters, as the uuCourseKit UI does.
import { ebcClient } from "@uun/uustudio-core";
import { L as tr } from "@uun/uustudio-core/uiLang";

// `token()` gives a Plus4U access token for the course's baseUri (plus4uAuth.tokenFor of the core).

export class CourseKitError extends Error {
  constructor(message, { cmd, status, code, errorMap } = {}) {
    super(message);
    Object.assign(this, { name: "CourseKitError", cmd, status, code, errorMap });
  }
}

/**
 * The first error of a uuAppErrorMap: { code, message } or null. A successful answer (`ok`) fails only on an entry of type "error": the
 * map may carry other entries (uuCourseKit adds identity, clientIdentity and applicationIdentity, without a type, to a question update).
 * A failed answer takes an entry of type "error", else the first one with a message.
 */
export function firstError(errorMap, { ok = false } = {}) {
  const entries = Object.entries(errorMap ?? {});
  const typed = entries.find(([, e]) => e?.type === "error");
  if (typed) return { code: typed[0], message: typed[1]?.message ?? typed[0] };
  if (ok) return null;
  const msg = entries.find(([, e]) => !e?.type && typeof e?.message === "string");
  return msg ? { code: msg[0], message: msg[1].message } : null;
}

/** A failure of the connection itself (no answer of uuCourseKit at all): undici's "fetch failed" with its cause, a timeout. */
export function isNetworkError(e) {
  if (!e || e instanceof CourseKitError) return false;
  return e.name === "TimeoutError" || e.name === "AbortError" || (e instanceof TypeError && /fetch failed|network|socket/i.test(String(e.message))) || /^(ECONNRESET|ECONNREFUSED|ETIMEDOUT|EPIPE|ENOTFOUND|EAI_AGAIN|UND_ERR_\w+)$/.test(String(e.code ?? e.cause?.code ?? ""));
}

/**
 * A command that may be sent again when the connection broke before an answer: not a create (it could make the entity twice) nor a
 * delete (the second one would not find it). An upload sent twice leaves one more file in the attachments, nothing worse.
 */
const resendable = (method, cmd) => method === "GET" || !/(createToBid|deleteByBidAndOid)$/.test(cmd);

export function createCourseKitClient({ baseUri, token, fetch: rawFetch = globalThis.fetch, timeout = 60000, retryDelays = [1000, 4000, 10000] }) {
  if (!/^https:\/\/[^/]+\/uu-coursekit-maing02\/(?:\d+-)?[0-9a-f]{32}$/i.test(baseUri)) throw new Error(`Not a uuCourseKit g02 base URI: ${baseUri}`);

  /** fetch that tries again after a broken connection (a long publish meets one now and then); `init()` builds the request each time (a fresh token, signal). */
  async function fetch(url, init, { method = "GET", cmd = "" } = {}) {
    for (let attempt = 0; ; attempt++) {
      try { return await rawFetch(url, await init()); } catch (e) {
        if (!isNetworkError(e)) throw e;
        if (attempt >= retryDelays.length || !resendable(method, cmd)) {
          const why = e.cause?.code ?? e.cause?.message ?? e.name ?? "";
          throw new CourseKitError(`${cmd || url}: ${tr(`spojení s uuCourseKit se přerušilo${why ? ` (${why})` : ""}. Zkuste publikovat znovu, naváže se.`, `the connection to uuCourseKit broke${why ? ` (${why})` : ""}. Publish again, it continues.`)}`, { cmd, code: "network" });
        }
        await new Promise((r) => setTimeout(r, retryDelays[attempt]));
      }
    }
  }

  async function call(method, cmd, dtoIn = {}) {
    const qs = method === "GET" ? `?${new URLSearchParams(Object.entries(dtoIn).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)]))}` : "";
    const res = await fetch(`${baseUri}/${cmd}${qs}`, async () => ({
      method,
      headers: { Authorization: `Bearer ${await token()}`, Accept: "application/json", ...(method === "GET" ? {} : { "Content-Type": "application/json" }) },
      ...(method === "GET" ? {} : { body: JSON.stringify(dtoIn) }),
      signal: AbortSignal.timeout(timeout),
    }), { method, cmd });
    let body = {};
    try { body = await res.json(); } catch { /* no JSON */ }
    const err = firstError(body.uuAppErrorMap, { ok: res.ok });
    if (!res.ok || err) {
      const msg = err?.message || `HTTP ${res.status}`;
      throw new CourseKitError(`${cmd}: ${msg}`, { cmd, status: res.status, code: err?.code, errorMap: body.uuAppErrorMap });
    }
    return body;
  }

  const get = (cmd, params) => call("GET", cmd, params);
  const post = (cmd, dtoIn) => call("POST", cmd, dtoIn);

  /** All items of a paged list command. */
  async function listAll(cmd, params, pageSize = 1000) {
    const items = [];
    for (let pageIndex = 0; ; pageIndex++) {
      const r = await get(cmd, { ...params, pageIndex, pageSize });
      items.push(...(r.itemList ?? []));
      const total = r.pageInfo?.total ?? items.length;
      if (items.length >= total || !(r.itemList ?? []).length) return items;
    }
  }

  /** A binary (image) of the course: same host as the course → with the token, else public. Returns { type, data: Buffer }. */
  async function getBinary(url) {
    const sameApp = String(url).startsWith(`${baseUri}/`);
    const res = await fetch(url, async () => ({ headers: sameApp ? { Authorization: `Bearer ${await token()}` } : {}, signal: AbortSignal.timeout(timeout) }));
    if (!res.ok) throw new CourseKitError(`HTTP ${res.status} for ${url}`, { status: res.status });
    return { type: (res.headers.get("content-type") || "").split(";")[0], data: Buffer.from(await res.arrayBuffer()) };
  }

  /** A command with a file (multipart, as uu_appg01 AppClient sends it): binary = { name, type, data: Buffer, field }. */
  async function postFile(cmd, dtoIn, binary) {
    const { body, contentType } = ebcClient.multipart(dtoIn, binary);
    const res = await fetch(`${baseUri}/${cmd}`, async () => ({ method: "POST", headers: { Authorization: `Bearer ${await token()}`, Accept: "application/json", "Content-Type": contentType }, body, signal: AbortSignal.timeout(timeout * 2) }), { method: "POST", cmd });
    let out = {};
    try { out = await res.json(); } catch { /* no JSON */ }
    const err = firstError(out.uuAppErrorMap, { ok: res.ok });
    if (!res.ok || err) throw new CourseKitError(`${cmd}: ${err?.message || `HTTP ${res.status}`}`, { cmd, status: res.status, code: err?.code, errorMap: out.uuAppErrorMap });
    return out;
  }

  return {
    baseUri, get, post, postFile, listAll, getBinary,
    /** A file of an entity (an image of an answer, of a topic): uuEbc of the entity. Returns { type, data }. */
    getEntityFile: (kind, bid, oid, fileOid) => getBinary(`${baseUri}/${kind}/ebc/file/getDataByBidAndOid?${new URLSearchParams({ bid, oid, "uuEbcData.fileOid": fileOid })}`),
    /** The attachments collection (uuEbc) of an entity, where uuCourseKit keeps the pictures of its texts. */
    async attachmentsOf(kind, bid, oid) {
      const r = await get(`${kind}/getByBidAndOid`, { bid, oid });
      const d = r?.data ?? r, ebc = d?.uuEbcData ?? {};
      const collectionOid = ebc.uuBbAttachmentsCollectionOid ?? ebc.attachmentsCollectionOid ?? null;
      if (!collectionOid) throw new CourseKitError(`${kind} ${oid} has no attachments collection in uuCourseKit.`, { cmd: `${kind}/getByBidAndOid` });
      return collectionOid;
    },
    /** Uploads a file into the attachments of an entity (uuEbc, as its editor in uuCourseKit does): image = { name, type, data }. Returns the file oid. */
    async uploadEntityFile(kind, bid, oid, collectionOid, image) {
      const r = await postFile(`${kind}/ebc/collection/createFileToBid`, { bid, oid, uuEbcData: { collectionOid, name: image.name } }, { ...image, field: "uuEbcData.data" });
      const f = r?.createdFile ?? r?.data?.createdFile ?? r?.file ?? r?.data ?? r;
      const fileOid = f?.oid ?? f?.fileOid ?? null;
      if (!fileOid) throw new CourseKitError(`${kind}/ebc/collection/createFileToBid did not return the oid of the file.`, { cmd: `${kind}/ebc/collection/createFileToBid` });
      return fileOid;
    },
    /** Sets the image of an answer of a T04 / T05 question in one language: image = { name, type, data }. */
    addQuestionImage: (bid, oid, { language, index, desc, image }) => postFile("question/addImageByBidAndOid", { bid, oid, language, index, ...(desc ? { desc } : {}) }, { ...image, field: "image" }),
    /** The logo of the course as set in its Visual settings: { title, subtitle, imageUri, spec, background: { from, to, direction } }. */
    getLogo: () => get("sys/uuAppWorkspace/productInfo/getLogo"),
    /** Saves the Visual settings of the course (only the changed fields; a removed one as null), as VisualSettingsModal of Plus4U does. */
    setLogo: (dtoIn) => post("sys/uuAppWorkspace/productInfo/setLogo", dtoIn),
    /** A picture generated from the logo (type "social" | "icon"), as PNG; uuCourseKit keeps it for the language "en". */
    setProductLogo: (type, png) => postFile("sys/uuAppWorkspace/productLogo/set", { type, language: "en" }, { name: `${type}.png`, type: "image/png", data: png, field: "logo" }),
    /** A file of the branch (the background pictures of fullBackgroundImageMap / dimmedBackgroundImageMap), as uuStudyEngine reads it. */
    getBranchFile: (bid, fileOid) => getBinary(`${baseUri}/branch/ebc/file/getDataByOid?${new URLSearchParams({ oid: bid, "uuEbcData.fileOid": fileOid })}`),
    loadBranch: (bid) => get("branch/load", { id: bid }),
    /** The sources of the course (Zdroje): the uuEcc document of the branch (courseSources.mjs). */
    loadSourcesDocument: (oid, documentOid) => get("branch/ecc/document/loadByOid", { oid, "uuEccData.documentOid": documentOid }),
    loadStructure: (bid) => get("branch/loadStructure", { id: bid }),
    loadLessonContent: (bid, oid) => get("lesson/loadContentByBidAndOid", { bid, oid, full: true }),
    listTests: (bid) => listAll("test/listByBid", { bid }),
  };
}
