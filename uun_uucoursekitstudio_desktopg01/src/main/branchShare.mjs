// Sharing the studio data of a course with other authors through the attachments (uuEbc) of its branch in uuCourseKit, as uu5Mock Studio
// shares a project through the attachments of its document (mkSync.mjs). The course content itself is in uuCourseKit already; what only
// the studio has travels as files of the branch:
//   ckstudio-data-<bid>    <course>.ckstudio.zip  the course rules, the study materials (sources/), the check (audit.json, personas.json)
//                                                 the review marks (review.json) and the comments on the course (notes.json)
//   ckstudio-rules-<bid>   rules.md               the rules again, readable without the app (upload only)
// A remote zip that changed since the last sync of this project (its binaryCode differs from the one kept in .studio/share.json) is a
// conflict: reported, replaced only with `force`. A download first zips the current shared data into .studio/backups/; the check and the
// review marks are merged with the local ones (shareMerge.mjs: findings, comments and marks of both authors), the rest is replaced.
import { readdir, readFile, writeFile, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import JSZip from "jszip";
import { createEbcClient } from "@uun/uustudio-core/ebcClient";
import { STUDIO_DIR, RULES_FILE } from "./courseStore.mjs";
import { isDeepStrictEqual } from "node:util";
import { MERGED } from "./shareMerge.mjs";

export const SHARE_FILE = path.join(STUDIO_DIR, "share.json");
export const BACKUP_DIR = path.join(STUDIO_DIR, "backups");
const MAX_ZIP = 100 * 1024 * 1024;
/** What is shared: single files and whole folders (relative, with /). */
const SHARED_FILES = [RULES_FILE, ".studio/audit.json", ".studio/personas.json", ".studio/review.json", ".studio/notes.json"];
const SHARED_DIRS = ["sources"];

export const dataKey = (bid) => `ckstudio-data-${bid}`;
export const rulesKey = (bid) => `ckstudio-rules-${bid}`;
export const hash = (buf) => createHash("sha1").update(buf).digest("hex");

const posix = (p) => p.split(path.sep).join("/");
async function walk(dir, rel) {
  const out = [];
  let entries = [];
  try { entries = await readdir(path.join(dir, rel), { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const r = `${rel}/${e.name}`;
    if (e.name === ".DS_Store") continue;
    if (e.isDirectory()) out.push(...await walk(dir, r)); else if (e.isFile()) out.push(r);
  }
  return out;
}

/** The files of the project that are shared: [rel] (sorted). */
export async function sharedFiles(dir) {
  const out = [];
  for (const f of SHARED_FILES) { try { await readFile(path.join(dir, f)); out.push(posix(f)); } catch { /* not there */ } }
  for (const d of SHARED_DIRS) out.push(...await walk(dir, d));
  return out.sort();
}

/** A file name inside a zip that belongs to the shared data (and cannot leave the project folder). */
export function sharedRel(name) {
  const p = String(name).replace(/\\/g, "/");
  if (!p || p.endsWith("/") || p.startsWith("/") || /^[a-zA-Z]:/.test(p) || p.split("/").some((s) => s === ".." || s === "" || s === ".")) return null;
  return SHARED_FILES.map(posix).includes(p) || SHARED_DIRS.some((d) => p.startsWith(`${d}/`)) ? p : null;
}

/** The zip of the shared data: the same data gives the same bytes (fixed dates), so an unchanged project is not uploaded again. */
export async function zipShared(dir) {
  const zip = new JSZip(), date = new Date("2020-01-01T00:00:00Z");
  for (const rel of await sharedFiles(dir)) zip.file(rel, await readFile(path.join(dir, rel)), { date, binary: true, createFolders: false }); // no folder entries: JSZip dates them now
  const buf = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } });
  if (buf.length > MAX_ZIP) throw new Error(`The shared data has ${Math.round(buf.length / 1048576)} MB, more than ${MAX_ZIP / 1048576} MB.`);
  return buf;
}

/**
 * Writes a downloaded zip over the shared data: its files replace the local ones, except the check and the review marks, which are merged
 * with the local ones (MERGED); shared files it does not have are removed (the merged ones stay). { files: [rel], merged: [rel] } where
 * `merged` lists the files whose local version added something to the downloaded one.
 */
export async function applyShared(dir, buf) {
  const zip = await JSZip.loadAsync(buf);
  const wanted = new Set(), merged = [];
  for (const [name, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    const rel = sharedRel(name);
    if (!rel) continue;
    wanted.add(rel);
    const file = path.join(dir, rel);
    let data = await entry.async("nodebuffer");
    if (MERGED[rel]) {
      const local = await readFile(file, "utf8").then(JSON.parse, () => null);
      let remote = null;
      try { remote = JSON.parse(data.toString("utf8")); } catch { /* a broken file: the local one stays */ }
      if (local && remote) { const m = MERGED[rel](local, remote); if (!isDeepStrictEqual(m, remote)) { data = Buffer.from(JSON.stringify(m, null, 2)); merged.push(rel); } }
      else if (local && !remote) continue;
    }
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
  }
  for (const rel of await sharedFiles(dir)) if (!wanted.has(rel) && !MERGED[rel]) await rm(path.join(dir, rel), { force: true });
  return { files: [...wanted], merged };
}

/**
 * A hash of the shared files that a download replaces (rules, materials), without the merged ones (check, review marks): what the author
 * would lose. Kept with every sync, so a later download knows whether they changed here since.
 */
export async function plainHash(dir) {
  const h = createHash("sha1");
  for (const rel of (await sharedFiles(dir)).filter((r) => !MERGED[r]).sort()) h.update(rel).update("\0").update(await readFile(path.join(dir, rel))).update("\0");
  return h.digest("hex");
}

export async function readShare(dir) { try { return JSON.parse(await readFile(path.join(dir, SHARE_FILE), "utf8")); } catch { return {}; } }
async function writeShare(dir, s) { await mkdir(path.join(dir, STUDIO_DIR), { recursive: true }); await writeFile(path.join(dir, SHARE_FILE), JSON.stringify(s, null, 2)); }

/**
 * The attachments of a branch: `branch/ebc/...` with the app's Plus4U token. The branch goes as both `oid` and `id` (uuApp only warns
 * about a key it does not use). The collection is the branch's attachments collection (uuEbcData of `branch/load`).
 */
export function branchEbc({ baseUri, bid, token, fetch = globalThis.fetch }) {
  const ebc = createEbcClient({ baseUri, entity: "branch", token, fetch });
  let target = null; // { who: { oid, id }, collectionOid }
  /** The branch (its oid from branch/load; on master it equals the bid) and its attachments collection. */
  async function load() {
    if (target) return target;
    const headers = { authorization: `Bearer ${await token()}`, accept: "application/json" };
    const res = await fetch(`${baseUri.replace(/\/+$/, "")}/branch/load?id=${encodeURIComponent(bid)}`, { headers, signal: AbortSignal.timeout(60000) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`branch/load: ${Object.values(body?.uuAppErrorMap ?? {})[0]?.message ?? `HTTP ${res.status}`}`);
    const d = body?.data ?? body;
    const who = { oid: d?.oid ?? bid, id: bid };
    let collectionOid = d?.uuEbcData?.uuBbAttachmentsCollectionOid ?? d?.branchConfig?.data?.uuEbcData?.uuBbAttachmentsCollectionOid ?? null;
    if (!collectionOid) {
      const list = await ebc.call("collection/list", { dtoIn: who }).catch(() => null);
      collectionOid = (list?.itemList ?? []).find((c) => /attach/i.test(`${c.code ?? ""} ${c.name ?? ""} ${c.type ?? ""}`))?.oid ?? null;
    }
    if (!collectionOid) throw new Error("The course branch has no attachments in uuCourseKit (no uuEbc collection).");
    return (target = { who, collectionOid });
  }
  // uuCourseKit has the file commands of uuEbc under their …ByOid names (file/updateDataByOid); a server with only the newer names
  // (file/updateData) answers that the path does not exist, so that one is tried then
  const missing = (e) => e?.status === 404 || /does not exist|not found/i.test(String(e?.message ?? ""));
  async function fileCmd(cmd, other, opts) {
    try { return await ebc.call(cmd, opts); } catch (e) { if (!missing(e)) throw e; return ebc.call(other, opts); }
  }
  return {
    load,
    async files() {
      const { who, collectionOid } = await load(), all = [];
      for (let pageIndex = 0; pageIndex < 20; pageIndex++) {
        const r = await ebc.call("collection/listFiles", { dtoIn: { ...who, uuEbcData: { collectionOid, pageInfo: { pageIndex, pageSize: 1000 } } } });
        all.push(...(r.itemList ?? []));
        if (all.length >= (r.pageInfo?.total ?? all.length) || !(r.itemList ?? []).length) break;
      }
      return new Map(all.filter((f) => f.searchKey && !f.sys?.trashed).map((f) => [f.searchKey, f]));
    },
    async getData(fileOid) { const { who } = await load(); return fileCmd("file/getDataByOid", "file/getData", { dtoIn: { ...who, uuEbcData: { fileOid } }, raw: true }); },
    async create({ searchKey, name }, binary) { const { who, collectionOid } = await load(); return ebc.call("collection/createFile", { method: "POST", dtoIn: { ...who, uuEbcData: { collectionOid, searchKey, name } }, binary }); },
    async update({ fileOid, name }, binary) { const { who } = await load(); return fileCmd("file/updateDataByOid", "file/updateData", { method: "POST", dtoIn: { ...who, uuEbcData: { fileOid, name } }, binary }); },
  };
}

const record = (f) => ({ fileOid: f.oid, binaryCode: f.binaryCode ?? null, mts: f.binaryMts ?? f.sys?.mts ?? null, syncedAt: new Date().toISOString() });
const who = (f) => ({ name: f.name ?? null, mts: f.binaryMts ?? f.sys?.mts ?? null, uuIdentity: f.sys?.uuIdentity ?? f.uuIdentity ?? null, size: f.size ?? null });
/**
 * The zip in the branch is the one this project last synced: the same binaryCode, or (uuEbc may report another binaryCode for the same
 * upload, e.g. when the listing right after the upload was not current yet) the same time of the upload.
 */
const sameAs = (f, k) => {
  if (!f || !k) return false;
  if (f.binaryCode === k.binaryCode) return true;
  const a = Date.parse(f.binaryMts ?? f.sys?.mts ?? ""), b = Date.parse(k.mts ?? "");
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 2000; // the answer of the upload and the listing may differ in ms
};
const slug = (s) => String(s || "kurz").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 50) || "kurz";

/**
 * Where the shared data stands: { remote: { name, mts, uuIdentity, size } | null, local: { files, changed }, synced, newer, dismissed }.
 * `newer`: the branch has a zip this project has not taken (someone else uploaded) and the author has not dismissed it.
 */
export async function shareState(dir, ebc, bid) {
  const [files, kept] = await Promise.all([ebc.files(), readShare(dir)]);
  const remote = files.get(dataKey(bid)) ?? null, k = kept[dataKey(bid)];
  const localFiles = await sharedFiles(dir);
  const changed = !k?.local || k.local !== hash(await zipShared(dir));
  const synced = sameAs(remote, k), newer = Boolean(remote && !synced);
  // the same upload under another binaryCode: remember the code the branch reports now
  if (synced && remote.binaryCode && remote.binaryCode !== k.binaryCode) await writeShare(dir, { ...kept, [dataKey(bid)]: { ...k, binaryCode: remote.binaryCode } }).catch(() => {});
  return { remote: remote ? who(remote) : null, local: { files: localFiles.length, changed }, synced, newer, dismissed: Boolean(newer && kept.dismissed === remote.binaryCode) };
}

/**
 * Uploads the shared data (only what changed). { ok, uploaded: [name], unchanged } or { conflict: { name, mts, uuIdentity } } when the zip in
 * the branch changed since the last sync of this project and `force` is not set.
 */
export async function uploadShared(dir, ebc, { bid, courseName = "", force = false } = {}) {
  const files = await ebc.files(), kept = await readShare(dir);
  const zKey = dataKey(bid), remote = files.get(zKey);
  if (!force && remote && !sameAs(remote, kept[zKey])) return { conflict: who(remote) };
  const items = [{ key: zKey, name: `${slug(courseName)}.ckstudio.zip`, type: "application/zip", data: await zipShared(dir) }];
  const rules = await readFile(path.join(dir, RULES_FILE)).catch(() => null);
  if (rules?.length) items.push({ key: rulesKey(bid), name: "rules.md", type: "text/markdown", data: rules });
  const uploaded = [], next = { ...kept };
  for (const it of items) {
    const r = files.get(it.key), local = hash(it.data);
    if (r && sameAs(r, kept[it.key]) && kept[it.key]?.local === local) continue; // the same on both sides
    const binary = { data: it.data, name: it.name, type: it.type };
    const out = r ? await ebc.update({ fileOid: r.oid, name: it.name }, binary) : await ebc.create({ searchKey: it.key, name: it.name }, binary);
    const f = out?.createdFile ?? out?.updatedFile ?? out?.file ?? out;
    next[it.key] = { ...record({ ...r, ...f }), size: it.data.length, local, ...(it.key === zKey ? { plain: await plainHash(dir) } : {}) };
    uploaded.push(it.name);
  }
  // the answer of create/update may not carry the new binaryCode: take it from the branch, so this project does not see its own upload as newer
  if (uploaded.length) {
    const now = await ebc.files().catch(() => null);
    for (const it of items) { const f = now?.get(it.key); if (f && next[it.key]) Object.assign(next[it.key], { fileOid: f.oid, binaryCode: f.binaryCode ?? next[it.key].binaryCode, mts: f.binaryMts ?? f.sys?.mts ?? next[it.key].mts }); }
  }
  delete next.dismissed;
  await writeShare(dir, next);
  return { ok: true, uploaded, unchanged: !uploaded.length };
}

/** Downloads the shared data from the branch over the project (after a backup). { ok, files, backup } | { missing } | { conflict }. */
export async function downloadShared(dir, ebc, { bid, force = false } = {}) {
  const files = await ebc.files(), kept = await readShare(dir);
  const zKey = dataKey(bid), remote = files.get(zKey);
  if (!remote) return { missing: true };
  const k = kept[zKey];
  // the local data changed since the last sync and the branch has the same zip as then: a download would only lose local work
  if (!force && k && sameAs(remote, k) && k.local && k.local !== hash(await zipShared(dir))) return { conflict: { localChanged: true, ...who(remote) } };
  const { data } = await ebc.getData(remote.oid);
  if (!data?.length) throw new Error("The shared data in the branch is empty.");
  let backup = null;
  if ((await sharedFiles(dir)).length) {
    await mkdir(path.join(dir, BACKUP_DIR), { recursive: true });
    backup = posix(path.join(BACKUP_DIR, `before-share-download-${new Date().toISOString().replace(/[:.]/g, "-")}.zip`));
    await writeFile(path.join(dir, backup), await zipShared(dir));
  }
  const written = await applyShared(dir, data);
  // what was merged in from this project is not in the branch yet: the project then shows local changes to upload
  const next = { ...kept, [zKey]: { ...record(remote), size: data.length, local: written.merged.length ? hash(data) : hash(await zipShared(dir)), plain: await plainHash(dir) } };
  delete next.dismissed;
  await writeShare(dir, next);
  return { ok: true, files: written.files.length, merged: written.merged, backup, from: who(remote) };
}

/**
 * After a download of the course: takes the shared data of the branch when that loses nothing here, i.e. the branch has data this project
 * has not taken and the rules and materials did not change here since the last sync (or there are none; the check and the review marks merge). { taken: { files, merged, from } } | { ask: true }
 * (the branch is newer but local data changed or was never synced: the author decides) | { none: true }.
 */
export async function autoTakeShared(dir, ebc, bid) {
  const st = await shareState(dir, ebc, bid);
  if (!st.newer) return { none: true };
  // the check and the review marks merge, nothing is lost there; the rules and materials are replaced: only when they did not change here
  const k = (await readShare(dir))[dataKey(bid)];
  const lose = k?.plain ? k.plain !== (await plainHash(dir)) : Boolean(st.local.files && st.local.changed);
  if (lose) return { ask: true };
  const r = await downloadShared(dir, ebc, { bid });
  return r.ok ? { taken: { files: r.files, merged: r.merged, from: r.from } } : r.conflict ? { ask: true } : { none: true };
}

/** The author does not want the shared data the branch has now (the offer comes back when someone uploads again). */
export async function dismissShared(dir, ebc, bid) {
  const remote = (await ebc.files()).get(dataKey(bid));
  if (remote) await writeShare(dir, { ...(await readShare(dir)), dismissed: remote.binaryCode });
  return true;
}
