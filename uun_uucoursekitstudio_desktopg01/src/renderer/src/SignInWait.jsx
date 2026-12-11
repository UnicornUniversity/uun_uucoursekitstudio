// The Plus4U sign-in runs in the system browser (plus4uAuth of the core): while the browser waits for the person, a strip at the top of the
// window says so, with Open again (the tab was closed or got lost) and Cancel. A person signed in to Plus4U in the browser never sees it for long.
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call, on } from "./api.js";
import { t } from "./i18n.js";

export default function SignInWait() {
  const [on_, setOn] = useState(false);
  useEffect(() => on("auth:browser", (p) => setOn(Boolean(p?.on))), []);
  if (!on_) return null;
  return (
    <div id="signinwait" role="status">
      <span className="spin" aria-hidden="true" />
      <span className="sw-msg">{t("Přihlášení do Plus4U probíhá v prohlížeči. Dokončete ho tam (máte-li zapnuté MFA, potvrďte ho), aplikace pak pokračuje sama.", "The Plus4U sign-in is open in your browser. Finish it there (confirm MFA if you have it on); the app then goes on by itself.")}</span>
      <button type="button" onClick={() => call("account:reopenLogin").catch(() => {})}>{t("Otevřít znovu", "Open again")}</button>
      <button type="button" onClick={() => call("account:cancelLogin").catch(() => {})}>{t("Zrušit", "Cancel")}</button>
    </div>
  );
}
