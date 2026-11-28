import React from "react";
import { useState, useEffect, useCallback, BackgroundProvider, AppBackgroundProvider } from "uu5g05";
import { call, on } from "./api.js";
import { useTheme } from "./useTheme.js";
import { ToastProvider } from "./ui.jsx";
import Dashboard from "./Dashboard.jsx";
import CourseScreen from "./CourseScreen.jsx";
import SettingsDialog from "./SettingsDialog.jsx";

export default function App() {
  const theme = useTheme();
  const [account, setAccount] = useState(null);
  const [project, setProject] = useState(null); // { dir, name }
  const [settings, setSettings] = useState(false);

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
        {project ? <CourseScreen {...shared} project={project} onBack={() => setProject(null)} /> : <Dashboard {...shared} onOpen={setProject} />}
        {settings && <SettingsDialog theme={theme} onClose={() => setSettings(false)} />}
      </ToastProvider>
    </BackgroundProvider>
    </AppBackgroundProvider>
  );
}
