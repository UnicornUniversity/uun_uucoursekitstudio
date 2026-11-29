// The application menu as a plain template (Electron's Menu.buildFromTemplate input), as in uu5Mock Studio (src/main/menu.mjs), so it
// can be tested without Electron. Custom items only send an action id to the window, which owns the dialogs and the state; Edit and
// Window are standard roles (the text editing shortcuts of the editors and the chat depend on them).

/** `projects` [{ dir, name }], `current` the dir of the open course or null, `send(actionId)`. */
export function buildMenuTemplate({ platform = process.platform, appName = "uuCourseKit Studio", projects = [], current = null, isDev = false, send = () => {} }) {
  const mac = platform === "darwin";
  const has = Boolean(current);
  const item = (label, id, extra = {}) => ({ label, click: () => send(id), ...extra });
  const sep = { type: "separator" };
  const fileManager = mac ? "Finderu" : platform === "win32" ? "Průzkumníku" : "správci souborů";

  const appMenu = {
    label: appName,
    submenu: [
      item(`O aplikaci ${appName}`, "app:about"), item("Zkontrolovat aktualizace…", "update:check"), sep,
      item("Nastavení…", "settings:open", { accelerator: "CmdOrCtrl+," }), sep,
      { role: "services", label: "Služby" }, sep, { role: "hide", label: `Skrýt ${appName}` }, { role: "hideOthers", label: "Skrýt ostatní" }, { role: "unhide", label: "Zobrazit vše" }, sep,
      { role: "quit", label: `Ukončit ${appName}` },
    ],
  };

  // File: courses (projects) — linking a course, opening one, back to all of them, where it lives
  const file = {
    label: "Soubor",
    submenu: [
      item("Propojit kurz…", "project:new", { accelerator: "CmdOrCtrl+N" }),
      {
        label: "Otevřít kurz",
        submenu: projects.length
          ? projects.map((p) => ({ label: p.name, type: "radio", checked: p.dir === current, click: () => send(`project:open:${p.dir}`) }))
          : [{ label: "(zatím žádné kurzy)", enabled: false }],
      },
      item("Všechny kurzy", "project:close", { accelerator: "Shift+CmdOrCtrl+D", enabled: has }),
      sep,
      item("Pravidla pro všechny kurzy…", "rules:global"),
      sep,
      item(`Zobrazit kurz ve ${fileManager}`, "project:reveal", { enabled: has }),
      item(`Zobrazit složku kurzů ve ${fileManager}`, "folder:reveal"),
      sep,
      ...(mac ? [] : [item("Nastavení…", "settings:open", { accelerator: "CmdOrCtrl+," }), sep]),
      mac ? { role: "close", label: "Zavřít okno" } : { role: "quit", label: "Konec" },
    ],
  };

  const edit = {
    label: "Úpravy",
    // Undo / Redo: in a text field they undo the typing, elsewhere the last change of the course (the window decides, as in
    // uu5Mock Studio); the shortcuts are shown but not registered, so the editors still get ⌘Z themselves
    submenu: [item("Zpět", "edit:undo", { accelerator: "CmdOrCtrl+Z", registerAccelerator: false }), item("Znovu", "edit:redo", { accelerator: "Shift+CmdOrCtrl+Z", registerAccelerator: false }), sep, { role: "cut", label: "Vyjmout" }, { role: "copy", label: "Kopírovat" }, { role: "paste", label: "Vložit" }, { role: "pasteAndMatchStyle", label: "Vložit bez formátování" }, { role: "selectAll", label: "Vybrat vše" }],
  };

  // Course: what the open course is made of and its exchange with uuCourseKit
  const course = {
    label: "Kurz",
    submenu: [
      item("Nastavení kurzu", "course:settings", { enabled: has }),
      item("Pravidla…", "course:rules", { accelerator: "Alt+CmdOrCtrl+R", enabled: has }),
      item("Studijní materiály", "course:sources", { enabled: has }),
      item("Náhled a revize", "course:preview", { accelerator: "Alt+CmdOrCtrl+V", enabled: has }),
      item("Verze", "course:versions", { enabled: has }),
      sep,
      item("Stáhnout z uuCourseKit", "course:pull", { accelerator: "Shift+CmdOrCtrl+R", enabled: has }),
      item("Publikovat do uuCourseKit…", "course:publish", { accelerator: "Shift+CmdOrCtrl+P", enabled: has }),
      item("Otevřít v uuCourseKit", "course:openRemote", { enabled: has }),
    ],
  };

  const chat = {
    label: "Agent",
    submenu: [
      item("Nová konverzace", "chat:new", { accelerator: "Shift+CmdOrCtrl+N", enabled: has }),
      item("Zobrazit / skrýt agenta", "chat:toggle", { accelerator: "Shift+CmdOrCtrl+L", enabled: has }),
      item("Plány agenta…", "agent:plans", { accelerator: "Alt+CmdOrCtrl+P", enabled: has }),
    ],
  };

  const view = {
    label: "Zobrazení",
    submenu: [
      { role: "resetZoom", label: "Skutečná velikost" }, { role: "zoomIn", label: "Zvětšit" }, { role: "zoomOut", label: "Zmenšit" },
      ...(mac ? [] : [sep, { role: "togglefullscreen", label: "Celá obrazovka" }]), // macOS adds its own Full Screen item
      ...(isDev ? [sep, { role: "reload" }, { role: "forceReload" }, { role: "toggleDevTools" }] : []),
    ],
  };

  const windowMenu = { label: "Okno", submenu: [{ role: "minimize", label: "Minimalizovat" }, ...(mac ? [{ role: "zoom", label: "Zvětšit okno" }, sep, { role: "front", label: "Vše do popředí" }] : [{ role: "close", label: "Zavřít" }])] };
  const help = { label: "Nápověda", role: "help", submenu: [item("Zkontrolovat aktualizace…", "update:check"), ...(mac ? [] : [sep, item(`O aplikaci ${appName}`, "app:about")])] };

  return [...(mac ? [appMenu] : []), file, edit, course, chat, view, windowMenu, help];
}
