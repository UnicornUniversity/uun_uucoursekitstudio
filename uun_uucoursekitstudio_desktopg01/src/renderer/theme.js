// Runs before the page paints (no flash). Same preferences as uu5Mock Studio (theme.js there): Theme preference: "auto" | "light" | "dark"; Glass Effect: on/off (macOS only).
(() => {
  const THEME = "ckstudio.theme", GLASS = "ckstudio.glass";
  const read = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const mq = matchMedia("(prefers-color-scheme: dark)");
  const listeners = new Set();
  const isMac = /Mac/.test(navigator.platform);
  const state = () => ({ pref: read(THEME, "auto"), theme: document.documentElement.dataset.theme, glass: Boolean(document.body?.dataset.glass !== undefined), glassAvailable: isMac });
  const resolve = (pref) => (pref === "auto" ? (mq.matches ? "dark" : "light") : pref);
  function apply() {
    const pref = read(THEME, "auto");
    document.documentElement.dataset.theme = resolve(pref);
    document.documentElement.dataset.platform = isMac ? "darwin" : (/Win/.test(navigator.platform) ? "win32" : "linux");
    const glass = isMac && read(GLASS, "0") === "1";
    if (document.body) { if (glass) document.body.dataset.glass = ""; else delete document.body.dataset.glass; }
    window.studio?.call?.("theme:set", pref).catch(() => {}); // the native parts (title bar, menus) follow
    for (const fn of listeners) fn(state());
  }
  window.__theme = {
    get: state,
    setTheme(pref) { write(THEME, ["light", "dark"].includes(pref) ? pref : "auto"); apply(); },
    setGlass(on) { write(GLASS, on ? "1" : "0"); apply(); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  apply();
  document.addEventListener("DOMContentLoaded", apply);
  mq.addEventListener("change", apply);
})();
