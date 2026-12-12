// The changes in the course over the whole window (a viewer: the review itself is done in the Check tab and the preview): only what changed in the course (not yet published, what the last download brought, since
// a version, taken over from another author), item by item in the order of the course. Each change shows the item as the student meets
// it and what changed (the value before struck through, after in green), with the open findings of the check; the author comments on
// it, opens the editor or puts the version before back.
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, lsiText, KIND_LABEL } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import { QuestionPreview, StudentCard } from "./ItemPreview.jsx";
import { ChangeDiff } from "./ChangeDiff.jsx";
import { setNote, useNotes } from "./structureNotes.js";
import { FindingCard } from "./AuditView.jsx";
import CourseLogo from "./CourseLogo.jsx";
import { logoFieldLabels } from "./LogoCard.jsx";

/** The unpublished edit of the course logo (not an entity of the course): uuCourseKit's logo and the edited one side by side. */
function LogoChange({ logo, lang, courseName }) {
  return (
    <div className="cv-card crv-logo">
      <div className="cv-row"><b className="grow">{t("Logo kurzu", "Course logo")}</b><span className="mute">{t("změněno", "changed")}: {logoFieldLabels(logo.fields)}</span></div>
      <div className="crv-logo-pair">
        <figure><figcaption className="mute">{t("V uuCourseKit", "In uuCourseKit")}</figcaption><CourseLogo logo={logo.before} lang={lang} type="16x9" className="plogo" fallbackTitle={courseName} /></figure>
        <span className="crv-logo-arrow" aria-hidden="true">→</span>
        <figure><figcaption className="mute">{t("Po publikaci", "After publishing")}</figcaption><CourseLogo logo={logo.after} lang={lang} type="16x9" className="plogo" fallbackTitle={courseName} /></figure>
      </div>
    </div>
  );
}

export const SCOPES = {
  unpublished: t("Nepublikované změny", "Unpublished changes"),
  incoming: t("Co přišlo ze serveru", "What came from the server"),
  taken: t("Převzaté od kolegy", "Taken over from a colleague"),
};
export const scopeLabel = (s) => SCOPES[s] ?? (String(s).startsWith("snapshot/") ? t("Od zvolené verze", "Since a version") : s);
const CHANGE = { added: t("Nové", "New"), removed: t("Odebráno", "Removed"), changed: t("Změněno", "Changed") };

/** Names of the parts of the course for the links: "<kind>/<oid>" and oid → { name }. */
function namesOf(tree) {
  const out = {};
  for (const b of tree?.blocks ?? []) {
    out[`block/${b.oid}`] = out[b.oid] = { name: b.name };
    for (const tp of b.topics) {
      out[`topic/${tp.oid}`] = out[tp.oid] = { name: tp.name };
      for (const l of tp.lessons) { out[`lesson/${l.oid}`] = out[l.oid] = { name: l.name }; for (const it of l.items ?? []) out[`${it.type}/${it.oid}`] = out[it.oid] = { name: it.name }; }
    }
  }
  return out;
}

/** `scope` to start with; `onEdit(lessonOid, key)` opens an editor; `onChanged()` after a change was put back. */
export default function ChangeReview({ dir, course, lang, scope: scope0 = "unpublished", onClose, onEdit, onChanged }) {
  const toast = useToast();
  const notes = useNotes(dir);
  const [scope, setScope] = useState(scope0);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [at, setAt] = useState(null); // the key of the change shown
  const names = namesOf(course.tree);
  const load = useCallback(() => call("changes:list", dir, scope).then((d) => { setData(d); setErr(null); }, (e) => { setErr(e.message); setData(null); }), [dir, scope]);
  useEffect(() => { load(); }, [load]);
  // the findings of the check (fact review, automatic checks): the open ones of the item shown, to accept or reject right here
  const [audit, setAudit] = useState(null);
  const [entities, setEntities] = useState({});
  const loadAudit = useCallback(() => call("audit:get", dir).then(setAudit, () => setAudit(null)), [dir]);
  useEffect(() => { loadAudit(); }, [loadAudit]);
  const loadEntity = (key) => call("course:entity", dir, key).then((r) => setEntities((m) => ({ ...m, [key]: r.data })), () => {});
  const refresh = () => { loadAudit(); load(); setEntities({}); onChanged?.(); };
  const accept = async (f, choice = "all") => { try { await call("audit:accept", dir, f.id, null, choice); toast(t("Oprava přijata. Vrátit lze ⌘Z.", "Fix accepted. Undo with ⌘Z.")); refresh(); } catch (e) { toast(e.message, { err: true }); } };
  const setStatus = async (f, status) => { try { await call("audit:setStatus", dir, f.id, status); loadAudit(); } catch (e) { toast(e.message, { err: true }); } };

  const list = data?.changes ?? [];
  const idx = Math.max(0, list.findIndex((c) => c.key === at));
  const cur = list[idx] ?? null;
  useEffect(() => { if (data && (!at || !data.changes.some((c) => c.key === at))) setAt(list[0]?.key ?? null); }, [data]);
  const go = (i) => { const c = list[Math.min(Math.max(i, 0), list.length - 1)]; if (c) setAt(c.key); };
  const undo = async (c) => {
    try { await call("snapshots:restore", dir, data.from.id, [c.key]); toast(t("Změna vrácena (verze před ní je v kartě Verze).", "Change put back (the version before it is on the Versions tab).")); onChanged?.(); load(); }
    catch (e) { toast(e.message, { err: true }); }
  };
  useEffect(() => {
    const k = (e) => {
      if (e.target.closest?.("input,textarea,select,[contenteditable]")) return;
      if (e.key === "Escape") { e.stopPropagation(); onClose(); }
      else if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); go(idx + 1); }
      else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); go(idx - 1); }
      else return;
    };
    document.addEventListener("keydown", k, true);
    return () => document.removeEventListener("keydown", k, true);
  });

  const c = data?.counts;
  const lessonName = (oid) => lsiText(names[`lesson/${oid}`]?.name, lang);
  const where = (ch) => (ch.lessons?.length ? ch.lessons.map(lessonName).filter(Boolean).join(", ") : KIND_LABEL[ch.kind]);
  const e = cur ? cur.after ?? cur.before : null;
  const canUndo = data?.from?.id && (scope === "unpublished" || String(scope).startsWith("snapshot/") || scope === "taken");
  // the list grouped by lesson, in the order of the course
  const groups = [];
  for (const ch of list) { const g = ch.lessons?.[0] ? lessonName(ch.lessons[0]) : t("Kurz a struktura", "Course and structure"); if (groups.at(-1)?.g !== g) groups.push({ g, items: [] }); groups.at(-1).items.push(ch); }

  return (
    <div id="changereview" role="dialog" aria-modal="true" aria-label={t("Změny v kurzu", "Changes in the course")}>
      <div className="crv-head">
        <div className="crv-title"><b>{t("Změny v kurzu", "Changes in the course")}</b>
          <select className="field" value={scope} onChange={(ev) => { setAt(null); setScope(ev.target.value); }} aria-label={t("Které změny", "Which changes")}>
            {[...Object.keys(SCOPES), ...(String(scope).startsWith("snapshot/") ? [scope] : [])].map((s) => <option key={s} value={s}>{scopeLabel(s)}</option>)}
          </select>
          {data?.from?.at && <span className="mute">{scope === "taken" && data.from.by?.name ? t(`od ${data.from.by.name}, `, `from ${data.from.by.name}, `) : ""}{t("proti stavu z", "against the state of")} {new Date(data.from.at).toLocaleString()}</span>}
        </div>
        <span className="grow" />
        {c && <span className="mute">{t(`${plural(c.total + (data.logo ? 1 : 0), ["změna", "změny", "změn"], [])} · nové ${c.added} · změněné ${c.changed + (data.logo ? 1 : 0)} · odebrané ${c.removed}`, `${c.total + (data.logo ? 1 : 0)} changes · new ${c.added} · changed ${c.changed + (data.logo ? 1 : 0)} · removed ${c.removed}`)}</span>}
        {scope === "incoming" && c?.total > 0 && (data.seenAt
          ? <span className="mute crv-seen"><Ico name="check" />{t("Vzato na vědomí", "Acknowledged")}</span>
          : <button type="button" className="primary" title={t("Změny ze serveru už máte v kurzu: přestanou se nabízet v řádku s větví a v Reportu. Seznam zůstane tady.", "The changes from the server are already in the course: they are no longer offered in the branch line and the Report. The list stays here.")} onClick={() => call("changes:incomingSeen", dir).then(() => { load(); onChanged?.(); }, (e) => setErr(e.message))}><Ico name="check" />{t("Beru na vědomí", "Acknowledge")}</button>)}
        <button type="button" onClick={onClose} title={t("Zavřít (Esc)", "Close (Esc)")}><Ico name="cross" />{t("Zavřít", "Close")}</button>
      </div>
      {data?.from?.note && <div className="cv-card crv-note">💬 {data.from.note}</div>}
      {data?.logo && <LogoChange logo={data.logo} lang={lang} courseName={lsiText(course?.name, lang)} />}
      {err ? <div className="cv-card cv-warn">{err}</div> : !data ? <p className="mute">{t("Načítám změny…", "Loading the changes…")}</p> : !data.changes.length ? (data.logo ? null :
        <div className="cv-card crv-empty"><Ico name="check" />{scope === "incoming" ? t("Poslední stažení nepřineslo žádné změny (nebo kurz zatím stažený jen jednou).", "The last download brought no changes (or the course was downloaded only once).") : t("Žádné změny.", "No changes.")}</div>
      ) : (
        <div className="crv-body">
          <nav className="crv-list" aria-label={t("Změny", "Changes")}>
            {groups.map((g, gi) => (
              <div key={gi}>
                <div className="crv-gh">{g.g}</div>
                {g.items.map((ch) => (
                  <button key={ch.key} type="button" className={`crv-it ${ch.change}${ch.key === cur?.key ? " on" : ""}`} onClick={() => setAt(ch.key)}>
                    <span className="crv-n">{lsiText(ch.name, lang) || ch.key}<small className="mute">{KIND_LABEL[ch.kind]}{ch.kind === "question" && (ch.after ?? ch.before)?.type ? ` ${(ch.after ?? ch.before).type}` : ""}</small></span>
                    <span className={`crv-ch ${ch.change}`}>{CHANGE[ch.change]}</span>
                    {notes[ch.key] && <span className="rr-ncom">💬</span>}
                  </button>
                ))}
              </div>
            ))}
          </nav>
          {cur && (
            <section className="crv-main" key={cur.key}>
              <div className="crv-h">
                <span className={`crv-ch ${cur.change}`}>{CHANGE[cur.change]}</span>
                <b>{KIND_LABEL[cur.kind]}: {lsiText(cur.name, lang) || cur.key}</b>
                <span className="mute">{where(cur)}</span>
                <span className="grow" />
                <span className="mute">{t(`změna ${idx + 1} z ${list.length}`, `change ${idx + 1} of ${list.length}`)}</span>
              </div>
              {(cur.kind === "question" || cur.kind === "knowledgeCard") && e && (
                <div className={`cp-sheet ip-body uu5-content crv-sheet${cur.change === "removed" ? " removed" : ""}`} key={`${cur.key}#${lang}`}>
                  {cur.kind === "knowledgeCard" ? <StudentCard card={e} lang={lang} /> : <QuestionPreview q={{ ...e, oid: cur.oid }} dir={dir} lang={lang} reveal />}
                </div>
              )}
              <h3 className="od-h">{cur.change === "added" ? t("Obsah nové položky", "Content of the new item") : cur.change === "removed" ? t("Obsah odebrané položky", "Content of the removed item") : t("Co se změnilo", "What changed")}</h3>
              <ChangeDiff before={cur.before} after={cur.after} lang={lang} names={names} />
              {(() => {
                const open = (audit?.findings ?? []).filter((f) => (f.status === "open" || f.status === "stale") && !(f.origin === "auto" && f.severity === "info") && (f.key === cur.key || (cur.kind === "lesson" && (audit.names?.[f.key]?.lessons ?? []).includes(cur.oid))));
                if (!open.length) return null;
                return (
                  <div className="crv-finds">
                    <h3 className="od-h">{cur.kind === "lesson" ? t(`Nálezy kontroly k položkám lekce (${open.length})`, `Check findings on the items of the lesson (${open.length})`) : t(`Nálezy kontroly k této položce (${open.length})`, `Check findings on this item (${open.length})`)}</h3>
                    {open.map((f) => <FindingCard key={f.id} f={f} name={audit.names?.[f.key]} names={audit.names} entity={entities[f.key]} lang={lang} lessonName={lessonName} loadEntity={loadEntity}
                      onAccept={accept} onStatus={setStatus} onOpen={(x) => { const lo = x.lessonOid ?? audit.names?.[x.key]?.lessons?.[0]; if (lo) onEdit(lo, x.key); }} dir={dir} onChanged={refresh} busy={false} />)}
                  </div>
                );
              })()}
              <NoteBox dir={dir} k={cur.key} note={notes[cur.key]?.note} meta={{ label: lsiText(cur.name, lang), where: where(cur) }} />
              <div className="au-act crv-act">
                {cur.after && cur.lessons?.[0] && <button type="button" onClick={() => onEdit(cur.lessons[0], cur.key)}>{t("Otevřít v editoru", "Open in the editor")}</button>}
                {cur.after && cur.kind === "lesson" && <button type="button" onClick={() => onEdit(cur.oid, null)}>{t("Otevřít lekci", "Open the lesson")}</button>}
                <span className="grow" />
                {canUndo && <button type="button" className="quiet" onClick={() => undo(cur)} title={t("Vrátí položku do stavu před změnou (vrátit to jde v kartě Verze)", "Puts the item back as it was before the change (undo on the Versions tab)")}>{cur.change === "added" ? t("Odebrat novou položku", "Remove the new item") : t("Vrátit změnu", "Put back the change")}</button>}
                <button type="button" onClick={() => go(idx - 1)} disabled={idx === 0} aria-label={t("Předchozí", "Previous")}>←</button>
                <button type="button" className="primary" onClick={() => go(idx + 1)} disabled={idx >= list.length - 1} title={t("Další změna (→)", "Next change (→)")}>{t("Další", "Next")} →</button>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function NoteBox({ dir, k, note, meta }) {
  const [text, setText] = useState(note ?? "");
  useEffect(() => setText(note ?? ""), [k, note]);
  const save = (v) => setNote(dir, k, v, meta);
  return (
    <div className="cp-cbox crv-cbox">
      <textarea className="field" rows={2} placeholder={t("Komentář k této změně (co upravit; pošle se agentovi a sdílí se s kolegy)", "A comment on this change (what to fix; goes to the agent and is shared with colleagues)")} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => text.trim() !== (note ?? "") && save(text)} aria-label={t("Komentář", "Comment")} />
    </div>
  );
}
