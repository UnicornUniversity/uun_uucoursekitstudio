// The address of a course in uuCourseKit, as the author pastes it: checked, the name of the course read from uuCourseKit for the name
// of the project (Add a course, Import a backup as a new course with another address, Link with uuCourseKit of a course not linked).
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call } from "./api.js";
import { Dialog, Ico } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";

// a course branch: …/<route>?bid=<branchId> or the branch page …/branch?id=<branchId>
export const URL_RE = /^https:\/\/[^/]+\/uu-coursekit-maing02\/(?:\d+-)?[0-9a-f]{32}\/(?:[^?]*\?(.*&)?bid=[0-9a-f]{24}|branch\/?\?(.*&)?id=[0-9a-f]{24})(?:[&#]|$)/i;
export const URL_ERROR = t("Adresa musí být kurz uuCourseKit g02 s parametrem ?bid= nebo stránka větve (branch?id=).", "The address must be a uuCourseKit g02 course with the ?bid= parameter or a branch page (branch?id=).");
/** The branch id of an address (bid= or branch?id=). */
export const bidOf = (url) => /[?&]bid=([0-9a-f]{24})/i.exec(url)?.[1] ?? /\/branch\/?\?(?:.*&)?id=([0-9a-f]{24})/i.exec(url)?.[1] ?? null;
const nameOf = (p) => (p.branchCode && p.branchCode !== "master" && p.branchName ? `${p.courseName} (${p.branchName})` : p.courseName);

/**
 * The address and the name of the project: the name follows the course read from uuCourseKit until the author writes one.
 * → { url, setUrl, name, setName, peek, loading, valid, fields } (fields: the inputs to render).
 */
export function useCourseUrl({ initialName = "", autoFocus = true, idPrefix = "dlg", warnContent = false, except = null } = {}) {
  const [url, setUrl] = useState("");
  const [name, setName] = useState(initialName);
  const [touched, setTouched] = useState(false);
  const [peek, setPeek] = useState(null); // { courseName, branchName, hasContent } | { error } | "loading"
  useEffect(() => {
    const u = url.trim();
    if (!URL_RE.test(u)) { setPeek(null); return undefined; }
    let live = true;
    setPeek("loading");
    const timer = setTimeout(() => call("projects:peek", u, { except }).then((p) => {
      if (!live) return;
      setPeek(p);
      if (!touched && p.courseName) setName(nameOf(p));
    }, (e) => live && setPeek({ error: e.message })), 400);
    return () => { live = false; clearTimeout(timer); };
  }, [url]);
  const loading = peek === "loading";
  const taken = peek && typeof peek === "object" ? peek.linkedIn ?? null : null; // a course of the app is linked with it already
  const signIn = peek?.error && /sign in|login|přihlas/i.test(peek.error);
  const info = loading ? t("Načítám název kurzu z uuCourseKit…", "Loading the course name from uuCourseKit…")
    : peek?.error ? t(`Název kurzu se nepodařilo načíst (${signIn ? "přihlaste se do Plus4U" : peek.error}). Zadejte ho ručně.`, `Could not load the course name (${signIn ? "sign in to Plus4U" : peek.error}). Enter it manually.`)
    : peek?.courseName ? t(`Kurz „${peek.courseName}“, větev ${peek.branchName || peek.branchCode || ""}.`, `Course “${peek.courseName}”, branch ${peek.branchName || peek.branchCode || ""}.`)
    : peek ? t(`Kurz nalezen (větev ${peek.branchName || peek.branchCode || ""}), ale nemá v uuCourseKit název. Zadejte ho ručně.`, `Course found (branch ${peek.branchName || peek.branchCode || ""}), but it has no name in uuCourseKit. Enter it manually.`)
    : t("Otevřete kurz v uuCourseKit a zkopírujte adresu z prohlížeče. Větev kurzu určuje parametr ?bid=, nebo ?id= u stránky větve (…/branch?id=…).", "Open the course in uuCourseKit and copy the address from the browser. The course branch is given by the ?bid= parameter, or by ?id= on the branch page (…/branch?id=…).");
  const fields = (
    <>
      <label className="field-label" htmlFor={`${idPrefix}-input`}>{t("Adresa kurzu", "Course address")}</label>
      <input id={`${idPrefix}-input`} name="courseUrl" autoFocus={autoFocus} autoComplete="off" spellCheck={false} placeholder="https://uuapp.plus4u.net/uu-coursekit-maing02/…/courseMenu?bid=…" value={url} onChange={(e) => setUrl(e.target.value)} />
      <p className={`field-help${loading ? " loading" : peek?.courseName ? " found" : ""}`} aria-live="polite">{loading && <span className="spin" aria-hidden="true" />}{info}</p>
      {taken && <p className="warn"><Ico name="alert" /><span>{t(`S tímto kurzem v uuCourseKit už je propojený kurz „${taken.name}“. Dva kurzy propojené se stejným kurzem by se při publikaci navzájem přepisovaly: pracujte v „${taken.name}“.`, `The course “${taken.name}” is already linked with this course in uuCourseKit. Two courses linked with one course would overwrite each other on publish: work in “${taken.name}”.`)}</span></p>}
      {!taken && warnContent && peek?.hasContent && <p className="warn"><Ico name="alert" />{t("Kurz v uuCourseKit už obsah má. Po propojení ho první publikace nahradí obsahem tohoto kurzu.", "The course in uuCourseKit already has content. After linking, the first publish replaces it with the content of this course.")}</p>}
      <label className="field-label" htmlFor={`${idPrefix === "dlg" ? "ck" : idPrefix}-name`}>{t("Název projektu", "Project name")}</label>
      <span className={`field-wrap${loading ? " loading" : ""}`}>
        <input id={`${idPrefix === "dlg" ? "ck" : idPrefix}-name`} className="field" autoComplete="off" aria-busy={loading} placeholder={loading ? t("Načítám název kurzu…", "Loading the course name…") : peek?.courseName || t("Název kurzu se načte z uuCourseKit", "The course name is loaded from uuCourseKit")} value={name} onChange={(e) => { setName(e.target.value); setTouched(true); }} />
        {loading && <span className="spin" aria-hidden="true" />}
      </span>
    </>
  );
  return { url, setUrl, name, setName, peek, loading, taken, valid: URL_RE.test(url.trim()) && !taken, fields };
}

/**
 * Kurz › Propojit s uuCourseKit…: a course not linked (restored from a backup without its link) gets the address of a course. The
 * branch its content came from gets its link back; another one gets the content of this course (the publish then creates it there).
 */
export function LinkCourseDialog({ dir, project, onClose, onLinked }) {
  const c = useCourseUrl({ initialName: project?.name ?? "", idPrefix: "lk", warnContent: true, except: dir });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const origin = project?.origin;
  const same = Boolean(origin?.bid && bidOf(c.url) === origin.bid);
  async function submit() {
    if (!c.valid) return setErr(URL_ERROR);
    setBusy(true); setErr("");
    try { onLinked(await call("projects:link", dir, { courseUrl: c.url.trim(), name: c.name.trim() })); } catch (e) { setErr(e.message); setBusy(false); }
  }
  return (
    <Dialog boxId="dialog" as="form" title={t("Propojit s uuCourseKit", "Link with uuCourseKit")} onClose={busy ? () => {} : onClose} onSubmit={submit}>
      <p className="mute">{t("Kurz zatím není propojený s žádným kurzem v uuCourseKit. Vložte adresu kurzu, do kterého ho chcete publikovat.", "The course is not linked to any course in uuCourseKit yet. Paste the address of the course you want to publish it to.")}</p>
      {c.fields}
      {c.valid && !c.loading && (same
        ? <p className="field-help">{t("Je to kurz, ze kterého obsah pochází: propojení se obnoví a vše zůstane, jak je.", "It is the course the content comes from: the link comes back and everything stays as it is.")}</p>
        : <p className="field-help">{t("Stáhne se kurz z uuCourseKit (nastavení, logo, název) a obsah tohoto kurzu se do něj přenese: bloky, lekce, kartičky, otázky, testy, pravidla a studijní materiály. Publikace ho pak v uuCourseKit vytvoří. Verze, historie změn a výsledky kontroly patří k původnímu kurzu: zůstanou jen v záloze, kterou aplikace předtím uloží do složky kurzů (.backups).", "The course is downloaded from uuCourseKit (settings, logo, name) and the content of this course goes into it: blocks, lessons, cards, questions, tests, rules and study materials. Publishing then creates it in uuCourseKit. Versions, change history and check results belong to the original course: they stay only in the backup the app saves first into the courses folder (.backups).")}</p>)}
      <p id="dlg-err" className="err">{err}</p>
      <div className="row"><button type="button" disabled={busy} onClick={onClose}>{t("Zrušit", "Cancel")}</button><button type="submit" className="primary" disabled={busy || c.loading || !c.valid}>{busy ? t("Propojuji…", "Linking…") : t("Propojit", "Link")}</button></div>
    </Dialog>
  );
}
