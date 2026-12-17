// An author of the course picked from Plus4U People: type a name, pick the right person (with the photo, as Plus4U5Elements.PersonPhoto
// shows it), and the name and uuIdentity are filled in. Photos are cached on disk by the main process, so they show offline too.
import React from "react";
import { useState, useEffect, useRef } from "uu5g05";
import { call } from "./api.js";
import { t } from "@uun/uustudio-ui/i18n.js";

const photoCache = new Map(); // uuIdentity -> Promise<data URL | null> (for this window)
const photoOf = (id) => { if (!photoCache.has(id)) photoCache.set(id, call("people:photo", id).catch(() => null)); return photoCache.get(id); };
const initials = (name) => String(name ?? "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0] ?? "").join("").toUpperCase() || "?";

export function PersonPhoto({ uuIdentity, name, size = 32 }) {
  const [url, setUrl] = useState(null);
  useEffect(() => { let live = true; setUrl(null); if (uuIdentity) photoOf(uuIdentity).then((u) => live && setUrl(u)); return () => { live = false; }; }, [uuIdentity]);
  return url
    ? <img className="pp-photo" src={url} alt="" width={size} height={size} style={{ width: size, height: size }} />
    : <span className="pp-photo none" style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden="true">{initials(name)}</span>;
}

/** `value` { name, uuIdentity }; `onPick({ name, uuIdentity })`. */
export default function PersonPicker({ value, onPick, placeholder = t("Hledat v Plus4U People…", "Search Plus4U People…") }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState(null); // { items, more, total } | { error }
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef(null), seq = useRef(0);
  useEffect(() => {
    const term = q.trim();
    const n = ++seq.current; // a late answer to an older term (or to a cancelled search) is dropped
    if (term.length < 2) { setRes(null); setBusy(false); return; }
    const timer = setTimeout(async () => {
      setBusy(true);
      try { const r = await call("people:find", term); if (n === seq.current) { setRes(r); setHi(0); } } catch (e) { if (n === seq.current) setRes({ error: e.message }); } finally { if (n === seq.current) setBusy(false); }
    }, 350);
    return () => clearTimeout(timer);
  }, [q]);
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!box.current?.contains(e.target)) cancel(); };
    document.addEventListener("mousedown", away);
    window.addEventListener("blur", cancel);
    return () => { document.removeEventListener("mousedown", away); window.removeEventListener("blur", cancel); };
  }, [open]);
  // Cancelling (Escape, clicking or tabbing away, leaving the window) closes the list and forgets the search; a chosen person shows again.
  const cancel = () => { seq.current++; setOpen(false); setQ(""); setRes(null); setBusy(false); };
  const pick = (p) => { onPick({ name: p.name, uuIdentity: p.uuIdentity }); cancel(); };

  if (value?.uuIdentity && !open) {
    return (
      <div className="pp-chosen">
        <PersonPhoto uuIdentity={value.uuIdentity} name={value.name} />
        <span className="pp-name"><b>{value.name || t("(bez jména)", "(no name)")}</b><small>{value.uuIdentity}</small></span>
        <button type="button" className="secondary sm" onClick={() => { setOpen(true); setQ(value.name ?? ""); }} title={t("Vybrat jinou osobu", "Choose another person")}>{t("Změnit", "Change")}</button>
      </div>
    );
  }
  const items = res?.items ?? [];
  return (
    <div className="pp" ref={box}>
      <input className="field" autoFocus={open} value={q} placeholder={placeholder} onFocus={() => setOpen(true)} onBlur={(e) => { if (!box.current?.contains(e.relatedTarget)) cancel(); }} onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, items.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === "Enter" && items[hi]) { e.preventDefault(); pick(items[hi]); }
          else if (e.key === "Escape") { e.stopPropagation(); cancel(); }
        }} aria-label={t("Hledat osobu v Plus4U People", "Search for a person in Plus4U People")} />
      {open && q.trim().length >= 2 && (
        <div className="pp-menu" role="listbox" onMouseDown={(e) => e.preventDefault()}>
          {busy && !items.length && <div className="pp-note mute">{t("Hledám…", "Searching…")}</div>}
          {res?.error && <div className="pp-note err">{/sign|token|401|403/i.test(res.error) ? t("Pro hledání se přihlaste do Plus4U.", "Sign in to Plus4U to search.") : res.error}</div>}
          {res && !res.error && !items.length && !busy && <div className="pp-note mute">{t("Nikoho jsme nenašli.", "No one found.")}</div>}
          {items.map((p, i) => (
            <button key={p.uuIdentity} type="button" role="option" aria-selected={i === hi} className={`pp-item${i === hi ? " on" : ""}`} onMouseEnter={() => setHi(i)} onClick={() => pick(p)}>
              <PersonPhoto uuIdentity={p.uuIdentity} name={p.name} size={30} />
              <span className="pp-name"><b>{p.name}</b><small>{p.uuIdentity}</small></span>
            </button>
          ))}
          {res?.more && <div className="pp-note mute">{t(`Nalezeno ${res.total ?? "víc"} osob, ukazuji prvních ${items.length}. Upřesněte jméno (např. jméno i příjmení).`, `Found ${res.total ?? "more"} people, showing the first ${items.length}. Refine the name (e.g. first and last name).`)}</div>}
        </div>
      )}
    </div>
  );
}
