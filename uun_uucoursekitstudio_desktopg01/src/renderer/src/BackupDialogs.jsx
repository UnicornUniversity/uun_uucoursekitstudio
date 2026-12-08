// The offline backup of a whole course (main/backup.mjs): exporting it into one file, and restoring it as a new course or as a version
// of the course of the same branch.
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call, on, lsiText, formatTs } from "./api.js";
import { Dialog, Ico } from "./ui.jsx";
import { t, plural } from "./i18n.js";

const STEP = {
  images: t("Stahuji obrázky z uuCourseKit", "Downloading pictures from uuCourseKit"),
  read: t("Načítám soubory kurzu", "Reading the files of the course"),
  write: t("Zapisuji zálohu", "Writing the backup"),
};
const size = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} kB`);
const countsText = (c = {}) => t(
  `${plural(c.lesson ?? 0, ["lekce", "lekce", "lekcí"], [])}, ${plural(c.knowledgeCard ?? 0, ["kartička", "kartičky", "kartiček"], [])}, ${plural(c.question ?? 0, ["otázka", "otázky", "otázek"], [])}, ${plural(c.test ?? 0, ["test", "testy", "testů"], [])}`,
  `${plural(c.lesson ?? 0, [], ["lesson", "lessons"])}, ${plural(c.knowledgeCard ?? 0, [], ["card", "cards"])}, ${plural(c.question ?? 0, [], ["question", "questions"])}, ${plural(c.test ?? 0, [], ["test", "tests"])}`,
);
const sameDir = (a, b) => a && b && a.split(/[\\/]/).pop() === b.split(/[\\/]/).pop();

/** Kurz → Exportovat zálohu…: the save dialog, the progress, then what the file holds. */
export function ExportBackupDialog({ dir, onClose }) {
  const [state, setState] = useState({ step: "pick" }); // pick | images | read | write | done | error
  useEffect(() => on("backup:progress", (p) => { if (sameDir(p.dir, dir) && p.step !== "done") setState((s) => (s.step === "done" || s.step === "error" ? s : p)); }), [dir]);
  useEffect(() => {
    let live = true;
    call("backup:export", dir).then((r) => { if (!live) return; if (!r) onClose(); else setState({ step: "done", r }); }, (e) => live && setState({ step: "error", error: e.message }));
    return () => { live = false; };
  }, [dir]);
  const busy = state.step !== "done" && state.step !== "error";
  const r = state.r;
  return (
    <Dialog boxId="dialog" title={t("Záloha kurzu", "Course backup")} onClose={busy ? () => {} : onClose}>
      {state.step === "pick" && <p className="mute">{t("Vyberte, kam zálohu uložit…", "Choose where to save the backup…")}</p>}
      {busy && state.step !== "pick" && <div className="cv-progress" role="status"><span className="st run" />{STEP[state.step] ?? state.step}{state.total ? ` ${state.step === "write" ? `${state.done} %` : `${state.done}/${state.total}`}` : ""}…</div>}
      {state.step === "error" && <p className="err">{state.error}</p>}
      {r && (
        <>
          <p>{t("Záloha je uložená:", "The backup is saved:")} <b title={r.path}>{r.path.split(/[\\/]/).pop()}</b> ({size(r.size)})</p>
          <ul className="bk-list">
            <li>{countsText(r.counts)}</li>
            <li>{t(`obrázky: ${r.images} z uuCourseKit${r.downloaded ? ` (${r.downloaded} teď staženo)` : ""} a nové obrázky kurzu`, `pictures: ${r.images} from uuCourseKit${r.downloaded ? ` (${r.downloaded} downloaded now)` : ""} and the new pictures of the course`)}</li>
            <li>{t(`${plural(r.snapshots, ["verze", "verze", "verzí"], [])}, historie změn, ${plural(r.chats, ["chat", "chaty", "chatů"], [])} s agentem, studijní materiály, pravidla`, `${plural(r.snapshots, [], ["version", "versions"])}, the change history, ${plural(r.chats, [], ["chat", "chats"])} with the agent, study materials, rules`)}</li>
          </ul>
          {r.missingImages?.length > 0 && <p className="warn"><Ico name="alert" />{t(`${plural(r.missingImages.length, ["obrázek", "obrázky", "obrázků"], [])} z uuCourseKit se nepodařilo stáhnout (${r.missingImages[0].error}), v záloze chybí. Přihlaste se do Plus4U a exportujte znovu.`, `${plural(r.missingImages.length, [], ["picture", "pictures"])} from uuCourseKit could not be downloaded (${r.missingImages[0].error}) and are missing in the backup. Sign in to Plus4U and export again.`)}</p>}
          <p className="field-help">{t("Soubor obsahuje celý obsah kurzu: uložte ho na bezpečné místo a nesdílejte ho s nikým, kdo kurz nemá vidět.", "The file holds the whole course: keep it in a safe place and do not share it with anyone who should not see the course.")}</p>
        </>
      )}
      <div className="row">
        {r && <button type="button" onClick={() => call("backup:reveal", r.path).catch(() => {})}><Ico name="folder" />{t("Zobrazit soubor", "Show the file")}</button>}
        <button type="button" disabled={busy} onClick={onClose} autoFocus>{t("Zavřít", "Close")}</button>
      </div>
    </Dialog>
  );
}

/**
 * Soubor → Obnovit ze zálohy…: picks the file, says what it holds, and restores it as a new course or (when a course of the same
 * branch is linked) replaces that course or adds the backup to it as a version. onDone({ dir, name, mode, safety? }).
 */
export function RestoreBackupDialog({ onClose, onDone, file = null, intoDir = null }) {
  const [info, setInfo] = useState(null);
  const [mode, setMode] = useState("new");
  const [name, setName] = useState("");
  const [target, setTarget] = useState(intoDir);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    call("backup:inspect", file).then((i) => {
      if (!live) return;
      if (!i) return onClose();
      setInfo(i);
      setName(i.name || lsiText(i.courseName) || "");
      const into = intoDir && i.matches.find((m) => sameDir(m.dir, intoDir));
      if (into) { setMode("version"); setTarget(into.dir); } else if (intoDir) { setErr(t("Záloha patří k jinému kurzu (větvi). Můžete ji obnovit jako nový kurz.", "The backup belongs to another course (branch). You can restore it as a new course.")); setTarget(i.matches[0]?.dir ?? null); } else setTarget(i.matches[0]?.dir ?? null);
    }, (e) => live && setErr(e.message));
    return () => { live = false; };
  }, []);
  async function submit() {
    setBusy(true); setErr("");
    try { onDone(await call("backup:restore", info.file, mode === "new" ? { mode, name: name.trim() } : { mode, dir: target })); }
    catch (e) { setErr(e.message); setBusy(false); }
  }
  return (
    <Dialog boxId="dialog" as="form" title={t("Obnovit ze zálohy", "Restore from a backup")} onClose={busy ? () => {} : onClose} onSubmit={submit}>
      {!info ? (err ? <p className="err">{err}</p> : <p className="mute">{t("Vyberte soubor zálohy…", "Choose a backup file…")}</p>) : (
        <>
          <div className="bk-sum">
            <b>{info.name || lsiText(info.courseName)}</b>
            <span className="mute">{t(`záloha z ${formatTs(info.createdAt)} · ${size(info.size)}`, `backup of ${formatTs(info.createdAt)} · ${size(info.size)}`)}{info.appVersion ? ` · v${info.appVersion}` : ""}</span>
            <span className="mute">{countsText(info.counts)}; {t(`${plural(info.snapshots ?? 0, ["verze", "verze", "verzí"], [])}, ${plural(info.chats ?? 0, ["chat", "chaty", "chatů"], [])}`, `${plural(info.snapshots ?? 0, [], ["version", "versions"])}, ${plural(info.chats ?? 0, [], ["chat", "chats"])}`)}</span>
            {info.missingImages?.length > 0 && <span className="warn"><Ico name="alert" />{t(`V záloze chybí ${plural(info.missingImages.length, ["obrázek", "obrázky", "obrázků"], [])} z uuCourseKit (při exportu nešly stáhnout).`, `${plural(info.missingImages.length, [], ["picture", "pictures"])} from uuCourseKit are missing in the backup (they could not be downloaded on export).`)}</span>}
          </div>
          <label className="bk-opt">
            <input type="radio" name="bk-mode" checked={mode === "new"} onChange={() => setMode("new")} />
            <span><b>{t("Jako nový kurz", "As a new course")}</b><small className="mute">{t("Nová složka propojená se stejnou větví, s verzemi, historií a chaty. Nepublikované změny ze zálohy zůstanou nepublikované.", "A new folder linked to the same branch, with versions, history and chats. Unpublished changes of the backup stay unpublished.")}</small></span>
          </label>
          {mode === "new" && <><label className="field-label" htmlFor="bk-name">{t("Název projektu", "Project name")}</label><input id="bk-name" className="field" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></>}
          <label className={`bk-opt${info.matches.length ? "" : " off"}`}>
            <input type="radio" name="bk-mode" disabled={!info.matches.length} checked={mode === "replace"} onChange={() => setMode("replace")} />
            <span><b>{t("Nahradit stávající kurz", "Replace the existing course")}</b><small className="mute">{info.matches.length ? t("Celý kurz se nahradí zálohou: obsah, pravidla, materiály, grafika, verze, historie i chaty. Aktuální stav se předtím uloží jako záloha do složky kurzů (.backups), takže nahrazení jde vrátit obnovou z ní.", "The whole course is replaced by the backup: content, rules, materials, graphics, versions, history and chats. The current state is saved first as a backup in the courses folder (.backups), so the replacement can be undone by restoring it.") : t("Žádný propojený kurz nemá stejnou větev jako záloha.", "No linked course has the branch of the backup.")}</small></span>
          </label>
          <label className={`bk-opt${info.matches.length ? "" : " off"}`}>
            <input type="radio" name="bk-mode" disabled={!info.matches.length} checked={mode === "version"} onChange={() => setMode("version")} />
            <span><b>{t("Jako verzi do propojeného kurzu", "As a version of the linked course")}</b><small className="mute">{info.matches.length ? t("Aktuální stav kurzu se nezmění. Zálohu najdete v záložce Verze, kde ji porovnáte a obnovíte celou nebo jen vybrané položky.", "The current state of the course does not change. The backup appears in the Versions tab, where you compare it and restore all of it or chosen items.") : t("Žádný propojený kurz nemá stejnou větev jako záloha.", "No linked course has the branch of the backup.")}</small></span>
          </label>
          {mode !== "new" && info.matches.length > 1 && <label className="field-label" htmlFor="bk-target">{mode === "replace" ? t("Kurz, který se nahradí", "The course to replace") : t("Kurz", "Course")}</label>}
          {mode !== "new" && info.matches.length > 1 && <select id="bk-target" className="field" value={target ?? ""} onChange={(e) => setTarget(e.target.value)} aria-label={t("Kurz", "Course")}>{info.matches.map((m) => <option key={m.dir} value={m.dir}>{m.name}</option>)}</select>}
          {mode !== "new" && info.matches.length === 1 && <p className="field-help">{mode === "replace" ? t(`Nahradí se kurz „${info.matches[0].name}“.`, `The course “${info.matches[0].name}” is replaced.`) : t(`Do kurzu „${info.matches[0].name}“.`, `Into the course “${info.matches[0].name}”.`)}</p>}
          {err && <p className="err">{err}</p>}
        </>
      )}
      <div className="row">
        <button type="button" disabled={busy} onClick={onClose}>{t("Zrušit", "Cancel")}</button>
        {info && <button type="submit" className={mode === "replace" ? "danger" : "primary"} disabled={busy || (mode === "new" ? !name.trim() : !target)}>{busy ? (mode === "replace" ? t("Nahrazuji…", "Replacing…") : t("Obnovuji…", "Restoring…")) : mode === "replace" ? t("Nahradit kurz", "Replace the course") : t("Obnovit", "Restore")}</button>}
      </div>
    </Dialog>
  );
}

/** After a course was replaced by a backup: where its previous state is, and how to go back. */
export function ReplacedNote({ r, onClose }) {
  return (
    <Dialog boxId="dialog" title={t("Kurz je nahrazený zálohou", "The course is replaced by the backup")} onClose={onClose}>
      <p>{t("Předchozí stav kurzu je uložený jako záloha:", "The previous state of the course is saved as a backup:")} <b title={r.safety}>{r.safety.split(/[\\/]/).pop()}</b></p>
      <p className="field-help">{t("Najdete ho ve složce kurzů ve skryté složce .backups. Nahrazení vrátíte tak, že tuto zálohu obnovíte volbou Nahradit stávající kurz.", "It is in the hidden .backups folder of the courses folder. To undo the replacement, restore this backup with Replace the existing course.")}</p>
      {r.warnings?.length > 0 && <p className="warn"><Ico name="alert" />{r.warnings.join(" ")}</p>}
      <div className="row">
        <button type="button" onClick={() => call("backup:reveal", r.safety).catch(() => {})}><Ico name="folder" />{t("Zobrazit zálohu", "Show the backup")}</button>
        <button type="button" onClick={onClose} autoFocus>{t("Zavřít", "Close")}</button>
      </div>
    </Dialog>
  );
}
