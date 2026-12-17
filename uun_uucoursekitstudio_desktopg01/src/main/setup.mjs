// What Settings… sets up once for the whole app (as in uu5Mock Studio): Claude Code and its plugins, Codex and its plugins, and picture
// generation (OpenAI key kept encrypted by the system, on / off, model). The logic is in the shared core; this wires it to the window.
import { L } from "@uun/uustudio-core/uiLang";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { toTile, TILE } from "./topicPicture.mjs";
import { patternFiles, pictureFiles } from "./courseBackground.mjs";
import { fitLogoPicture } from "./logoPicture.mjs";
import { claudeEnv, codexEnv, codexPlugins, codebaseAccess, imageGen, loadPrerequisites, marketplaceGroups } from "@uun/uustudio-core";

const EXT = { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp" };

/** Saves a generated picture into assets/ of the course: returns "assets/<name>". */
export async function saveCourseImage(dir, { buf, mime, name }) {
  const base = String(name || "obrazek").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "obrazek";
  const file = `assets/${randomBytes(3).toString("hex")}-${base}${EXT[mime] ?? ".png"}`;
  await mkdir(path.join(dir, "assets"), { recursive: true });
  await writeFile(path.join(dir, file), buf);
  return file;
}

/** The picture of a topic as uuCourseKit shows it on the tile: 176 × 96 (here twice that, sharp on Retina), transparent PNG. */
export const TOPIC_PICTURE = TILE;

/**
 * Fits a picture of a topic in assets/ to the tile (in place, as PNG): `cover` (a generated picture, or one to tidy up) makes its
 * plain background transparent and cuts it to the drawing in the shape of the tile (topicPicture.mjs); else it is only made smaller
 * to fit (a picture the author chose keeps all of itself). `nativeImage` of Electron; without it nothing changes.
 */
export async function fitTopicPicture(nativeImage, dir, rel, { cover = true } = {}) {
  if (!nativeImage) return rel;
  const file = path.join(dir, rel);
  let img = nativeImage.createFromBuffer(await readFile(file));
  const s = img.getSize();
  if (!s.width || !s.height) return rel;
  const { width: W, height: H } = TOPIC_PICTURE;
  let width = W, height = H;
  if (cover) {
    const t = toTile(img.toBitmap(), s.width, s.height, { ratio: W / H });
    img = nativeImage.createFromBitmap(t.px, { width: t.width, height: t.height });
  } else {
    const k = Math.min(W / s.width, H / s.height, 1);
    width = Math.round(s.width * k); height = Math.round(s.height * k);
  }
  // a new name (…-tile.png): the windows that show the picture by its path load the new one
  const out = path.join(dir, cover ? rel.replace(/(-tile)?\.(png|jpe?g|webp|gif)$/i, "-tile.png") : rel.replace(/\.(jpe?g|webp|gif)$/i, ".png"));
  await writeFile(out, img.resize({ width, height, quality: "best" }).toPNG());
  return path.relative(dir, out).split(path.sep).join("/");
}

/** `userDataDir` (settings.json, openai-key.bin), `safeStorage` and `nativeImage` of Electron, `emit(event, payload)`. */
export function createSetup({ userDataDir, safeStorage, auth = null, nativeImage = null, emit = () => {} }) {
  claudeEnv.configure({ userDataDir });
  const settingsFile = path.join(userDataDir, "settings.json");
  const readSettings = async () => { try { return JSON.parse(await readFile(settingsFile, "utf8")); } catch { return {}; } };
  const writeSettings = async (patch) => { const s = { ...(await readSettings()), ...patch }; await mkdir(userDataDir, { recursive: true }); await writeFile(settingsFile, JSON.stringify(s, null, 2)); return s; };
  const keyStore = imageGen.createKeyStore({ file: path.join(userDataDir, "openai-key.bin"), safeStorage });
  const imageModel = async () => (await readSettings()).imageGen?.model || process.env.STUDIO_IMAGE_MODEL || imageGen.DEFAULT_MODEL;
  const images = imageGen.createImageGenerator({
    keyStore, save: saveCourseImage, getModel: imageModel,
    getQuality: async () => (await readSettings()).imageGen?.quality || "",
    isEnabled: async () => Boolean((await readSettings()).imageGen?.enabled),
    get settingsHint() { return L("uuCourseKit Studio > Nastavení… > Generování obrázků", "uuCourseKit Studio > Settings… > Picture generation"); },
  });
  const imageStatus = async () => {
    const s = (await readSettings()).imageGen ?? {};
    return { enabled: Boolean(s.enabled), model: s.model || "", quality: s.quality || "", qualities: imageGen.QUALITIES, defaultQuality: imageGen.DEFAULT_QUALITY, defaultModel: imageGen.DEFAULT_MODEL, models: imageGen.MODELS, ...(await keyStore.status()) };
  };
  const progress = (kind) => (s) => emit("setup:progress", { kind, ...s });

  /** A picture for a topic: wide (1536 × 1024) on white, then made transparent, cut to the drawing and scaled to the tile. { file } | { message }. */
  images.topicPicture = async (dir, { prompt, name }) => {
    // on plain white (the models mostly cannot draw transparency): the white becomes transparent when the picture is fitted
    const r = await images.generate(dir, { prompt, name, size: "1536x1024", quality: "medium" });
    if (!r.file) return r;
    return { ...r, file: await fitTopicPicture(nativeImage, dir, r.file) };
  };
  images.fitTopic = (dir, rel, opts) => fitTopicPicture(nativeImage, dir, rel, opts);
  /** The logo picture made transparent, cut to the drawing, square and small (logoPicture.mjs); without nativeImage the picture stays as it is. */
  if (nativeImage) images.fitLogo = (buf, opts) => fitLogoPicture(nativeImage, buf, opts);
  /** The background of the course drawn by code (JPEG), both variants, all sizes. */
  images.backgroundPattern = (dir, opts) => patternFiles(dir, opts, nativeImage);
  /** The background from a picture in the course folder (generated, or chosen by the author): both variants, all sizes. */
  images.backgroundFrom = async (dir, rel, opts) => pictureFiles(dir, await readFile(path.join(dir, rel)), nativeImage, opts);
  /** A background picture generated wide (1536 × 1024), then made into both variants and all sizes. { files, colors } | { message }. */
  /**
   * A background picture generated wide (1536 × 1024) for the large screens and tall (1024 × 1536) for phones (size m, portrait in
   * uuStudyEngine), then made into both variants and all sizes. Without the tall one (e.g. the limit of pictures) m is cut from the
   * wide one. { files, colors } | { message }.
   */
  images.backgroundPicture = async (dir, { prompt, name, variants }) => {
    const r = await images.generate(dir, { prompt, name, size: "1536x1024", quality: "medium" });
    if (!r.file) return r;
    const tall = await images.generate(dir, { prompt: `${prompt} This version: a tall 2:3 portrait composition for a phone screen, the same scene, style and colours.`, name: `${name}-telefon`, size: "1024x1536", quality: "medium" });
    const portrait = tall.file ? await readFile(path.join(dir, tall.file)) : null;
    return { ...r, reused: Boolean(r.reused && (!tall.file || tall.reused)), ...(await pictureFiles(dir, await readFile(path.join(dir, r.file)), nativeImage, { variants, portrait })) };
  };
  return {
    images,
    channels: {
      // Claude Code: installed? signed in? the plugins of this app and their state
      "setup:claude": (refresh) => claudeEnv.getStatus({ refresh: Boolean(refresh) }),
      "setup:claudeInstallPlugins": async () => { await claudeEnv.findClaude({}); return claudeEnv.installPlugins({ onStep: progress("claude") }); },
      "setup:claudeCheckUpdates": async () => { await claudeEnv.findClaude({}); return claudeEnv.checkPluginUpdates({ refreshCatalog: true }); }, // the claude binary has to be found first
      "setup:claudeUpdatePlugins": async (ids) => { await claudeEnv.findClaude({}); return claudeEnv.updatePlugins(Array.isArray(ids) ? ids : [], { onStep: progress("claude") }); },
      "setup:claudeLogin": async () => { await claudeEnv.login({}); return claudeEnv.getStatus({ refresh: true }); },
      // Codex: the same plugins installed into Codex from the local copy of the marketplaces
      "setup:codex": async () => {
        const status = await codexEnv.codexStatus({ refresh: true });
        return { ...status, version: status.installed ? await codexEnv.codexVersion() : null, plugins: codexPlugins.codexPluginStates(loadPrerequisites({ userDataDir })) };
      },
      "setup:codexEnsurePlugins": async () => {
        const bin = await codexEnv.findCodex({ refresh: true });
        const r = await codexPlugins.ensureCodexPlugins({ bin, cfg: loadPrerequisites({ userDataDir }) });
        return { ...r, plugins: codexPlugins.codexPluginStates(loadPrerequisites({ userDataDir })) };
      },
      // access to uuCodebase, where the marketplaces of the plugins are (git, the SSH key, the server key, each repository)
      "setup:codebaseCheck": async () => {
        const sources = marketplaceGroups(loadPrerequisites({ userDataDir })).map((g) => g.marketplace.source);
        const { CODEBASE, gitInstallUrl } = codebaseAccess;
        return { ...(await codebaseAccess.checkCodebaseAccess({ sources })), platform: process.platform, links: { home: CODEBASE.home, guide: CODEBASE.guide, keyGuide: CODEBASE.keyGuide, gitGuide: CODEBASE.gitGuide, gitInstall: gitInstallUrl() }, fingerprint: CODEBASE.fingerprint };
      },
      /** Trusts the server of uuCodebase after checking its key against the official fingerprint. */
      "setup:codebaseTrust": () => codebaseAccess.trustCodebaseHost(),
      /** Creates an SSH key for uuCodebase (ed25519, an optional passphrase loaded into ssh-agent); never overwrites one. */
      "setup:codebaseKey": ({ passphrase } = {}) => codebaseAccess.generateCodebaseKey({ passphrase }),
      /** Stores the public key in uuCodebase with the Plus4U sign-in (publicKey/store; it replaces the key stored before). */
      "setup:codebaseStoreKey": async ({ publicKey } = {}) => {
        if (!auth) return { ok: false, message: "Plus4U sign-in is not available." };
        return codebaseAccess.storeCodebaseKey({ publicKey, token: async (base) => { const t = await auth.tokenFor(base, { interactive: true }); return typeof t === "string" ? t : t.access; } });
      },
      // picture generation
      "imagegen:status": imageStatus,
      "imagegen:save": async ({ enabled, key, model, quality } = {}) => {
        if (String(key ?? "").trim()) await keyStore.set(key);
        const m = String(model ?? "").trim();
        if (m && !imageGen.MODEL_RE.test(m)) throw new Error(L("Neplatný název modelu.", "Invalid model name."));
        const q = imageGen.QUALITIES.includes(quality) ? quality : "";
        await writeSettings({ imageGen: { enabled: Boolean(enabled), model: m, quality: q } });
        return imageStatus();
      },
      "imagegen:clearKey": async () => { await keyStore.clear(); return imageStatus(); },
    },
  };
}
