// The picture of the course logo (Visual settings › imageUri: the illustration of Plus4U5Elements.Logo; the icon and the picture for
// sharing are drawn from the logo when publishing): generated square on white by the image model, the white made transparent and the
// picture cut to the drawing (topicPicture.mjs), made small (at most 256 px, a few tens of kB) and kept as a local edit of the logo
// with imageUri = a data: URL, so it shows at once, waits for publish and goes back with "Take back the logo changes".
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { readModel, STUDIO_DIR } from "./courseStore.mjs";
import { readServerLogo, readLogo, setLogoLocal } from "./courseLogo.mjs";
import { logoPicturePrompt } from "./imagePrompt.mjs";
import { sniffImageType } from "./assets.mjs";
import { toTile } from "./topicPicture.mjs";

/** The largest side of the picture and the largest file (the data URL lives in the logo of the course). */
export const LOGO_PICTURE = { size: 256, maxBytes: 60 * 1024, sizes: [256, 224, 192, 160, 128] };
export const LOGO_PICTURE_FILE = "logo-picture.png";
const NO_MODEL = "Picture generation is not available in this app.";

/**
 * A generated picture made fit for the logo (Electron's `nativeImage`): its plain background transparent, cut to the drawing with a
 * small margin, square and centred, at most `size` px. PNG.
 */
export function fitLogoPicture(nativeImage, buf, { size = LOGO_PICTURE.size } = {}) {
  let img = nativeImage.createFromBuffer(buf);
  const s = img.getSize();
  if (!s.width || !s.height) throw new Error("The picture could not be read.");
  const t = toTile(img.toBitmap(), s.width, s.height, { ratio: 1, pad: 0.04 });
  img = nativeImage.createFromBitmap(t.px, { width: t.width, height: t.height });
  const side = Math.min(size, t.width);
  return img.resize({ width: side, height: side, quality: "best" }).toPNG();
}

/** A data URL of a picture (the type by its bytes). */
export const dataUrlOf = (buf) => `data:${sniffImageType(buf) ?? "image/png"};base64,${Buffer.from(buf).toString("base64")}`;

/**
 * Generates the logo picture and saves it as a local edit of the logo: { ok: true, logo, file, prompt, reused } or { ok: false, message }.
 * `images`: generate(dir, …) of the image generator and fitLogo(buf, { size }) (setup.mjs; without it the picture is used as it is).
 * `rules`: the graphics rules of the course; `extra`: a wish of the author.
 */
export async function generateLogoPicture(dir, { extra = "", rules = [], lang, images = null } = {}) {
  if (!images?.generate) return { ok: false, message: NO_MODEL };
  const server = await readServerLogo(dir);
  if (!server) return { ok: false, message: "The logo is not downloaded yet: download the course first." };
  const [model, logo] = await Promise.all([readModel(dir), readLogo(dir)]);
  const prompt = logoPicturePrompt(model, { rules, extra: String(extra ?? "").trim(), lang, background: logo?.background ?? null });
  const r = await images.generate(dir, { prompt, name: "logo", size: "1024x1024", quality: "medium" });
  if (!r?.file) return { ok: false, message: r?.message ?? "The picture was not generated.", prompt };
  const raw = await readFile(path.join(dir, r.file));
  let out = null;
  for (const size of LOGO_PICTURE.sizes) {
    out = images.fitLogo ? Buffer.from(await images.fitLogo(raw, { size })) : raw;
    if (out.length <= LOGO_PICTURE.maxBytes || !images.fitLogo) break;
  }
  if (out.length > LOGO_PICTURE.maxBytes) return { ok: false, message: `The picture is too large for the logo (${Math.round(out.length / 1024)} kB, at most ${LOGO_PICTURE.maxBytes / 1024} kB).`, prompt };
  await mkdir(path.join(dir, STUDIO_DIR), { recursive: true });
  await writeFile(path.join(dir, STUDIO_DIR, LOGO_PICTURE_FILE), out);
  const next = await setLogoLocal(dir, { imageUri: dataUrlOf(out) });
  return { ok: true, logo: next, file: `${STUDIO_DIR}/${LOGO_PICTURE_FILE}`, prompt, reused: Boolean(r.reused) };
}

/** The logo for the agent: a data: picture shortened to its type and size (the agent cannot use the bytes, they would fill its context). */
export function shortImageUri(uri) {
  const m = /^data:([^;,]+)[^,]*,(.*)$/s.exec(String(uri ?? ""));
  if (!m) return uri;
  return `data:${m[1]} (a picture generated here, ${Math.round((m[2].length * 3) / 4 / 1024)} kB)`;
}
