// The Plus4U account button of uu5Mock Studio (accountButton.js there): signed out a person icon (click signs in), signed in the photo
// of the person or the initials; a click opens a small menu with the name, the uuIdentity and Sign out.
import React from "react";
import { useState, useEffect, useRef } from "uu5g05";
import { call } from "./api.js";
import { t } from "./i18n.js";
import { Ico, useToast } from "./ui.jsx";

export const initialsOf = (name) => String(name ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";

export default function AccountButton({ account, onChange }) {
  const st = account ?? { signedIn: false };
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(null); // { top, left }
  const btn = useRef(null), box = useRef(null);
  const toast = useToast();

  useEffect(() => {
    setPhoto(null);
    if (st.signedIn) call("account:photo").then((p) => { if (typeof p === "string" && p.startsWith("data:image/")) setPhoto(p); }, () => {});
  }, [st.signedIn, st.uuIdentity]);
  useEffect(() => {
    if (!menu) return;
    const close = (e) => { if (!box.current?.contains(e.target) && !btn.current?.contains(e.target)) setMenu(null); };
    const esc = (e) => { if (e.key === "Escape") setMenu(null); };
    document.addEventListener("click", close); document.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("click", close); document.removeEventListener("keydown", esc, true); };
  }, [menu]);

  async function signIn() {
    setBusy(true);
    try { const r = await call("account:login"); toast(r?.name ? t(`Přihlášeno do Plus4U jako ${r.name}.`, `Signed in to Plus4U as ${r.name}.`) : t("Přihlášeno do Plus4U.", "Signed in to Plus4U.")); }
    catch (e) { if (!/cancel/i.test(e.message)) toast(t(`Přihlášení do Plus4U se nepodařilo: ${e.message}`, `Couldn’t sign in to Plus4U: ${e.message}`), { err: true }); }
    finally { setBusy(false); onChange(); }
  }
  async function signOut() {
    setMenu(null);
    try { await call("account:logout"); } catch (e) { toast(t(`Odhlášení se nepodařilo: ${e.message}`, `Couldn’t sign out: ${e.message}`), { err: true }); }
    onChange();
  }
  function click() {
    if (busy) return;
    if (!st.signedIn) return signIn();
    if (menu) return setMenu(null);
    const r = btn.current.getBoundingClientRect();
    setMenu({ top: r.bottom + 6, right: Math.max(8, innerWidth - r.right) });
  }

  const label = busy ? t("Přihlašuji do Plus4U…", "Signing in to Plus4U…") : st.signedIn ? `Plus4U: ${st.name} (${st.uuIdentity})` : st.expired ? t(`Přihlášení do Plus4U vypršelo (${st.name}). Klikněte pro nové přihlášení.`, `Plus4U sign-in expired (${st.name}). Click to sign in again.`) : t("Přihlásit do Plus4U", "Sign in to Plus4U");
  const pic = (cls) => (photo ? <img src={photo} alt="" /> : <span className={cls}>{initialsOf(st.name)}</span>);
  return (
    <>
      <button ref={btn} type="button" className={`icon acctbtn${busy ? " busy" : ""}`} disabled={busy} title={label} aria-label={label} aria-haspopup={st.signedIn ? "menu" : "false"} onClick={click}>
        {st.signedIn ? pic("acct-ini") : <Ico name="person" />}
      </button>
      {menu && (
        <div id="acctmenu" ref={box} role="menu" style={{ top: menu.top, right: menu.right, left: "auto" }}>
          <div className="acct-head">{pic("acct-ini")}<div><b>{st.name}</b><span className="mute">{st.uuIdentity}</span></div></div>
          <span className="pm-sep" />
          <button type="button" role="menuitem" onClick={signOut}>{t("Odhlásit se z Plus4U", "Sign out of Plus4U")}</button>
        </div>
      )}
    </>
  );
}
