// The About dialog (as uu5Mock Studio, renderer.js › About): the icon, the version, what the app does, the technologies it is
// built from with their versions, the authors and the license; "Copy details" puts it all on the clipboard. Esc or a click
// outside closes it. Opened from the app menu (uuCourseKit Studio › About…).
import React from "react";
import { useState, useEffect, useRef } from "uu5g05";
import { call } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";

const PLATFORM = { darwin: "macOS", win32: "Windows", linux: "Linux" };
const LICENSE_TEXT = () => t("Copyright © 2026 Unicorn Vysoká škola. GNU General Public License v3 s dodatečným svolením pro Claude Agent SDK (soubory LICENSE a NOTICE v prostředcích aplikace).",
  "Copyright © 2026 Unicorn Vysoká škola. GNU General Public License v3 with an additional permission for the Claude Agent SDK (files LICENSE and NOTICE in the application resources).");
const AUTHORS = "Marek Beránek, Unicorn University";

const rows = (meta) => {
  const rt = meta?.runtime ?? {}, d = meta?.deps ?? {}, v = (x) => (x ? ` ${x}` : "");
  return [
    [t("Aplikační shell", "Application shell"), `Electron${v(rt.electron)} (Chromium${v(rt.chrome)}, Node.js${v(rt.node)})`],
    [t("AI backend", "AI backend"), t(`Claude Code nainstalovaný na tomto počítači, ovládaný přes Claude Agent SDK${v(d["@anthropic-ai/claude-agent-sdk"])}`, `Claude Code installed on this computer, driven through the Claude Agent SDK${v(d["@anthropic-ai/claude-agent-sdk"])}`)],
    [t("Další AI backend", "Other AI backend"), t("Codex (OpenAI) nainstalovaný na tomto počítači; zvolíte ho v seznamu modelů.", "Codex (OpenAI) installed on this computer; pick it in the model list.")],
    [t("Nástroje agenta", "Agent tools"), t(`MCP server kurzu (Model Context Protocol SDK${v(d["@modelcontextprotocol/sdk"])})`, `The course MCP server (Model Context Protocol SDK${v(d["@modelcontextprotocol/sdk"])})`)],
    [t("Kurzy", "Courses"), t("uuCourseKit g02 na Plus4U: stažení a publikace větve kurzu (bid)", "uuCourseKit g02 on Plus4U: download and publishing of a course branch (bid)")],
    [t("Studijní materiály", "Study materials"), `mammoth${v(d.mammoth)} (DOCX), JSZip${v(d.jszip)} (PPTX), unpdf${v(d.unpdf)} (PDF)`],
    [t("Jádro studia", "Studio core"), `@uun/uustudio-core${v(d["@uun/uustudio-core"])}`],
    [t("Aktualizace", "Updates"), t("Releasy tohoto repozitáře na GitHubu", "Releases of this repository on GitHub")],
  ];
};

export default function About({ onClose }) {
  const toast = useToast();
  const [meta, setMeta] = useState(null);
  const copyRef = useRef(null);
  useEffect(() => { call("app:meta").then(setMeta, () => setMeta({})); copyRef.current?.focus(); }, []);
  const version = meta?.version ? `${t("Verze", "Version")} ${meta.version} · ${PLATFORM[meta.platform] ?? meta.platform}` : "";
  const copy = async () => {
    const text = [`uuCourseKit Studio ${meta?.version ?? ""} (${PLATFORM[meta?.platform] ?? meta?.platform ?? ""})`, ...rows(meta).map(([k, x]) => `${k}: ${x}`), `${t("Autoři", "Authors")}: ${AUTHORS}`, `${t("Licence", "License")}: ${LICENSE_TEXT()}`].join("\n");
    try { await navigator.clipboard.writeText(text); toast(t("Údaje zkopírovány.", "Details copied.")); } catch { toast(t("Nepodařilo se zkopírovat.", "Could not copy."), { err: true }); }
  };
  return (
    <div id="about" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
      <div className="card" role="dialog" aria-modal="true" aria-labelledby="ab-title">
        <header>
          <img src="assets/icon.svg" alt="" width="64" height="64" />
          <div><h2 id="ab-title">uuCourseKit Studio</h2><p className="mute">{version}</p></div>
          <button type="button" className="dlg-x icon" title={t("Zavřít (Esc)", "Close (Esc)")} aria-label={t("Zavřít", "Close")} onClick={onClose}><Ico name="cross" /></button>
        </header>
        <p>{t("Desktopová aplikace, ve které autoři s AI modelem tvoří obsah kurzů uuCourseKit: strukturu kurzu (blok → téma → lekce), znalostní kartičky, otázky, testy, překlady a grafiku. Kurzy jsou na počítači ve verzích, i offline, a publikují se zpět do větve kurzu. AI běží přes Claude Code nebo Codex s vaším vlastním předplatným.",
          "A desktop app in which authors create the content of uuCourseKit courses with an AI model: the course structure (block → topic → lesson), knowledge cards, questions, tests, translations and graphics. Courses are kept on the computer in versions, offline too, and published back to the course branch. The AI runs through Claude Code or Codex with your own subscription.")}</p>
        <h5>{t("Technologie", "Technologies")}</h5>
        <dl>{rows(meta).map(([k, x]) => <React.Fragment key={k}><dt>{k}</dt><dd>{x}</dd></React.Fragment>)}</dl>
        <h5>{t("Autoři", "Authors")}</h5><p>{AUTHORS}</p>
        <h5>{t("Licence", "License")}</h5><p>{LICENSE_TEXT()}</p>
        <div className="row"><button type="button" ref={copyRef} onClick={copy}>{t("Kopírovat údaje", "Copy details")}</button><span className="grow" /></div>
      </div>
    </div>
  );
}
