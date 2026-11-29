// uuCourseKit Studio — Electron main process.
import { L, setUiLang } from "./uiLang.mjs";
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, nativeImage, net, protocol, safeStorage, session, shell } from "electron";
import path from "node:path";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createPlus4uAuth, checkGithub, githubRepo } from "@uun/uustudio-core";
import { configureCore, APP_NAME } from "./appConfig.mjs";
import { createApi } from "./api.mjs";
import { listProjects, projectsRoot } from "./projects.mjs";
import { buildMenuTemplate } from "./menu.mjs";
import { createAppUpdater } from "./appUpdate.mjs";
import { createSetup } from "./setup.mjs";

const RENDERER = path.resolve(import.meta.dirname, "../renderer");
const ICON = path.resolve(import.meta.dirname, "../../build/icon.png");
const ORIGIN = "app://studio";

// The window is served from app://studio/ (not localhost), so the uu5 loader config uses the production library registry.
protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);
app.setName(APP_NAME);

let win = null;
let currentProject = null; // the dir of the course open in the window (for the menu)
let uiLang = "cs"; // the language of the app, as the window chose it in Settings (the menu follows it)

/** The application menu (as in uu5Mock Studio): built again when the open course or the list of courses changes. */
async function rebuildMenu() {
  const projects = await listProjects().catch(() => []);
  Menu.setApplicationMenu(Menu.buildFromTemplate(buildMenuTemplate({
    platform: process.platform, appName: APP_NAME, projects: projects.map((p) => ({ dir: p.dir, name: p.name })), current: currentProject, isDev: !app.isPackaged, lang: uiLang,
    send: (id) => {
      if (id === "app:about") app.showAboutPanel();
      else if (id === "project:reveal" && currentProject) shell.openPath(currentProject);
      else if (id === "folder:reveal") shell.openPath(projectsRoot());
      else win?.webContents.send("menu:action", id);
    },
  })));
}

function serveRenderer() {
  protocol.handle("app", (req) => {
    const url = new URL(req.url);
    const file = path.normalize(path.join(RENDERER, decodeURIComponent(url.pathname)));
    if (!file.startsWith(RENDERER + path.sep)) return new Response("Not found", { status: 404 });
    if (!existsSync(file)) return new Response("Not found", { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 960, minHeight: 600, title: APP_NAME, show: false,
    // as uu5Mock Studio: the page draws the title bar; the traffic lights sit centred in the 58 px header rows (as in uu5Mock Studio)
    ...(process.platform === "darwin" ? { titleBarStyle: "hiddenInset", trafficLightPosition: { x: 18, y: 22 } } : {}),
    ...(process.platform !== "darwin" ? { icon: ICON } : {}),
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#18181b" : "#f3f4f6",
    webPreferences: { preload: path.join(import.meta.dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.once("ready-to-show", () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith(ORIGIN)) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  if (process.env.STUDIO_DEBUG) win.webContents.on("console-message", (e) => console.log(`[renderer] ${e.message}`));
  win.loadURL(`${ORIGIN}/index.html`);
  return win;
}

app.whenReady().then(async () => {
  if (process.platform === "darwin" && !app.isPackaged) try { app.dock.setIcon(ICON); } catch { /* no icon in dev */ }
  configureCore();
  serveRenderer();
  const auth = createPlus4uAuth({
    appName: APP_NAME,
    file: path.join(app.getPath("userData"), "plus4u-tokens.enc"),
    safeStorage, BrowserWindow, session, partition: "persist:plus4u",
    onChange: () => win?.webContents.send("account:changed"),
  });
  const setup = createSetup({ userDataDir: app.getPath("userData"), safeStorage, nativeImage, emit: (ch, payload) => win?.webContents.send(ch, payload) });
  const api = createApi({
    photoDir: path.join(app.getPath("userData"), "photos"),
    setup,
    reveal: (p) => shell.showItemInFolder(p),
    appInfo: () => ({ version: app.getVersion(), packaged: app.isPackaged, platform: process.platform }),
    // the releases on GitHub (only in the packaged app, or with STUDIO_UPDATE_CHECK=1)
    checkUpdate: async () => (app.isPackaged || process.env.STUDIO_UPDATE_CHECK ? checkGithub({
      current: app.getVersion(),
      fetchJson: async (url) => { const r = await net.fetch(url, { headers: { Accept: "application/vnd.github+json", "User-Agent": "uuCourseKit-Studio" }, signal: AbortSignal.timeout(15000) }); return { status: r.status, json: r.ok ? await r.json() : null }; },
    }) : { status: "off" }),
    openRelease: (url) => { if (typeof url === "string" && url.startsWith(`https://github.com/${githubRepo()}/`)) { shell.openExternal(url); return true; } return false; },
    openPath: (p) => shell.openPath(p),
    openUrl: (url) => { if (typeof url === "string" && /^https:\/\//.test(url)) { shell.openExternal(url); return true; } return false; },
    pickImage: async () => (await dialog.showOpenDialog(win, { title: L("Vybrat obrázek", "Choose a picture"), properties: ["openFile"], filters: [{ name: L("Obrázky", "Pictures"), extensions: ["png", "jpg", "jpeg", "gif", "webp", "svg"] }] })).filePaths?.[0] ?? null,
    pickRulesFile: async () => (await dialog.showOpenDialog(win, { title: L("Importovat pravidla", "Import rules"), properties: ["openFile"], filters: [{ name: L("Pravidla", "Rules"), extensions: ["zip", "md", "txt"] }] })).filePaths?.[0] ?? null,
    saveFile: async (opts) => (await dialog.showSaveDialog(win, opts)).filePath || null,
    pickFiles: async () => (await dialog.showOpenDialog(win, { title: L("Přidat studijní materiály", "Add study materials"), properties: ["openFile", "multiSelections"], filters: [{ name: L("Dokumenty", "Documents"), extensions: ["md", "txt", "html", "htm", "docx"] }] })).filePaths ?? [], auth: { ...auth, login: async () => auth.login({ audiences: (await listProjects()).map((p) => p.course?.baseUri).filter(Boolean) }) }, emit: (ch, payload) => win?.webContents.send(ch, payload) });
  // the app updates itself from the releases on GitHub (appUpdate.mjs)
  const updater = createAppUpdater({ app, net, shell, emit: (ch, payload) => win?.webContents.send(ch, payload), file: path.join(app.getPath("userData"), "update.json") });
  Object.assign(api, updater.channels);
  updater.start();
  for (const [channel, fn] of Object.entries(api)) {
    ipcMain.handle(channel, async (_e, ...args) => {
      try { return { ok: true, data: await fn(...args) }; } catch (e) {
        if (process.env.STUDIO_DEBUG) console.error(`[ipc] ${channel}:`, e);
        return { ok: false, error: { message: String(e?.message ?? e), code: e?.code ?? null } };
      }
    });
  }
  ipcMain.handle("app:menuContext", async (_e, dir) => { currentProject = typeof dir === "string" ? dir : null; await rebuildMenu(); return { ok: true, data: null }; });
  app.setAboutPanelOptions({ applicationName: APP_NAME, applicationVersion: app.getVersion(), copyright: "Unicorn", ...(process.platform !== "darwin" ? { iconPath: ICON } : {}) });
  await rebuildMenu();
  ipcMain.handle("app:setLang", async (_e, l) => { uiLang = l === "en" ? "en" : "cs"; setUiLang(uiLang); await rebuildMenu(); return { ok: true, data: null }; });
  ipcMain.handle("theme:set", (_e, pref) => { nativeTheme.themeSource = ["light", "dark"].includes(pref) ? pref : "system"; return { ok: true, data: null }; });
  createWindow();
  // debugging aid: STUDIO_SCRIPT=<file.mjs> runs `export default async ({ win, js, capture, wait }) => …` after the window has loaded
  // (js(code) evaluates in the window, capture(file) saves a picture of it); the app quits when it ends.
  if (process.env.STUDIO_SCRIPT) win.webContents.once("did-finish-load", async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const js = (code) => win.webContents.executeJavaScript(code, true);
    const capture = async (file) => (await import("node:fs/promises")).writeFile(file, (await win.webContents.capturePage()).toPNG());
    try { await (await import(pathToFileURL(path.resolve(process.env.STUDIO_SCRIPT)).href)).default({ win, js, capture, wait, auth }); } catch (e) { console.error("[script]", e); }
    app.quit();
  });
  app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
