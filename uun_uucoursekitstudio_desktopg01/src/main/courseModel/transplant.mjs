// The content of another course (from its backup) put into the course of this project: every block, topic, lesson, card, question
// and test of the source gets a new local id (local:…), so the next publish creates it in the linked branch, and the entities the
// course has now are left out, so the publish deletes them there. The link, the name and the title of the course stay; the settings
// tied to the branch (logo, backgrounds, uuFls) stay too. Pictures of the source in uuCourseKit (they belong to its branch) become
// pictures of the course (assets/…) when the backup has them, so the publish uploads them into the new entities.
import { ENTITY_KINDS } from "./normalize.mjs";
import { newLocalId } from "./edit.mjs";

/** Fields of the course that belong to its branch, not to its content: kept from the course the content goes into. */
export const KEEP_OF_TARGET = ["oid", "name", "title", "logoList", "fullBackgroundImageMap", "dimmedBackgroundImageMap", "backgroundFile", "studyReportBackgroundImageData", "uuFlsBaseUri", "uuFlsProductKey"];
/** What a download adds to an entity and a new entity must not carry (it is of the source branch). */
const REMOTE_ONLY = ["id", "awid", "sys", "artifactId", "uuEbcData", "uuEccData", "commitTs", "rev"];
// the address of a picture in the uuEbc of an entity, as uuCourseKit writes it into a uu5string (any host, any escaping of "&")
const FILE_URL = /https?:\/\/[^"'\s\\<>)]*?\/(?:knowledgeCard|question|lesson|topic|block|test)\/ebc\/file\/get(?:Thumbnail)?DataByBidAndOid\?[^"'\s\\<>)]*/g;
const FILE_OID = /uuEbcData\.fileOid=([0-9a-f]{24})/i;

/** Every string of `v` that is a key of `ids` replaced by its value (oids are whole strings in references, never parts of texts). */
function swapRefs(v, ids) {
  if (typeof v === "string") return ids[v] ?? v;
  if (Array.isArray(v)) return v.map((x) => swapRefs(x, ids));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swapRefs(x, ids)]));
  return v;
}

/** Each string of `v` with `f` applied (async), the structure kept. */
async function mapStrings(v, f) {
  if (typeof v === "string") return f(v);
  if (Array.isArray(v)) return Promise.all(v.map((x) => mapStrings(x, f)));
  if (v && typeof v === "object") return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await mapStrings(x, f)])));
  return v;
}

/**
 * src: the model of the backup; target: the model of the course now. imageFor(fileOid, label) → "assets/…" | null (the picture is not
 * in the backup). → { model, ids: { oldOid: "local:…" }, pictures: { converted, missing } }.
 */
export async function transplant(src, target, { imageFor = async () => null } = {}) {
  if (!src?.course) throw new Error("The backup has no course settings.");
  if (!target?.course?.oid) throw new Error("The course has no settings: download it from uuCourseKit first.");
  const pictures = { converted: 0, missing: 0 };
  const seen = new Map(); // fileOid → assets/… | null: a picture used twice is one file
  const picture = async (fileOid, label) => {
    if (!seen.has(fileOid)) seen.set(fileOid, await imageFor(fileOid, label));
    const rel = seen.get(fileOid);
    if (rel) pictures.converted++; else pictures.missing++;
    return rel;
  };
  const label = (e) => (e?.name && typeof e.name === "object" ? Object.values(e.name).find(Boolean) : e?.name) || "picture";

  const ids = {};
  for (const kind of ENTITY_KINDS) for (const oid of Object.keys(src[kind] ?? {})) ids[oid] = newLocalId();

  const model = { course: null };
  for (const kind of ENTITY_KINDS) {
    model[kind] = {};
    for (const e0 of Object.values(src[kind] ?? {})) {
      let e = { ...e0 };
      for (const k of REMOTE_ONLY) delete e[k];
      // pictures in the texts: the address in the source branch → a picture of the course; one not in the backup keeps its address
      e = await mapStrings(e, (s) => (s.includes("DataByBidAndOid") ? replaceAsync(s, FILE_URL, async (url) => {
        const f = url.replace(/&amp;/g, "&").match(FILE_OID)?.[1];
        return (f && (await picture(f, label(e0)))) || url;
      }) : s));
      // the picture of a topic, the pictures of answers (T04 / T05)
      if (kind === "topic" && typeof e.imageOid === "string") {
        const rel = await picture(e.imageOid, label(e0));
        delete e.imageOid;
        if (rel) e.image = rel;
      }
      if (kind === "question" && Array.isArray(e.answerList)) {
        e.answerList = await Promise.all(e.answerList.map(async (a) => {
          if (!a || typeof a !== "object" || Array.isArray(a) || !("imageOid" in a)) return a;
          const { imageOid, ...rest } = a, files = {};
          const map = typeof imageOid === "string" ? Object.fromEntries((src.course.languages?.length ? src.course.languages : ["cs"]).map((l) => [l, imageOid])) : imageOid ?? {};
          for (const [l, f] of Object.entries(map)) { if (typeof f === "string" && f) { const rel = await picture(f, label(e0)); if (rel) files[l] = rel; } }
          return { ...rest, imageOid: null, ...(Object.keys(files).length ? { imageFile: { ...(rest.imageFile ?? {}), ...files } } : {}) };
        }));
      }
      e = swapRefs(e, ids);
      model[kind][e.oid] = e;
    }
  }

  const course = swapRefs({ ...src.course }, ids);
  for (const k of REMOTE_ONLY) delete course[k];
  for (const k of KEEP_OF_TARGET) { if (k in target.course) course[k] = target.course[k]; else delete course[k]; }
  model.course = course;
  return { model, ids, pictures };
}

async function replaceAsync(s, re, f) {
  const parts = [];
  let last = 0;
  for (const m of s.matchAll(re)) { parts.push(s.slice(last, m.index), await f(m[0])); last = m.index + m[0].length; }
  return parts.length ? parts.join("") + s.slice(last) : s;
}
