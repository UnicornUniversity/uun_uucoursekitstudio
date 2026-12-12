// The application menu as a plain template (Electron's Menu.buildFromTemplate input), as in uu5Mock Studio (src/main/menu.mjs), so it
// can be tested without Electron. Custom items only send an action id to the window, which owns the dialogs and the state; Edit and
// Window are standard roles (the text editing shortcuts of the editors and the chat depend on them).

/** `agents` false: no Claude Code or Codex can be used (the Agent items are greyed; the plans stay readable). `lang` "cs" | "en"; `projects` [{ dir, name }], `current` the dir of the open course or null, `send(actionId)`. */
export function buildMenuTemplate({ platform = process.platform, appName = "uuCourseKit Studio", projects = [], current = null, isDev = false, lang = "cs", agents = true, send = () => {} }) {
  const L = (cs, en) => (lang === "en" ? en : cs); // the language of the app (Settings)
  const mac = platform === "darwin";
  const has = Boolean(current);
  const item = (label, id, extra = {}) => ({ label, click: () => send(id), ...extra });
  const sep = { type: "separator" };
  const fileManager = mac ? "Finderu" : platform === "win32" ? "Průzkumníku" : "správci souborů";
  const fileManagerEn = mac ? "Finder" : platform === "win32" ? "Explorer" : "File Manager";

  const appMenu = {
    label: appName,
    submenu: [
      item(L(`O aplikaci ${appName}`, `About ${appName}`), "app:about"), item(L("Zkontrolovat aktualizace…", "Check for Updates…"), "update:check"), sep,
      item(L("Nastavení…", "Settings…"), "settings:open", { accelerator: "CmdOrCtrl+," }), sep,
      { role: "services", label: L("Služby", "Services") }, sep, { role: "hide", label: L(`Skrýt ${appName}`, `Hide ${appName}`) }, { role: "hideOthers", label: L("Skrýt ostatní", "Hide Others") }, { role: "unhide", label: L("Zobrazit vše", "Show All") }, sep,
      { role: "quit", label: L(`Ukončit ${appName}`, `Quit ${appName}`) },
    ],
  };

  // File: courses (projects) — linking a course, opening one, back to all of them, where it lives
  const file = {
    label: L("Soubor", "File"),
    submenu: [
      item(L("Přidat kurz z uuCourseKit…", "Add a Course from uuCourseKit…"), "project:new", { accelerator: "CmdOrCtrl+N" }),
      {
        label: L("Otevřít kurz", "Open Course"),
        submenu: projects.length
          ? projects.map((p) => ({ label: p.name, type: "radio", checked: p.dir === current, click: () => send(`project:open:${p.dir}`) }))
          : [{ label: L("(zatím žádné kurzy)", "(no courses yet)"), enabled: false }],
      },
      item(L("Dashboard (všechny kurzy)", "Dashboard"), "project:close", { accelerator: "Shift+CmdOrCtrl+D", enabled: has }),
      item(L("Zavřít kurz", "Close Course"), "project:close", { accelerator: "Shift+CmdOrCtrl+W", enabled: has }),
      sep,
      item(L("Importovat zálohu…", "Import a Backup…"), "backup:restore"),
      sep,
      item(L("Pravidla pro všechny kurzy…", "Rules for All Courses…"), "rules:global"),
      sep,
      item(L(`Zobrazit kurz ve ${fileManager}`, `Show the Course in ${fileManagerEn}`), "project:reveal", { enabled: has }),
      item(L(`Zobrazit složku kurzů ve ${fileManager}`, `Show the Courses Folder in ${fileManagerEn}`), "folder:reveal"),
      sep,
      ...(mac ? [] : [item(L("Nastavení…", "Settings…"), "settings:open", { accelerator: "CmdOrCtrl+," }), sep]),
      mac ? { role: "close", label: L("Zavřít okno", "Close Window") } : { role: "quit", label: L("Konec", "Quit") },
    ],
  };

  const edit = {
    label: L("Úpravy", "Edit"),
    // Undo / Redo: in a text field they undo the typing, elsewhere the last change of the course (the window decides, as in
    // uu5Mock Studio); the shortcuts are shown but not registered, so the editors still get ⌘Z themselves
    submenu: [item(L("Zpět", "Undo"), "edit:undo", { accelerator: "CmdOrCtrl+Z", registerAccelerator: false }), item(L("Znovu", "Redo"), "edit:redo", { accelerator: "Shift+CmdOrCtrl+Z", registerAccelerator: false }), sep, { role: "cut", label: L("Vyjmout", "Cut") }, { role: "copy", label: L("Kopírovat", "Copy") }, { role: "paste", label: L("Vložit", "Paste") }, { role: "pasteAndMatchStyle", label: L("Vložit bez formátování", "Paste and Match Style") }, { role: "selectAll", label: L("Vybrat vše", "Select All") }],
  };

  // Course: what the open course is made of and its exchange with uuCourseKit
  const course = {
    label: L("Kurz", "Course"),
    submenu: [
      item(L("Nastavení kurzu", "Course Settings"), "course:settings", { enabled: has }),
      item(L("Pravidla…", "Rules…"), "course:rules", { accelerator: "Alt+CmdOrCtrl+R", enabled: has }),
      item(L("Studijní materiály", "Study Materials"), "course:sources", { enabled: has }),
      item(L("Náhled a revize", "Preview and Review"), "course:preview", { accelerator: "Alt+CmdOrCtrl+V", enabled: has }),
      item(L("Historie změn", "Change history"), "course:changeHistory", { accelerator: "Shift+CmdOrCtrl+H", enabled: has }),
      item(L("Verze", "Versions"), "course:versions", { enabled: has }),
      item(L("Exportovat zálohu…", "Export a Backup…"), "course:backup", { enabled: has }),
      item(L("Importovat zálohu…", "Import a Backup…"), "course:importBackup", { enabled: has }),
      sep,
      item(L("Propojit s uuCourseKit…", "Link with uuCourseKit…"), "course:link", { enabled: has }),
      item(L("Stáhnout z uuCourseKit", "Pull from uuCourseKit"), "course:pull", { accelerator: "Shift+CmdOrCtrl+R", enabled: has }),
      item(L("Publikovat do uuCourseKit…", "Publish to uuCourseKit…"), "course:publish", { accelerator: "Shift+CmdOrCtrl+P", enabled: has }),
      item(L("Otevřít v uuCourseKit", "Open in uuCourseKit"), "course:openRemote", { enabled: has }),
    ],
  };

  const chat = {
    label: "Agent",
    submenu: [
      item(L("Nová konverzace", "New Chat"), "chat:new", { accelerator: "Shift+CmdOrCtrl+N", enabled: has && agents }),
      item(L("Zobrazit / skrýt agenta", "Show / Hide Agent"), "chat:toggle", { accelerator: "Shift+CmdOrCtrl+L", enabled: has && agents }),
      item(L("Plány agenta…", "Agent Plans…"), "agent:plans", { accelerator: "Alt+CmdOrCtrl+P", enabled: has }),
    ],
  };

  const view = {
    label: L("Zobrazení", "View"),
    submenu: [
      { role: "resetZoom", label: L("Skutečná velikost", "Actual Size") }, { role: "zoomIn", label: L("Zvětšit", "Zoom In") }, { role: "zoomOut", label: L("Zmenšit", "Zoom Out") },
      ...(mac ? [] : [sep, { role: "togglefullscreen", label: L("Celá obrazovka", "Full Screen") }]), // macOS adds its own Full Screen item
      ...(isDev ? [sep, { role: "reload" }, { role: "forceReload" }, { role: "toggleDevTools" }] : []),
    ],
  };

  const windowMenu = { label: L("Okno", "Window"), submenu: [{ role: "minimize", label: L("Minimalizovat", "Minimize") }, ...(mac ? [{ role: "zoom", label: L("Zvětšit okno", "Zoom") }, sep, { role: "front", label: L("Vše do popředí", "Bring All to Front") }] : [{ role: "close", label: L("Zavřít", "Close") }])] };
  const help = { label: L("Nápověda", "Help"), role: "help", submenu: [item(L("Uživatelská příručka…", "User Guide…"), "app:help", { accelerator: "CmdOrCtrl+Shift+/" }), item(L("Úvodní prohlídka…", "Welcome Tour…"), "app:tour"), sep, item(L("Zkontrolovat aktualizace…", "Check for Updates…"), "update:check"), ...(mac ? [] : [sep, item(L(`O aplikaci ${appName}`, `About ${appName}`), "app:about")])] };

  return [...(mac ? [appMenu] : []), file, edit, course, chat, view, windowMenu, help];
}
