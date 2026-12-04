// The dialogs Settings… opens, in the look of uu5Mock Studio: Claude Code & plugins and Codex & plugins (#setup: the state, the plugins
// of this app with their state, install / update, check for updates) and picture generation (#imgenbox: on / off, OpenAI key, model).
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call, on } from "./api.js";
import { useToast, Confirm, Ico } from "./ui.jsx";
import { t } from "./i18n.js";

const MARK = { ok: "✓", disabled: "⚠", outdated: "⚠", missing: "✕" };
const STATE_CS = { disabled: t("vypnutý", "disabled"), outdated: t("potřebuje aktualizaci", "needs an update"), missing: t("není nainstalovaný", "not installed") };

function Box({ id, title, onClose, children }) {
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    document.addEventListener("keydown", k, true);
    return () => document.removeEventListener("keydown", k, true);
  }, [onClose]);
  return (
    <div id={id} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="card" role="dialog" aria-modal="true" aria-label={title}>
        <button type="button" className="dlg-x icon box-x" title={t("Zavřít (Esc)", "Close (Esc)")} aria-label={t("Zavřít", "Close")} onClick={onClose}><Ico name="cross" /></button>
        {children}
      </div>
    </div>
  );
}

function Plugins({ list }) {
  if (!list?.length) return null;
  return (
    <ul id="setup-plugins">
      {list.map((p) => (
        <li key={`${p.name}@${p.marketplace ?? ""}`} className={p.state}>
          <span className="pm">{MARK[p.state] ?? "?"}</span>{p.name}
          <small>{p.kind === "recommended" ? t("doporučený", "recommended") : t("povinný", "required")}{(p.version ?? p.installed) ? ` · ${p.version ?? p.installed}` : ""}{p.available && p.available !== p.installed ? ` → ${p.available}` : ""}{STATE_CS[p.state] ? ` · ${STATE_CS[p.state]}` : ""}</small>
        </li>
      ))}
    </ul>
  );
}

/** The reason of a failed install in one line: the error of Codex without the command line around it. */
const short = (m) => { const l = String(m ?? "").split(/\n| Command failed: /).map((x) => x.trim()).filter(Boolean); return (l[0] ?? "").replace(/^Error:\s*/, "").slice(0, 200); };
const openUrl = (url) => call("help:openUrl", url).catch(() => {});
const base = (f) => String(f ?? "").split(/[\\/]/).pop();
const home = (f) => String(f ?? "").replace(/^(\/Users\/[^/]+|\/home\/[^/]+|[A-Z]:\\Users\\[^\\]+)/, "~");

/** A command to copy into a terminal. */
function Cmd({ text }) {
  const toast = useToast();
  return (
    <div className="cb-cmd">
      <pre>{text}</pre>
      <button type="button" className="cb-copy" onClick={() => navigator.clipboard.writeText(text).then(() => toast(t("Zkopírováno.", "Copied.")))}>{t("Kopírovat", "Copy")}</button>
    </div>
  );
}

/** One step of the access check: its state (ok | bad | warn | wait), what it is, what to do. */
function Step({ state, title, children }) {
  return (
    <li className={`cb-step ${state}`}>
      <span className="cb-dot" aria-hidden="true">{state === "ok" ? "✓" : state === "bad" ? "✕" : state === "warn" ? "!" : "…"}</span>
      <div className="cb-body"><b>{title}</b>{children}</div>
    </li>
  );
}

/**
 * Access to uuCodebase, where the plugins come from: git, an SSH key that ssh offers without a prompt, the server of uuCodebase trusted,
 * access to each repository of the marketplaces — each with what to do (a command to copy, a button, a link into uuCodebase).
 */
export function CodebaseAccess({ auto = true, agent = "Codex" }) {
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState("");
  const toast = useToast();
  const check = () => { setBusy("check"); return call("setup:codebaseCheck").then(setSt, (e) => setSt({ error: e.message })).finally(() => setBusy("")); };
  useEffect(() => { if (auto) check(); }, [auto]);
  const [pass, setPass] = useState("");
  const [made, setMade] = useState(null); // the key just created: { publicKey, file, agent }
  const [storing, setStoring] = useState(null); // the key to store in uuCodebase, waiting for the confirmation
  const copyKey = (k) => navigator.clipboard.writeText(k.publicKey).then(() => toast(t("Veřejný klíč je ve schránce – vložte ho v uuCodebase.", "The public key is on the clipboard – paste it in uuCodebase.")));
  async function trust() {
    setBusy("trust");
    try {
      const r = await call("setup:codebaseTrust");
      toast(r.ok ? t("Server uuCodebase je ověřený a přidaný mezi důvěryhodné.", "The uuCodebase server is verified and trusted.") : r.message, { err: !r.ok, ms: 8000 });
    } catch (e) { toast(e.message, { err: true }); }
    await check();
  }
  async function makeKey() {
    setBusy("key");
    try {
      const r = await call("setup:codebaseKey", { passphrase: pass });
      if (!r.ok) { toast(r.message, { err: true, ms: 8000 }); return; }
      setMade(r); setPass("");
      await navigator.clipboard.writeText(r.publicKey).catch(() => {});
      toast(t("Klíč je vytvořený a veřejná část je ve schránce – vložte ji v uuCodebase.", "The key is created and its public part is on the clipboard – paste it in uuCodebase."), { ms: 8000 });
    } catch (e) { toast(e.message, { err: true }); }
    finally { setBusy(""); }
    await check();
  }
  async function storeKey(k) {
    setStoring(null); setBusy("store");
    try {
      const r = await call("setup:codebaseStoreKey", { publicKey: k.publicKey });
      if (!r.ok) { toast(t(`Klíč se do uuCodebase uložit nepodařilo: ${r.message}. Vložte ho tam ručně (Kopírovat veřejný klíč, Otevřít uuCodebase).`, `Couldn’t store the key in uuCodebase: ${r.message}. Paste it there by hand (Copy public key, Open uuCodebase).`), { err: true, ms: 12000 }); return; }
      toast(t("Klíč je uložený v uuCodebase.", "The key is stored in uuCodebase."));
      await new Promise((res) => setTimeout(res, 1500)); // uuCodebase hands the key to its git server
    } catch (e) { toast(e.message, { err: true }); }
    finally { setBusy(""); }
    await check();
  }
  if (!st) return <section className="cb"><div className="cb-head"><h3>{t("Přístup do uuCodebase", "Access to uuCodebase")}</h3></div><p className="mute">{auto ? t("Kontroluji git, SSH klíč a přístup k repozitářům…", "Checking git, the SSH key and access to the repositories…") : ""}</p>{!auto && <button type="button" onClick={check}>{t("Zkontrolovat přístup", "Check access")}</button>}</section>;
  if (st.error) return <section className="cb"><p className="err">{st.error}</p></section>;
  const { git, key, host, repos, links, platform } = st;
  const keyOf = key.keys.find((k) => k.used && /ed25519/.test(k.type)) ?? key.keys.find((k) => k.used) ?? key.keys[0];
  const win = platform === "win32", mac = platform === "darwin";
  const repoText = (r) => r.ok ? t("přístup ověřen", "access verified")
    : r.problem === "hostkey" ? t("Nejdřív je potřeba ověřit server uuCodebase (výše).", "Verify the uuCodebase server first (above).")
    : r.problem === "network" ? t("uuCodebase není dostupný – zkontrolujte síť nebo VPN.", "uuCodebase is not reachable – check the network or VPN.")
    : r.problem === "denied" ? t("Přístup odepřen: uuCodebase váš klíč nezná. Pokud ho tam už máte, chybí vám přístup k repozitáři – požádejte jeho správce.", "Access refused: uuCodebase does not know your key. If it is there already, you lack access to the repository – ask its manager.")
    : r.message || t("Nepodařilo se připojit.", "Could not connect.");
  return (
    <section className="cb">
      <div className="cb-head">
        <h3>{t("Přístup do uuCodebase", "Access to uuCodebase")}</h3>
        <span className={`cb-sum ${st.ok ? "ok" : "bad"}`}>{st.ok ? t("vše v pořádku", "all fine") : t("je potřeba něco nastavit", "needs setting up")}</span>
        <span className="grow" />
        <button type="button" className="cb-link" disabled={Boolean(busy)} onClick={check}>{busy === "check" ? t("Kontroluji…", "Checking…") : t("Zkontrolovat znovu", "Check again")}</button>
      </div>
      {st.ok ? <p className="cb-intro">{t(`Git, SSH klíč i přístup k repozitářům fungují (${repos.map((r) => r.name).join(", ")}). Pokud instalace přesto selže, problém je v ${agent}, ne v přístupu.`, `Git, the SSH key and access to the repositories work (${repos.map((r) => r.name).join(", ")}). If installing still fails, the problem is in ${agent}, not in access.`)}</p> : <>
      <p className="cb-intro">{t("Pluginy se stahují z uuCodebase gitem přes váš SSH klíč, bez ptaní na heslo.", "The plugins are downloaded from uuCodebase by git with your SSH key, without asking for a password.")}</p>
      <ol className="cb-steps">
        <Step state={git.ok ? "ok" : "bad"} title={git.ok ? `Git ${git.version ?? ""}` : t("Git není nainstalovaný", "Git is not installed")}>
          {!git.ok && <div className="cb-acts"><button type="button" onClick={() => openUrl(links.gitInstall)}>{t("Jak nainstalovat git", "How to install git")} ↗</button></div>}
        </Step>
        <Step state={key.ok ? "ok" : key.problem === "agent" ? "warn" : "bad"} title={key.ok ? `${t("SSH klíč", "SSH key")} ${base(keyOf?.file)} · ${keyOf?.type}` : key.problem === "none" ? t("Nemáte SSH klíč", "You have no SSH key") : key.problem === "unused" ? t("SSH klíč se pro uuCodebase nepoužije", "The SSH key is not used for uuCodebase") : t("Klíč má heslo a není načtený", "The key has a passphrase and is not loaded")}>
          {(key.problem === "none" || key.problem === "unused") && !made && <>
            <p>{key.problem === "unused" ? t(`Klíč ${base(key.keys[0].file)} ssh pro uuCodebase sám nenabídne. Aplikace vytvoří nový klíč jen pro uuCodebase.`, `ssh does not offer the key ${base(key.keys[0].file)} to uuCodebase by itself. The app creates a new key just for uuCodebase.`) : t("Aplikace ho vytvoří za vás.", "The app creates one for you.")} {t("Heslo je nepovinné (uuCodebase doporučuje aspoň 12 znaků)" + (win ? "." : "; aplikace ho zadá do ssh-agenta" + (mac ? " a Klíčenky" : "") + ", takže se na něj nikdo ptát nebude."), "The passphrase is optional (uuCodebase recommends at least 12 characters)" + (win ? "." : "; the app gives it to ssh-agent" + (mac ? " and the Keychain" : "") + ", so nobody will be asked for it."))}</p>
            <div className="cb-key">
              <input type="password" value={pass} placeholder={t("Heslo klíče (nepovinné)", "Key passphrase (optional)")} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" />
              <button type="button" className="primary" disabled={Boolean(busy) || (pass.length > 0 && pass.length < 12)} onClick={makeKey}>{busy === "key" ? t("Vytvářím…", "Creating…") : t("Vytvořit SSH klíč", "Create SSH key")}</button>
            </div>
            {pass.length > 0 && pass.length < 12 && <p className="cb-hint">{t(`Ještě ${12 - pass.length} znaků.`, `${12 - pass.length} more characters.`)}</p>}
          </>}
          {key.problem === "agent" && <>
            <p>{t("Agent se na heslo klíče zeptat neumí. Načtěte klíč v terminálu do ssh-agenta (heslo zadáte jednou):", "The agent cannot ask for the passphrase. Load the key into ssh-agent in a terminal (you type the passphrase once):")}</p>
            {!key.agent && !win && <Cmd text={'eval "$(ssh-agent -s)"'} />}
            <Cmd text={mac ? `ssh-add --apple-use-keychain ${home(keyOf?.file)}` : `ssh-add ${home(keyOf?.file)}`} />
          </>}
          {made && <div className="cb-made">
            <p>{t(<>Klíč <b>{base(made.file)}</b> je vytvořený. Teď ho uložte do uuCodebase – aplikace to udělá s vaším přihlášením Plus4U.</>, <>The key <b>{base(made.file)}</b> is created. Now store it in uuCodebase – the app does it with your Plus4U sign-in.</>)}</p>
            <div className="cb-acts"><button type="button" className="primary" disabled={Boolean(busy)} onClick={() => setStoring({ key: made })}>{busy === "store" ? t("Ukládám…", "Storing…") : t("Uložit do uuCodebase", "Store in uuCodebase")}</button></div>
          </div>}
        </Step>
        <Step state={host.ok ? "ok" : "bad"} title={host.ok ? t("Server uuCodebase je ověřený", "The uuCodebase server is verified") : t("Server uuCodebase zatím není ověřený", "The uuCodebase server is not verified yet")}>
          {!host.ok && <>
            <p>{t("Aplikace porovná klíč serveru s oficiálním otiskem uuCodebase a jen když sedí, uloží ho mezi důvěryhodné.", "The app compares the server key with the official fingerprint of uuCodebase and trusts it only when it matches.")}</p>
            <div className="cb-acts"><button type="button" className="primary" disabled={Boolean(busy)} onClick={trust}>{busy === "trust" ? t("Ověřuji…", "Verifying…") : t("Ověřit a důvěřovat", "Verify and trust")}</button></div>
          </>}
        </Step>
        {repos.map((r) => (
          <Step key={r.url} state={r.ok ? "ok" : r.problem === "hostkey" ? "wait" : "bad"} title={r.name}>
            <p>{repoText(r)}</p>
            {r.problem === "denied" && !made && keyOf && key.ok && <div className="cb-acts">
              <button type="button" className="primary" disabled={Boolean(busy)} onClick={() => setStoring({ key: keyOf })}>{busy === "store" ? t("Ukládám…", "Storing…") : t("Uložit klíč do uuCodebase", "Store the key in uuCodebase")}</button>
            </div>}
          </Step>
        ))}
      </ol>
      </>}
      {storing && <Confirm title={t("Uložit klíč do uuCodebase?", "Store the key in uuCodebase?")}
        detail={t(`Aplikace uloží veřejný klíč ${base(storing.key.file)} do uuCodebase s vaším přihlášením Plus4U. uuCodebase si pamatuje jeden klíč na uživatele: nahradí ten, který tam máte. Pokud git s jiným klíčem používáte na jiném počítači, tam přestane fungovat – pak tam použijte tento klíč, nebo klíč vložte v uuCodebase ručně.`, `The app stores the public key ${base(storing.key.file)} in uuCodebase with your Plus4U sign-in. uuCodebase keeps one key per user: this replaces the one there. If you use git with another key on another computer, it stops working there – use this key there too, or paste the key in uuCodebase by hand.`)}
        okText={t("Uložit", "Store")} onCancel={() => setStoring(null)} onOk={() => storeKey(storing.key)} />}
      {!st.ok && <details className="cb-manual">
        <summary>{t("Nastavit ručně", "Set up by hand")}</summary>
        {(made ?? keyOf) && <p>{t("Veřejný klíč vložte v uuCodebase na stránce Home (uložit veřejný klíč).", "Paste the public key in uuCodebase on the Home page (store public key).")}</p>}
        <div className="cb-acts">
          {(made ?? keyOf) && <button type="button" onClick={() => copyKey(made ?? keyOf)}>{t("Kopírovat veřejný klíč", "Copy public key")}</button>}
          <button type="button" onClick={() => openUrl(links.home)}>{t("Otevřít uuCodebase", "Open uuCodebase")} ↗</button>
        </div>
        {key.problem === "none" && !made && <><p>{t("Klíč v terminálu:", "A key in a terminal:")}</p><Cmd text={'ssh-keygen -t ed25519 -C "jmeno.prijmeni@plus4u.net"'} /></>}
        {key.problem === "unused" && !made && <><p>{t(`Nebo použijte svůj klíč ${base(key.keys[0].file)}: přidejte do ~/.ssh/config`, `Or use your key ${base(key.keys[0].file)}: add to ~/.ssh/config`)}</p><Cmd text={`Host uucodebase.plus4u.net\n  IdentityFile ${home(key.keys[0].file)}\n  IdentitiesOnly yes`} /></>}
        {!host.ok && <p className="cb-fp">{t("Otisk serveru", "Server fingerprint")}: {st.fingerprint}</p>}
        <div className="cb-foot">
          <a onClick={() => openUrl(links.keyGuide)}>{t("Návod: SSH klíč pro uuCodebase", "Guide: an SSH key for uuCodebase")} ↗</a>
          <a onClick={() => openUrl(links.guide)}>{t("Uživatelská příručka uuCodebase", "uuCodebase user guide")} ↗</a>
        </div>
      </details>}
    </section>
  );
}

/** Claude Code: installed, signed in, the plugins; install / repair them, check for updates and update. */
export function ClaudeSetupDialog({ onClose }) {
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState("");
  const [log, setLog] = useState([]);
  const [updates, setUpdates] = useState(null);
  const [round, setRound] = useState(0); // a new check of access after each install
  const [showCb, setShowCb] = useState(false); // the access to uuCodebase asked for, though all plugins are there
  const toast = useToast();
  const load = (refresh) => call("setup:claude", refresh).then(setSt, (e) => setSt({ state: "error", error: e.message }));
  useEffect(() => { load(true); return on("setup:progress", (p) => { if (p.kind === "claude") setLog((l) => [...l.filter((x) => x.label !== p.label), p]); }); }, []);
  async function run(label, fn) {
    setBusy(label); setLog([]);
    try { const r = await fn(); if (r?.ok === false) toast(r.error?.message ?? t("Nepodařilo se.", "Failed."), { err: true, ms: 8000 }); } catch (e) { toast(e.message, { err: true }); }
    finally { setBusy(""); load(true); setRound((n) => n + 1); }
  }
  const bad = st?.plugins?.filter((p) => p.state !== "ok") ?? [];
  const title = !st ? "Claude Code" : st.state === "missing" ? t("Claude Code není nainstalovaný", "Claude Code is not installed") : st.state === "loggedOut" ? t("Claude Code není přihlášený", "Claude Code is not signed in") : st.state === "pluginsMissing" ? t("Chybí pluginy", "Plugins missing") : st.state === "error" ? "Claude Code" : t("Claude Code je připravený", "Claude Code is ready");
  const text = !st ? t("Zjišťuji stav…", "Checking status…") : st.state === "missing" ? t("Agent používá váš Claude Code (předplatné Claude). Nainstalujte ho a aplikaci spusťte znovu.", "The agent uses your Claude Code (Claude subscription). Install it and restart the app.") : st.state === "loggedOut" ? t(`Claude Code ${st.version ?? ""} je nainstalovaný, ale nepřihlášený. Přihlášení otevře prohlížeč.`, `Claude Code ${st.version ?? ""} is installed but not signed in. Signing in opens the browser.`) : st.state === "error" ? st.error : `Claude Code ${st.version ?? ""} · ${st.email ?? t("přihlášený", "signed in")}. ${bad.length ? t("Některé pluginy chybějí nebo potřebují aktualizaci.", "Some plugins are missing or need an update.") : t("Všechny pluginy jsou nainstalované.", "All plugins are installed.")}`;
  return (
    <Box id="setup" title={title} onClose={onClose}>
      <h2 id="setup-title">{title}</h2>
      <p id="setup-text">{text}</p>
      <Plugins list={st?.plugins} />
      {st?.state === "missing" && <pre id="setup-code">curl -fsSL https://claude.ai/install.sh | bash</pre>}
      {(showCb || (bad.length > 0 && st?.state !== "missing" && st?.state !== "loggedOut")) && <CodebaseAccess key={round} agent="Claude Code" />}
      {log.length > 0 && <ol id="setup-steps">{log.map((s) => <li key={s.label} className={s.state}>{s.label}{s.state === "run" ? " …" : s.state === "ok" ? " ✓" : " ✕"}</li>)}</ol>}
      {updates && <p className="mute">{updates.checked ? (updates.updates.length ? `${t("Aktualizace", "Updates")}: ${updates.updates.map((u) => `${u.name} ${u.installed ?? ""} → ${u.latest ?? ""}`).join(", ")}` : t("Všechny pluginy jsou aktuální.", "All plugins are up to date.")) : t("Aktualizace se nepodařilo zjistit (síť nebo přístup k uuCodebase).", "Could not check for updates (network or access to uuCodebase).")}</p>}
      <div className="row">
        <span className="grow" />
        {st?.state && st.state !== "missing" && st.state !== "loggedOut" && <button type="button" disabled={Boolean(busy)} onClick={async () => { setBusy("check"); try { setUpdates(await call("setup:claudeCheckUpdates")); } catch (e) { toast(e.message, { err: true }); } finally { setBusy(""); } }}>{busy === "check" ? t("Kontroluji…", "Checking…") : t("Zkontrolovat aktualizace", "Check for updates")}</button>}
        {updates?.updates?.length > 0 && <button type="button" className="primary" disabled={Boolean(busy)} onClick={() => run("update", () => call("setup:claudeUpdatePlugins", updates.updates.map((u) => u.id))).then(() => setUpdates(null))}>{t("Aktualizovat", "Update")} ({updates.updates.length})</button>}
        {!bad.length && !showCb && st?.state && st.state !== "missing" && <button type="button" onClick={() => setShowCb(true)}>{t("Přístup do uuCodebase", "Access to uuCodebase")}</button>}
        <button type="button" disabled={Boolean(busy)} onClick={() => { setSt(null); load(true); }}>{t("Zkontrolovat znovu", "Check again")}</button>
        {st?.state === "loggedOut" && <button type="button" className="primary" disabled={Boolean(busy)} onClick={() => run("login", () => call("setup:claudeLogin"))}>{t("Přihlásit", "Sign in")}</button>}
        {bad.length > 0 && st?.state !== "loggedOut" && st?.state !== "missing" && <button type="button" className="primary" disabled={Boolean(busy)} onClick={() => run("install", () => call("setup:claudeInstallPlugins"))}>{busy === "install" ? t("Instaluji…", "Installing…") : t("Nainstalovat pluginy", "Install plugins")}</button>}
      </div>
    </Box>
  );
}

/** Codex: installed, signed in, the plugins in Codex; install / update them from the local marketplaces. */
export function CodexSetupDialog({ onClose }) {
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const load = () => call("setup:codex").then(setSt, (e) => setSt({ installed: false, text: e.message }));
  useEffect(() => { load(); }, []);
  const [failed, setFailed] = useState([]);
  const [round, setRound] = useState(0); // a new check of access after each install
  const [showCb, setShowCb] = useState(false); // the access to uuCodebase asked for, though all plugins are there
  const bad = st?.plugins?.filter((p) => p.state !== "ok") ?? [];
  return (
    <Box id="setup" title={t("Codex a pluginy", "Codex and plugins")} onClose={onClose}>
      <h2 id="setup-title">{!st ? "Codex" : !st.installed ? t("Codex není nainstalovaný", "Codex is not installed") : !st.loggedIn ? t("Codex není přihlášený", "Codex is not signed in") : t("Codex je připravený", "Codex is ready")}</h2>
      <p id="setup-text">{!st ? t("Zjišťuji stav…", "Checking status…") : !st.installed ? t("Codex je volitelný druhý agent (předplatné ChatGPT). Nainstalujte Codex CLI a přihlaste se příkazem codex login.", "Codex is an optional second agent (ChatGPT subscription). Install the Codex CLI and sign in with codex login.") : `Codex ${st.version ?? ""}${st.loggedIn ? "" : t(" · nepřihlášený (codex login)", " · not signed in (codex login)")}. ${bad.length ? t("Některé pluginy chybějí nebo potřebují aktualizaci.", "Some plugins are missing or need an update.") : t("Pluginy jsou nainstalované.", "Plugins are installed.")}`}</p>
      <Plugins list={st?.plugins} />
      {failed.length > 0 && <ul className="setup-fail">{failed.map((f) => <li key={f.id}><b>{f.id.split("@")[0]}</b> {short(f.message)}</li>)}</ul>}
      {(showCb || (st?.installed && bad.length > 0)) && <CodebaseAccess key={round} />}
      <div className="row">
        <span className="grow" />
        {!bad.length && !showCb && st?.installed && <button type="button" onClick={() => setShowCb(true)}>{t("Přístup do uuCodebase", "Access to uuCodebase")}</button>}
        <button type="button" disabled={busy} onClick={() => { setSt(null); load(); }}>{t("Zkontrolovat znovu", "Check again")}</button>
        {st?.installed && bad.length > 0 && (
          <button type="button" className="primary" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              const r = await call("setup:codexEnsurePlugins");
              setSt((s) => ({ ...s, plugins: r.plugins }));
              setFailed(r.failed ?? []);
              toast(r.failed?.length ? t(`Nepodařilo se nainstalovat ${r.failed.length} ${r.failed.length === 1 ? "plugin" : "pluginy"} – podrobnosti v okně.`, `${r.failed.length} plugin(s) failed – details in the window.`) : t(`Hotovo: nainstalováno ${r.installed.length}, aktualizováno ${r.updated.length}.`, `Done: ${r.installed.length} installed, ${r.updated.length} updated.`), { err: Boolean(r.failed?.length), ms: 6000 });
            } catch (e) { toast(e.message, { err: true }); } finally { setBusy(false); setRound((n) => n + 1); }
          }}>{busy ? t("Instaluji…", "Installing…") : t("Nainstalovat / aktualizovat pluginy", "Install / update plugins")}</button>
        )}
      </div>
    </Box>
  );
}

/** Picture generation: the switch for the agent's image_generate and the "Vygenerovat" of answers, the OpenAI key, the model. */
export function ImageGenDialog({ onClose }) {
  const [s, setS] = useState(null);
  const [on, setOn] = useState(false);
  const [key, setKey] = useState("");
  const [model, setModel] = useState("");
  const [custom, setCustom] = useState(false); // a model name typed by hand (not in the list)
  const toast = useToast();
  const show = (r) => { setS(r); setOn(r.enabled); setModel(r.model || ""); setCustom(Boolean(r.model) && !(r.models ?? []).includes(r.model)); };
  useEffect(() => { call("imagegen:status").then(show, (e) => toast(e.message, { err: true })); }, []);
  async function save() {
    try {
      const r = await call("imagegen:save", { enabled: on, key, model });
      show(r); setKey("");
      toast(r.enabled && r.hasKey ? t("Generování obrázků je zapnuté.", "Image generation is on.") : r.enabled ? t("Zapnuto, ale zatím chybí klíč.", "On, but the key is still missing.") : t("Generování obrázků je vypnuté.", "Image generation is off."));
      if (r.hasKey || !r.enabled) onClose();
    } catch (e) { toast(e.message, { err: true }); }
  }
  return (
    <Box id="imgenbox" title={t("Generování obrázků", "Image generation")} onClose={onClose}>
      <h2 id="ig-title">{t("Generování obrázků", "Image generation")}</h2>
      <p className="ig-text">{t(<>Agent může obrázkovým modelem OpenAI vytvořit obrázek do kurzu (obrázky témat, odpovědi otázek T04 a T05) a uložit ho do složky <b>assets</b> kurzu. Do uuCourseKit se nahraje při publikaci. Obrázek jde vygenerovat i v editoru tématu, v záložce Grafika nebo tlačítkem u odpovědi.</>, <>The agent can create an image for the course with an OpenAI image model (topic pictures, answers of T04 and T05 questions) and save it to the <b>assets</b> folder of the course. It is uploaded to uuCourseKit when you publish. You can also generate one in the topic editor, the Graphics tab or with the button next to an answer.</>)}</p>
      <p className="ig-warn">{t(<><b>Co opustí váš počítač:</b> popis obrázku jde do OpenAI. Každý obrázek platí účet OpenAI daného klíče (centy za obrázek). Na jeden požadavek vzniknou nejvýš 4 obrázky a za stejný popis se neplatí dvakrát.</>, <><b>What leaves your computer:</b> the image description is sent to OpenAI. Each image is paid by the OpenAI account of the key (cents per image). One request creates at most 4 images, and the same description is never paid twice.</>)}</p>
      <label className="ig-switch"><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /> {t("Povolit generování obrázků", "Allow image generation")}</label>
      <label className="ig-field">{t("OpenAI API klíč", "OpenAI API key")}<input type="password" autoComplete="off" spellCheck={false} value={key} disabled={s && !s.canStore} placeholder={s?.source === "app" ? t("Klíč je uložený (napište nový, chcete-li ho nahradit)", "A key is saved (type a new one to replace it)") : "sk-…"} onChange={(e) => setKey(e.target.value)} /></label>
      <label className="ig-field">Model
        {/* the dropdown of the app (select.field); "Another model" for a name the list does not have */}
        <select className="field" value={custom ? "__other" : model} onChange={(e) => { if (e.target.value === "__other") { setCustom(true); setModel(""); } else { setCustom(false); setModel(e.target.value); } }}>
          <option value="">{t(`Výchozí (${s?.defaultModel ?? ""})`, `Default (${s?.defaultModel ?? ""})`)}</option>
          {(s?.models ?? []).filter((m) => m !== s?.defaultModel).map((m) => <option key={m} value={m}>{m}</option>)}
          <option value="__other">{t("Jiný model", "Another model")}</option>
        </select>
        {custom && <input type="text" autoFocus autoComplete="off" spellCheck={false} value={model} placeholder={t("Název modelu, např. gpt-image-1", "Model name, e.g. gpt-image-1")} onChange={(e) => setModel(e.target.value)} />}
      </label>
      <p className="ig-hint">{t(`Když OpenAI hlásí, že model neexistuje, váš klíč ho nemá: vyberte jiný, nebo „Jiný model…“ a napište jeho název (seznam najdete ve svém účtu OpenAI).`, `If OpenAI reports that the model does not exist, your key has no access to it: pick another one, or “Another model…” and type its name (see your OpenAI account).`)}</p>
      <p className="ig-state" role="status">{!s ? "" : s.source === "env" ? t("Používá se klíč z proměnné prostředí OPENAI_API_KEY.", "Using the key from the OPENAI_API_KEY environment variable.") : s.hasKey ? "" : s.canStore ? t("Zatím bez klíče: obrázky nejde generovat, dokud ho nezadáte.", "No key yet: images cannot be generated until you enter one.") : t("Tento počítač neumí klíč zašifrovat, proto ho nelze uložit. Nastavte proměnnou OPENAI_API_KEY a aplikaci spusťte znovu.", "This computer cannot encrypt the key, so it cannot be saved. Set the OPENAI_API_KEY variable and restart the app.")}</p>
      <div className="row">
        {s?.source === "app" && <button type="button" onClick={async () => { show(await call("imagegen:clearKey")); toast(t("Klíč je odstraněný.", "The key is removed.")); }}>{t("Odstranit uložený klíč", "Remove saved key")}</button>}
        <span className="grow" />
        <button type="button" onClick={onClose}>{t("Zrušit", "Cancel")}</button>
        <button type="button" className="primary" onClick={save}>{t("Uložit", "Save")}</button>
      </div>
    </Box>
  );
}
