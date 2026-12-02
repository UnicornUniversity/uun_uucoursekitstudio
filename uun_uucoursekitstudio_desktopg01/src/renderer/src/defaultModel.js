// The default model (Settings ▸ AI agents): the model the chat, the fact review and the coverage check start with when a window opens.
// Not set (null), each of them starts with the model it was last used with. "" is a model too – Claude's own default.
import { useEffect } from "uu5g05";

const KEY = "ckstudio.defaultModel";
const EVENT = "ckstudio:defaultModel";

export const getDefaultModel = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const setDefaultModel = (model) => {
  try { if (model == null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, model); } catch { /* per viewer */ }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: model }));
};
/** The model a picker starts with: the default one, else the one remembered under `key`. */
export const initialModel = (key, fallback = "") => {
  const d = getDefaultModel();
  if (d != null) return d;
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
};
/** A default chosen in Settings while the picker is open switches it right away. */
export function useDefaultModel(setModel) {
  useEffect(() => {
    const on = (e) => { if (e.detail != null) setModel(e.detail); };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
}
