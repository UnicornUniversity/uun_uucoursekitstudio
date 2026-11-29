// The language of the app (Settings ▸ Vzhled / Appearance): Czech or English. Every text of the window is written as t(cs, en), so the
// two versions stay side by side in the code. A change reloads the window (and the main process rebuilds the menu in that language).
const KEY = "ckstudio.lang";

export const UI_LANGS = [["cs", "Čeština"], ["en", "English"]];

/** The language in use: the one chosen in Settings, else the language of the system (Czech or Slovak → Czech, anything else → English). */
export const uiLang = (() => {
  try { const v = localStorage.getItem(KEY); if (v === "cs" || v === "en") return v; } catch { /* per viewer */ }
  if (typeof window === "undefined") return "cs"; // outside a window (tests in Node, which has a navigator too): Czech, the original texts
  const nav = globalThis.navigator?.language ?? "";
  return /^(cs|sk)\b/i.test(nav) ? "cs" : "en";
})();

/** The text in the language of the app. Both versions are given: t("Uložit", "Save"), t(`Přidáno: ${n}`, `Added: ${n}`). */
export const t = (cs, en) => (uiLang === "en" ? en : cs);

/** A count with its noun: plural(3, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"]) → "3 lekce" / "3 lessons". */
export function plural(n, cs, en) {
  if (uiLang === "en") return `${n} ${n === 1 ? en[0] : en[1]}`;
  return `${n} ${n === 1 ? cs[0] : n > 1 && n < 5 ? cs[1] : cs[2]}`;
}

/** The locale for dates and numbers (toLocaleString). */
export const locale = () => (uiLang === "en" ? "en-GB" : "cs-CZ");

/** Switch the language: kept, the menu follows, the window reloads in it. */
export async function setUiLang(lang) {
  try { localStorage.setItem(KEY, lang === "en" ? "en" : "cs"); } catch { /* per viewer */ }
  try { await window.studio?.call("app:setLang", lang); } catch { /* the menu follows on the next start */ }
  location.reload();
}

/** Tell the main process the language at start, so the menu is in it. */
export const announceUiLang = () => window.studio?.call("app:setLang", uiLang).catch(() => {});
