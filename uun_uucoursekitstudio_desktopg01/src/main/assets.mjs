// Images of the course content: the author's new pictures in assets/ (until they are uploaded on publish) and a cache of the pictures
// that are already in uuCourseKit (.studio/images/<fileOid>), both handed to the window as data URLs.
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { STUDIO_DIR } from "./courseStore.mjs";

export const ASSETS_DIR = "assets";
export const IMAGE_TYPES = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml" };
export const EXT_OF = { "image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif", "image/webp": ".webp", "image/svg+xml": ".svg" };
export const MAX_IMAGE = 10 * 1024 * 1024;

/** Copies a picture into assets/ of the course: returns its path relative to the course ("assets/…"). */
export async function importImage(dir, file) {
  const ext = path.extname(file).toLowerCase();
  if (!IMAGE_TYPES[ext]) throw new Error("Only PNG, JPEG, GIF, WebP and SVG pictures can be used.");
  const data = await readFile(file);
  if (data.length > MAX_IMAGE) throw new Error("The picture is larger than 10 MB.");
  await mkdir(path.join(dir, ASSETS_DIR), { recursive: true });
  const name = `${randomBytes(3).toString("hex")}-${path.basename(file, ext).replace(/[^\w.-]+/g, "_").slice(0, 60)}${ext}`;
  await copyFile(file, path.join(dir, ASSETS_DIR, name));
  return `${ASSETS_DIR}/${name}`;
}

/** The file of a picture in assets/ (refuses anything outside it). */
export function assetFile(dir, rel) {
  const file = path.resolve(dir, String(rel ?? ""));
  if (!file.startsWith(path.resolve(dir, ASSETS_DIR) + path.sep)) throw new Error(`Not a picture of the course: ${rel}`);
  return file;
}

/** A picture in assets/ for upload: { name, type, data }. */
export async function readAsset(dir, rel) {
  const file = assetFile(dir, rel), type = IMAGE_TYPES[path.extname(file).toLowerCase()];
  if (!type) throw new Error(`Not a picture: ${rel}`);
  return { name: path.basename(file).replace(/^[0-9a-f]{6}-/, ""), type, data: await readFile(file) };
}

export const toDataUrl = ({ type, data }) => `data:${type};base64,${Buffer.from(data).toString("base64")}`;

/** Writes a picture ({ type, data }) into assets/ under a new name from `label`; returns its path ("assets/…"). */
export async function saveAsset(dir, { type, data }, label = "picture") {
  const ext = EXT_OF[type] ?? ".png";
  const slug = String(label).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "picture";
  const rel = `${ASSETS_DIR}/${randomBytes(3).toString("hex")}-${slug}${ext}`;
  await mkdir(path.join(dir, ASSETS_DIR), { recursive: true });
  await writeFile(path.join(dir, rel), data);
  return rel;
}

/** A picture already in uuCourseKit, downloaded once into .studio/images. `download()` returns { type, data }. */
export async function cachedImage(dir, fileOid, download) {
  if (!/^[0-9a-f]{24}$/i.test(String(fileOid))) throw new Error("Invalid file id.");
  const folder = path.join(dir, STUDIO_DIR, "images");
  for (const [ext, type] of Object.entries(IMAGE_TYPES)) {
    try { return { type, data: await readFile(path.join(folder, `${fileOid}${ext}`)) }; } catch { /* not cached in this type */ }
  }
  let img = await download();
  // older files of uuCourseKit are served as application/octet-stream: the type is then told by the content
  if (!EXT_OF[img.type]) { const sniffed = sniffImageType(img.data); if (sniffed) img = { ...img, type: sniffed }; }
  const ext = EXT_OF[img.type];
  if (!ext) throw new Error(`Unexpected type of the picture: ${img.type || "(none)"}`);
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, `${fileOid}${ext}`), img.data);
  return img;
}

/** The type of a picture by its first bytes (PNG, JPEG, GIF, WebP, SVG), or null when it is none of them. */
export function sniffImageType(data) {
  const b = Buffer.from(data ?? []);
  const at = (i, ...xs) => xs.every((x, k) => b[i + k] === x);
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (b.subarray(0, 6).toString("latin1").match(/^GIF8[79]a$/)) return "image/gif";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  const head = b.subarray(0, 1024).toString("utf8").replace(/^\uFEFF/, "").trimStart();
  if (/^(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*(?:<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(head)) return "image/svg+xml";
  return null;
}
