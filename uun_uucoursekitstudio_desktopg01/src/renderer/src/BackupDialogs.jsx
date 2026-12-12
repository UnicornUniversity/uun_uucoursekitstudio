// The offline backup of a whole course (main/backup.mjs): exporting it into one file, and restoring it as a new course or into a course
// the app has (its content replaced, or added as a version).
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call, on, lsiText, formatTs } from "./api.js";
import { Dialog, Ico } from "@uun/uustudio-ui/ui.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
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
 * Soubor → Importovat zálohu… (or Kurz → Importovat zálohu… with intoDir): picks the file, says what it holds, and restores it as a
 * new course or into a course the app has: its content replaced now (mode "content"; with the versions, history and chats of a backup
 * of the same branch: mode "replace") or added as a version (mode "version") the Versions tab compares and restores.
 * onDone({ dir, name, mode, safety? }).
 */
export function RestoreBackupDialog({ onClose, onDone, file = null, intoDir = null }) {
  const [info, setInfo] = useState(null);
  const [mode, setMode] = useState(intoDir ? "into" : "new"); // new | into (a course the app has)
  const [how, setHow] = useState("version"); // into a course: content (replace it now) | version (compare first)
  const [full, setFull] = useState(false); // content of a backup of the same branch: its versions, history and chats too (mode "replace")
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
      // a backup of a course not linked has no address of its own; the course of its branch already in the app is not linked twice:
      // the backup goes into that course rather (the dialog starts there)
      if (!i.course?.bid || i.matches.length) setLink("none");
      if (i.matches.length && !intoDir) setMode("into");
      const into = intoDir && (i.projects ?? []).find((m) => sameDir(m.dir, intoDir));
      setTarget(into ? into.dir : intoDir ?? i.matches[0]?.dir ?? i.projects?.[0]?.dir ?? null);
    }, (e) => live && setErr(e.message));
    return () => { live = false; };
  }, []);
  // the courses the backup can go into: every course with a download (linked, or restored without its link)
  const courses = info ? (info.projects ?? []) : [];
  const same = Boolean(info?.matches.some((m) => m.dir === target)); // the backup is of the branch of the chosen course
  const targetName = courses.find((m) => m.dir === target)?.name ?? "";
  const restoreMode = mode === "new" ? "new" : how === "version" ? "version" : full && same ? "replace" : "content";
  async function submit() {
    setBusy(true); setErr("");
    if (mode === "new" && link === "other" && other.taken) { setBusy(false); return; }
    if (mode === "new" && link === "other" && !other.valid) { setErr(URL_ERROR); setBusy(false); return; }
    const opts = mode !== "new" ? { mode: restoreMode, dir: target } : link === "other" ? { mode, link, courseUrl: other.url.trim(), name: other.name.trim() || name.trim() } : { mode, link, name: name.trim() };
    try { onDone(await call("backup:restore", info.file, opts)); }
    catch (e) { setErr(e.message); setBusy(false); }
  }
  const submitText = busy ? (restoreMode === "replace" ? t("Nahrazuji…", "Replacing…") : mode === "new" ? (link === "other" ? t("Vytvářím a propojuji…", "Creating and linking…") : t("Vytvářím kurz…", "Creating the course…")) : restoreMode === "version" ? t("Přidávám verzi…", "Adding the version…") : t("Nahrazuji…", "Replacing…"))
    : restoreMode === "replace" ? t("Nahradit kurz", "Replace the course") : restoreMode === "content" ? t("Nahradit obsah", "Replace the content") : restoreMode === "version" ? t("Přidat verzi", "Add the version") : t("Vytvořit kurz", "Create the course");
  return (
    <Dialog boxId="dialog" as="form" title={t("Importovat zálohu", "Import a backup")} onClose={busy ? () => {} : onClose} onSubmit={submit}>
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
            <span><b>{t("Vytvořit nový kurz", "Create a new course")}</b><small className="mute">{t("Nová složka s obsahem, pravidly, materiály, verzemi, historií a chaty ze zálohy. Nepublikované změny ze zálohy zůstanou nepublikované.", "A new folder with the content, rules, materials, versions, history and chats of the backup. Unpublished changes of the backup stay unpublished.")}</small></span>
          </label>
          {mode === "new" && (
            <div className="bk-sub" role="radiogroup" aria-label={t("Propojení s uuCourseKit", "Link with uuCourseKit")}>
              <label className={`bk-opt${info.course?.bid && !info.matches.length ? "" : " off"}`}>
                <input type="radio" name="bk-link" disabled={!info.course?.bid || info.matches.length > 0} checked={link === "same"} onChange={() => setLink("same")} />
                <span><b>{t("S kurzem, ke kterému záloha patří", "With the course the backup belongs to")}</b><small className="mute">{!info.course?.bid ? t("Záloha je z kurzu, který nebyl propojený s uuCourseKit.", "The backup is of a course that was not linked with uuCourseKit.")
                  : info.matches.length ? t(`Tento kurz v uuCourseKit už v aplikaci máte („${info.matches[0].name}“) a druhý kurz propojený s ním by se při publikaci s prvním přepisoval. Zálohu importujte do něj volbou Do stávajícího kurzu.`, `You already have this course of uuCourseKit in the app (“${info.matches[0].name}”), and a second course linked with it would overwrite the first one on publish. Import the backup into it with Into an existing course.`)
                  : <>{t("Po importu bude kurz propojený se stejným kurzem v uuCourseKit jako záloha", "After the import the course is linked with the same course in uuCourseKit as the backup")} (<span title={info.course.url}>{t("větev", "branch")} {info.course.bid}</span>).</>}</small></span>
              </label>
              <label className="bk-opt">
                <input type="radio" name="bk-link" checked={link === "other"} onChange={() => { setLink("other"); if (!other.name) other.setName(name); }} />
                <span><b>{t("S jiným kurzem v uuCourseKit", "With another course in uuCourseKit")}</b><small className="mute">{t("Vložíte adresu kurzu. Aplikace ho stáhne (nastavení, logo, název) a přenese do něj obsah zálohy, publikace ho pak v uuCourseKit vytvoří. Verze, historie a výsledky kontroly ze zálohy se nepřenášejí.", "You paste the address of a course. The app downloads it (settings, logo, name) and puts the content of the backup into it; publishing then creates it in uuCourseKit. The versions, history and check results of the backup are not taken over.")}</small></span>
              </label>
              {link === "other" && <div className="bk-fields">{other.fields}</div>}
              <label className="bk-opt">
                <input type="radio" name="bk-link" checked={link === "none"} onChange={() => setLink("none")} />
                <span><b>{t("Zatím nepropojovat", "Do not link yet")}</b><small className="mute">{t("Kurz bude v aplikaci bez propojení: můžete ho upravovat, kontrolovat i s ním pracovat s agentem. Až budete mít adresu kurzu, propojíte ho (Propojit s uuCourseKit) a pak publikujete.", "The course is in the app without a link: you can edit it, check it and work with the agent. Once you have the address of a course, you link it (Link with uuCourseKit) and then publish.")}</small></span>
              </label>
              {link !== "other" && <><label className="field-label" htmlFor="bk-name">{t("Název projektu", "Project name")}</label><input id="bk-name" className="field" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></>}
            </div>
          )}
          <label className={`bk-opt${courses.length ? "" : " off"}`}>
            <input type="radio" name="bk-mode" disabled={!courses.length} checked={mode === "into"} onChange={() => setMode("into")} />
            <span><b>{t("Do stávajícího kurzu", "Into an existing course")}</b><small className="mute">{courses.length ? t("Záloha se načte do kurzu, který v aplikaci máte. Jeho propojení s uuCourseKit zůstane a do uuCourseKit se nic neodešle, dokud kurz nepublikujete.", "The backup goes into a course you have in the app. Its link with uuCourseKit stays and nothing is sent to uuCourseKit until you publish the course.") : t("V aplikaci zatím nemáte žádný stažený kurz.", "You have no downloaded course in the app yet.")}</small></span>
          </label>
          {mode === "into" && courses.length > 0 && (
            <div className="bk-sub">
              {!intoDir && courses.length > 1 ? <><label className="field-label" htmlFor="bk-into">{t("Kurz", "Course")}</label><select id="bk-into" className="field" value={target ?? ""} onChange={(e) => setTarget(e.target.value)}>{courses.map((m) => <option key={m.dir} value={m.dir}>{m.name}{info.matches.some((x) => x.dir === m.dir) ? t(" (kurz zálohy)", " (the course of the backup)") : ""}</option>)}</select></>
                : <p className="field-help">{t(`Do kurzu „${targetName}“.`, `Into the course “${targetName}”.`)}</p>}
              <div role="radiogroup" aria-label={t("Jak zálohu načíst", "How to load the backup")}>
                <label className="bk-opt">
                  <input type="radio" name="bk-how" checked={how === "version"} onChange={() => setHow("version")} />
                  <span><b>{t("Přidat jako verzi", "Add as a version")}</b><small className="mute">{t("Aktuální stav kurzu se nezmění. Záloha bude v záložce Verze: porovnáte ji s aktuálním stavem, obnovíte celou nebo jen vybrané položky a pak kurz publikujete.", "The current state of the course does not change. The backup is in the Versions tab: you compare it with the current state, restore all of it or chosen items and then publish the course.")}{same ? "" : t(" Záloha je z jiného kurzu, takže se položky nespárují: obnovení celé verze nahradí obsah kurzu, vybrané položky se přidají jako nové.", " The backup is of another course, so its items are not paired: restoring the whole version replaces the content of the course, chosen items are added as new ones.")}</small></span>
                </label>
                <label className="bk-opt">
                  <input type="radio" name="bk-how" checked={how === "content"} onChange={() => setHow("content")} />
                  <span><b>{t("Nahradit obsah", "Replace the content")}</b><small className="mute">{t("Bloky, témata, lekce, kartičky, otázky, testy, pravidla a studijní materiály ze zálohy nahradí obsah kurzu. Název, logo a pozadí kurzu zůstanou.", "The blocks, topics, lessons, cards, questions, tests, rules and study materials of the backup replace the content of the course. The name, logo and background of the course stay.")} {same ? t("Záloha je z tohoto kurzu, takže Publikovat pošle do uuCourseKit jen rozdíly.", "The backup is of this course, so Publish sends only the differences to uuCourseKit.") : t("Záloha je z jiného kurzu: obsah dostane nové položky, Publikovat ho v uuCourseKit vytvoří a dosavadní obsah kurzu smaže.", "The backup is of another course: the content gets new items, Publish creates it in uuCourseKit and deletes what the course has now.")} {t("Aktuální stav se předtím uloží jako záloha (.backups) a jako verze „Před obnovením“.", "The current state is first saved as a backup (.backups) and as the version “Before restore”.")}</small></span>
                </label>
                {how === "content" && same && (
                  <label className="bk-opt bk-sub">
                    <input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} />
                    <span><b>{t("Převzít i verze, historii změn a chaty ze zálohy", "Take over the versions, change history and chats of the backup too")}</b><small className="mute">{t("Nahradí se celý kurz, i grafika. Aktuální stav se uloží jen jako záloha do složky kurzů (.backups), nahrazení vrátíte jejím importem.", "The whole course is replaced, the graphics too. The current state is saved only as a backup in the courses folder (.backups); importing it undoes the replacement.")}</small></span>
                  </label>
                )}
              </div>
            </div>
          )}
          {err && <p className="err">{err}</p>}
        </>
      )}
      <div className="row">
        <button type="button" disabled={busy} onClick={onClose}>{t("Zrušit", "Cancel")}</button>
        {info && <button type="submit" className={restoreMode === "replace" || restoreMode === "content" ? "danger" : "primary"} disabled={busy || (mode === "new" ? (link === "other" ? !other.valid || other.loading : link === "same" && info.matches.length > 0 ? true : !name.trim()) : !target)}>{submitText}</button>}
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
    : r.mode === "new" ? (r.linkError ? t("Kurz je vytvořený, ale nepropojený", "The course is created, but not linked") : t("Kurz je vytvořený a propojený", "The course is created and linked"))
    : t("Kurz je nahrazený zálohou", "The course is replaced by the backup");
  const intro = r.mode === "content" && r.same ? t("Publikujte kurz (Publikovat): do uuCourseKit se pošle jen to, čím se obsah zálohy liší od kurzu v uuCourseKit.", "Publish the course (Publish): only what the content of the backup changes against the course in uuCourseKit is sent.")
    : r.mode === "content" || linkMode === "content" ? t("Obsah zatím není v uuCourseKit: publikujte kurz (Publikovat), tím se obsah ve větvi vytvoří a dosavadní obsah větve smaže.", "The content is not in uuCourseKit yet: publish the course (Publish), which creates the content in the branch and deletes what the branch had.")
    : linkMode === "same" ? t("Kurz je znovu propojený se svým kurzem v uuCourseKit. Stáhněte aktuální stav (Stáhnout): vaše nepublikované změny zůstanou zachované.", "The course is linked with its course in uuCourseKit again. Download the current state (Download): your unpublished changes are kept.")
    : null;
  const where = r.mode === "content" ? t("Najdete ho ve složce kurzů ve skryté složce .backups a v záložce Verze jako verzi „Před obnovením“, ze které můžete obnovit vše nebo vybrané položky.", "It is in the hidden .backups folder of the courses folder and in the Versions tab as the version “Before restore”, from which you can restore everything or chosen items.")
    : linkMode ? t("Najdete ho ve složce kurzů ve skryté složce .backups. Obsahuje i verze, historii změn a výsledky kontroly z doby před propojením.", "It is in the hidden .backups folder of the courses folder. It also holds the versions, the change history and the check results from before the link.")
    : t("Najdete ho ve složce kurzů ve skryté složce .backups. Nahrazení vrátíte tak, že tuto zálohu importujete do stávajícího kurzu volbou Nahradit obsah se zaškrtnutým převzetím verzí, historie a chatů.", "It is in the hidden .backups folder of the courses folder. To undo the replacement, import this backup into the existing course with Replace the content and the versions, history and chats taken over.");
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
