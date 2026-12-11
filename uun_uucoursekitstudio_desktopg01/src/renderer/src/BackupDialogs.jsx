// The offline backup of a whole course (main/backup.mjs): exporting it into one file, and restoring it as a new course or as a version
// of the course of the same branch.
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call, on, lsiText, formatTs } from "./api.js";
import { Dialog, Ico } from "./ui.jsx";
import { t, plural } from "./i18n.js";
import { useCourseUrl, URL_ERROR } from "./CourseLink.jsx";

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
      {r && <div className="row"><button type="button" onClick={() => call("backup:reveal", r.path).catch(() => {})} autoFocus><Ico name="folder" />{t("Zobrazit soubor", "Show the file")}</button></div>}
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
  const [link, setLink] = useState("same"); // a new course: same (the branch of the backup) | other (an address now) | none (linked later)
  const other = useCourseUrl({ autoFocus: true, idPrefix: "bk", warnContent: true });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    call("backup:inspect", file).then((i) => {
      if (!live) return;
      if (!i) return onClose();
      setInfo(i);
      setName(i.name || lsiText(i.courseName) || "");
      if (!i.course?.bid) setLink("none"); // a backup of a course not linked: no address of its own
      const into = intoDir && i.matches.find((m) => sameDir(m.dir, intoDir));
      if (into) { setMode("version"); setTarget(into.dir); } else if (intoDir) { setMode("content"); setTarget(intoDir); } else setTarget(i.matches[0]?.dir ?? null);
    }, (e) => live && setErr(e.message));
    return () => { live = false; };
  }, []);
  // the courses the content of the backup can go into: any linked course (the one open first)
  const others = info ? (info.projects ?? []) : [];
  const pick = (m) => { setMode(m); if (m === "content") setTarget(intoDir ?? others[0]?.dir ?? null); else if (m !== "new") setTarget(info.matches.some((x) => x.dir === target) ? target : info.matches[0]?.dir ?? null); };
  const targetName = (list) => list.find((m) => m.dir === target)?.name ?? "";
  async function submit() {
    setBusy(true); setErr("");
    if (mode === "new" && link === "other" && !other.valid) { setErr(URL_ERROR); setBusy(false); return; }
    const opts = mode !== "new" ? { mode, dir: target } : link === "other" ? { mode, link, courseUrl: other.url.trim(), name: other.name.trim() || name.trim() } : { mode, link, name: name.trim() };
    try { onDone(await call("backup:restore", info.file, opts)); }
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
            <input type="radio" name="bk-mode" checked={mode === "new"} onChange={() => pick("new")} />
            <span><b>{t("Jako nový kurz", "As a new course")}</b><small className="mute">{t("Nová složka s obsahem, pravidly, materiály, verzemi, historií a chaty ze zálohy. Nepublikované změny ze zálohy zůstanou nepublikované.", "A new folder with the content, rules, materials, versions, history and chats of the backup. Unpublished changes of the backup stay unpublished.")}</small></span>
          </label>
          {mode === "new" && (
            <div className="bk-sub" role="radiogroup" aria-label={t("Propojení s uuCourseKit", "Link with uuCourseKit")}>
              <label className={`bk-opt${info.course?.bid ? "" : " off"}`}>
                <input type="radio" name="bk-link" disabled={!info.course?.bid} checked={link === "same"} onChange={() => setLink("same")} />
                <span><b>{t("S kurzem, ke kterému záloha patří", "With the course the backup belongs to")}</b><small className="mute">{info.course?.bid ? <>{t("Kurz bude propojený se stejnou větví jako záloha", "The course is linked with the branch of the backup")} (<span title={info.course.url}>{t("větev", "branch")} {info.course.bid}</span>).</> : t("Záloha je z kurzu, který nebyl propojený s uuCourseKit.", "The backup is of a course that was not linked with uuCourseKit.")}</small></span>
              </label>
              <label className="bk-opt">
                <input type="radio" name="bk-link" checked={link === "other"} onChange={() => { setLink("other"); if (!other.name) other.setName(name); }} />
                <span><b>{t("S jiným kurzem v uuCourseKit", "With another course in uuCourseKit")}</b><small className="mute">{t("Vložíte adresu kurzu. Aplikace ho stáhne (nastavení, logo, název) a přenese do něj obsah zálohy, publikace ho pak v uuCourseKit vytvoří. Verze, historie a výsledky kontroly ze zálohy se nepřenášejí.", "You paste the address of a course. The app downloads it (settings, logo, name) and puts the content of the backup into it; publishing then creates it in uuCourseKit. The versions, history and check results of the backup are not taken over.")}</small></span>
              </label>
              <label className="bk-opt">
                <input type="radio" name="bk-link" checked={link === "none"} onChange={() => setLink("none")} />
                <span><b>{t("Zatím nepropojovat", "Do not link yet")}</b><small className="mute">{t("Kurz bude v aplikaci bez propojení: můžete ho upravovat, kontrolovat i s ním pracovat s agentem. Až budete mít adresu kurzu, propojíte ho (Propojit s uuCourseKit) a pak publikujete.", "The course is in the app without a link: you can edit it, check it and work with the agent. Once you have the address of a course, you link it (Link with uuCourseKit) and then publish.")}</small></span>
              </label>
              {link === "other" ? other.fields : <><label className="field-label" htmlFor="bk-name">{t("Název projektu", "Project name")}</label><input id="bk-name" className="field" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></>}
              {link === "same" && info.matches.length > 0 && (
                <p className="warn"><Ico name="alert" />{t(`Kurz se stejnou větví už v aplikaci máte („${info.matches[0].name}“). Druhá kopie by publikovala do stejného kurzu v uuCourseKit a změny by se navzájem přepisovaly.`, `You already have a course of the same branch in the app (“${info.matches[0].name}”). A second copy would publish into the same course in uuCourseKit and the changes would overwrite each other.`)} <button type="button" className="link" onClick={() => pick("replace")}>{t("Raději nahradit stávající kurz", "Replace the existing course instead")}</button></p>
              )}
            </div>
          )}
          <label className={`bk-opt${info.matches.length ? "" : " off"}`}>
            <input type="radio" name="bk-mode" disabled={!info.matches.length} checked={mode === "replace"} onChange={() => pick("replace")} />
            <span><b>{t("Nahradit stávající kurz", "Replace the existing course")}</b><small className="mute">{info.matches.length ? t("Celý kurz se nahradí zálohou: obsah, pravidla, materiály, grafika, verze, historie i chaty. Aktuální stav se předtím uloží jako záloha do složky kurzů (.backups), takže nahrazení jde vrátit obnovou z ní.", "The whole course is replaced by the backup: content, rules, materials, graphics, versions, history and chats. The current state is saved first as a backup in the courses folder (.backups), so the replacement can be undone by restoring it.") : t("Žádný propojený kurz nemá stejnou větev jako záloha.", "No linked course has the branch of the backup.")}</small></span>
          </label>
          <label className={`bk-opt${info.matches.length ? "" : " off"}`}>
            <input type="radio" name="bk-mode" disabled={!info.matches.length} checked={mode === "version"} onChange={() => pick("version")} />
            <span><b>{t("Jako verzi do propojeného kurzu", "As a version of the linked course")}</b><small className="mute">{info.matches.length ? t("Aktuální stav kurzu se nezmění. Zálohu najdete v záložce Verze, kde ji porovnáte a obnovíte celou nebo jen vybrané položky.", "The current state of the course does not change. The backup appears in the Versions tab, where you compare it and restore all of it or chosen items.") : t("Žádný propojený kurz nemá stejnou větev jako záloha.", "No linked course has the branch of the backup.")}</small></span>
          </label>
          <label className={`bk-opt${others.length ? "" : " off"}`}>
            <input type="radio" name="bk-mode" disabled={!others.length} checked={mode === "content"} onChange={() => pick("content")} />
            <span><b>{t("Obsah do propojeného kurzu", "Content into a linked course")}</b><small className="mute">{others.length ? t("Bloky, témata, lekce, kartičky, otázky, testy, pravidla a studijní materiály ze zálohy nahradí obsah kurzu, i když záloha patří k jinému kurzu. Propojení, název, logo a pozadí kurzu zůstanou. Publikace pak obsah v uuCourseKit vytvoří a dosavadní obsah větve smaže. Aktuální stav se předtím uloží jako záloha (.backups) a jako verze „Před obnovením“. Verze, historie a chaty ze zálohy se nepřenášejí.", "The blocks, topics, lessons, cards, questions, tests, rules and study materials of the backup replace the content of the course, even when the backup belongs to another course. The link, name, logo and background of the course stay. Publishing then creates the content in uuCourseKit and deletes what the branch has now. The current state is first saved as a backup (.backups) and as the version “Before restore”. The versions, history and chats of the backup are not taken over.") : t("Nejdřív propojte kurz s uuCourseKit.", "Link a course with uuCourseKit first.")}</small></span>
          </label>
          {mode === "content" && !intoDir && others.length > 0 && <><label className="field-label" htmlFor="bk-into">{t("Kurz, do kterého obsah přijde", "The course the content goes into")}</label><select id="bk-into" className="field" value={target ?? ""} onChange={(e) => setTarget(e.target.value)}>{others.map((m) => <option key={m.dir} value={m.dir}>{m.name}</option>)}</select></>}
          {mode === "content" && intoDir && <p className="field-help">{t(`Obsah kurzu „${targetName(others)}“ se nahradí obsahem zálohy.`, `The content of the course “${targetName(others)}” is replaced by the content of the backup.`)}</p>}
          {(mode === "replace" || mode === "version") && info.matches.length > 1 && <label className="field-label" htmlFor="bk-target">{mode === "replace" ? t("Kurz, který se nahradí", "The course to replace") : t("Kurz", "Course")}</label>}
          {(mode === "replace" || mode === "version") && info.matches.length > 1 && <select id="bk-target" className="field" value={target ?? ""} onChange={(e) => setTarget(e.target.value)} aria-label={t("Kurz", "Course")}>{info.matches.map((m) => <option key={m.dir} value={m.dir}>{m.name}</option>)}</select>}
          {(mode === "replace" || mode === "version") && info.matches.length === 1 && <p className="field-help">{mode === "replace" ? t(`Nahradí se kurz „${info.matches[0].name}“.`, `The course “${info.matches[0].name}” is replaced.`) : t(`Do kurzu „${info.matches[0].name}“.`, `Into the course “${info.matches[0].name}”.`)}</p>}
          {err && <p className="err">{err}</p>}
        </>
      )}
      <div className="row">
        <button type="button" disabled={busy} onClick={onClose}>{t("Zrušit", "Cancel")}</button>
        {info && <button type="submit" className={mode === "replace" || mode === "content" ? "danger" : "primary"} disabled={busy || (mode === "new" ? (link === "other" ? !other.valid || other.loading : !name.trim()) : !target)}>{busy ? (mode === "replace" ? t("Nahrazuji…", "Replacing…") : mode === "new" && link === "other" ? t("Obnovuji a propojuji…", "Restoring and linking…") : t("Obnovuji…", "Restoring…")) : mode === "replace" ? t("Nahradit kurz", "Replace the course") : mode === "content" ? t("Nahradit obsah", "Replace the content") : t("Obnovit", "Restore")}</button>}
      </div>
    </Dialog>
  );
}

/**
 * After a course was replaced by a backup, or a course not linked was linked (mode "link", or a new course linked right away: mode "new"
 * with linkMode): where its previous state is, and how to go back.
 */
export function ReplacedNote({ r, onClose }) {
  const linkMode = r.mode === "link" || r.mode === "new" ? r.linkMode : null; // "same" | "content" | null
  const title = r.mode === "content" ? t("Obsah kurzu je nahrazený zálohou", "The content of the course is replaced by the backup")
    : r.mode === "link" ? t("Kurz je propojený s uuCourseKit", "The course is linked with uuCourseKit")
    : r.mode === "new" ? (r.linkError ? t("Kurz je obnovený, ale nepropojený", "The course is restored, but not linked") : t("Kurz je obnovený a propojený", "The course is restored and linked"))
    : t("Kurz je nahrazený zálohou", "The course is replaced by the backup");
  const intro = r.mode === "content" || linkMode === "content" ? t("Obsah zatím není v uuCourseKit: publikujte kurz (Publikovat), tím se obsah ve větvi vytvoří a dosavadní obsah větve smaže.", "The content is not in uuCourseKit yet: publish the course (Publish), which creates the content in the branch and deletes what the branch had.")
    : linkMode === "same" ? t("Kurz je znovu propojený se svým kurzem v uuCourseKit. Stáhněte aktuální stav (Stáhnout): vaše nepublikované změny zůstanou zachované.", "The course is linked with its course in uuCourseKit again. Download the current state (Download): your unpublished changes are kept.")
    : null;
  const where = r.mode === "content" ? t("Najdete ho ve složce kurzů ve skryté složce .backups a v záložce Verze jako verzi „Před obnovením“, ze které můžete obnovit vše nebo vybrané položky.", "It is in the hidden .backups folder of the courses folder and in the Versions tab as the version “Before restore”, from which you can restore everything or chosen items.")
    : linkMode ? t("Najdete ho ve složce kurzů ve skryté složce .backups. Obsahuje i verze, historii změn a výsledky kontroly z doby před propojením.", "It is in the hidden .backups folder of the courses folder. It also holds the versions, the change history and the check results from before the link.")
    : t("Najdete ho ve složce kurzů ve skryté složce .backups. Nahrazení vrátíte tak, že tuto zálohu obnovíte volbou Nahradit stávající kurz.", "It is in the hidden .backups folder of the courses folder. To undo the replacement, restore this backup with Replace the existing course.");
  return (
    <Dialog boxId="dialog" title={title} onClose={onClose}>
      {intro && <p>{intro}</p>}
      {r.safety && <p>{t("Předchozí stav kurzu je uložený jako záloha:", "The previous state of the course is saved as a backup:")} <b title={r.safety}>{r.safety.split(/[\\/]/).pop()}</b></p>}
      {r.safety && <p className="field-help">{where}</p>}
      {r.warnings?.length > 0 && <p className="warn"><Ico name="alert" />{r.warnings.join(" ")}</p>}
      {r.safety && <div className="row"><button type="button" onClick={() => call("backup:reveal", r.safety).catch(() => {})} autoFocus><Ico name="folder" />{t("Zobrazit zálohu", "Show the backup")}</button></div>}
    </Dialog>
  );
}
