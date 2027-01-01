// uuCourseKit Studio — Electron main process.
import { L, setUiLang } from "@uun/uustudio-core/uiLang";
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, nativeImage, net, protocol, safeStorage, session, shell } from "electron";
import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createPlus4uAuth } from "@uun/uustudio-core";
import { configureCore, APP_NAME } from "./appConfig.mjs";
import { createApi } from "./api.mjs";
import { listProjects, projectsRoot } from "./projects.mjs";
import { buildMenuTemplate } from "./menu.mjs";
import { createAppUpdater } from "./appUpdate.mjs";
import { installHelpSearch } from "@uun/uustudio-core/helpSearch";
import { createSetup } from "./setup.mjs";
import { createLogoRenderer } from "./logoRender.mjs";
import { PDFJS_DIR } from "./pdfSource.mjs";
import { createMaterialRender } from "@uun/uustudio-core/materialRender";

const RENDERER = path.resolve(import.meta.dirname, "../renderer");
const ICON = path.resolve(import.meta.dirname, "../../build/icon.png");
const ORIGIN = "app://studio";

// The window is served from app://studio/ (not localhost), so the uu5 loader config uses the production library registry.
protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);
app.setName(APP_NAME);

let win = null;
let closeMaterials = () => {}; // closes the hidden window that draws the materials
let currentProject = null; // the dir of the course open in the window (for the menu)
let agentsOk = null; // whether Claude Code or Codex can be used (null: not known yet); the Agent menu follows it
let uiLang = "cs"; // the language of the app, as the window chose it in Settings (the menu follows it)

/** The application menu (as in uu5Mock Studio): built again when the open course or the list of courses changes. */
async function rebuildMenu() {
  const projects = await listProjects().catch(() => []);
  Menu.setApplicationMenu(Menu.buildFromTemplate(buildMenuTemplate({
    platform: process.platform, appName: APP_NAME, projects: projects.map((p) => ({ dir: p.dir, name: p.name })), current: currentProject, isDev: !app.isPackaged, lang: uiLang, agents: agentsOk !== false,
    send: (id) => {
      if (id === "project:reveal" && currentProject) shell.openPath(currentProject);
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
  win.on("closed", () => closeMaterials());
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
    // the sign-in runs in the system browser (as uuDevKit and the Plus4U MCP plugins): an existing Plus4U sign-in there passes without typing
    openExternal: (url) => shell.openExternal(url),
    onWaiting: (p) => win?.webContents.send("auth:browser", p),
    onSignedIn: () => { if (!win || win.isDestroyed()) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); if (process.platform === "darwin") app.focus({ steal: true }); },
  });
  const setup = createSetup({ userDataDir: app.getPath("userData"), safeStorage, auth, nativeImage, emit: (ch, payload) => win?.webContents.send(ch, payload) });
  // pages of PDF, slides and pictures of documents as pictures, for the agent to look at and take over (source_page_view, as uuBookKit Studio); the
  // hidden window goes with the main one, or the app would not quit (Windows, Linux) or open its window again (macOS)
  const materialRender = createMaterialRender({ BrowserWindow, session, pdfjsDir: PDFJS_DIR });
  closeMaterials = materialRender.close;
  const api = createApi({
    materialRender,
    photoDir: path.join(app.getPath("userData"), "photos"),
    renderLogo: createLogoRenderer({ BrowserWindow, origin: ORIGIN }),
    setup,
    reveal: (p) => shell.showItemInFolder(p),
    trash: (p) => shell.trashItem(p),
    appInfo: () => ({ version: app.getVersion(), packaged: app.isPackaged, platform: process.platform }),
    openPath: (p) => shell.openPath(p),
    openUrl: (url) => { if (typeof url === "string" && /^https:\/\//.test(url)) { shell.openExternal(url); return true; } return false; },
    pickImage: async () => (await dialog.showOpenDialog(win, { title: L("Vybrat obrázek", "Choose a picture"), properties: ["openFile"], filters: [{ name: L("Obrázky", "Pictures"), extensions: ["png", "jpg", "jpeg", "gif", "webp", "svg"] }] })).filePaths?.[0] ?? null,
    pickBackup: async () => (await dialog.showOpenDialog(win, { title: L("Importovat zálohu", "Import a backup"), properties: ["openFile"], filters: [{ name: L("Záloha kurzu", "Course backup"), extensions: ["ckbackup", "zip"] }] })).filePaths?.[0] ?? null,
    pickRulesFile: async () => (await dialog.showOpenDialog(win, { title: L("Importovat pravidla", "Import rules"), properties: ["openFile"], filters: [{ name: L("Pravidla", "Rules"), extensions: ["zip", "md", "txt"] }] })).filePaths?.[0] ?? null,
    // the app works without an agent too: the window hides what needs one, the menu greys the Agent items
    onAgents: (r) => { const ok = Boolean(r?.any); win?.webContents.send("agent:availability", r); if (ok !== agentsOk) { agentsOk = ok; rebuildMenu().catch(() => {}); } },
    saveFile: async (opts) => (await dialog.showSaveDialog(win, opts)).filePath || null,
    // a page made by the window (the review report) printed to PDF in a hidden window without scripts; A4, the colours kept
    printPdf: async (html) => {
      const { mkdtemp, writeFile: write, rm } = await import("node:fs/promises");
      const tmp = await mkdtemp(path.join(app.getPath("temp"), "studio-pdf-"));
      const page = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true, contextIsolation: true, nodeIntegration: false } });
      page.webContents.on("will-navigate", (e) => e.preventDefault());
      page.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      try {
        const file = path.join(tmp, "report.html");
        await write(file, html, "utf8");
        await page.loadFile(file);
        return await page.webContents.printToPDF({ pageSize: "A4", printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: '<div style="width:100%;font-size:8px;color:#8b93a3;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>' });
      } finally { page.destroy(); rm(tmp, { recursive: true, force: true }).catch(() => {}); }
    },
    pickFiles: async () => (await dialog.showOpenDialog(win, { title: L("Přidat studijní materiály", "Add study materials"), properties: ["openFile", "multiSelections"], filters: [{ name: L("Dokumenty", "Documents"), extensions: ["md", "txt", "html", "htm", "docx", "pptx", "pdf"] }] })).filePaths ?? [], auth: { ...auth, login: async () => auth.login({ audiences: (await listProjects()).map((p) => p.course?.baseUri).filter(Boolean) }) }, emit: (ch, payload) => win?.webContents.send(ch, payload) });
  // the app updates itself from the releases on GitHub (appUpdate.mjs)
  const updater = createAppUpdater({ app, net, shell, emit: (ch, payload) => win?.webContents.send(ch, payload), file: path.join(app.getPath("userData"), "update.json") });
  Object.assign(api, updater.channels);
  // Help → User Guide…: the Markdown chapters of docs/user/<cs|en> (shown in HelpDialog.jsx); docs/dev stays in the repository
  const DOCS = path.resolve(import.meta.dirname, "../../docs");
  api["help:docs"] = async (lang) => {
    const { readdir, readFile } = await import("node:fs/promises");
    const dir = path.join(DOCS, "user", lang === "en" ? "en" : "cs");
    const names = (await readdir(dir)).filter((n) => /^[\w.-]+\.md$/.test(n));
    return Promise.all(names.map(async (file) => ({ file, text: await readFile(path.join(dir, file), "utf8") })));
  };
  // a link in the guide (https only, in the browser)
  api["help:openUrl"] = (url) => { if (typeof url !== "string" || !/^https:\/\//.test(url)) throw new Error("Only https links can be opened."); shell.openExternal(url); return true; };
  // after installing or signing in to an agent in Settings, the window learns at once that it can use it
  for (const ch of ["setup:claude", "setup:claudeLogin", "setup:claudeInstallPlugins", "setup:codex", "setup:codexEnsurePlugins"]) {
    const fn = api[ch];
    if (fn) api[ch] = async (...a) => { const r = await fn(...a); api["agent:available"](true).catch(() => {}); return r; };
  }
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
  // the user guide in the search field of the macOS Help menu: a Help Topic picked there opens the guide at that section
  const helpSearch = () => {
    try {
      const r = installHelpSearch({ appPath: app.getAppPath(), lang: uiLang, onAction: (action) => { if (!win || win.isDestroyed()) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); win.webContents.send("menu:action", action); } });
      if (r !== true && process.platform === "darwin") console.warn(`Help search: ${r}`);
    } catch (e) { console.warn(`Help search: ${e.message}`); }
  };
  helpSearch();
  // versions of what the app is built from (for the About dialog, as uu5Mock Studio)
  const depVersion = (name) => { try { return JSON.parse(readFileSync(path.join(app.getAppPath(), "node_modules", name, "package.json"), "utf8")).version; } catch { return null; } };
  ipcMain.handle("app:meta", () => ({ ok: true, data: {
    version: app.getVersion(), platform: process.platform,
    runtime: { electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node },
    deps: Object.fromEntries(["@anthropic-ai/claude-agent-sdk", "@modelcontextprotocol/sdk", "@uun/uustudio-core", "@uun/uustudio-ui", "mammoth", "jszip", "unpdf"].map((n) => [n, depVersion(n)])),
  } }));
  ipcMain.handle("app:setLang", async (_e, l) => { uiLang = l === "en" ? "en" : "cs"; setUiLang(uiLang); await rebuildMenu(); helpSearch(); return { ok: true, data: null }; });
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
