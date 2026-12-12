// Versions of the course: list, a new manual version, the differences against the current state, restore of chosen items.
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, formatTs, lsiText, KIND_LABEL } from "./api.js";
import { Ico, Confirm, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";

const KIND_TEXT = {
  manual: t("Ruční verze", "Manual version"),
  pull: t("Stažení z uuCourseKit", "Download from uuCourseKit"),
  "before-pull": t("Před stažením", "Before download"),
  "before-restore": t("Před obnovením", "Before restore"),
  "before-publish": t("Před publikací", "Before publishing"),
  "before-take": t("Před převzetím změn", "Before taking over changes"),
  backup: t("Ze zálohy", "From a backup"),
};
const CHANGE_TEXT = { added: t("jen v aktuálním stavu", "only in the current state"), removed: t("jen ve verzi", "only in the version"), changed: t("změněno", "changed") }; // seen from the version

export default function SnapshotsPanel({ dir, onRestored, onReviewChanges, onExport, onImport }) {
  const [list, setList] = useState(null);
  const [label, setLabel] = useState("");
  const [open, setOpen] = useState(null);
  const toast = useToast();
  const load = useCallback(() => call("snapshots:list", dir).then(setList, (e) => toast(e.message, { err: true })), [dir, toast]);
  useEffect(() => { load(); }, [load]);

  async function create(e) {
    e.preventDefault();
    try { await call("snapshots:create", dir, label.trim()); setLabel(""); toast(t("Verze uložena.", "Version saved.")); load(); } catch (err) { toast(err.message, { err: true }); }
  }

  return (
    <>
      <form className="cv-row" onSubmit={create}>
        <input className="field grow" style={{ maxWidth: 460, minWidth: 260 }} placeholder={t("Popis verze, např. Před úpravou lekce 3", "Version description, e.g. Before editing lesson 3")} value={label} onChange={(e) => setLabel(e.target.value)} aria-label={t("Popis verze", "Version description")} />
        <button type="submit" className="primary"><Ico name="plus" />{t("Uložit verzi", "Save version")}</button>
        <span className="grow" />
        {onExport && <button type="button" onClick={onExport} title={t("Celý kurz do jednoho souboru: obsah, obrázky, materiály, verze, historie a chaty", "The whole course in one file: content, pictures, materials, versions, history and chats")}><Ico name="download" />{t("Exportovat zálohu…", "Export a backup…")}</button>}
        {onImport && <button type="button" onClick={onImport} title={t("Načíst soubor zálohy do tohoto kurzu jako verzi nebo jako jeho obsah", "Load a backup file into this course as a version or as its content")}><Ico name="upload" />{t("Importovat zálohu…", "Import a backup…")}</button>}
      </form>
      {!list ? <p className="mute">{t("Načítám…", "Loading…")}</p> : list.length === 0 ? <p className="mute">{t("Zatím žádné verze. Verze vzniká automaticky při každém stažení.", "No versions yet. A version is created automatically on every download.")}</p> : (
        <div className="cv-list">
          {list.map((s) => (
            <div key={s.id} className="cv-card">
              <div className="cv-row">
                <div className="grow">
                  <b>{s.label && s.kind === "manual" ? s.label : KIND_TEXT[s.kind] ?? s.kind}{s.kind === "backup" && s.label ? <span className="mute"> · {s.label}</span> : null}</b>
                  <div className="mute" style={{ fontSize: 12 }}>{formatTs(s.createdAt)} · {t(`${s.counts.lesson} lekcí, ${s.counts.knowledgeCard} kartiček, ${s.counts.question} otázek`, `${plural(s.counts.lesson, [], ["lesson", "lessons"])}, ${plural(s.counts.knowledgeCard, [], ["card", "cards"])}, ${plural(s.counts.question, [], ["question", "questions"])}`)}</div>
                </div>
                <button type="button" onClick={() => setOpen(open === s.id ? null : s.id)}>{open === s.id ? t("Skrýt rozdíly", "Hide differences") : t("Porovnat s aktuálním", "Compare with current")}</button>
              </div>
              {open === s.id && <SnapshotDiff dir={dir} id={s.id} onReview={onReviewChanges ? () => onReviewChanges(`snapshot/${s.id}`) : null} onRestored={() => { load(); onRestored?.(); }} />}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function SnapshotDiff({ dir, id, onReview, onRestored }) {
  const [diff, setDiff] = useState(null);
  const [chosen, setChosen] = useState({});
  const [confirm, setConfirm] = useState(false);
  const toast = useToast();
  useEffect(() => { call("snapshots:diff", dir, id, "working").then(setDiff, (e) => toast(e.message, { err: true })); }, [dir, id, toast]);
  if (!diff) return <p className="mute">{t("Porovnávám…", "Comparing…")}</p>;
  if (!diff.length) return <div className="cv-diff mute">{t("Aktuální stav je stejný jako tato verze.", "The current state is the same as this version.")}</div>;
  const keys = Object.keys(chosen).filter((k) => chosen[k]);
  async function restore() {
    setConfirm(false);
    try { const r = await call("snapshots:restore", dir, id, keys); toast(t(`Obnoveno ${r.restored} položek. Předchozí stav je uložený jako verze „Před obnovením“.`, `Restored ${plural(r.restored, [], ["item", "items"])}. The previous state is saved as the “Before restore” version.`)); onRestored(); } catch (e) { toast(e.message, { err: true }); }
  }
  return (
    <div className="cv-diff">
      {diff.map((d) => (
        <label key={d.key}>
          <input type="checkbox" checked={Boolean(chosen[d.key])} onChange={(e) => setChosen((c) => ({ ...c, [d.key]: e.target.checked }))} />
          <span className="grow">{KIND_LABEL[d.kind]}: {lsiText(d.name) || d.oid}</span>
          <span className="mute" style={{ fontSize: 12 }}>{CHANGE_TEXT[d.change]}{d.fields.length ? ` (${d.fields.slice(0, 4).join(", ")}${d.fields.length > 4 ? "…" : ""})` : ""}</span>
        </label>
      ))}
      <div className="cv-row" style={{ marginTop: 8 }}>{onReview && <button type="button" onClick={onReview} title={t("Změny od této verze položku po položce, s obsahem před a po", "The changes since this version item by item, with the content before and after")}><Ico name="eye" />{t("Projít změny", "Review the changes")}</button>}<button type="button" disabled={!keys.length} onClick={() => setConfirm(true)}><Ico name="undo" /> {t("Obnovit vybrané z této verze", "Restore selected from this version")} ({keys.length})</button></div>
      {confirm && <Confirm title={t("Obnovit vybrané položky?", "Restore the selected items?")} detail={t(`${keys.length} položek se nahradí stavem z verze. Položky, které ve verzi nejsou, se odeberou. Aktuální stav se předtím uloží jako verze, takže změnu jde vrátit.`, `${plural(keys.length, [], ["item", "items"])} will be replaced with their state from the version. Items not in the version are removed. The current state is saved as a version first, so the change can be undone.`)} okText={t("Obnovit", "Restore")} onOk={restore} onCancel={() => setConfirm(false)} />}
    </div>
  );
}
