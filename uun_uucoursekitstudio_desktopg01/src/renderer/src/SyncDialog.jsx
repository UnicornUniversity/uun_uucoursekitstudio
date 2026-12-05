// Downloading the branch while there are local changes: keep them on top of what came from uuCourseKit (conflicts decided here, as in
// a publish), or overwrite them (they stay in the version "Before download"). Without local changes the course screen downloads at once.
import React from "react";
import { useState } from "uu5g05";
import { Dialog } from "./ui.jsx";
import { lsiText, KIND_LABEL } from "./api.js";
import { t, plural } from "./i18n.js";

export function SyncDialog({ localCount, status, lang, busy, onRun, onReviewLocal, onClose }) {
  const [conflicts, setConflicts] = useState(null); // [{ key, kind, name, fields }] once the download found undecided ones
  const [resolutions, setResolutions] = useState({});
  const [err, setErr] = useState(null);
  const run = async (opts) => {
    setErr(null);
    try {
      const r = await onRun(opts);
      if (r && r.ok === false && r.blocked?.length) { setConflicts((r.changes ?? []).filter((c) => r.blocked.includes(c.key))); return; }
      onClose();
    } catch (e) { setErr(e.message); }
  };
  const all = (v) => setResolutions(Object.fromEntries((conflicts ?? []).map((c) => [c.key, v])));
  const decided = conflicts?.every((c) => resolutions[c.key]);
  const remoteLine = status?.total
    ? t(`V uuCourseKit ${status.total > 1 && status.total < 5 ? "jsou" : "je"} od posledního stažení ${plural(status.total, ["změna", "změny", "změn"], [])}${status.conflicts ? `, z toho ${status.conflicts} i u vás (${plural(status.conflicts, ["konflikt", "konflikty", "konfliktů"], []).replace(/^\d+ /, "")})` : ""}.`,
      `uuCourseKit has ${plural(status.total, [], ["change", "changes"])} since the last download${status.conflicts ? `, ${status.conflicts} of them changed here too (conflicts)` : ""}.`)
    : null;

  return (
    <Dialog boxId="dialog" title={conflicts ? t(`Která verze platí? (${conflicts.length})`, `Which version applies? (${conflicts.length})`) : t("Stáhnout z uuCourseKit", "Download from uuCourseKit")} onClose={busy ? () => {} : onClose}>
      <div className="sync-dlg">
        {!conflicts && <>
          <p className="mute">
            {t(`Máte ${plural(localCount, ["nepublikovanou změnu", "nepublikované změny", "nepublikovaných změn"], [])}.`, `You have ${plural(localCount, [], ["unpublished change", "unpublished changes"])}.`)}{" "}
            <button type="button" className="link" onClick={() => { onClose(); onReviewLocal(); }}>{t("Projít je", "Review them")}</button>
            {remoteLine && <><br />{remoteLine}</>}
          </p>
          <button type="button" className="sync-opt primary" disabled={busy} autoFocus onClick={() => run({ keepLocal: true })}>
            <b>{t("Stáhnout a zachovat moje změny", "Download and keep my changes")}</b>
            <span>{t("Převezme změny z uuCourseKit, vaše změny zůstanou připravené k publikaci. Když se položka změnila i u vás, vyberete, která verze platí.", "Takes the changes from uuCourseKit; your changes stay ready to publish. Where an item changed here too, you choose which version applies.")}</span>
          </button>
          <button type="button" className="sync-opt" disabled={busy} onClick={() => run({ keepLocal: false })}>
            <b>{t("Stáhnout a přepsat moje změny", "Download and overwrite my changes")}</b>
            <span>{t("Kurz bude stejný jako v uuCourseKit. Vaše změny zůstanou jen ve verzi „Před stažením“, odkud je můžete obnovit.", "The course becomes the same as in uuCourseKit. Your changes stay only in the version “Before download”, where you can restore them.")}</span>
          </button>
        </>}
        {conflicts && <>
          <p className="mute">{t("Tyto položky se od posledního stažení změnily u vás i v uuCourseKit. Vaše verze zůstane i ve verzi „Před stažením“.", "These items changed both here and in uuCourseKit since the last download. Your version is also kept in the version “Before download”.")}</p>
          {conflicts.length > 1 && (
            <div className="pub-all">
              <button type="button" aria-pressed={conflicts.every((c) => resolutions[c.key] === "mine")} onClick={() => all("mine")}>{t("Vše moje", "All mine")}</button>
              <button type="button" aria-pressed={conflicts.every((c) => resolutions[c.key] === "theirs")} onClick={() => all("theirs")}>{t("Vše z uuCourseKit", "All from uuCourseKit")}</button>
            </div>
          )}
          <div className="sync-list">
            {conflicts.map((c) => (
              <div key={c.key} className="pub-row">
                <span className="li-kind">{KIND_LABEL[c.kind] ?? c.kind}</span>
                <span className="grow">{lsiText(c.name, lang) || c.oid || t("Nastavení kurzu", "Course settings")}{c.fields?.length ? <span className="mute"> · {c.fields.slice(0, 4).join(", ")}{c.fields.length > 4 ? "…" : ""}</span> : null}</span>
                <span className="ef-seg" role="radiogroup" aria-label={t("Která verze platí", "Which version applies")}>
                  {[["mine", t("Moje", "Mine")], ["theirs", t("Z uuCourseKit", "From uuCourseKit")]].map(([v, l]) => (
                    <button key={v} type="button" role="radio" aria-checked={resolutions[c.key] === v} onClick={() => setResolutions((r) => ({ ...r, [c.key]: v }))}>{l}</button>
                  ))}
                </span>
              </div>
            ))}
          </div>
        </>}
        {err && <p className="sync-err">{err}</p>}
        <div className="row">
          {conflicts && <button type="button" disabled={busy} onClick={() => { setConflicts(null); setResolutions({}); }}>{t("Zpět", "Back")}</button>}
          <span className="grow" />
          <button type="button" disabled={busy} onClick={onClose}>{t("Zrušit", "Cancel")}</button>
          {conflicts && <button type="button" className="primary" disabled={busy || !decided} onClick={() => run({ keepLocal: true, resolutions })}>{busy ? t("Stahuji…", "Downloading…") : t("Stáhnout", "Download")}</button>}
        </div>
      </div>
    </Dialog>
  );
}
