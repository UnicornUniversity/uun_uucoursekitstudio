// The main process, as the window sees it (preload.cjs → window.studio).
import { t, locale } from "./i18n.js";

const bridge = () => {
  if (!window.studio) throw new Error("The app bridge is missing (window.studio).");
  return window.studio;
};

export const call = (channel, ...args) => bridge().call(channel, ...args);
export const on = (event, fn) => bridge().on(event, fn);

/** Actions of the application menu (main/menu.mjs): `fn(actionId)` — the latest `fn` is called, so it may use the current state. */
export function useMenuAction(fn, useRef, useEffect) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => on("menu:action", (id) => ref.current(id)), []);
}

/** First non-empty text of an LSI map, preferring `lang`. */
export function lsiText(v, lang = "cs") {
  if (v == null) return "";
  if (typeof v === "string") return v;
  return v[lang] || Object.values(v).find((t) => t && String(t).trim()) || "";
}

export const formatTs = (ts) => (ts ? new Date(ts).toLocaleString(locale(), { dateStyle: "medium", timeStyle: "short" }) : "—");

export const KIND_LABEL = { course: t("Kurz", "Course"), block: t("Blok", "Block"), topic: t("Téma", "Topic"), lesson: t("Lekce", "Lesson"), knowledgeCard: t("Kartička", "Card"), question: t("Otázka", "Question"), test: t("Test", "Test") };
