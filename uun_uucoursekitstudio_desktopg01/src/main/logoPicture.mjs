// The picture of the course logo (Visual settings › imageUri: the illustration of Plus4U5Elements.Logo; the icon and the picture for
// sharing are drawn from the logo when publishing): generated square on a plain white or black background (black under a light picture for a dark logo) by the image model, that background made transparent and the
// picture cut to the drawing (topicPicture.mjs), made small (at most 256 px, a few tens of kB) and kept as a local edit of the logo
// with imageUri = a data: URL, so it shows at once, waits for publish and goes back with "Take back the logo changes".
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { readModel } from "./courseStore.mjs";
import { L } from "@uun/uustudio-core/uiLang";
import { readServerLogo, readLogo, setLogoLocal } from "./courseLogo.mjs";
import { logoPicturePrompt } from "./imagePrompt.mjs";
import { sniffImageType } from "./assets.mjs";
import { toTile } from "./topicPicture.mjs";

/** The largest side of the picture and the largest file (the data URL lives in the logo of the course). */
export const LOGO_PICTURE = { size: 256, maxBytes: 60 * 1024, sizes: [256, 224, 192, 160, 128] };
/** The longest wish of the author for the picture (characters). */
export const LOGO_WISH_MAX = 300;
const NO_MODEL = "Picture generation is not available in this app.";
/** The courses whose logo picture is being generated now (one at a time per course). */
const running = new Set();

/**
 * A generated picture made fit for the logo (Electron's `nativeImage`): its plain background transparent, cut to the drawing with a
 * small margin, square and centred, at most `size` px. PNG.
 */
export function fitLogoPicture(nativeImage, buf, { size = LOGO_PICTURE.size } = {}) {
  let img = nativeImage.createFromBuffer(buf);
  const s = img.getSize();
  if (!s.width || !s.height) throw new Error("The picture could not be read.");
  const t = toTile(img.toBitmap(), s.width, s.height, { ratio: 1, pad: 0.2 }); // a margin as in the default picture of uuCourseKit (~20 %): Plus4U puts the picture at the bottom edge, and with a two-line title its box reaches below the tile
  img = nativeImage.createFromBitmap(t.px, { width: t.width, height: t.height });
  const side = Math.min(size, t.width);
  return img.resize({ width: side, height: side, quality: "best" }).toPNG();
}

/** A data URL of a picture (the type by its bytes). */
export const dataUrlOf = (buf) => `data:${sniffImageType(buf) ?? "image/png"};base64,${Buffer.from(buf).toString("base64")}`;

/**
 * The picture for imageUri: the PNG inside an SVG. Plus4U5Elements.Logo stretches the picture of the 16x9 tile to its box (64 px wide,
 * as high as the title leaves), so a PNG gets squashed and looks cut off; an SVG keeps its proportions in that box (as the default
 * picture of uuCourseKit, an SVG, does).
 */
export function logoImageUri(png) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><image href="${dataUrlOf(png)}" x="0" y="0" width="100" height="100" preserveAspectRatio="xMidYMid meet"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/**
 * Generates the logo picture and saves it as a local edit of the logo: { ok: true, logo, prompt, reused } or { ok: false, code, message }
 * (message in English for the agent; logoPictureMessage() for the window). The data URL in the edit is the only copy: the full-size
 * picture the model made is deleted (unless it came from the cache of generated pictures, where it may be used by something else).
 * `images`: generate(dir, …) of the image generator and fitLogo(buf, { size }) (setup.mjs; without it the picture is used as it is).
 * `rules`: the graphics rules of the course; `extra`: a wish of the author (at most LOGO_WISH_MAX characters); `variation`: a nonce
 * that makes the prompt new, so a repeated request gives a new picture and not the cached one.
 */
export async function generateLogoPicture(dir, { extra = "", rules = [], lang, images = null, variation = null } = {}) {
  if (!images?.generate) return { ok: false, code: "noModel", message: NO_MODEL };
  const key = path.resolve(String(dir));
  if (running.has(key)) return { ok: false, code: "busy", message: "The logo picture is already being generated; wait for it." };
  running.add(key);
  try { return await generate(dir, { extra, rules, lang, images, variation }); }
  finally { running.delete(key); }
}

async function generate(dir, { extra, rules, lang, images, variation }) {
  const server = await readServerLogo(dir);
  if (!server) return { ok: false, code: "notDownloaded", message: "The logo is not downloaded yet: download the course first." };
  const [model, logo] = await Promise.all([readModel(dir), readLogo(dir)]);
  const wish = String(extra ?? "").trim().slice(0, LOGO_WISH_MAX);
  const prompt = logoPicturePrompt(model, { rules, extra: wish, lang, background: logo?.background ?? null, textBackground: logo?.textBackground ?? null, variation });
  const r = await images.generate(dir, { prompt, name: "logo", size: "1024x1024", quality: "medium" });
  if (!r?.file) return { ok: false, code: "generator", message: r?.message ?? "The picture was not generated.", prompt };
  const rawFile = path.join(dir, r.file);
  const raw = await readFile(rawFile);
  let out = null;
  try {
    for (const size of LOGO_PICTURE.sizes) {
      out = images.fitLogo ? Buffer.from(await images.fitLogo(raw, { size })) : raw;
      if (out.length <= LOGO_PICTURE.maxBytes || !images.fitLogo) break;
    }
  } finally {
    if (!r.reused) await rm(rawFile, { force: true }).catch(() => {});
  }
  if (out.length > LOGO_PICTURE.maxBytes) { const kb = Math.round(out.length / 1024); return { ok: false, code: "tooLarge", kb, message: `The picture is too large for the logo (${kb} kB, at most ${LOGO_PICTURE.maxBytes / 1024} kB).`, prompt }; }
  const next = await setLogoLocal(dir, { imageUri: logoImageUri(out) });
  return { ok: true, logo: next, prompt, reused: Boolean(r.reused) };
}

/** The message of a failed generation for the window, in the language of the app. */
export function logoPictureMessage(r) {
  const settings = L("uuCourseKit Studio > Nastavení… > Generování obrázků", "uuCourseKit Studio > Settings… > Picture generation");
  switch (r?.code) {
    case "noModel": return L("Generování obrázků není v této aplikaci k dispozici.", NO_MODEL);
    case "busy": return L("Generování obrázku loga už běží, počkejte na ně.", "The logo picture is already being generated; wait for it.");
    case "notDownloaded": return L("Logo kurzu ještě není stažené: nejdřív stáhněte kurz.", "The course logo is not downloaded yet: download the course first.");
    case "tooLarge": return L(`Obrázek je pro logo příliš velký (${r.kb} kB, nejvýš ${LOGO_PICTURE.maxBytes / 1024} kB).`, `The picture is too large for the logo (${r.kb} kB, at most ${LOGO_PICTURE.maxBytes / 1024} kB).`);
    case "generator": {
      const m = String(r.message ?? "");
      if (/switched off/i.test(m)) return L(`Generování obrázků je vypnuté. Zapněte ho a zadejte klíč OpenAI API (${settings}).`, `Picture generation is switched off. Turn it on and enter an OpenAI API key (${settings}).`);
      if (/no OpenAI API key/i.test(m)) return L(`Generování obrázků nemá klíč OpenAI API. Zadejte ho (${settings}).`, `Picture generation has no OpenAI API key. Enter it (${settings}).`);
      if (/At most \d+ pictures/i.test(m)) return L("Dosažen limit vygenerovaných obrázků pro jeden požadavek. Zkuste to znovu.", "The limit of generated pictures for one request is reached. Try again.");
      return m ? L(`Obrázek se nepodařilo vygenerovat: ${m}`, `The picture was not generated: ${m}`) : L("Obrázek se nepodařilo vygenerovat.", "The picture was not generated.");
    }
    default: return r?.message ? L(`Obrázek se nepodařilo vygenerovat: ${r.message}`, `The picture was not generated: ${r.message}`) : L("Obrázek se nepodařilo vygenerovat.", "The picture was not generated.");
  }
}

/** The logo for the agent: a data: picture shortened to its type and size (the agent cannot use the bytes, they would fill its context). */
export function shortImageUri(uri) {
  const m = /^data:([^;,]+)[^,]*,(.*)$/s.exec(String(uri ?? ""));
  if (!m) return uri;
  return `data:${m[1]} (a picture generated here, ${Math.round((m[2].length * 3) / 4 / 1024)} kB)`;
}
