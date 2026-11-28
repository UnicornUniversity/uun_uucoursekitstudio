import { useState, useEffect } from "uu5g05";

/** The theme of theme.js: { pref, theme, glass, glassAvailable } and its setters. */
export function useTheme() {
  const t = window.__theme;
  const [state, setState] = useState(() => t?.get() ?? { pref: "auto", theme: "dark", glass: false, glassAvailable: false });
  useEffect(() => t?.subscribe(setState), [t]);
  return { ...state, setTheme: (p) => t?.setTheme(p), setGlass: (on) => t?.setGlass(on) };
}
