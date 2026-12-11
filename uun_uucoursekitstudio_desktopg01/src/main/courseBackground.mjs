// The background of a course as uuStudyEngine shows it (BackgroundProvider of uu_coursekitg02-core): the course settings keep it
//  - `fullBackgroundImageMap` / `dimmedBackgroundImageMap` { m, l, xl, default? }: uuEbc files of the branch, picked by the screen size
//    (xs / s / m → m, l, xl); `full` around the course (menu, topics), `dimmed` while the student studies (lessons, tests),
//  - `fullBackgroundColorConfig` / `dimmedBackgroundColorConfig` { mainColor, textTone, gradient? }: without a picture the gradient (or
//    the main colour) is shown; without a config the colours of the course logo (Visual settings) are used, then #083da8.
// A picture is uploaded by branch/updateConfig with `background: { variant, size, data }`, one call per variant and size; data null
// removes it. Locally a new picture waits in `course.backgroundFile` ({ full: { m, l, xl } | { remove: true }, dimmed: … }) until publish.
import { deflateSync } from "node:zlib";
import { mkdir, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { backgroundPrompt } from "./imagePrompt.mjs";
import { sniffImageType } from "./assets.mjs";

export const VARIANTS = ["full", "dimmed"];
export const SIZES = ["m", "l", "xl"];
/**
 * The sizes of the pictures, as uuCourseKit's own backgrounds have them: m for phones and small screens (portrait), l and xl wide
 * (16:9). uuStudyEngine shows them with `background-size: cover`.
 */
export const SIZE_PX = { m: [992, 1764], l: [1360, 765], xl: [1920, 1080] };
export const DEFAULT_COLOR = "#083da8";
const DIRECTIONS = ["bottomRight", "topRight"];

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
export function parseHex(c) {
  const m = HEX.exec(String(c ?? "").trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join("") : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
export const toHex = (rgb) => `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
export const normHex = (c) => { const p = parseHex(c); return p ? toHex(p) : null; };
/** Relative luminance 0–1 (WCAG). */
export function luminance(rgb) {
  const [r, g, b] = rgb.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** The tone of the text on a colour: light text on a dark background. */
export const textToneOn = (rgb) => (luminance(rgb) < 0.36 ? "light" : "dark");
export const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

/** A colour config as uuCourseKit takes it (or null when it is not one): hex colours, textTone, gradient with both colours. */
export function cleanColorConfig(c) {
  if (!c || typeof c !== "object") return null;
  const mainColor = normHex(c.mainColor);
  if (!mainColor) return null;
  const out = { mainColor, textTone: c.textTone === "dark" ? "dark" : c.textTone === "light" ? "light" : textToneOn(parseHex(mainColor)) };
  const g = c.gradient;
  if (g && normHex(g.firstColor) && normHex(g.secondColor)) out.gradient = { firstColor: normHex(g.firstColor), secondColor: normHex(g.secondColor), direction: DIRECTIONS.includes(g.direction) ? g.direction : "bottomRight" };
  return out;
}

/**
 * The look of one variant as uuStudyEngine resolves it: { mainColor, textTone, gradient } from the colour config, else from the
 * logo (primaryColor, textBackground, background { from, to, direction }), else the default blue.
 */
export function resolveLook(config, logo, variant = "full") {
  const { mainColor: a, textTone: tt, gradient: g } = config ?? {};
  const { primaryColor, textBackground, background: lb } = logo ?? {};
  const main = a || primaryColor || DEFAULT_COLOR;
  const flip = { dark: "light", light: "dark" };
  const out = { mainColor: main, textTone: tt || flip[textBackground] || "light", gradient: null, source: a ? "config" : primaryColor || lb ? "logo" : "default", variant };
  if (g) out.gradient = g;
  else if (lb && !a && lb.from && lb.to) out.gradient = { firstColor: lb.from, secondColor: lb.to, direction: lb.direction || "bottomRight" };
  return out;
}

/** CSS of a look (as BackgroundProvider: the picture, else the gradient; the main colour under it; cover, centred). */
export function lookCss(look, url) {
  const dir = { topRight: "to top right", bottomRight: "to bottom right" }[look?.gradient?.direction] ?? "to bottom right";
  return {
    backgroundColor: look?.mainColor ?? DEFAULT_COLOR,
    backgroundImage: url ? `url("${url}")` : look?.gradient ? `linear-gradient(${dir}, ${look.gradient.firstColor}, ${look.gradient.secondColor})` : "none",
    backgroundSize: "cover", backgroundPosition: "center center", backgroundRepeat: "no-repeat",
  };
}

/** The file oid of the picture uuStudyEngine would show for `variant` on a screen of `size` (m | l | xl). */
export function remoteImageOid(course, variant, size = "l") {
  const map = course?.[`${variant}BackgroundImageMap`] ?? {};
  return map[size] || map.default || null;
}

/**
 * What the course shows for `variant`: { kind: new | removed | remote | none, file?, fileOid? } (a local change first). `size` m | l | xl
 * as on that screen, or "any" for the preview (l, then xl, then m).
 */
export function imageOf(course, variant, size = "l") {
  if (size === "any") { for (const s of ["l", "xl", "m"]) { const r = imageOf(course, variant, s); if (r.kind !== "none") return r; } return { kind: "none" }; }
  const local = course?.backgroundFile?.[variant];
  if (local?.remove) return { kind: "removed" };
  if (local?.[size]) return { kind: "new", file: local[size] };
  const oid = remoteImageOid(course, variant, size);
  return oid ? { kind: "remote", fileOid: oid } : { kind: "none" };
}

/** The uuCmd calls of a local background change (after the update of the course settings). */
export function backgroundOps(course, { bid, configOid }) {
  const ops = [];
  for (const variant of VARIANTS) {
    const b = course?.backgroundFile?.[variant];
    if (!b) continue;
    for (const size of SIZES) {
      if (b.remove) {
        // only what is there: removing a missing picture would fail
        if (!course?.[`${variant}BackgroundImageMap`]?.[size]) continue;
        ops.push({ variant, size, remove: true, cmd: "branch/updateConfig", dto: { bid, oid: configOid, background: { variant, size, data: null } } });
      } else if (b[size]) {
        ops.push({ variant, size, file: b[size], field: "background.data", cmd: "branch/updateConfig", dto: { bid, oid: configOid, "background.variant": variant, "background.size": size } });
      }
    }
  }
  return ops;
}

// ---- drawing by code ------------------------------------------------------------------------------------------------
/** A small deterministic random generator (mulberry32) from a text. */
export function seeded(text) {
  let a = [...String(text ?? "")].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, 0x9e3779b9);
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * The background drawn by code: a diagonal gradient of the two colours with large soft circles and a faint hexagon lattice in a corner
 * (calm, readable behind the white content of uuStudyEngine). `dimmed` = darker and quieter (for studying). Returns RGBA pixels.
 */
export function drawPattern({ width, height, first, second, direction = "bottomRight", seed = "", dimmed = false }) {
  const A = parseHex(first) ?? parseHex(DEFAULT_COLOR), B = parseHex(second) ?? mix(A, [255, 255, 255], 0.35);
  const dark = luminance(A) < 0.36;
  const tint = dark ? [255, 255, 255] : [0, 0, 0];
  const rnd = seeded(`${seed}|${first}|${second}`);
  const s = Math.min(width, height);
  const circles = Array.from({ length: 7 }, () => ({ x: rnd() * width, y: rnd() * height, r: s * (0.18 + rnd() * 0.45), a: (dimmed ? 0.025 : 0.06) + rnd() * (dimmed ? 0.025 : 0.06) }));
  const hex = s / 11, hexA = dimmed ? 0.03 : 0.08, corner = rnd() < 0.5 ? "tr" : "bl";
  const px = Buffer.alloc(width * height * 4);
  const D = dimmed ? mix(A, [0, 0, 0], dark ? 0.25 : 0.05) : A, E = dimmed ? mix(B, A, 0.55) : B;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // the gradient along the diagonal of the direction (bottomRight: top left → bottom right; topRight: bottom left → top right)
      const u = x / (width - 1 || 1), v = y / (height - 1 || 1);
      const t = direction === "topRight" ? (u + (1 - v)) / 2 : (u + v) / 2;
      let c = mix(D, E, t);
      let a = 0;
      for (const k of circles) {
        const d = Math.hypot(x - k.x, y - k.y) / k.r;
        if (d < 1) a += k.a * (1 - d * d) ** 1.5;
      }
      // a hexagon lattice fading out from one corner
      const cx = corner === "tr" ? width - x : x, cy = corner === "tr" ? y : height - y;
      const fade = Math.max(0, 1 - Math.hypot(cx, cy) / (s * 0.75));
      if (fade > 0) {
        const q = (2 / 3 * cx) / hex, r = (-1 / 3 * cx + Math.sqrt(3) / 3 * cy) / hex;
        let rx = Math.round(q), rz = Math.round(r), ry = Math.round(-q - r);
        const dx = Math.abs(rx - q), dz = Math.abs(rz - r), dy = Math.abs(ry - (-q - r));
        if (dx > dy && dx > dz) rx = -ry - rz; else if (dz > dy) rz = -rx - ry;
        const edge = (Math.abs(q - rx) + Math.abs(r - rz) + Math.abs(-q - r + rx + rz)) / 2; // the hex distance: 0 centre … 0.5 edge
        if (edge > 0.46) a += hexA * fade;
      }
      if (a) c = mix(c, tint, Math.min(a, 0.5));
      const i = (y * width + x) * 4;
      px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
    }
  }
  return px;
}

/** RGBA ↔ BGRA (the bitmaps of Electron's nativeImage are BGRA), in place. */
export function swapRB(px) {
  for (let i = 0; i < px.length; i += 4) { const r = px[i]; px[i] = px[i + 2]; px[i + 2] = r; }
  return px;
}

/** The average colour [r, g, b] of RGBA pixels. */
export function averageColor(px) {
  const s = [0, 0, 0];
  const n = px.length / 4;
  for (let i = 0; i < px.length; i += 4) { s[0] += px[i]; s[1] += px[i + 1]; s[2] += px[i + 2]; }
  return s.map((v) => v / (n || 1));
}

/** Blends RGBA pixels toward `rgb` by `k` (the dimmed variant of a picture), in place. */
export function blendToward(px, rgb, k) {
  for (let i = 0; i < px.length; i += 4) for (let c = 0; c < 3; c++) px[i + c] = px[i + c] + (rgb[c] - px[i + c]) * k;
  return px;
}

// ---- PNG (without Electron: tests, a fallback) ----------------------------------------------------------------------
const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(buf) { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
/** RGBA pixels → PNG (truecolour, no alpha). */
export function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const o = y * (width * 3 + 1);
    raw[o] = 0;
    for (let x = 0; x < width; x++) { const i = (y * width + x) * 4, j = o + 1 + x * 3; raw[j] = rgba[i]; raw[j + 1] = rgba[i + 1]; raw[j + 2] = rgba[i + 2]; }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

/** The colours for the drawing: explicit ones, else the colour config, else the logo, else the default. { first, second, direction }. */
export function patternColors(course, logo, { first, second, direction } = {}) {
  const look = resolveLook(cleanColorConfig(course?.fullBackgroundColorConfig), logo, "full");
  const f = normHex(first) ?? look.gradient?.firstColor ?? look.mainColor;
  const s = normHex(second) ?? (first ? null : look.gradient?.secondColor) ?? toHex(mix(parseHex(f), [255, 255, 255], 0.3));
  return { first: normHex(f) ?? DEFAULT_COLOR, second: normHex(s) ?? DEFAULT_COLOR, direction: DIRECTIONS.includes(direction) ? direction : look.gradient?.direction ?? "bottomRight" };
}

/** The colour configs that go with new pictures (the fallback colours and the tone of the text over them). */
export function configsFor({ fullColor, dimmedColor, gradient = null }) {
  const f = parseHex(fullColor) ?? parseHex(DEFAULT_COLOR), d = parseHex(dimmedColor) ?? f;
  return {
    full: { mainColor: toHex(f), textTone: textToneOn(f), ...(gradient ? { gradient } : {}) },
    dimmed: { mainColor: toHex(d), textTone: textToneOn(d), ...(gradient ? { gradient: { ...gradient, firstColor: toHex(mix(parseHex(gradient.firstColor), d, 0.5)), secondColor: toHex(mix(parseHex(gradient.secondColor), d, 0.5)) } } : {}) },
  };
}

// ---- the files of a new background (assets/ of the course, uploaded on publish) ---------------------------------------

async function saveAsset(dir, tag, variant, size, buf, ext) {
  await mkdir(path.join(dir, "assets"), { recursive: true });
  const rel = `assets/${tag}-background-${variant}-${size}.${ext}`;
  await writeFile(path.join(dir, rel), buf);
  return rel;
}

/**
 * The background drawn by code in both variants and all sizes: { files: { full: { m, l, xl }, dimmed: … }, colors }. JPEG through
 * Electron's `nativeImage` when there is one (smaller), else PNG.
 */
export async function patternFiles(dir, { first, second, direction, seed, variants = VARIANTS }, nativeImage = null) {
  const tag = randomBytes(3).toString("hex"), files = {};
  const colors = {};
  for (const variant of variants) {
    files[variant] = {};
    for (const size of SIZES) {
      const [width, height] = SIZE_PX[size];
      const px = drawPattern({ width, height, first, second, direction, seed, dimmed: variant === "dimmed" });
      if (size === "m") colors[variant] = toHex(averageColor(px));
      const buf = nativeImage ? nativeImage.createFromBitmap(swapRB(px), { width, height }).toJPEG(90) : encodePng(width, height, px);
      files[variant][size] = await saveAsset(dir, tag, variant, size, buf, nativeImage ? "jpg" : "png");
    }
  }
  return { files, colors };
}

/**
 * The background made from one picture (`data`: a generated one or one the author chose): cut to the shape of each size from its
 * centre and scaled (m portrait, l / xl 16:9); `portrait` (optional) is a picture of its own for m (phones), so a wide picture is not
 * cut to a narrow strip. The dimmed variant is the same picture softly blurred and darkened toward its own colour, quieter for
 * studying (`soften` false: as it is). Needs `nativeImage`. `variants`: which to make (both by default). { files, colors }.
 */
export async function pictureFiles(dir, data, nativeImage, { variants = VARIANTS, soften = true, portrait = null } = {}) {
  if (!nativeImage) throw new Error("Pictures can only be prepared in the app.");
  const load = (buf) => { const i = nativeImage.createFromBuffer(buf); const z = i.getSize(); if (!z.width || !z.height) throw new Error("The picture cannot be read."); return i; };
  const img = load(data), tall = portrait ? load(portrait) : null;
  /** The picture cut from its centre to the shape of width × height (cover). */
  const cover = (src, width, height) => {
    const s = src.getSize(), ratio = width / height;
    const cw = Math.min(s.width, Math.round(s.height * ratio)), ch = Math.min(s.height, Math.round(cw / ratio));
    return src.crop({ x: Math.floor((s.width - cw) / 2), y: Math.floor((s.height - ch) / 2), width: cw, height: ch });
  };
  const tag = randomBytes(3).toString("hex"), files = {}, colors = {};
  const avgBgr = averageColor(img.resize({ width: 32, height: 20, quality: "good" }).toBitmap());
  const avg = [avgBgr[2], avgBgr[1], avgBgr[0]];
  const dimTo = mix(avg, [0, 0, 0], luminance(avg) < 0.36 ? 0.35 : 0.15);
  colors.full = toHex(avg);
  colors.dimmed = variants.includes("dimmed") ? toHex(mix(avg, dimTo, 0.6)) : colors.full;
  for (const variant of variants) {
    files[variant] = {};
    for (const size of SIZES) {
      const [width, height] = SIZE_PX[size];
      const src = cover(size === "m" && tall ? tall : img, width, height);
      let out;
      if (variant === "full" || !soften) out = src.resize({ width, height, quality: "best" });
      else {
        // blur: down to a small picture and back up (smooth), then toward the darker own colour
        const soft = src.resize({ width: Math.round(width / 28), height: Math.round(height / 28), quality: "good" }).resize({ width, height, quality: "best" });
        const px = soft.toBitmap();
        blendToward(px, [dimTo[2], dimTo[1], dimTo[0]], 0.45); // BGRA
        out = nativeImage.createFromBitmap(px, { width, height });
      }
      files[variant][size] = await saveAsset(dir, tag, variant, size, out.toJPEG(88), "jpg");
    }
  }
  return { files, colors };
}

// ---- a new background for the course (the app and the agent) ---------------------------------------------------------

const plainName = (v) => String((v && typeof v === "object" ? Object.values(v).find(Boolean) : v) ?? "").replace(/<[^>]+>/g, " ").trim();

/**
 * Makes a new background of both variants: `mode` "pattern" draws it by code from the colours (explicit `colors`, else the colour
 * config, else the logo), "model" generates a picture with the image model from the rules (`rules`), the course and `extra`.
 * `images` = the picture helpers of the app (setup.images): backgroundPattern / backgroundPicture. Returns { files, configs, prompt? }
 * to apply with withBackground, or { message } when the model could not make it.
 */
export async function makeBackground({ dir, model, logo, images = null, mode = "pattern", extra = "", colors = {}, rules = [], lang, dimmed = "soft" } = {}) {
  const pc = patternColors(model.course, logo, colors);
  const variants = dimmed === "same" ? ["full"] : VARIANTS;
  if (mode === "pattern") {
    const opts = { ...pc, seed: plainName(model.course?.name), variants };
    const r = images?.backgroundPattern ? await images.backgroundPattern(dir, opts) : await patternFiles(dir, opts);
    return sameDimmed({ files: r.files, colors: pc, configs: configsFor({ fullColor: r.colors.full, dimmedColor: r.colors.dimmed, gradient: { firstColor: pc.first, secondColor: pc.second, direction: pc.direction } }) }, dimmed);
  }
  if (!images?.backgroundPicture) return { message: "Picture generation is not available in this app." };
  const prompt = backgroundPrompt(model, { rules, colors: pc, extra: String(extra ?? "").trim(), lang });
  const r = await images.backgroundPicture(dir, { prompt, name: "pozadi", variants });
  if (!r.files) return { message: r.message ?? "The picture was not generated.", prompt };
  const g = cleanColorConfig(model.course?.fullBackgroundColorConfig)?.gradient ?? null;
  return sameDimmed({ files: r.files, prompt, reused: Boolean(r.reused), configs: configsFor({ fullColor: r.colors.full, dimmedColor: r.colors.dimmed, gradient: g }) }, dimmed);
}

/**
 * `dimmed` "same": the dimmed variant is the full picture itself (as some courses have it: a light picture that does not disturb
 * studying), with the same colours; "soft" (default): a quieter picture of its own (blurred and darker, or drawn quieter).
 */
export function sameDimmed(r, dimmed = "soft") {
  if (dimmed !== "same" || !r?.files?.full) return r;
  return { ...r, files: { ...r.files, dimmed: { ...r.files.full } }, configs: r.configs ? { ...r.configs, dimmed: structuredClone(r.configs.full) } : r.configs };
}

/** The course with new background files (and the colour configs that go with them), waiting for publish. */
export function withBackground(course, { files = {}, configs = null } = {}) {
  const c = { ...course, backgroundFile: { ...(course?.backgroundFile ?? {}), ...files } };
  for (const v of VARIANTS) if (configs?.[v]) c[`${v}BackgroundColorConfig`] = configs[v];
  return c;
}

/** The course with the background of `variant` (full | dimmed | both) removed on publish, or a new one taken back (`undo`). */
export function withoutBackground(course, variant = "both", { undo = false } = {}) {
  const c = { ...course, backgroundFile: { ...(course?.backgroundFile ?? {}) } };
  for (const v of variant === "both" ? VARIANTS : [variant]) {
    if (undo || !SIZES.some((s) => course?.[`${v}BackgroundImageMap`]?.[s])) delete c.backgroundFile[v]; // nothing there to remove
    else c.backgroundFile[v] = { remove: true };
  }
  if (!Object.keys(c.backgroundFile).length) delete c.backgroundFile;
  return c;
}

/** A summary of the background for the agent and the window (without the pictures themselves). */
export function backgroundSummary(course, logo) {
  const out = {};
  for (const v of VARIANTS) {
    const config = cleanColorConfig(course?.[`${v}BackgroundColorConfig`]);
    const img = imageOf(course, v, "any");
    out[v] = { image: img.kind, config, look: resolveLook(config, logo, v) };
  }
  return { ...out, pending: Boolean(course?.backgroundFile && Object.keys(course.backgroundFile).length) };
}

// ---- the background of another course ----------------------------------------------------------------------------------
const EXT_OF = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

/**
 * Takes over the background of another course branch: its pictures of both variants and all sizes (a missing size gets the nearest
 * one; a variant without pictures stays as it is here) and its colour configs, else colours from its logo. `client` = a uuCourseKit
 * client of the other course (loadBranch, getBranchFile, getLogo). { files, configs, source: { full, dimmed } } to apply with
 * withBackground; { message } when the course has no background of its own.
 */
export async function copyBackground(dir, { client, bid }) {
  const branch = await client.loadBranch(bid);
  const cfg = branch?.data?.branchConfig?.data ?? branch?.branchConfig?.data ?? branch?.data?.branchConfig ?? {};
  const logo = client.getLogo ? await client.getLogo().catch(() => null) : null;
  const tag = randomBytes(3).toString("hex"), files = {}, source = {};
  for (const variant of VARIANTS) {
    const map = cfg[`${variant}BackgroundImageMap`] ?? {};
    const got = {};
    for (const size of SIZES) {
      const oid = map[size] || map.default;
      if (!oid) continue;
      const img = await client.getBranchFile(bid, oid);
      const ext = EXT_OF[img.type] ?? EXT_OF[sniffImageType(img.data)]; // older files are served as application/octet-stream
      if (!ext) throw new Error(`Unexpected type of the background picture: ${img.type || "(none)"}`);
      got[size] = await saveAsset(dir, tag, variant, size, img.data, ext);
    }
    const have = SIZES.filter((s) => got[s]);
    source[variant] = have.length ? "picture" : "none";
    if (!have.length) continue;
    // a size the course does not have: the nearest one it has (uuStudyEngine would show nothing there)
    files[variant] = Object.fromEntries(SIZES.map((s, i) => [s, got[s] ?? got[have.reduce((b, x) => (Math.abs(SIZES.indexOf(x) - i) < Math.abs(SIZES.indexOf(b) - i) ? x : b))]]));
  }
  const configs = {};
  for (const variant of VARIANTS) {
    const own = cleanColorConfig(cfg[`${variant}BackgroundColorConfig`]);
    if (own) configs[variant] = own;
    else if (files[variant] && logo) { const look = resolveLook(null, logo, variant); configs[variant] = cleanColorConfig({ mainColor: look.mainColor, textTone: look.textTone, gradient: look.gradient }); }
  }
  if (!Object.keys(files).length && !Object.keys(configs).length) return { message: "The course has no background of its own (no pictures, no colours)." };
  return { files, configs, source };
}
