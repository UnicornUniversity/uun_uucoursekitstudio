// The welcome tour (as uu5Mock Studio, tour.js): a few cards that show what the app does, opened on the first run and from
// Help → Welcome Tour…. Every card has a small drawing (inline SVG in the colours of the theme), a title and a few lines.
// ← / → move, Esc closes.
import React from "react";
import { useState, useEffect, useRef } from "uu5g05";
import { Ico } from "./ui.jsx";
import { t } from "./i18n.js";

const SEEN_KEY = "ckstudio.tourSeen";
// raised when the tour gets new cards: it then opens by itself once more (2: the review report, the review of changes, sharing)
const TOUR_VERSION = "2";
/** Whether this version of the tour was shown on this computer (it opens by itself only once per version). */
export const tourSeen = () => { try { return localStorage.getItem(SEEN_KEY) === TOUR_VERSION; } catch { return true; } };
const markSeen = () => { try { localStorage.setItem(SEEN_KEY, TOUR_VERSION); } catch { /* per viewer */ } };

const S = (inner) => <svg viewBox="0 0 440 190" role="img" aria-hidden="true" className="tr-svg" dangerouslySetInnerHTML={{ __html: inner }} />;
const frame = (x, y, w, h, cls = "t-card") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" class="${cls}"/>`;
const line = (x, y, w, cls = "t-line") => `<rect x="${x}" y="${y}" width="${w}" height="6" rx="3" class="${cls}"/>`;
const pill = (x, y, w, text, cls = "t-accent") => `<rect x="${x}" y="${y}" width="${w}" height="22" rx="11" class="${cls}"/><text x="${x + w / 2}" y="${y + 15}" text-anchor="middle" class="t-btn">${text}</text>`;
const arrow = (x, y) => `<path d="M${x} ${y}h44" class="t-arrow"/><path d="M${x + 36} ${y - 9}l10 9-10 9" class="t-arrow"/>`;
const check = (x, y) => `<path d="M${x} ${y}l5 6 9-12" class="t-check"/>`;
const tree = (x, y) => [0, 1, 2, 3, 4, 5].map((k) => { const d = [0, 1, 2, 2, 1, 2][k]; return `<circle cx="${x + d * 14}" cy="${y + k * 22 + 3}" r="4" class="t-accent"/>${line(x + d * 14 + 10, y + k * 22, 90 - d * 14, d ? "t-line s" : "t-line")}`; }).join("");

const CARDS = () => [
  {
    title: t("Kurz z uuCourseKit na vašem počítači", "Your uuCourseKit course on your computer"),
    text: t("Propojte kurz: vložte adresu větve kurzu z uuCourseKit (s parametrem ?bid=). Studio kurz stáhne do složky projektů, takže s ním pracujete i offline. Na dashboardu (Soubor › Dashboard, ⇧⌘D) najdete všechny propojené kurzy.",
      "Link a course: paste the address of a course branch from uuCourseKit (with the ?bid= parameter). The Studio downloads the course into the projects folder, so you can work offline too. The dashboard (File › Dashboard, ⇧⌘D) lists every linked course."),
    art: S(`${frame(14, 30, 150, 130)}${line(28, 48, 90)}<rect x="28" y="66" width="122" height="26" rx="6" class="t-card t-focus"/><g transform="rotate(-45 43 79)" style="fill:none;stroke:var(--acc);stroke-width:1.8"><rect x="35.5" y="76" width="9" height="6" rx="3"/><rect x="41.5" y="76" width="9" height="6" rx="3"/></g>${line(56, 76, 52, "t-line s")}<rect x="112" y="73" width="26" height="12" rx="6" class="t-accent" opacity=".18"/>${line(116, 76, 18, "t-accent")}<rect x="142" y="72" width="1.6" height="14" rx=".8" class="t-accent"/>${pill(28, 120, 122, t("Propojit kurz", "Link course"))}
      ${arrow(184, 95)}
      ${[0, 1].map((k) => `${frame(250 + k * 92, 30, 80, 130, k ? "t-card" : "t-card t-sel")}<rect x="${258 + k * 92}" y="38" width="64" height="50" rx="5" class="t-fill"/>${line(258 + k * 92, 100, 56)}${line(258 + k * 92, 116, 40, "t-line s")}`).join("")}`),
  },
  {
    title: t("Struktura a obsah na jednom místě", "Structure and content in one place"),
    text: t("Vlevo je strom kurzu: bloky, témata, lekce s kartičkami a otázkami a pod ním testy. Sekce Struktura a Testy sbalíte kliknutím na jejich nadpis. Vpravo upravujete vybranou položku; karty nahoře ukazují přehled, kontrolu, stavy, grafiku a materiály.",
      "On the left is the course tree: blocks, topics, lessons with cards and questions, and the tests below. Click the Structure or Tests heading to collapse it. On the right you edit the selected item; the tabs above show the overview, the check, states, graphics and materials."),
    art: S(`${frame(14, 14, 150, 162)}${tree(28, 30)}${frame(178, 14, 248, 162)}${[0, 1, 2, 3].map((k) => `<rect x="${190 + k * 58}" y="24" width="50" height="16" rx="8" class="${k === 1 ? "t-accent" : "t-fill"}"/>`).join("")}
      ${line(192, 56, 120)}${[76, 92, 108].map((y) => line(192, y, 210, "t-line s")).join("")}<rect x="192" y="124" width="220" height="40" rx="6" class="t-fill"/>`),
  },
  {
    title: t("Agent píše s vámi", "The agent writes with you"),
    text: t("Napište agentovi (Claude Code nebo Codex), co má udělat: navrhnout strukturu ze studijních materiálů, napsat lekci, přeložit ji. Větší práci nejdřív naplánuje; plán si projdete a schválíte. Eco (lístek pod zprávou) šetří tokeny u drobných úprav. Bez agenta na počítači aplikace funguje dál, jen se skryje, co agenta potřebuje.",
      "Tell the agent (Claude Code or Codex) what to do: propose a structure from the study materials, write a lesson, translate it. Bigger work starts with a plan you review and approve. Eco (the leaf under the message box) saves tokens on small tweaks. Without an agent on the computer the app still works; only what needs the agent is hidden."),
    art: S(`${frame(14, 14, 200, 162)}<rect x="28" y="28" width="150" height="26" rx="13" class="t-fill"/>${line(40, 38, 110, "t-line s")}
      ${frame(60, 64, 140, 44, "t-card t-sel")}${line(72, 76, 100)}${line(72, 90, 70, "t-line s")}
      ${frame(28, 122, 172, 42, "t-card t-focus")}<text x="40" y="148" class="t-text">${t("Napiš lekci o…", "Write a lesson on…")}</text>
      ${arrow(226, 95)}${frame(290, 30, 136, 130)}${[48, 72, 96, 120].map((y, k) => `${check(304, y + 6)}${line(326, y, 84, k ? "t-line s" : "t-line")}`).join("")}`),
  },
  {
    title: t("Testy, jak je zná uuCourseKit", "Tests the way uuCourseKit knows them"),
    text: t("Checkpoint bloku, závěrečný test, zkušební testy a zkoušky se skrytými otázkami a časovým limitem. Každý druh začíná rozumným nastavením, rozsahy se dělí podle témat a kontrola testu řekne, kolik viditelných a skrytých otázek který rozsah potřebuje.",
      "A block checkpoint, the final test, trial tests and exams with hidden questions and a time limit. Each kind starts from sensible settings, the ranges are split by topics, and the check of a test tells how many visible and hidden questions each range needs."),
    art: S(`${[["CP", 0], [t("ZÁVĚR", "FINAL"), 1], [t("ZKOUŠKA", "EXAM"), 2]].map(([k, i]) => `${frame(14, 18 + i * 54, 412, 44)}${pill(26, 29 + i * 54, 84, k, i === 2 ? "t-orange-f" : "t-accent")}${line(124, 32 + i * 54, 130)}${line(124, 46 + i * 54, 200, "t-line s")}${i === 2 ? `<text x="402" y="${46 + i * 54}" text-anchor="end" class="t-text">!</text>` : check(392, 44 + i * 54)}`).join("")}`),
  },
  {
    title: t("Kontrola obsahu a report revize", "Checking the content and the review report"),
    text: t("Karta Kontrola projde lekce proti studijním materiálům a navrhne opravy, které přijmete, upravíte nebo odmítnete (⌘Z vrací). Automatické kontroly bez modelu najdou duplicitní otázky a jiné chyby. Report ukáže, kolik lekcí a položek je zrevidovaných, co se od kontroly změnilo a které nálezy a komentáře zbývají; vyexportujete ho do Markdownu nebo předáte agentovi.",
      "The Check tab reviews the lessons against the study materials and proposes fixes you accept, edit or reject (⌘Z undoes). Automatic checks without a model find duplicate questions and other mistakes. The Report shows how many lessons and items are reviewed, what changed since the check and which findings and comments are left; export it to Markdown or pass it to the agent."),
    art: S(`${frame(14, 14, 412, 162)}${[0, 1, 2].map((k) => `<rect x="28" y="${30 + k * 46}" width="384" height="36" rx="7" class="t-fill"/><circle cx="46" cy="${48 + k * 46}" r="7" class="${k === 1 ? "t-num" : "t-accent"}"/>${line(62, 40 + k * 46, 180)}${line(62, 52 + k * 46, 120, "t-line s")}${pill(330, 37 + k * 46, 70, t("Přijmout", "Accept"))}`).join("")}`),
  },
  {
    title: t("Co se v kurzu změnilo", "What changed in the course"),
    text: t("Po úpravách (vašich i agenta) nebo po stažení ze serveru projdete jen to, co se změnilo: položku po položce, s původní hodnotou přeškrtnutě a novou zeleně, i s nálezy kontroly. Otevřete to odkazem „lokální změny“ v hlavičce kurzu, z Reportu nebo z Verzí.",
      "After edits (yours or the agent’s) or a download from the server, go through only what changed: item by item, the old value struck through and the new one in green, with the findings of the check. Open it with the “local changes” link in the course header, from the Report or from Versions."),
    art: S(`${frame(14, 14, 130, 162)}${[0, 1, 2, 3].map((k) => `${k < 2 ? check(24, 40 + k * 34) : `<circle cx="31" cy="${36 + k * 34}" r="3" class="t-accent"/>`}${line(46, 30 + k * 34, 80, k === 2 ? "t-line" : "t-line s")}`).join("")}<rect x="20" y="92" width="118" height="30" rx="6" class="t-fill"/>
      ${frame(158, 14, 268, 162)}${line(172, 30, 120)}<rect x="172" y="50" width="240" height="40" rx="6" class="t-fill"/><path d="M182 70h90" class="t-arrow"/>
      <rect x="172" y="100" width="240" height="22" rx="5" class="t-accent"/>${pill(172, 140, 90, t("Další →", "Next →"))}`),
  },
  {
    title: t("Spolupráce s kolegy", "Working with colleagues"),
    text: t("Pravidla, materiály, nálezy s komentáři a značky revize sdílíte přes přílohy větve v uuCourseKit; při stažení se sloučí s vašimi. Nemůžete-li publikovat sami, na kartě Publikovat změny „Předáte kolegovi“: ten je převezme (konflikty rozhodne po položkách), projde a publikuje.",
      "Rules, materials, findings with comments and review marks are shared through the attachments of the branch in uuCourseKit; on download they merge with yours. If you cannot publish yourself, “Hand over” the changes on the Publish tab: a colleague takes them over (deciding conflicts item by item), reviews and publishes them."),
    art: S(`${frame(14, 40, 120, 110)}<circle cx="74" cy="76" r="16" class="t-fill"/>${line(44, 104, 60)}${line(44, 120, 40, "t-line s")}
      ${arrow(144, 80)}${frame(196, 50, 50, 90, "t-card t-sel")}<text x="221" y="100" text-anchor="middle" class="t-text">zip</text>${arrow(256, 110)}
      ${frame(306, 40, 120, 110)}<circle cx="366" cy="76" r="16" class="t-fill"/>${pill(318, 112, 96, t("Převzít", "Take over"))}`),
  },
  {
    title: t("Náhled, verze a publikace", "Preview, versions and publishing"),
    text: t("Náhled ukáže kurz tak, jak ho uvidí student. Každá změna jde vrátit (⌘Z) a verze drží stav před většími zásahy. Až je hotovo, Publikovat pošle změny zpět do uuCourseKit; před tím vidíte, co přesně se změní.",
      "Preview shows the course as a student will see it. Every change can be undone (⌘Z), and versions keep the state before bigger changes. When you are done, Publish sends the changes back to uuCourseKit; you see exactly what changes first."),
    art: S(`${frame(14, 30, 170, 130)}${line(28, 48, 90)}<rect x="28" y="64" width="142" height="44" rx="5" class="t-fill"/>${line(28, 122, 110, "t-line s")}${line(28, 138, 80, "t-line s")}
      ${arrow(200, 95)}${frame(266, 46, 160, 98, "t-card t-sel")}<text x="346" y="86" text-anchor="middle" class="t-text">uuCourseKit</text>${pill(296, 104, 100, t("Publikovat", "Publish"))}`),
  },
  {
    title: t("Nápověda je po ruce", "Help is at hand"),
    text: t("Nápověda › Uživatelská příručka (⇧⌘/) popisuje celou aplikaci a dá se prohledávat. Tuto prohlídku spustíte znovu v menu Nápověda › Úvodní prohlídka. Aplikace se aktualizuje sama, stačí kliknout Aktualizovat.",
      "Help › User Guide (⇧⌘/) describes the whole app and can be searched. Run this tour again from Help › Welcome Tour. The app updates itself, just click Update."),
    art: S(`${frame(14, 14, 412, 162)}${frame(28, 28, 120, 134)}<rect x="38" y="38" width="100" height="18" rx="6" class="t-fill"/>${[66, 84, 102, 120].map((y, k) => line(40, y, 90 - k * 8, k ? "t-line s" : "t-line")).join("")}
      ${line(166, 36, 150)}${[56, 72, 88, 104, 120].map((y) => line(166, y, 240, "t-line s")).join("")}<rect x="166" y="136" width="60" height="10" rx="3" class="t-mark"/>`),
  },
];

export default function Tour({ onClose }) {
  const cards = useRef(CARDS()).current;
  const [i, setI] = useState(0);
  const nextRef = useRef(null), cardRef = useRef(null);
  const last = i === cards.length - 1, c = cards[i];
  const close = () => { markSeen(); onClose(); };
  useEffect(() => { nextRef.current?.focus(); }, []);
  useEffect(() => { markSeen(); }, []);
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); if (last) close(); else setI(i + 1); }
    else if (e.key === "ArrowLeft" && i > 0) { e.preventDefault(); setI(i - 1); }
  };
  return (
    <div id="tour" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }} onKeyDown={onKey}>
      <div className="card" role="dialog" aria-modal="true" aria-labelledby="tr-title" ref={cardRef}>
        <button type="button" className="dlg-x icon corner" title={t("Zavřít (Esc)", "Close (Esc)")} aria-label={t("Zavřít", "Close")} onClick={close}><Ico name="cross" /></button>
        <div className="tr-art">{c.art}</div>
        <h2 id="tr-title">{c.title}</h2>
        <p className="tr-text">{c.text}</p>
        <div className="tr-dots" aria-hidden="true">{cards.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="row">
          {!last && <button className="tr-skip" type="button" onClick={close}>{t("Přeskočit", "Skip")}</button>}
          <span className="grow" />
          {i > 0 && <button className="tr-back" type="button" onClick={() => setI(i - 1)}>{t("Zpět", "Back")}</button>}
          <button className="tr-next" type="button" ref={nextRef} onClick={() => (last ? close() : setI(i + 1))}>{last ? t("Začít", "Get started") : t("Další", "Next")}</button>
        </div>
      </div>
    </div>
  );
}
