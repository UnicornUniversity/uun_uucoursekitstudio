// Building blocks in the look of uu5Mock Studio: its icons (stroke SVG, class "ico"), the toast, dialogs with the cross.
import React, { createContext, useContext, useRef, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { useState, useEffect, useCallback } from "uu5g05";
import { t } from "./i18n.js";

const P = {
  plus: <><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></>,
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  clock: <><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 14" /></>,
  person: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="10" r="3" /><path d="M6.2 18.4a6.5 6.5 0 0 1 11.6 0" /></>,
  cross: <><line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></>,
  back: <polyline points="15 18 9 12 15 6" />,
  chevR: <polyline points="9 6 15 12 9 18" />,
  chevD: <polyline points="6 9 12 15 18 9" />,
  share: <><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" /></>,
  copy: <><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>,
  chevU: <polyline points="18 15 12 9 6 15" />,
  sparkle: <><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></>,
  upload: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></>,
  crop: <><path d="M6 2v14a2 2 0 0 0 2 2h14" /><path d="M18 22V8a2 2 0 0 0-2-2H2" /></>,
  file: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><polyline points="14 3 14 9 20 9" /><line x1="8" y1="13" x2="16" y2="13" /><line x1="8" y1="17" x2="13" y2="17" /></>,
  download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></>,
  more: <><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></>,
  layers: <><polygon points="12 2 2 7 12 12 22 7 12 2" /><polyline points="2 17 12 22 22 17" /><polyline points="2 12 12 17 22 12" /></>,
  // the two directions of the exchange with uuCourseKit: down (Download) and up (Publish)
  cloudDown: <><polyline points="8 17 12 21 16 17" /><line x1="12" y1="12" x2="12" y2="21" /><path d="M20.88 18.09A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.29" /></>,
  cloudUp: <><polyline points="16 16 12 12 8 16" /><line x1="12" y1="12" x2="12" y2="21" /><path d="M20.4 18.4A5 5 0 0 0 18 9h-1.3A8 8 0 1 0 3 16.3" /></>,
  sync: <><polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" /><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" /></>,
  open: <><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
  list: <><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><circle cx="4" cy="6" r="1" /><circle cx="4" cy="12" r="1" /><circle cx="4" cy="18" r="1" /></>,
  undo: <><polyline points="9 14 4 9 9 4" /><path d="M20 20v-7a4 4 0 0 0-4-4H4" /></>,
  book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></>,
  eye: <><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" /><circle cx="12" cy="12" r="3" /></>,
  search: <><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></>,
  history: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><polyline points="3 3 3 8 8 8" /><polyline points="12 7 12 12 15 14" /></>,
  trash: <><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6M14 11v6M9 6V4h6v2" /></>,
  check: <polyline points="20 6 9 17 4 12" />,
  alert: <><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  shield: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
  comment: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.2-4.4A8 8 0 1 1 21 12z" />,
  hidden: <><path d="M17.9 17.9A10 10 0 0 1 12 20c-7 0-11-8-11-8a18 18 0 0 1 5.1-5.9M9.9 4.2A9 9 0 0 1 12 4c7 0 11 8 11 8a18 18 0 0 1-2.2 3.2" /><line x1="1" y1="1" x2="23" y2="23" /></>,
};

export function Ico({ name }) {
  return <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">{P[name]}</svg>;
}

// ---- toast (bottom centre, as in uu5Mock Studio) ----
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

/**
 * A tooltip by the mouse (x, y from clientX/Y). It is drawn into <body>: inside a card with the glass effect (backdrop-filter)
 * `position: fixed` would count from the card, not the window, and the tip would land far off. Kept inside the window.
 */
export function HoverTip({ x, y, className = "cm-tip", children }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ left: x + 12, top: y + 12 });
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    setPos({ left: x + 12 + w > vw - 8 ? Math.max(8, x - 12 - w) : x + 12, top: y + 12 + h > vh - 8 ? Math.max(8, y - 12 - h) : y + 12 });
  }, [x, y]);
  return createPortal(<div ref={ref} className={className} style={pos}>{children}</div>, document.body);
}
export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const show = useCallback((msg, { err = false, ms = 4200 } = {}) => setToast({ msg, err, id: Date.now(), ms }), []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), toast.ms); return () => clearTimeout(t); }, [toast]);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {toast && <div id="toast" className={toast.err ? "err" : ""} role="status"><span className="toast-msg">{toast.msg}</span></div>}
    </ToastCtx.Provider>
  );
}

/** A dialog of uu5Mock Studio: the scrim (`boxId` selects its CSS, e.g. "setbox", "dialog", "confirm"), the card, the title with the cross. */
export function Dialog({ boxId, title, onClose, children, as = "div", onSubmit, role = "dialog" }) {
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    document.addEventListener("keydown", k, true);
    return () => document.removeEventListener("keydown", k, true);
  }, [onClose]);
  const Card = as;
  // drawn into <body>: a dialog opened from inside a card with the glass effect (backdrop-filter) would otherwise be confined to that card
  return createPortal(
    <div id={boxId} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <Card className="card" role={role} aria-modal="true" aria-label={title} onSubmit={onSubmit ? (e) => { e.preventDefault(); onSubmit(e); } : undefined}>
        <div className="dlg-head">
          <h2>{title}</h2>
          <button type="button" className="dlg-x icon" title={t("Zavřít (Esc)", "Close (Esc)")} aria-label={t("Zavřít", "Close")} onClick={onClose}><Ico name="cross" /></button>
        </div>
        {children}
      </Card>
    </div>,
    document.body,
  );
}

/** "Are you sure" in the look of uu5Mock Studio (#confirm). */
export function Confirm({ title, detail, okText, danger = false, onOk, onCancel }) {
  return (
    <Dialog boxId="confirm" role="alertdialog" title={title} onClose={onCancel}>
      <p className="mute">{detail}</p>
      <div className="row">
        <button type="button" onClick={onCancel}>{t("Zrušit", "Cancel")}</button>
        <button type="button" id="cf-ok" className={danger ? "danger" : ""} onClick={onOk} autoFocus>{okText}</button>
      </div>
    </Dialog>
  );
}

/** Instead of what needs the agent when none can be used: says why and opens Settings (App.jsx listens for "ckstudio:settings"). */
export function NoAgentNote({ what }) {
  return (
    <div className="cv-card sh-offer no-agent" role="status">
      <Ico name="alert" />
      <span className="grow">{what ?? t("Funkce s AI potřebují Claude Code nebo Codex.", "AI features need Claude Code or Codex.")} {t("Na tomto počítači není žádný agent nainstalovaný ani přihlášený; vše ostatní funguje.", "No agent is installed and signed in on this computer; everything else works.")}</span>
      <button type="button" onClick={() => dispatchEvent(new CustomEvent("ckstudio:settings"))}>{t("Nastavení", "Settings")}</button>
    </div>
  );
}

/** "⋯" with the less frequent actions of a row: [{ label, hint, onClick }] (falsy items are left out). */
export function MoreMenu({ items, disabled }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const list = items.filter(Boolean);
  if (!list.length) return null;
  return (
    <span className="addmenu au-more" ref={box}>
      <button type="button" className="icon" disabled={disabled} aria-haspopup="menu" aria-expanded={open} title={t("Další akce", "More actions")} aria-label={t("Další akce", "More actions")} onClick={() => setOpen(!open)}><Ico name="more" /></button>
      {open && (
        <div className="addmenu-list au-more-list" role="menu">
          {list.map((it) => <button key={it.label} type="button" role="menuitem" className={it.sep ? "sep" : undefined} disabled={it.disabled} onClick={() => { setOpen(false); it.onClick(); }}><span><b>{it.label}</b>{it.hint && <span className="mute">{it.hint}</span>}</span></button>)}
        </div>
      )}
    </span>
  );
}
