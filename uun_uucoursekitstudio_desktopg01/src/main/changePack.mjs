// Handing unpublished changes of a course to another author, who reviews and publishes them: a "change pack" in the attachments of the
// branch (ckstudio-changes-<bid>). The pack holds the changed entities (removed ones by their key), the hash each had in the base of the
// sender (the state of the last download) and the new pictures (assets/) they use. Taking it over is a three-way decision per item, as a
// publish compares (sync/publish.mjs): the receiver's item still as in the sender's base → the sender's version is written; already the
// same → nothing; changed on both sides → a conflict the receiver decides (mine | theirs). Only the items of the pack are written, after
// a snapshot; .studio/taken.json keeps what was taken (the review of changes, scope "taken").
// The logo of the course travels too (an edit of Visual settings not published yet, courseLogo.mjs): logo.json in the zip with the
// changed fields, manifest.logo { fields, base } with the values uuCourseKit had for them at the sender; outside manifest.items, so an
// older app reads the rest of the pack. Taken over it becomes the receiver's logo edit, which their publish sends.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { entityMap, hashOf, KINDS } from "./courseModel/normalize.mjs";
import { readModel, readRemote, writeEntity, deleteEntity, writeJson, STUDIO_DIR } from "./courseStore.mjs";
import { createSnapshot, readSnapshotModel } from "./snapshots.mjs";
import { baseSnapshotId, changeSet, TAKEN_FILE } from "./changes.mjs";
import { assetFile } from "./assets.mjs";
import { logoChanges, readServerLogo, readLocalLogo, mergeLogo, sameValue, setLogoLocal } from "./courseLogo.mjs";

export const LOGO_KEY = "logo";
const LOGO_NAME = { cs: "Logo kurzu", en: "Course logo" };
/** How many items a pack has: the entities and the logo. */
export const packCount = (manifest) => (manifest?.items?.length ?? 0) + (manifest?.logo ? 1 : 0);

export const packKey = (bid) => `ckstudio-changes-${bid}`;
export const PACKS_FILE = path.join(STUDIO_DIR, "packs.json"); // { uploaded, taken, dismissed: binaryCode } of the pack in the branch
const MAX = 100 * 1024 * 1024;
const fileOfKey = (key) => `entities/${key.replace(/\//g, "__").replace(/[^\w.-]/g, "_")}.json`;
const DATE = new Date("2020-01-01T00:00:00Z");

/** The new pictures an entity uses: "assets/…" paths in its JSON. */
const assetsOf = (e) => [...new Set((JSON.stringify(e ?? null).match(/assets\/[\w.-]+/g) ?? []))];

/** The pack of the unpublished changes of `dir`: { buf, manifest } — or null when there are none. */
export async function packChanges(dir, { from = null, note = "", now = new Date() } = {}) {
  const remote = await readRemote(dir), baseId = await baseSnapshotId(dir, remote);
  if (!baseId) throw new Error("The state of the last download is not known: download the course from uuCourseKit first.");
  const changes = changeSet(await readSnapshotModel(dir, baseId), await readModel(dir));
  const logo = await logoChanges(dir), logoServer = logo ? await readServerLogo(dir) : null;
  if (!changes.length && !logo) return null;
  const zip = new JSZip(), assets = new Set();
  const manifest = {
    kind: "uucoursekit-changes", version: 1, bid: remote.bid, at: now.toISOString(), from, note: String(note ?? "").slice(0, 4000), basePulledAt: remote.pulledAt,
    items: changes.map((c) => ({ key: c.key, change: c.change, name: c.name ?? null, base: remote.entities?.[c.key]?.hash ?? null })),
    ...(logo ? { logo: { fields: logo.fields, base: Object.fromEntries(logo.fields.map((k) => [k, logoServer?.[k] ?? null])) } } : {}),
  };
  if (logo) zip.file("logo.json", JSON.stringify(logo.dtoIn, null, 2), { date: DATE, createFolders: false });
  for (const c of changes) if (c.after) { zip.file(fileOfKey(c.key), JSON.stringify(c.after, null, 2), { date: DATE, createFolders: false }); for (const a of assetsOf(c.after)) assets.add(a); }
  for (const a of assets) { const data = await readFile(assetFile(dir, a)).catch(() => null); if (data) zip.file(a, data, { date: DATE, binary: true, createFolders: false }); }
  zip.file("manifest.json", JSON.stringify(manifest, null, 2), { date: DATE, createFolders: false });
  const buf = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } });
  if (buf.length > MAX) throw new Error(`The changes have ${Math.round(buf.length / 1048576)} MB, more than ${MAX / 1048576} MB.`);
  return { buf, manifest };
}

/** A pack read back: { manifest, entities: { key: entity }, assets: { rel: Buffer } }. */
export async function readPack(buf) {
  const zip = await JSZip.loadAsync(buf);
  const manifest = JSON.parse(await zip.file("manifest.json")?.async("string") ?? "null");
  if (manifest?.kind !== "uucoursekit-changes") throw new Error("This is not a pack of course changes.");
  const entities = {}, assets = {};
  for (const it of manifest.items ?? []) {
    const [kind] = it.key.split("/");
    if (!KINDS[kind]) throw new Error(`Unknown entity in the pack: ${it.key}`);
    const f = zip.file(fileOfKey(it.key));
    if (f) entities[it.key] = JSON.parse(await f.async("string"));
  }
  for (const [name, f] of Object.entries(zip.files)) if (!f.dir && /^assets\/[\w.-]+$/.test(name)) assets[name] = await f.async("nodebuffer");
  const logoFile = manifest.logo ? zip.file("logo.json") : null;
  const logo = logoFile ? JSON.parse(await logoFile.async("string")) : null;
  return { manifest, entities, assets, logo };
}

/** What taking the pack over would do, per item: { key, kind, name, change, action: "apply" | "same" | "conflict", mine, theirs }. */
export async function planTake(dir, pack) {
  const ents = entityMap(await readModel(dir));
  return (pack.manifest.items ?? []).map((it) => {
    const mine = ents[it.key] ?? null, theirs = pack.entities[it.key] ?? null;
    const mh = mine ? hashOf(mine) : null, th = theirs ? hashOf(theirs) : null;
    const action = mh === th ? "same" : mh === (it.base ?? null) ? "apply" : "conflict";
    return { key: it.key, kind: it.key.split("/")[0], name: it.name, change: it.change, action, mine, theirs };
  }).concat(pack.logo && pack.manifest.logo ? [await planLogo(dir, pack)] : []);
}

/** The logo of the pack against the receiver's logo (uuCourseKit + their edit), field by field, the same three-way decision. */
async function planLogo(dir, pack) {
  const fields = pack.manifest.logo.fields ?? Object.keys(pack.logo), base = pack.manifest.logo.base ?? {};
  const now = mergeLogo(await readServerLogo(dir), await readLocalLogo(dir));
  const mine = Object.fromEntries(fields.map((k) => [k, now[k] ?? null])), theirs = Object.fromEntries(fields.map((k) => [k, pack.logo[k] ?? null]));
  const action = fields.every((k) => sameValue(mine[k], theirs[k])) ? "same" : fields.every((k) => sameValue(mine[k], base[k])) ? "apply" : "conflict";
  return { key: LOGO_KEY, kind: LOGO_KEY, name: LOGO_NAME, change: "changed", fields, action, mine, theirs };
}

/**
 * Takes the pack over: a snapshot first, then the items to apply and the conflicts resolved as "theirs" (resolutions { key: "mine" |
 * "theirs" }; an unresolved conflict stays mine), then the pictures. → { applied, kept, same, snapshot }.
 */
export async function applyPack(dir, pack, resolutions = {}, { now = new Date() } = {}) {
  const plan = await planTake(dir, pack);
  const take = plan.filter((p) => p.action === "apply" || (p.action === "conflict" && resolutions[p.key] === "theirs"));
  const snapshot = await createSnapshot(dir, { kind: "before-take", label: `before taking changes (${take.length})`, now });
  for (const p of take) {
    if (p.key === LOGO_KEY) { await setLogoLocal(dir, p.theirs); continue; }
    const [kind, oid] = p.key.split("/");
    if (p.theirs) await writeEntity(dir, kind, p.theirs); else if (kind !== "course") await deleteEntity(dir, kind, oid);
  }
  for (const [rel, data] of Object.entries(pack.assets)) {
    const file = assetFile(dir, rel);
    if (!(await readFile(file).catch(() => null))) { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, data); }
  }
  const m = pack.manifest;
  await writeJson(path.join(dir, TAKEN_FILE), { at: now.toISOString(), packAt: m.at, from: m.from ?? null, note: m.note || null, snapshot: snapshot.id, keys: plan.filter((p) => p.action !== "conflict" || resolutions[p.key] === "theirs").map((p) => p.key) });
  return { applied: take.length, kept: plan.filter((p) => p.action === "conflict" && resolutions[p.key] !== "theirs").length, same: plan.filter((p) => p.action === "same").length, snapshot: snapshot.id };
}

export async function readPacks(dir) { try { return JSON.parse(await readFile(path.join(dir, PACKS_FILE), "utf8")); } catch { return {}; } }
export const writePacks = (dir, v) => writeJson(path.join(dir, PACKS_FILE), v);

/** A pack marked as published (by the receiver after a publish): the same pack with publishedAt / publishedBy in its manifest. */
export async function markPublished(buf, { by = null, now = new Date() } = {}) {
  const zip = await JSZip.loadAsync(buf);
  const manifest = JSON.parse(await zip.file("manifest.json").async("string"));
  manifest.publishedAt = now.toISOString(); manifest.publishedBy = by;
  zip.file("manifest.json", JSON.stringify(manifest, null, 2), { date: DATE, createFolders: false });
  return { buf: await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } }), manifest };
}
