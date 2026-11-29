// The dialogs Settings… opens, in the look of uu5Mock Studio: Claude Code & plugins and Codex & plugins (#setup: the state, the plugins
// of this app with their state, install / update, check for updates) and picture generation (#imgenbox: on / off, OpenAI key, model).
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call, on } from "./api.js";
import { useToast } from "./ui.jsx";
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
      <div className="card" role="dialog" aria-modal="true" aria-label={title}>{children}</div>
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

/** Claude Code: installed, signed in, the plugins; install / repair them, check for updates and update. */
export function ClaudeSetupDialog({ onClose }) {
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState("");
  const [log, setLog] = useState([]);
  const [updates, setUpdates] = useState(null);
  const toast = useToast();
  const load = (refresh) => call("setup:claude", refresh).then(setSt, (e) => setSt({ state: "error", error: e.message }));
  useEffect(() => { load(true); return on("setup:progress", (p) => { if (p.kind === "claude") setLog((l) => [...l.filter((x) => x.label !== p.label), p]); }); }, []);
  async function run(label, fn) {
    setBusy(label); setLog([]);
    try { const r = await fn(); if (r?.ok === false) toast(r.error?.message ?? t("Nepodařilo se.", "Failed."), { err: true, ms: 8000 }); } catch (e) { toast(e.message, { err: true }); }
    finally { setBusy(""); load(true); }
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
      {log.length > 0 && <ol id="setup-steps">{log.map((s) => <li key={s.label} className={s.state}>{s.label}{s.state === "run" ? " …" : s.state === "ok" ? " ✓" : " ✕"}</li>)}</ol>}
      {updates && <p className="mute">{updates.checked ? (updates.updates.length ? `${t("Aktualizace", "Updates")}: ${updates.updates.map((u) => `${u.name} ${u.installed ?? ""} → ${u.latest ?? ""}`).join(", ")}` : t("Všechny pluginy jsou aktuální.", "All plugins are up to date.")) : t("Aktualizace se nepodařilo zjistit (síť nebo přístup k uuCodebase).", "Could not check for updates (network or access to uuCodebase).")}</p>}
      <div className="row">
        <span className="grow" />
        {st?.state && st.state !== "missing" && st.state !== "loggedOut" && <button type="button" disabled={Boolean(busy)} onClick={async () => { setBusy("check"); try { setUpdates(await call("setup:claudeCheckUpdates")); } catch (e) { toast(e.message, { err: true }); } finally { setBusy(""); } }}>{busy === "check" ? t("Kontroluji…", "Checking…") : t("Zkontrolovat aktualizace", "Check for updates")}</button>}
        {updates?.updates?.length > 0 && <button type="button" className="primary" disabled={Boolean(busy)} onClick={() => run("update", () => call("setup:claudeUpdatePlugins", updates.updates.map((u) => u.id))).then(() => setUpdates(null))}>{t("Aktualizovat", "Update")} ({updates.updates.length})</button>}
        <button type="button" disabled={Boolean(busy)} onClick={() => { setSt(null); load(true); }}>{t("Zkontrolovat znovu", "Check again")}</button>
        {st?.state === "loggedOut" && <button type="button" className="primary" disabled={Boolean(busy)} onClick={() => run("login", () => call("setup:claudeLogin"))}>{t("Přihlásit", "Sign in")}</button>}
        {bad.length > 0 && st?.state !== "loggedOut" && st?.state !== "missing" && <button type="button" className="primary" disabled={Boolean(busy)} onClick={() => run("install", () => call("setup:claudeInstallPlugins"))}>{busy === "install" ? t("Instaluji…", "Installing…") : t("Nainstalovat pluginy", "Install plugins")}</button>}
        <button type="button" onClick={onClose}>{t("Zavřít", "Close")}</button>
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
  const bad = st?.plugins?.filter((p) => p.state !== "ok") ?? [];
  return (
    <Box id="setup" title={t("Codex a pluginy", "Codex and plugins")} onClose={onClose}>
      <h2 id="setup-title">{!st ? "Codex" : !st.installed ? t("Codex není nainstalovaný", "Codex is not installed") : !st.loggedIn ? t("Codex není přihlášený", "Codex is not signed in") : t("Codex je připravený", "Codex is ready")}</h2>
      <p id="setup-text">{!st ? t("Zjišťuji stav…", "Checking status…") : !st.installed ? t("Codex je volitelný druhý agent (předplatné ChatGPT). Nainstalujte Codex CLI a přihlaste se příkazem codex login.", "Codex is an optional second agent (ChatGPT subscription). Install the Codex CLI and sign in with codex login.") : `Codex ${st.version ?? ""}${st.loggedIn ? "" : t(" · nepřihlášený (codex login)", " · not signed in (codex login)")}. ${bad.length ? t("Některé pluginy chybějí nebo potřebují aktualizaci.", "Some plugins are missing or need an update.") : t("Pluginy jsou nainstalované.", "Plugins are installed.")}`}</p>
      <Plugins list={st?.plugins} />
      <div className="row">
        <span className="grow" />
        <button type="button" disabled={busy} onClick={() => { setSt(null); load(); }}>{t("Zkontrolovat znovu", "Check again")}</button>
        {st?.installed && bad.length > 0 && (
          <button type="button" className="primary" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              const r = await call("setup:codexEnsurePlugins");
              setSt((s) => ({ ...s, plugins: r.plugins }));
              toast(r.failed?.length ? `${t("Nepodařilo se", "Failed")}: ${r.failed.map((f) => `${f.id.split("@")[0]} (${f.message})`).join(", ")}` : t(`Hotovo: nainstalováno ${r.installed.length}, aktualizováno ${r.updated.length}.`, `Done: ${r.installed.length} installed, ${r.updated.length} updated.`), { err: Boolean(r.failed?.length), ms: 8000 });
            } catch (e) { toast(e.message, { err: true }); } finally { setBusy(false); }
          }}>{busy ? t("Instaluji…", "Installing…") : t("Nainstalovat / aktualizovat pluginy", "Install / update plugins")}</button>
        )}
        <button type="button" onClick={onClose}>{t("Zavřít", "Close")}</button>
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
        {/* the dropdown of the app (select.field); "Another model…" for a name the list does not have */}
        <select className="field" value={custom ? "__other" : model} onChange={(e) => { if (e.target.value === "__other") { setCustom(true); setModel(""); } else { setCustom(false); setModel(e.target.value); } }}>
          <option value="">{t(`Výchozí (${s?.defaultModel ?? ""})`, `Default (${s?.defaultModel ?? ""})`)}</option>
          {(s?.models ?? []).filter((m) => m !== s?.defaultModel).map((m) => <option key={m} value={m}>{m}</option>)}
          <option value="__other">{t("Jiný model…", "Another model…")}</option>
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
