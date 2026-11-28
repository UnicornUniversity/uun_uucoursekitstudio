import { useState, useEffect, useCallback, useRef } from "uu5g05";
import { call } from "./api.js";

/**
 * An entity being edited: loads it, keeps the draft, saves it through course:mutate (updateEntity) with ⌘S / Ctrl+S.
 * Returns { data, set(patch | fn), dirty, saving, validation, save(), reload() }.
 */
export function useDraft(dir, key, { onSaved, toast } = {}) {
  const [orig, setOrig] = useState(null);
  const [data, setData] = useState(null);
  const [validation, setValidation] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const dataRef = useRef(null);
  dataRef.current = data;

  const reload = useCallback(() => {
    setError(null);
    return call("course:entity", dir, key).then((e) => { setOrig(e.data); setData(e.data); setValidation(e.validation); }, (e) => setError(e.message));
  }, [dir, key]);
  useEffect(() => { setData(null); reload(); }, [reload]);

  const dirty = data != null && orig != null && JSON.stringify(data) !== JSON.stringify(orig);
  const set = useCallback((patch) => setData((d) => (typeof patch === "function" ? patch(d) : { ...d, ...patch })), []);

  const save = useCallback(async () => {
    const d = dataRef.current;
    if (!d) return false;
    setSaving(true);
    try {
      const r = await call("course:mutate", dir, "updateEntity", key, d);
      const issues = r.issues[key];
      setValidation(issues ? { ok: false, issues } : { ok: true });
      await reload();
      toast?.(issues ? "Uloženo jako rozpracované: obsah zatím neodpovídá datovému modelu." : "Uloženo.", { err: Boolean(issues) });
      onSaved?.(r);
      return true;
    } catch (e) { toast?.(`Uložení se nepodařilo: ${e.message}`, { err: true }); return false; }
    finally { setSaving(false); }
  }, [dir, key, reload, toast, onSaved]);

  useEffect(() => {
    const k = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); } };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [save]);

  return { data, set, dirty, saving, validation, save, reload, error, revert: () => setData(orig) };
}
