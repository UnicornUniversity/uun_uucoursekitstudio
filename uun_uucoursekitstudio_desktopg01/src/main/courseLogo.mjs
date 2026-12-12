// The logo of a course (Visual settings in uuCourseKit, sys/uuAppWorkspace/productInfo): the state of uuCourseKit in .studio/logo.json
// (the whole dtoOut of getLogo and the picture, for the tile offline) and the edits of the author in .studio/logo.local.json (only the
// changed editable fields; null = removed). The logo shown is the two merged; publishing sends the difference (publishLogo.mjs).
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { writeJson, STUDIO_DIR } from "./courseStore.mjs";

const EXT = { "image/svg+xml": "svg", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const MAX_IMAGE = 2 * 1024 * 1024;
/** What getLogo returns and the app keeps. */
export const FIELDS = ["title", "subtitle", "titleLogoUri", "textBackground", "spec", "primaryColor", "background", "imageUri", "imagePlacement", "companyLogoUri", "backgroundUri", "backgroundSize", "backgroundAlignment", "typeMap"];
/** What the app edits (the tab Basic of Visual settings); the rest is only read and never sent. */
export const EDITABLE = ["title", "subtitle", "textBackground", "background", "imageUri", "imagePlacement", "companyLogoUri"];

const serverFile = (dir) => path.join(dir, STUDIO_DIR, "logo.json");
const localFile = (dir) => path.join(dir, STUDIO_DIR, "logo.local.json");
const readJsonOr = async (f) => { try { return JSON.parse(await readFile(f, "utf8")); } catch { return null; } };

/** A value for comparing: "" and empty objects are null, the keys of an object sorted, empty texts of an LSI left out. */
function norm(v) {
  if (v == null || v === "") return null;
  if (Array.isArray(v)) return v.map(norm);
  if (typeof v === "object") {
    const e = Object.keys(v).sort().map((k) => [k, norm(v[k])]).filter(([, x]) => x != null);
    return e.length ? Object.fromEntries(e) : null;
  }
  return v;
}
export const sameValue = (a, b) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));

/** The logo shown: uuCourseKit with the edits on top (null removes the field). */
export function mergeLogo(server, local) {
  const out = { ...(server ?? {}) };
  for (const [k, v] of Object.entries(local ?? {})) { if (v == null) delete out[k]; else out[k] = v; }
  return out;
}
/** The editable fields the edits change. */
export const diffFields = (server, local) => Object.keys(local ?? {}).filter((k) => EDITABLE.includes(k) && !sameValue(local[k], server?.[k]));

export async function saveLogo(dir, client) {
  const info = await client.getLogo();
  const logo = Object.fromEntries(FIELDS.filter((k) => info?.[k] !== undefined).map((k) => [k, info[k]]));
  logo.image = null;
  if (info?.imageUri) {
    try {
      const img = await client.getBinary(info.imageUri);
      const ext = EXT[img.type];
      if (ext && img.data.length <= MAX_IMAGE) {
        await writeFile(path.join(dir, STUDIO_DIR, `logo.${ext}`), img.data);
        logo.image = `logo.${ext}`;
      }
    } catch { /* the tile is drawn without the picture */ }
  }
  await writeJson(serverFile(dir), logo);
  return logo;
}

export const readServerLogo = (dir) => readJsonOr(serverFile(dir));
/** Replaces the copy of uuCourseKit (after a setLogo: what was sent, until the next download). */
export const writeServerLogo = (dir, logo) => writeJson(serverFile(dir), logo);
export const readLocalLogo = (dir) => readJsonOr(localFile(dir));

async function writeLocal(dir, server, local) {
  const keep = Object.fromEntries(diffFields(server, local).map((k) => [k, local[k] ?? null]));
  if (Object.keys(keep).length) await writeJson(localFile(dir), keep);
  else await rm(localFile(dir), { force: true });
}

// The writers of logo.local.json read, change and write it: one at a time per course, so a debounced edit of the card and a picture
// generated meanwhile (or a prune after publish) never overwrite each other.
const queues = new Map();
function serial(dir, fn) {
  const key = path.resolve(String(dir));
  const next = (queues.get(key) ?? Promise.resolve()).then(fn, fn);
  const done = next.catch(() => {}).finally(() => { if (queues.get(key) === done) queues.delete(key); });
  queues.set(key, done);
  return next;
}

/** Saves an edit of the author (only the editable fields); a field set back to the value of uuCourseKit stops being an edit. */
export const setLogoLocal = (dir, patch) => serial(dir, async () => {
  const server = await readServerLogo(dir), local = { ...((await readLocalLogo(dir)) ?? {}) };
  for (const k of EDITABLE) if (patch && k in patch) local[k] = patch[k] ?? null;
  await writeLocal(dir, server, local);
  return readLogo(dir);
});
/** After a download: the edits that uuCourseKit has now too stop being edits. */
export const pruneLogoLocal = (dir) => serial(dir, async () => {
  const local = await readLocalLogo(dir);
  if (local) await writeLocal(dir, await readServerLogo(dir), local);
});
export const discardLogoLocal = (dir) => serial(dir, () => rm(localFile(dir), { force: true }));

/** What publishing sends: { fields, dtoIn } (a removed field as null), or null when nothing waits. */
export async function logoChanges(dir) {
  const server = await readServerLogo(dir), local = await readLocalLogo(dir);
  const fields = diffFields(server, local);
  return fields.length ? { fields, dtoIn: Object.fromEntries(fields.map((k) => [k, local[k] ?? null])) } : null;
}

/** The fields edited here that changed in uuCourseKit between two downloads (the edit wins, the author is told). */
export function logoConflict(prevServer, server, local) {
  if (!prevServer || !local) return [];
  return diffFields(server, local).filter((k) => !sameValue(prevServer[k], server?.[k]));
}

/** The logo for the window: merged, the picture as a data URL when it is the downloaded one, else its address. */
export async function readLogo(dir) {
  const server = await readServerLogo(dir);
  if (!server) return null;
  const local = await readLocalLogo(dir), logo = mergeLogo(server, local);
  let imageUrl = null;
  if (logo.imageUri && logo.imageUri === server.imageUri && server.image && /^logo\.(svg|png|jpg|webp|gif)$/.test(server.image)) {
    const data = await readFile(path.join(dir, STUDIO_DIR, server.image)).catch(() => null);
    const type = Object.entries(EXT).find(([, e]) => server.image.endsWith(`.${e}`))?.[0];
    if (data && type) imageUrl = `data:${type};base64,${data.toString("base64")}`;
  }
  // an address, or a picture generated here (logoPicture.mjs: a data URL kept in the edit until publish)
  if (!imageUrl && logo.imageUri && (/^https:\/\//.test(logo.imageUri) || /^data:image\/(png|jpeg|webp|gif|svg\+xml)[;,]/.test(logo.imageUri))) imageUrl = logo.imageUri;
  const { image, ...fields } = logo; // eslint-disable-line no-unused-vars
  return { ...fields, imageUrl, pending: diffFields(server, local) };
}

export const removeLogo = (dir) => Promise.all([rm(serverFile(dir), { force: true }), discardLogoLocal(dir)]);
