// The dialogs Settings… opens, in the look of uu5Mock Studio: Claude Code & plugins and Codex & plugins (#setup: the state, the plugins
// of this app with their state, install / update, check for updates) and picture generation (#imgenbox: on / off, OpenAI key, model).
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call, on } from "./api.js";
import { useToast } from "./ui.jsx";

const MARK = { ok: "✓", disabled: "⚠", outdated: "⚠", missing: "✕" };
const STATE_CS = { disabled: "vypnutý", outdated: "potřebuje aktualizaci", missing: "není nainstalovaný" };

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
          <small>{p.kind === "recommended" ? "doporučený" : "povinný"}{(p.version ?? p.installed) ? ` · ${p.version ?? p.installed}` : ""}{p.available && p.available !== p.installed ? ` → ${p.available}` : ""}{STATE_CS[p.state] ? ` · ${STATE_CS[p.state]}` : ""}</small>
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
    try { const r = await fn(); if (r?.ok === false) toast(r.error?.message ?? "Nepodařilo se.", { err: true, ms: 8000 }); } catch (e) { toast(e.message, { err: true }); }
    finally { setBusy(""); load(true); }
  }
  const bad = st?.plugins?.filter((p) => p.state !== "ok") ?? [];
  const title = !st ? "Claude Code" : st.state === "missing" ? "Claude Code není nainstalovaný" : st.state === "loggedOut" ? "Claude Code není přihlášený" : st.state === "pluginsMissing" ? "Chybí pluginy" : st.state === "error" ? "Claude Code" : "Claude Code je připravený";
  const text = !st ? "Zjišťuji stav…" : st.state === "missing" ? "Agent používá váš Claude Code (předplatné Claude). Nainstalujte ho a aplikaci spusťte znovu." : st.state === "loggedOut" ? `Claude Code ${st.version ?? ""} je nainstalovaný, ale nepřihlášený. Přihlášení otevře prohlížeč.` : st.state === "error" ? st.error : `Claude Code ${st.version ?? ""} · ${st.email ?? "přihlášený"}. ${bad.length ? "Některé pluginy chybějí nebo potřebují aktualizaci." : "Všechny pluginy jsou nainstalované."}`;
  return (
    <Box id="setup" title={title} onClose={onClose}>
      <h2 id="setup-title">{title}</h2>
      <p id="setup-text">{text}</p>
      <Plugins list={st?.plugins} />
      {st?.state === "missing" && <pre id="setup-code">curl -fsSL https://claude.ai/install.sh | bash</pre>}
      {log.length > 0 && <ol id="setup-steps">{log.map((s) => <li key={s.label} className={s.state}>{s.label}{s.state === "run" ? " …" : s.state === "ok" ? " ✓" : " ✕"}</li>)}</ol>}
      {updates && <p className="mute">{updates.checked ? (updates.updates.length ? `Aktualizace: ${updates.updates.map((u) => `${u.name} ${u.installed ?? ""} → ${u.latest ?? ""}`).join(", ")}` : "Všechny pluginy jsou aktuální.") : "Aktualizace se nepodařilo zjistit (síť nebo přístup k uuCodebase)."}</p>}
      <div className="row">
        <span className="grow" />
        {st?.state && st.state !== "missing" && st.state !== "loggedOut" && <button type="button" disabled={Boolean(busy)} onClick={async () => { setBusy("check"); try { setUpdates(await call("setup:claudeCheckUpdates")); } catch (e) { toast(e.message, { err: true }); } finally { setBusy(""); } }}>{busy === "check" ? "Kontroluji…" : "Zkontrolovat aktualizace"}</button>}
        {updates?.updates?.length > 0 && <button type="button" className="primary" disabled={Boolean(busy)} onClick={() => run("update", () => call("setup:claudeUpdatePlugins", updates.updates.map((u) => u.id))).then(() => setUpdates(null))}>Aktualizovat ({updates.updates.length})</button>}
        <button type="button" disabled={Boolean(busy)} onClick={() => { setSt(null); load(true); }}>Zkontrolovat znovu</button>
        {st?.state === "loggedOut" && <button type="button" className="primary" disabled={Boolean(busy)} onClick={() => run("login", () => call("setup:claudeLogin"))}>Přihlásit</button>}
        {bad.length > 0 && st?.state !== "loggedOut" && st?.state !== "missing" && <button type="button" className="primary" disabled={Boolean(busy)} onClick={() => run("install", () => call("setup:claudeInstallPlugins"))}>{busy === "install" ? "Instaluji…" : "Nainstalovat pluginy"}</button>}
        <button type="button" onClick={onClose}>Zavřít</button>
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
    <Box id="setup" title="Codex a pluginy" onClose={onClose}>
      <h2 id="setup-title">{!st ? "Codex" : !st.installed ? "Codex není nainstalovaný" : !st.loggedIn ? "Codex není přihlášený" : "Codex je připravený"}</h2>
      <p id="setup-text">{!st ? "Zjišťuji stav…" : !st.installed ? "Codex je volitelný druhý agent (předplatné ChatGPT). Nainstalujte Codex CLI a přihlaste se příkazem codex login." : `Codex ${st.version ?? ""}${st.loggedIn ? "" : " · nepřihlášený (codex login)"}. ${bad.length ? "Některé pluginy chybějí nebo potřebují aktualizaci." : "Pluginy jsou nainstalované."}`}</p>
      <Plugins list={st?.plugins} />
      <div className="row">
        <span className="grow" />
        <button type="button" disabled={busy} onClick={() => { setSt(null); load(); }}>Zkontrolovat znovu</button>
        {st?.installed && bad.length > 0 && (
          <button type="button" className="primary" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              const r = await call("setup:codexEnsurePlugins");
              setSt((s) => ({ ...s, plugins: r.plugins }));
              toast(r.failed?.length ? `Nepodařilo se: ${r.failed.map((f) => `${f.id.split("@")[0]} (${f.message})`).join(", ")}` : `Hotovo: nainstalováno ${r.installed.length}, aktualizováno ${r.updated.length}.`, { err: Boolean(r.failed?.length), ms: 8000 });
            } catch (e) { toast(e.message, { err: true }); } finally { setBusy(false); }
          }}>{busy ? "Instaluji…" : "Nainstalovat / aktualizovat pluginy"}</button>
        )}
        <button type="button" onClick={onClose}>Zavřít</button>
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
  const toast = useToast();
  const show = (r) => { setS(r); setOn(r.enabled); setModel(r.model || ""); };
  useEffect(() => { call("imagegen:status").then(show, (e) => toast(e.message, { err: true })); }, []);
  async function save() {
    try {
      const r = await call("imagegen:save", { enabled: on, key, model });
      show(r); setKey("");
      toast(r.enabled && r.hasKey ? "Generování obrázků je zapnuté." : r.enabled ? "Zapnuto, ale zatím chybí klíč." : "Generování obrázků je vypnuté.");
      if (r.hasKey || !r.enabled) onClose();
    } catch (e) { toast(e.message, { err: true }); }
  }
  return (
    <Box id="imgenbox" title="Generování obrázků" onClose={onClose}>
      <h2 id="ig-title">Generování obrázků</h2>
      <p className="ig-text">Agent může obrázkovým modelem OpenAI vytvořit obrázek do kurzu (odpovědi otázek T04 a T05, ilustrace kartiček) a uložit ho do složky <b>assets</b> kurzu. Do uuCourseKit se nahraje při publikaci. Obrázek jde vygenerovat i tlačítkem u odpovědi.</p>
      <p className="ig-warn"><b>Co opustí váš počítač:</b> popis obrázku jde do OpenAI. Každý obrázek platí účet OpenAI daného klíče (centy za obrázek). Na jeden požadavek vzniknou nejvýš 4 obrázky a za stejný popis se neplatí dvakrát.</p>
      <label className="ig-switch"><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /> Povolit generování obrázků</label>
      <label className="ig-field">OpenAI API klíč<input type="password" autoComplete="off" spellCheck={false} value={key} disabled={s && !s.canStore} placeholder={s?.source === "app" ? "Klíč je uložený (napište nový, chcete-li ho nahradit)" : "sk-…"} onChange={(e) => setKey(e.target.value)} /></label>
      <label className="ig-field">Model<input type="text" autoComplete="off" spellCheck={false} list="ig-models" value={model} placeholder={s?.defaultModel} onChange={(e) => setModel(e.target.value)} /><datalist id="ig-models">{(s?.models ?? []).map((m) => <option key={m} value={m} />)}</datalist></label>
      <p className="ig-hint">Prázdné znamená {s?.defaultModel}. Když OpenAI hlásí, že model neexistuje, váš klíč ho nemá: napište jiný název (seznam najdete ve svém účtu OpenAI).</p>
      <p className="ig-state" role="status">{!s ? "" : s.source === "env" ? "Používá se klíč z proměnné prostředí OPENAI_API_KEY." : s.hasKey ? "" : s.canStore ? "Zatím bez klíče: obrázky nejde generovat, dokud ho nezadáte." : "Tento počítač neumí klíč zašifrovat, proto ho nelze uložit. Nastavte proměnnou OPENAI_API_KEY a aplikaci spusťte znovu."}</p>
      <div className="row">
        {s?.source === "app" && <button type="button" onClick={async () => { show(await call("imagegen:clearKey")); toast("Klíč je odstraněný."); }}>Odstranit uložený klíč</button>}
        <span className="grow" />
        <button type="button" onClick={onClose}>Zrušit</button>
        <button type="button" className="primary" onClick={save}>Uložit</button>
      </div>
    </Box>
  );
}
