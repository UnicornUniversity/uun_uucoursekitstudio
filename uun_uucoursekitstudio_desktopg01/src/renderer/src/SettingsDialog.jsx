// Settings… in the look of uu5Mock Studio (settingsDialog.js / settingsModel.js there): sections of rows — a segmented choice, a toggle,
// or a button that opens the dialog owning the setup (Claude Code & plugins, Codex & plugins, picture generation).
import React from "react";
import { useState, useEffect } from "uu5g05";
import { Dialog } from "./ui.jsx";
import { call } from "./api.js";
import { ClaudeSetupDialog, CodexSetupDialog, ImageGenDialog } from "./SetupDialogs.jsx";

const THEMES = [["auto", "Podle systému"], ["light", "Světlý"], ["dark", "Tmavý"]];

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
  const refresh = () => { call("agent:models").then(setAgents, () => setAgents([])); call("imagegen:status").then(setImages, () => setImages(null)); };
  useEffect(refresh, []);
  const has = (id) => agents?.some?.((a) => a.provider === id);
  const close = () => { setSub(null); refresh(); };
  return (
    <>
      <Dialog boxId="setbox" title="Nastavení" onClose={sub ? () => {} : onClose}>
        <div className="st-body">
          <section>
            <h3>Vzhled</h3>
            <Row title="Motiv" desc="Světlý, tmavý, nebo podle nastavení systému.">
              <span className="st-seg" role="radiogroup" aria-label="Motiv">
                {THEMES.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={theme.pref === v} onClick={() => theme.setTheme(v)}>{l}</button>)}
              </span>
            </Row>
            <Row title="Efekt skla" desc={theme.glassAvailable ? "Průsvitné rozmazané plochy jako v macOS. Vypne se, když je v systému zapnuté Omezit průhlednost." : "Efekt skla je dostupný jen v macOS."}>
              <input type="checkbox" className="st-tog" aria-label="Efekt skla" checked={theme.glass} disabled={!theme.glassAvailable} onChange={(e) => theme.setGlass(e.target.checked)} />
            </Row>
          </section>
          <section>
            <h3>AI agenti</h3>
            <Row title="Claude Code a pluginy" value={has("claude") ? "" : agents ? "nenalezen" : ""} desc="Co je nainstalované a přihlášené, pluginy aplikace (uu5 Bricks, uuBml, uuBookKit…), jejich instalace a aktualizace.">
              <button type="button" onClick={() => setSub("claude")}>Otevřít…</button>
            </Row>
            <Row title="Codex a pluginy" value={has("codex") ? "" : agents ? "nenalezen" : ""} desc="Totéž pro Codex: stejné pluginy nainstalované do Codexu.">
              <button type="button" onClick={() => setSub("codex")}>Otevřít…</button>
            </Row>
          </section>
          <section>
            <h3>Integrace</h3>
            <Row title="Generování obrázků (OpenAI)" value={images ? (images.enabled && images.hasKey ? "zapnuto" : images.enabled ? "bez klíče" : "vypnuto") : ""} desc="Obrázky do odpovědí T04 / T05 a ilustrace kartiček. Potřebuje OpenAI API klíč; popisy obrázků jdou do OpenAI.">
              <button type="button" onClick={() => setSub("images")}>Nastavit…</button>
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
