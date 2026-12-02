// Settings… in the look of uu5Mock Studio (settingsDialog.js / settingsModel.js there): sections of rows — a segmented choice, a toggle,
// or a button that opens the dialog owning the setup (Claude Code & plugins, Codex & plugins, picture generation).
import React from "react";
import { useState, useEffect } from "uu5g05";
import { Dialog } from "./ui.jsx";
import { call } from "./api.js";
import { t, uiLang, setUiLang, UI_LANGS } from "./i18n.js";
import { ClaudeSetupDialog, CodexSetupDialog, ImageGenDialog } from "./SetupDialogs.jsx";
import { getDefaultModel, setDefaultModel } from "./defaultModel.js";

const THEMES = () => [["auto", t("Podle systému", "System")], ["light", t("Světlý", "Light")], ["dark", t("Tmavý", "Dark")]];

function Row({ title, value, desc, children }) {
  return (
    <div className="st-row">
      <div className="st-text"><b>{title}</b>{value ? <span className="st-val">{value}</span> : null}<small>{desc}</small></div>
      {children}
    </div>
  );
}

export default function SettingsDialog({ theme, onClose }) {
  const [sub, setSub] = useState(null); // "claude" | "codex" | "images"
  const [agents, setAgents] = useState(null);
  const [images, setImages] = useState(null);
  const [defModel, setDefModel] = useState(getDefaultModel); // null: each place starts with the model it was last used with
  const refresh = () => { call("agent:models").then(setAgents, () => setAgents([])); call("imagegen:status").then(setImages, () => setImages(null)); };
  useEffect(refresh, []);
  const has = (id) => agents?.some?.((a) => a.provider === id);
  const close = () => { setSub(null); refresh(); };
  return (
    <>
      <Dialog boxId="setbox" title={t("Nastavení", "Settings")} onClose={sub ? () => {} : onClose}>
        <div className="st-body">
          <section>
            <h3>{t("Vzhled", "Appearance")}</h3>
            <Row title={t("Jazyk aplikace", "Language")} desc={t("Jazyk nabídek, dialogů a textů aplikace. Obsah kurzu se nemění. Okno se načte znovu.", "The language of the menus, dialogs and texts of the app. The content of the course does not change. The window reloads.")}>
              <span className="st-seg" role="radiogroup" aria-label={t("Jazyk aplikace", "Language")}>
                {UI_LANGS.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={uiLang === v} onClick={() => { if (v !== uiLang) setUiLang(v); }}>{l}</button>)}
              </span>
            </Row>
            <Row title={t("Motiv", "Theme")} desc={t("Světlý, tmavý, nebo podle nastavení systému.", "Light, dark, or as the system is set.")}>
              <span className="st-seg" role="radiogroup" aria-label={t("Motiv", "Theme")}>
                {THEMES().map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={theme.pref === v} onClick={() => theme.setTheme(v)}>{l}</button>)}
              </span>
            </Row>
            <Row title={t("Efekt skla", "Glass effect")} desc={theme.glassAvailable ? t("Průsvitné rozmazané plochy jako v macOS. Vypne se, když je v systému zapnuté Omezit průhlednost.", "Translucent blurred surfaces as in macOS. Off when Reduce transparency is on in the system.") : t("Efekt skla je dostupný jen v macOS.", "The glass effect is available on macOS only.")}>
              <input type="checkbox" className="st-tog" aria-label={t("Efekt skla", "Glass effect")} checked={theme.glass} disabled={!theme.glassAvailable} onChange={(e) => theme.setGlass(e.target.checked)} />
            </Row>
          </section>
          <section>
            <h3>{t("AI agenti", "AI agents")}</h3>
            <Row title={t("Claude Code a pluginy", "Claude Code and plugins")} value={has("claude") ? "" : agents ? t("nenalezen", "not found") : ""} desc={t("Co je nainstalované a přihlášené, pluginy aplikace (uu5 Bricks, uuBml, uuBookKit…), jejich instalace a aktualizace.", "What is installed and signed in, the plugins of the app (uu5 Bricks, uuBml, uuBookKit…), installing and updating them.")}>
              <button type="button" onClick={() => setSub("claude")}>{t("Otevřít…", "Open…")}</button>
            </Row>
            <Row title={t("Codex a pluginy", "Codex and plugins")} value={has("codex") ? "" : agents ? t("nenalezen", "not found") : ""} desc={t("Totéž pro Codex: stejné pluginy nainstalované do Codexu.", "The same for Codex: the same plugins installed into Codex.")}>
              <button type="button" onClick={() => setSub("codex")}>{t("Otevřít…", "Open…")}</button>
            </Row>
            {agents?.length > 0 && (
              <Row title={t("Výchozí model", "Default model")} desc={t("Model, se kterým začíná chat, věcná revize a kontrola pokrytí testy. Pro jednotlivý požadavek ho můžete změnit u daného místa.", "The model the chat, the fact review and the test coverage check start with. You can change it for a single request where you use it.")}>
                <select className="field" style={{ width: "auto", maxWidth: 220, flex: "none" }} aria-label={t("Výchozí model", "Default model")} value={defModel ?? "__last__"} onChange={(e) => { const v = e.target.value === "__last__" ? null : e.target.value; setDefModel(v); setDefaultModel(v); }}>
                  <option value="__last__">{t("Naposledy použitý", "Last used")}</option>
                  {agents.map((a) => <optgroup key={a.provider} label={a.provider === "codex" ? "Codex" : "Claude"}>{(a.models ?? []).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</optgroup>)}
                </select>
              </Row>
            )}
          </section>
          <section>
            <h3>{t("Integrace", "Integrations")}</h3>
            <Row title={t("Generování obrázků (OpenAI)", "Picture generation (OpenAI)")} value={images ? (images.enabled && images.hasKey ? t("zapnuto", "on") : images.enabled ? t("bez klíče", "no key") : t("vypnuto", "off")) : ""} desc={t("Obrázky do odpovědí T04 / T05 a ilustrace kartiček. Potřebuje OpenAI API klíč; popisy obrázků jdou do OpenAI.", "Pictures for the answers of T04 / T05 and illustrations of cards. Needs an OpenAI API key; the descriptions of the pictures go to OpenAI.")}>
              <button type="button" onClick={() => setSub("images")}>{t("Nastavit…", "Set up…")}</button>
            </Row>
          </section>
        </div>
      </Dialog>
      {sub === "claude" && <ClaudeSetupDialog onClose={close} />}
      {sub === "codex" && <CodexSetupDialog onClose={close} />}
      {sub === "images" && <ImageGenDialog onClose={close} />}
    </>
  );
}
