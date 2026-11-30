// The logo of a course (Visual settings in uuCourseKit → sys/uuAppWorkspace/productInfo/getLogo): its texts, the colours of the
// background and the picture, kept in .studio/ so the tile of the course is drawn offline.
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { writeJson, STUDIO_DIR } from "./courseStore.mjs";
import { writeFile } from "node:fs/promises";

const EXT = { "image/svg+xml": "svg", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const MAX_IMAGE = 2 * 1024 * 1024;

export async function saveLogo(dir, client) {
  const info = await client.getLogo();
  const logo = { title: info.title ?? null, subtitle: info.subtitle ?? null, spec: info.spec ?? null, background: info.background ?? null, primaryColor: info.primaryColor ?? null, textBackground: info.textBackground ?? null, imageUri: info.imageUri ?? null, image: null };
  if (info.imageUri) {
    try {
      const img = await client.getBinary(info.imageUri);
      const ext = EXT[img.type];
      if (ext && img.data.length <= MAX_IMAGE) {
        await writeFile(path.join(dir, STUDIO_DIR, `logo.${ext}`), img.data);
        logo.image = `logo.${ext}`;
      }
    } catch { /* the tile is drawn without the picture */ }
  }
  await writeJson(path.join(dir, STUDIO_DIR, "logo.json"), logo);
  return logo;
}

/** The logo for the window: the picture as a data URL (small: an SVG or a reduced image). */
export async function readLogo(dir) {
  let logo;
  try { logo = JSON.parse(await readFile(path.join(dir, STUDIO_DIR, "logo.json"), "utf8")); } catch { return null; }
  let imageUrl = null;
  if (logo.image && /^logo\.(svg|png|jpg|webp|gif)$/.test(logo.image)) {
    const data = await readFile(path.join(dir, STUDIO_DIR, logo.image)).catch(() => null);
    const type = Object.entries(EXT).find(([, e]) => logo.image.endsWith(`.${e}`))?.[0];
    if (data && type) imageUrl = `data:${type};base64,${data.toString("base64")}`;
  }
  return { title: logo.title, subtitle: logo.subtitle, spec: logo.spec, background: logo.background, primaryColor: logo.primaryColor ?? null, textBackground: logo.textBackground ?? null, imageUrl };
}

export const removeLogo = (dir) => rm(path.join(dir, STUDIO_DIR, "logo.json"), { force: true });
