// What Settings… sets up once for the whole app (as in uu5Mock Studio): Claude Code and its plugins, Codex and its plugins, and picture
// generation (OpenAI key kept encrypted by the system, on / off, model). The logic is in the shared core; this wires it to the window.
import { L } from "./uiLang.mjs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { claudeEnv, codexEnv, codexPlugins, imageGen, loadPrerequisites } from "@uun/uustudio-core";

const EXT = { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp" };

/** Saves a generated picture into assets/ of the course: returns "assets/<name>". */
export async function saveCourseImage(dir, { buf, mime, name }) {
  const base = String(name || "obrazek").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "obrazek";
  const file = `assets/${randomBytes(3).toString("hex")}-${base}${EXT[mime] ?? ".png"}`;
  await mkdir(path.join(dir, "assets"), { recursive: true });
  await writeFile(path.join(dir, file), buf);
  return file;
}

/** `userDataDir` (settings.json, openai-key.bin), `safeStorage` of Electron, `emit(event, payload)`. */
export function createSetup({ userDataDir, safeStorage, emit = () => {} }) {
  claudeEnv.configure({ userDataDir });
  const settingsFile = path.join(userDataDir, "settings.json");
  const readSettings = async () => { try { return JSON.parse(await readFile(settingsFile, "utf8")); } catch { return {}; } };
  const writeSettings = async (patch) => { const s = { ...(await readSettings()), ...patch }; await mkdir(userDataDir, { recursive: true }); await writeFile(settingsFile, JSON.stringify(s, null, 2)); return s; };
  const keyStore = imageGen.createKeyStore({ file: path.join(userDataDir, "openai-key.bin"), safeStorage });
  const imageModel = async () => (await readSettings()).imageGen?.model || process.env.STUDIO_IMAGE_MODEL || imageGen.DEFAULT_MODEL;
  const images = imageGen.createImageGenerator({
    keyStore, save: saveCourseImage, getModel: imageModel,
    isEnabled: async () => Boolean((await readSettings()).imageGen?.enabled),
    get settingsHint() { return L("uuCourseKit Studio > Nastavení… > Generování obrázků", "uuCourseKit Studio > Settings… > Picture generation"); },
  });
  const imageStatus = async () => {
    const s = (await readSettings()).imageGen ?? {};
    return { enabled: Boolean(s.enabled), model: s.model || "", defaultModel: imageGen.DEFAULT_MODEL, models: imageGen.MODELS, ...(await keyStore.status()) };
  };
  const progress = (kind) => (s) => emit("setup:progress", { kind, ...s });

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
      // picture generation
      "imagegen:status": imageStatus,
      "imagegen:save": async ({ enabled, key, model } = {}) => {
        if (String(key ?? "").trim()) await keyStore.set(key);
        const m = String(model ?? "").trim();
        if (m && !imageGen.MODEL_RE.test(m)) throw new Error(L("Neplatný název modelu.", "Invalid model name."));
        await writeSettings({ imageGen: { enabled: Boolean(enabled), model: m } });
        return imageStatus();
      },
      "imagegen:clearKey": async () => { await keyStore.clear(); return imageStatus(); },
    },
  };
}
