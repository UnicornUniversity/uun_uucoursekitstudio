// The strips of uu5Mock Studio that offer updates (#appupdate, #updatestrip): a newer version of the app (it replaces itself and
// restarts) and newer plugins of Claude Code / Codex (installed with one click). Checked in the background at start and every 6 hours;
// "Later" hides an offer until a newer one comes. One shared state for every place the strips are shown (the chat, the course list).
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call, on } from "./api.js";
import { useToast } from "./ui.jsx";
import { t } from "./i18n.js";

const SIX_HOURS = 6 * 3600 * 1000;
const PLUGINS_KEY = "ckstudio.pluginCheck";
let state = { app: null, appProgress: null, plugins: null, busy: false };
const subs = new Set();
const set = (patch) => { state = { ...state, ...patch }; for (const fn of subs) fn(state); };
let started = false;

/** { at, later } of the plugin check (per this computer). */
const readCheck = () => { try { return JSON.parse(localStorage.getItem(PLUGINS_KEY)) ?? {}; } catch { return {}; } };
const writeCheck = (v) => { try { localStorage.setItem(PLUGINS_KEY, JSON.stringify({ ...readCheck(), ...v })); } catch { /* per viewer */ } };

/** Plugins with a newer version: [{ id, name, installed, latest, agent }] (Claude Code from the marketplaces, Codex from their local copy). */
async function checkPlugins(force = false) {
  const c = readCheck();
  if (!force && c.at && Date.now() - c.at < SIX_HOURS) { if (c.found?.length && c.later !== c.found.map((p) => p.id).join()) set({ plugins: c.found }); return; }
  const found = [];
  const cl = await call("setup:claudeCheckUpdates").catch(() => null);
  for (const u of cl?.updates ?? []) found.push({ id: u.id, name: u.name, installed: u.installed, latest: u.latest, agent: "claude" });
  const cx = await call("setup:codex").catch(() => null);
  if (cx?.installed) for (const p of cx.plugins ?? []) if (p.state === "outdated") found.push({ id: `codex:${p.name}`, name: p.name, installed: p.installed, latest: p.available, agent: "codex" });
  writeCheck({ at: Date.now(), found });
  set({ plugins: found.length && readCheck().later !== found.map((p) => p.id).join() ? found : null });
}

function start() {
  if (started) return;
  started = true;
  on("update:event", (e) => {
    if (e.type === "available") set({ app: e, appProgress: null });
    else if (e.type === "progress") set({ appProgress: e.percent });
    else if (e.type === "installing") set({ appProgress: 100 });
  });
  call("update:state").then((u) => u && set({ app: u }), () => {});
  setTimeout(() => checkPlugins().catch(() => {}), 15000);
  setInterval(() => checkPlugins().catch(() => {}), SIX_HOURS);
}

export function useUpdates() {
  const [s, setS] = useState(state);
  useEffect(() => { start(); subs.add(setS); return () => subs.delete(setS); }, []);
  return s;
}

/** Check for Updates… (the menu): the app and the plugins at once; a chip says it is checking, then what it found (as uu5Mock Studio). */
export async function checkNow(toast) {
  start();
  toast(t("Hledám aktualizace…", "Checking for updates…"), { ms: 20000 });
  const [r, info] = await Promise.all([call("update:check").catch((e) => ({ status: "error", message: e.message })), call("app:info").catch(() => ({}))]);
  await checkPlugins(true).catch(() => {});
  const plugins = state.plugins?.length ? t(` Aktualizace pluginů: ${state.plugins.map((p) => p.name).join(", ")}.`, ` Plugin updates: ${state.plugins.map((p) => p.name).join(", ")}.`) : t(" Pluginy jsou aktuální.", " Plugins are up to date.");
  if (r?.status === "available") toast(t(`Je k dispozici verze ${r.version}.`, `Version ${r.version} is available.`) + (state.plugins?.length ? plugins : ""), { ms: 7000 });
  else if (r?.status === "error") toast(t(`Aktualizace aplikace se nepodařilo zjistit: ${r.message}.`, `Couldn’t check for app updates: ${r.message}.`) + plugins, { err: true, ms: 8000 });
  else if (r?.status === "off") toast(t("Aplikace se aktualizuje jen v nainstalované verzi.", "The app updates only when installed.") + plugins, { ms: 6000 });
  else toast(t(`Máte nejnovější verzi (${info.version ?? r?.version ?? ""}).`, `You are up to date (version ${info.version ?? r?.version ?? ""}).`) + plugins, { ms: 6000 });
}

export default function UpdateStrips() {
  const s = useUpdates();
  const toast = useToast();
  const [err, setErr] = useState("");
  async function installApp() {
    setErr("");
    if (!s.app.canReplace) { setErr(t("Aplikace se tu nemůže aktualizovat sama (běží mimo složku Aplikace nebo do ní nemá právo zapisovat).", "The app can’t update itself here (it runs outside Applications or can’t write there).")); return; }
    set({ appProgress: 0 });
    try { await call("update:install"); } catch (e) { set({ appProgress: null }); setErr(e.message); }
  }
  async function updatePlugins() {
    set({ busy: true });
    try {
      const claude = s.plugins.filter((p) => p.agent === "claude").map((p) => p.id);
      if (claude.length) await call("setup:claudeUpdatePlugins", claude);
      if (s.plugins.some((p) => p.agent === "codex")) await call("setup:codexEnsurePlugins");
      toast(t("Pluginy jsou aktualizované. Projeví se v další zprávě agentovi.", "The plugins are updated. They apply from the next message to the agent."));
      writeCheck({ at: 0 }); set({ plugins: null });
    } catch (e) { toast(e.message, { err: true, ms: 8000 }); }
    finally { set({ busy: false }); }
  }
  if (!s.app && !s.plugins) return null;
  return (
    <>
      {s.app && (
        <div id="appupdate" role="status">
          <span id="au-text">{s.appProgress != null ? (s.appProgress >= 100 ? t(`Instaluji verzi ${s.app.version}… aplikace se restartuje`, `Installing ${s.app.version}… the app restarts`) : t(`Stahuji verzi ${s.app.version}… ${s.appProgress} %`, `Downloading ${s.app.version}… ${s.appProgress}%`)) : err ? err : t(`Je k dispozici verze ${s.app.version}`, `Version ${s.app.version} is available`)}</span>
          {s.appProgress == null && (
            <>
              <button id="au-download" type="button" onClick={installApp} title={t("Nainstalovat novou verzi a restartovat", "Install the new version and restart")}>{t("Aktualizovat", "Update")}</button>
              <button id="au-notes" type="button" onClick={() => call("update:open", s.app.url).catch(() => {})} title={t("Poznámky k vydání na GitHubu", "Release notes on GitHub")}>{t("Novinky", "Notes")}</button>
              <button id="au-later" type="button" onClick={() => { call("update:later", s.app.version).catch(() => {}); set({ app: null }); }}>{t("Později", "Later")}</button>
            </>
          )}
        </div>
      )}
      {s.plugins && (
        <div id="updatestrip" role="status">
          <span id="us-text" title={s.plugins.map((p) => `${p.name} ${p.installed ?? ""} → ${p.latest ?? ""}`).join("\n")}>{t(`Aktualizace pluginů: ${s.plugins.map((p) => p.name).join(", ")}`, `Plugin updates: ${s.plugins.map((p) => p.name).join(", ")}`)}</span>
          <button id="us-update" type="button" disabled={s.busy} onClick={updatePlugins}>{s.busy ? t("Aktualizuji…", "Updating…") : t("Aktualizovat", "Update")}</button>
          <button type="button" disabled={s.busy} onClick={() => { writeCheck({ later: s.plugins.map((p) => p.id).join() }); set({ plugins: null }); }}>{t("Později", "Later")}</button>
        </div>
      )}
    </>
  );
}
