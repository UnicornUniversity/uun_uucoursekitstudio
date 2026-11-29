import React from "react";
import { useState, useEffect, useCallback, useRef, BackgroundProvider, AppBackgroundProvider } from "uu5g05";
import { announceUiLang, t } from "./i18n.js";
import { call, on, useMenuAction } from "./api.js";
import { useTheme } from "./useTheme.js";
import { ToastProvider, useToast } from "./ui.jsx";
import Dashboard from "./Dashboard.jsx";
import CourseScreen from "./CourseScreen.jsx";
import SettingsDialog from "./SettingsDialog.jsx";
import RulesDialog from "./RulesDialog.jsx";

/** "Check for Updates…" of the menu: asks GitHub and tells the result (inside the toast provider). */
function MenuUpdateCheck() {
  const toast = useToast();
  useMenuAction(async (id) => {
    if (id !== "update:check") return;
    try {
      const r = await call("app:checkUpdate");
      if (r?.status === "available") { toast(t(`Je k dispozici verze ${r.version}.`, `Version ${r.version} is available.`), { ms: 8000 }); call("app:openRelease", r.url); }
      else if (r?.status === "off") toast(t("Aktualizace se kontrolují jen v nainstalované aplikaci.", "Updates are checked only in the installed app."));
      else toast(t("Máte nejnovější verzi.", "You have the latest version."));
    } catch (e) { toast(t(`Aktualizace se nepodařilo zjistit: ${e.message}`, `Couldn’t check for updates: ${e.message}`), { err: true }); }
  }, useRef, useEffect);
  return null;
}

export default function App() {
  const theme = useTheme();
  const [account, setAccount] = useState(null);
  const [project, setProject] = useState(null); // { dir, name }
  const [settings, setSettings] = useState(false);
  const [createRequest, setCreateRequest] = useState(0); // "Link a course…" from the menu
  const [globalRules, setGlobalRules] = useState(false); // rules of all courses opened from the menu with no course open
  useEffect(() => { announceUiLang(); }, []); // the menu in the language of the app
  useEffect(() => { call("app:menuContext", project?.dir ?? null).catch(() => {}); }, [project?.dir]);
  useMenuAction(async (id) => {
    if (id === "settings:open") setSettings(true);
    else if (id === "rules:global" && !project) setGlobalRules(true);
    else if (id === "project:close") setProject(null);
    else if (id === "project:new") { setProject(null); setCreateRequest((n) => n + 1); }
    else if (id.startsWith("project:open:")) {
      const dir = id.slice("project:open:".length);
      const p = (await call("projects:list").catch(() => [])).find((x) => x.dir === dir);
      if (p) setProject(p);
    }
  }, useRef, useEffect);

  const loadAccount = useCallback(() => call("account:status").then(setAccount, () => setAccount({ signedIn: false })), []);
  useEffect(() => {
    loadAccount();
    const off = on("account:changed", loadAccount);
    addEventListener("focus", loadAccount); // a laptop that slept past the expiry
    return () => { off(); removeEventListener("focus", loadAccount); };
  }, [loadAccount]);

  const shared = { account, onAccountChange: loadAccount, onSettings: () => setSettings(true) };
  return (
    // uu5 content (uu5strings) and uu5 popovers (they live in portals, e.g. the rich text toolbar) follow the brightness of the app
    <AppBackgroundProvider background={theme.theme === "dark" ? "dark" : "light"}>
    <BackgroundProvider background={theme.theme === "dark" ? "dark" : "light"}>
      <ToastProvider>
        <MenuUpdateCheck />
        {project ? <CourseScreen key={project.dir} {...shared} project={project} onBack={() => setProject(null)} onOpenProject={setProject} onNewProject={() => { setProject(null); setCreateRequest((n) => n + 1); }} /> : <Dashboard {...shared} onOpen={setProject} createRequest={createRequest} />}
        {globalRules && <RulesDialog dir={null} onClose={() => setGlobalRules(false)} />}
        {settings && <SettingsDialog theme={theme} onClose={() => setSettings(false)} />}
      </ToastProvider>
    </BackgroundProvider>
    </AppBackgroundProvider>
  );
}
