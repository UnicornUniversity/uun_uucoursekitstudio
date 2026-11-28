// Settings… in the look of uu5Mock Studio (settingsDialog.js there): sections of rows, a segmented choice, a toggle.
import React from "react";
import { Dialog } from "./ui.jsx";

const THEMES = [["auto", "Podle systému"], ["light", "Světlý"], ["dark", "Tmavý"]];

export default function SettingsDialog({ theme, onClose }) {
  return (
    <Dialog boxId="setbox" title="Nastavení" onClose={onClose}>
      <div className="st-body">
        <section>
          <h3>Vzhled</h3>
          <div className="st-row">
            <div className="st-text"><b>Motiv</b><small>Světlý, tmavý, nebo podle nastavení systému.</small></div>
            <span className="st-seg" role="radiogroup" aria-label="Motiv">
              {THEMES.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={theme.pref === v} onClick={() => theme.setTheme(v)}>{l}</button>)}
            </span>
          </div>
          <div className="st-row">
            <div className="st-text"><b>Efekt skla</b><small>{theme.glassAvailable ? "Průsvitné rozmazané plochy jako v macOS. Vypne se, když je v systému zapnuté Omezit průhlednost." : "Efekt skla je dostupný jen v macOS."}</small></div>
            <input type="checkbox" className="st-tog" aria-label="Efekt skla" checked={theme.glass} disabled={!theme.glassAvailable} onChange={(e) => theme.setGlass(e.target.checked)} />
          </div>
        </section>
      </div>
    </Dialog>
  );
}
