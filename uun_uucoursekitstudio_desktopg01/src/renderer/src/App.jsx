import React from "react";
import { refreshAgents } from "@uun/uustudio-ui/agentAvailability.js";
import { useState, useEffect, useCallback, useRef, BackgroundProvider, AppBackgroundProvider } from "uu5g05";
import { announceUiLang, t } from "@uun/uustudio-ui/i18n.js";
import { call, on, useMenuAction } from "./api.js";
import { useTheme } from "@uun/uustudio-ui/useTheme.js";
import { ToastProvider, useToast } from "@uun/uustudio-ui/ui.jsx";
import { checkNow } from "@uun/uustudio-ui/UpdateStrips.jsx";
import Dashboard from "./Dashboard.jsx";
import CourseScreen from "./CourseScreen.jsx";
import SettingsDialog from "@uun/uustudio-ui/SettingsDialog.jsx";
import RulesDialog from "./RulesDialog.jsx";
import HelpDialog from "@uun/uustudio-ui/HelpDialog.jsx";
import Tour, { tourSeen } from "@uun/uustudio-ui/Tour.jsx";
import { TOUR_CARDS, TOUR_VERSION } from "./tourCards.jsx";
import { appEvent } from "@uun/uustudio-ui/config.js";
import About from "./About.jsx";
import SignInWait from "@uun/uustudio-ui/SignInWait.jsx";
import { RestoreBackupDialog, ReplacedNote } from "./BackupDialogs.jsx";

/** "Check for Updates…" of the menu: asks GitHub and tells the result (inside the toast provider). */
function MenuUpdateCheck() {
  const toast = useToast();
  useMenuAction(async (id) => {
    if (id !== "update:check") return;
    await checkNow(toast);
  }, useRef, useEffect);
  return null;
}

export default function App() {
  const theme = useTheme();
  const [account, setAccount] = useState(null);
  const [project, setProject] = useState(null); // { dir, name }
  const [settings, setSettings] = useState(false);
  const [createRequest, setCreateRequest] = useState(0); // "Add a course from uuCourseKit…" from the menu
  const [globalRules, setGlobalRules] = useState(false); // rules of all courses opened from the menu with no course open
  const [help, setHelp] = useState(null); // { at? } — Help → User Guide…
  const [restore, setRestore] = useState(false); // File → Import a Backup…
  const [replaced, setReplaced] = useState(null); // a course replaced by a backup: where its previous state was saved
  const [about, setAbout] = useState(false); // uuCourseKit Studio › About… (the dialog of uu5Mock Studio)
  const [tour, setTour] = useState(false); // the welcome tour: by itself on the first run, then from Help → Welcome Tour…
  useEffect(() => { if (!tourSeen(TOUR_VERSION)) { const id = setTimeout(() => setTour(true), 600); return () => clearTimeout(id); } }, []);
  useEffect(() => { announceUiLang(); }, []); // the menu in the language of the app
  useEffect(() => { refreshAgents(); }, []); // the menu greys the Agent items when no agent can be used
  // "Settings…" from a note that an agent is missing (NoAgentNote in ui.jsx)
  useEffect(() => { const open = () => setSettings(true); const ev = appEvent("settings"); addEventListener(ev, open); return () => removeEventListener(ev, open); }, []);
  useEffect(() => { call("app:menuContext", project?.dir ?? null).catch(() => {}); }, [project?.dir]);
  useMenuAction(async (id) => {
    if (id === "settings:open") setSettings(true);
    else if (id === "app:help") { setTour(false); setHelp({}); }
    else if (id === "app:tour") { setHelp(null); setTour(true); }
    else if (id === "app:about") setAbout(true);
    // a Help Topic picked in the search field of the macOS Help menu (main/helpSearch.mjs)
    else if (id.startsWith("help:open:")) { const [file, anchor = ""] = id.slice("help:open:".length).split("#"); setTour(false); setHelp({ at: { file, anchor }, n: Date.now() }); }
    else if (id.startsWith("help:search:")) { setTour(false); setHelp({ search: id.slice("help:search:".length), n: Date.now() }); }
    else if (id === "rules:global" && !project) setGlobalRules(true);
    else if (id === "backup:restore") setRestore(true);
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
        <SignInWait />
        {project ? <CourseScreen key={`${project.dir}#${project.n ?? 0}`} {...shared} project={project} onBack={() => setProject(null)} onOpenProject={setProject} onReplaced={(r) => { setProject({ dir: r.dir, name: r.name, n: Date.now() }); setReplaced(r); }} onNewProject={() => { setProject(null); setCreateRequest((n) => n + 1); }} /> : <Dashboard {...shared} onOpen={setProject} createRequest={createRequest} onRestore={() => setRestore(true)} />}
        {restore && <RestoreBackupDialog onClose={() => setRestore(false)} onDone={(r) => { setRestore(false); setProject({ dir: r.dir, name: r.name, n: Date.now(), ...(r.mode === "version" ? { openTab: "versions" } : {}) }); if (r.mode === "replace" || r.mode === "content" || (r.mode === "new" && (r.linkMode || r.linkError))) setReplaced(r); }} />}
        {replaced && <ReplacedNote r={replaced} onClose={() => setReplaced(null)} />}
        {globalRules && <RulesDialog dir={null} onClose={() => setGlobalRules(false)} />}
        {settings && <SettingsDialog theme={theme} onClose={() => { setSettings(false); refreshAgents(); }} />}
        {help && <HelpDialog key={help.n ?? 0} at={help.at} search={help.search} onClose={() => setHelp(null)} />}
        {tour && <Tour cards={TOUR_CARDS} version={TOUR_VERSION} onClose={() => setTour(false)} />}
        {about && <About onClose={() => setAbout(false)} />}
      </ToastProvider>
    </BackgroundProvider>
    </AppBackgroundProvider>
  );
}
