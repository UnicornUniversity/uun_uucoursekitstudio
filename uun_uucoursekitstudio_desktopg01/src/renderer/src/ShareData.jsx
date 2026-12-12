// The studio data of a course shared through the attachments of its branch in uuCourseKit (main/branchShare.mjs): the course rules, the
// study materials, the check with the comments and the review marks (the review report). They go up with every publish and come down
// with every download of the course by themselves (share:auto) when that loses nothing here. ShareCard in the review report only when
// there is something to do (Upload, Load); ShareOffer as a strip in the course when the branch has data this project has not taken yet
// and taking it would replace rules or materials changed here (or the course was just linked).
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call } from "./api.js";
import { Ico, Confirm, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";

const when = (iso) => (iso ? new Date(iso).toLocaleString() : "");
const kb = (n) => (n == null ? "" : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} kB`);
const fromText = (r) => [r.uuIdentity, when(r.mts)].filter(Boolean).join(", ");

/** Upload / download with the conflict asked about; returns the functions and the dialog to render. */
function useShareActions(dir, onDone) {
  const toast = useToast();
  const [busy, setBusy] = useState(null); // "up" | "down"
  const [ask, setAsk] = useState(null); // { kind: "up" | "down", info }
  const up = async (force = false) => {
    setBusy("up"); setAsk(null);
    try {
      const r = await call("share:upload", dir, { force });
      if (r.conflict) setAsk({ kind: "up", info: r.conflict });
      else toast(r.unchanged ? t("Sdílená data jsou ve větvi aktuální.", "The shared data in the branch is up to date.") : t(`Nahráno do příloh větve: ${r.uploaded.join(", ")}.`, `Uploaded to the branch attachments: ${r.uploaded.join(", ")}.`));
    } catch (e) { toast(t(`Nahrání se nepodařilo: ${e.message}`, `Upload failed: ${e.message}`), { err: true, ms: 8000 }); }
    finally { setBusy(null); onDone?.(); }
  };
  const down = async (force = false) => {
    setBusy("down"); setAsk(null);
    try {
      const r = await call("share:download", dir, { force });
      if (r.missing) toast(t("Větev zatím žádná sdílená data nemá.", "The branch has no shared data yet."));
      else if (r.conflict) setAsk({ kind: "down", info: r.conflict });
      else toast(t(`Načtena sdílená data z větve (${r.files} souborů).${r.merged?.length ? " Nálezy, komentáře a značky revize se sloučily s vašimi – nahrajte je zpět do větve." : ""}${r.backup ? " Předchozí stav je zálohovaný v .studio/backups." : ""}`, `Shared data loaded from the branch (${r.files} files).${r.merged?.length ? " Findings, comments and review marks were merged with yours – upload them back to the branch." : ""}${r.backup ? " The previous state is backed up in .studio/backups." : ""}`), { ms: 7000 });
      return r;
    } catch (e) { toast(t(`Načtení se nepodařilo: ${e.message}`, `Loading failed: ${e.message}`), { err: true, ms: 8000 }); }
    finally { setBusy(null); onDone?.(); }
  };
  // someone uploaded meanwhile: take theirs (the check and the marks merge with mine), then upload the result
  const sync = async () => { setAsk(null); const r = await down(); if (r?.ok) await up(); };
  const dialog = ask && (ask.kind === "up"
    ? <Confirm title={t("Ve větvi jsou novější sdílená data", "The branch has newer shared data")} okText={t("Načíst, sloučit a nahrát", "Load, merge and upload")} onCancel={() => setAsk(null)} onOk={sync}
      detail={t(`Od vašeho posledního nahrání nebo stažení je nahrál někdo jiný (${fromText(ask.info)}). Nejdřív se načtou: nálezy, komentáře a značky revize se sloučí s vašimi, pravidla a materiály se vezmou z větve (váš stav se zálohuje). Pak se výsledek nahraje.`, `Someone else uploaded them since your last upload or download (${fromText(ask.info)}). They are loaded first: findings, comments and review marks merge with yours, the rules and materials are taken from the branch (your state is backed up). Then the result is uploaded.`)} />
    : <Confirm danger title={t("Máte lokální změny", "You have local changes")} okText={t("Načíst a přepsat", "Load and replace")} onCancel={() => setAsk(null)} onOk={() => down(true)}
      detail={t("Vaše pravidla, materiály nebo výsledky kontroly se od posledního nahrání změnily a ve větvi nic nového není. Načtením se nahradí verzí z větve (předchozí stav se zálohuje do .studio/backups).", "Your rules, materials or check results changed since the last upload, and the branch has nothing new. Loading replaces them with the version from the branch (the previous state is backed up to .studio/backups).")} />);
  return { up, down, busy, dialog };
}

/** A compact bar at the top of the Publish tab: what is in the branch, what is here, Upload / Download (the detail on hover). */
export function ShareCard({ dir, revision, onChanged }) {
  const [st, setSt] = useState(null);
  const load = useCallback(() => call("share:state", dir).then(setSt, (e) => setSt({ error: e.message })), [dir]);
  useEffect(() => { load(); }, [load, revision]);
  const { up, down, busy, dialog } = useShareActions(dir, () => { load(); onChanged?.(); });
  const about = t("Pravidla kurzu, studijní materiály, výsledky kontroly (nálezy s komentáři, persony, pokrytí) a značky revize jsou jen ve Studiu. Ostatním autorům je předáte přes přílohy větve v uuCourseKit: zip s daty a zvlášť rules.md ke čtení. Nahrávají se i s každou publikací.", "Course rules, study materials, check results (findings with comments, personas, coverage) and review marks live only in the Studio. You pass them to the other authors through the attachments of the branch in uuCourseKit: a zip with the data and rules.md on its own for reading. They are also uploaded with every publication.");
  const status = !st ? t("zjišťuji stav ve větvi…", "checking the branch…")
    : st.error ? st.error
    : st.newer ? t(`ve větvi novější od ${fromText(st.remote)} · načtěte je`, `newer in the branch from ${fromText(st.remote)}`)
    : !st.remote ? t(`ve větvi zatím nejsou · u vás ${st.local.files} souborů`, `not in the branch yet · ${st.local.files} files here`)
    : st.local.changed ? t(`změny od nahrání ${when(st.remote.mts)} se nahrají s příští publikací`, `changes since the upload ${when(st.remote.mts)} go up with the next publication`)
    : t(`aktuální ve větvi · ${kb(st.remote.size)} · ${when(st.remote.mts)}`, `up to date in the branch · ${kb(st.remote.size)} · ${when(st.remote.mts)}`);
  const tone = st?.error ? "err" : st?.newer ? "new" : st && (!st.remote || st.local.changed) ? "todo" : "ok";
  // in sync (or still asking): nothing to do, nothing shown; the data goes up with every publish and comes down with every download
  if (!st || tone === "ok") return dialog || null;
  return (
    // quiet unless the author has something to do: newer data of another author in the branch (Download), or something new here
    // since the last upload (Upload)
    <div className={`cv-card sh-bar ${tone}`} title={about}>
      <span className={`sh-dot ${tone}`} aria-hidden="true" />
      <b>{t("Sdílená data", "Shared data")}</b>
      <span className="mute sh-status">{status}</span>
      <span className="grow" />
      <button type="button" className={tone === "new" ? "primary" : "sh-quiet"} disabled={Boolean(busy) || !st?.remote || st.error} onClick={() => down()} title={t("Načíst pravidla, materiály a výsledky kontroly z příloh větve", "Load the rules, materials and check results from the branch attachments")}>{busy === "down" ? t("Načítám…", "Loading…") : t("Načíst z větve", "Load from branch")}</button>
      <button type="button" className={tone === "todo" ? "primary" : "sh-quiet"} disabled={Boolean(busy) || !st || st.error || tone === "ok"} onClick={() => up()} title={tone === "ok" ? t("Ve větvi je aktuální verze.", "The branch has the current version.") : about}>{busy === "up" ? t("Nahrávám…", "Uploading…") : t("Nahrát do větve", "Upload to branch")}</button>
      {dialog}
    </div>
  );
}

/** The strip in the course: the branch has shared data this project has not taken (and the author has not said no to). */
export function ShareOffer({ dir, signedIn, pulled }) {
  const [st, setSt] = useState(null);
  const load = useCallback(() => { if (signedIn && pulled) call("share:state", dir).then(setSt, () => setSt(null)); }, [dir, signedIn, pulled]);
  useEffect(() => { load(); }, [load]);
  const { down, busy, dialog } = useShareActions(dir, load);
  if (!st?.newer || st.dismissed) return dialog || null;
  return (
    <div className="cv-card sh-offer" role="status">
      <Ico name="sync" />
      <span className="grow">{t(`Ve větvi kurzu jsou sdílená pravidla, materiály, výsledky kontroly a report revize od jiného autora (${fromText(st.remote)}).`, `The course branch has shared rules, materials, check results and the review report from another author (${fromText(st.remote)}).`)}</span>
      <button type="button" onClick={() => call("share:dismiss", dir).then(load, () => {})}>{t("Teď ne", "Not now")}</button>
      <button type="button" className="primary" disabled={Boolean(busy)} onClick={() => down()}>{busy ? t("Načítám…", "Loading…") : t("Načíst", "Load")}</button>
      {dialog}
    </div>
  );
}
