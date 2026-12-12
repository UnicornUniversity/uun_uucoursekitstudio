// Handing unpublished changes to another author through the branch (main/changePack.mjs): HandOverCard (the Publish tab: upload the
// changes with a note, see whether the colleague published them), TakeOffer (a strip in the course: a colleague handed changes over →
// take them, with the conflicts decided item by item) and ReviewStatus (how many of the unpublished changes are reviewed).
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, lsiText, KIND_LABEL } from "./api.js";
import { Ico, Dialog, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import { ChangeDiff } from "./ChangeDiff.jsx";
import { logoFieldLabels } from "./LogoCard.jsx";

const when = (iso) => (iso ? new Date(iso).toLocaleString() : "");
// an item of the pack: an entity, or the logo of the course (key "logo")
const itemLabel = (x) => (x.kind === "logo" ? t("Logo kurzu", "Course logo") : `${KIND_LABEL[x.kind]}: ${lsiText(x.name, "cs") || x.key}`);
const who = (p) => p?.name || t("autor bez přihlášení", "an author not signed in");

/**
 * The Publish tab, one line: how many changes are unpublished and how many of them are reviewed, "Review changes" and "Hand over"
 * (to a colleague who publishes them: a note, then upload to the branch). The details are in the tooltips.
 */
export function HandOverCard({ dir, revision, onReview }) {
  const toast = useToast();
  const [st, setSt] = useState(null);
  const [counts, setCounts] = useState(null);
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    call("changes:packState", dir).then(setSt, () => setSt(null));
    call("changes:list", dir, "unpublished").then((d) => setCounts(d.counts), () => setCounts(null));
  }, [dir]);
  useEffect(() => { load(); }, [load, revision]);
  const upload = async () => {
    setBusy(true);
    try {
      const r = await call("changes:packUpload", dir, { note });
      toast(t(`Předáno kolegovi: ${plural(r.items, ["změna", "změny", "změn"], ["change", "changes"])}.`, `Handed over: ${r.items} changes.`));
      setOpen(false); setNote(""); load();
    } catch (e) { toast(t(`Předání se nepodařilo: ${e.message}`, `Hand-over failed: ${e.message}`), { err: true, ms: 8000 }); }
    finally { setBusy(false); }
  };
  const total = counts ? counts.total + (st?.logo ? 1 : 0) : st?.local ?? 0; // the logo edit is handed over too
  if (!total && !(st?.mine && st.manifest)) return null;
  const m = st?.manifest;
  const sent = m && st.mine ? (m.publishedAt ? t(`Kolega ${who(m.publishedBy)} vaše změny publikoval – stáhněte kurz.`, `${who(m.publishedBy)} published your changes – download the course.`) : t(`Předáno ${when(m.at)}, čeká na publikaci.`, `Handed over ${when(m.at)}, waiting to be published.`)) : null;
  return (
    <div className="cv-card hp-card">
      <div className="cv-row">
        <div className="grow">
          {total > 0 && <b>{plural(total, ["nepublikovaná změna", "nepublikované změny", "nepublikovaných změn"], ["unpublished change", "unpublished changes"])}</b>}
          {sent && <div className="mute hp-sub">{sent}</div>}
        </div>
        {total > 0 && onReview && <button type="button" onClick={() => onReview("unpublished")} title={t("Projít změny položku po položce: co bylo předtím a co je teď", "Go through the changes item by item: what was before and what is now")}>{t("Projít změny", "Browse changes")}</button>}
        {total > 0 && <button type="button" onClick={() => setOpen(!open)} title={t("Kolega změny převezme a publikuje sám (když nemůžete publikovat vy)", "A colleague takes the changes over and publishes them (when you cannot)")}>{open ? t("Zrušit", "Cancel") : t("Předat kolegovi", "Hand over")}</button>}
      </div>
      {open && (
        <div className="hp-form">
          <textarea className="field" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Poznámka pro kolegu (nepovinná)", "A note for the colleague (optional)")} />
          {m && !st.mine && !m.publishedAt && <p className="hp-sub hp-warn">{t(`Ve větvi čekají změny od ${who(m.from)} – předáním je nahradíte.`, `Changes from ${who(m.from)} are waiting in the branch – handing over replaces them.`)}</p>}
          <div className="au-act"><button type="button" className="primary" disabled={busy} onClick={upload}>{busy ? t("Předávám…", "Handing over…") : t("Předat", "Hand over")}</button></div>
        </div>
      )}
    </div>
  );
}

/** The strip in the course: a colleague handed unpublished changes over through the branch. */
export function TakeOffer({ dir, signedIn, pulled, onReview, onTaken }) {
  const [st, setSt] = useState(null);
  const [dlg, setDlg] = useState(false);
  const load = useCallback(() => { if (signedIn && pulled) call("changes:packState", dir).then(setSt, () => setSt(null)); }, [dir, signedIn, pulled]);
  useEffect(() => { load(); }, [load]);
  const m = st?.manifest;
  if (!m || st.mine || st.taken || st.dismissed || m.publishedAt) return null;
  return (
    <div className="cv-card sh-offer" role="status">
      <Ico name="download" />
      <span className="grow">{t(`${who(m.from)} předal(a) nepublikované změny kurzu (${m.count}, ${when(m.at)}) k revizi a publikaci.`, `${who(m.from)} handed over unpublished changes of the course (${m.count}, ${when(m.at)}) to review and publish.`)}{m.note ? <><br /><span className="mute">💬 {m.note}</span></> : null}</span>
      <button type="button" onClick={() => call("changes:packDismiss", dir).then(load, () => {})}>{t("Teď ne", "Not now")}</button>
      <button type="button" className="primary" onClick={() => setDlg(true)}>{t("Převzít", "Take over")}</button>
      {dlg && <TakeDialog dir={dir} onClose={() => setDlg(false)} onDone={() => { setDlg(false); load(); onTaken?.(); onReview?.("taken"); }} />}
    </div>
  );
}

const ACTION = { apply: t("Převezme se", "Taken over"), same: t("Už je stejné", "Already the same"), conflict: t("Konflikt – změněno i u vás", "Conflict – changed here too") };

function TakeDialog({ dir, onClose, onDone }) {
  const toast = useToast();
  const [plan, setPlan] = useState(null);
  const [res, setRes] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { call("changes:packPlan", dir).then((p) => { setPlan(p); setRes(Object.fromEntries(p.items.filter((x) => x.action === "conflict").map((x) => [x.key, "theirs"]))); }, (e) => { toast(e.message, { err: true }); onClose(); }); }, [dir]);
  const take = async () => {
    setBusy(true);
    try { const r = await call("changes:packTake", dir, res); toast(t(`Převzato: ${r.applied} změn${r.kept ? `, ${r.kept} ponecháno vašich` : ""}. Předchozí stav je ve verzi „Před převzetím změn“.`, `Taken over: ${r.applied} changes${r.kept ? `, ${r.kept} kept yours` : ""}. The previous state is in the version “Before taking changes”.`), { ms: 8000 }); onDone(); }
    catch (e) { toast(e.message, { err: true }); setBusy(false); }
  };
  const n = (a) => plan?.items.filter((x) => x.action === a).length ?? 0;
  return (
    <Dialog boxId="takedlg" title={t("Převzít předané změny", "Take over the handed-over changes")} onClose={onClose}>
      {!plan ? <p className="mute">{t("Načítám změny…", "Loading the changes…")}</p> : (
        <>
          <p className="mute">{t(`Od ${who(plan.manifest.from)}, ${when(plan.manifest.at)}. Převezme se ${n("apply")}, stejných ${n("same")}, konfliktů ${n("conflict")}. Před převzetím se uloží verze; vrátit to jde v kartě Verze.`, `From ${who(plan.manifest.from)}, ${when(plan.manifest.at)}. ${n("apply")} taken over, ${n("same")} the same, ${n("conflict")} conflicts. A version is saved first; undo on the Versions tab.`)}</p>
          {plan.newerBase && <div className="cv-card cv-warn">{t("Kolega vycházel z novějšího stavu kurzu v uuCourseKit, než máte vy. Doporučujeme nejdřív kurz stáhnout, pak převzít.", "The colleague worked on a newer state of the course in uuCourseKit than yours. Download the course first, then take over.")}</div>}
          {plan.manifest.note && <div className="cv-card crv-note">💬 {plan.manifest.note}</div>}
          <div className="tk-list">
            {plan.items.filter((x) => x.action === "conflict").map((x) => (
              <div key={x.key} className="tk-conf">
                <div className="cv-row"><b className="grow">{itemLabel(x)}</b>
                  <label className="tr-inl"><input type="radio" checked={res[x.key] === "mine"} onChange={() => setRes({ ...res, [x.key]: "mine" })} />{t("Moje", "Mine")}</label>
                  <label className="tr-inl"><input type="radio" checked={res[x.key] === "theirs"} onChange={() => setRes({ ...res, [x.key]: "theirs" })} />{t("Převzaté", "Theirs")}</label>
                </div>
                {x.kind === "logo" ? <p className="mute">{t(`Logo jste upravili i vy. Liší se: ${logoFieldLabels(x.fields)}.`, `You edited the logo too. Different: ${logoFieldLabels(x.fields)}.`)}</p> : <ChangeDiff before={x.mine} after={x.theirs} lang="cs" />}
              </div>
            ))}
            {plan.items.filter((x) => x.action !== "conflict").map((x) => (
              <div key={x.key} className="tk-row"><span className={`crv-ch ${x.change}`}>{{ added: t("Nové", "New"), removed: t("Odebráno", "Removed"), changed: t("Změněno", "Changed") }[x.change]}</span><span className="grow">{itemLabel(x)}</span><span className="mute">{ACTION[x.action]}</span></div>
            ))}
          </div>
          <div className="row">
            <button type="button" onClick={onClose}>{t("Zrušit", "Cancel")}</button>
            <button type="button" className="primary" disabled={busy || !(n("apply") + n("conflict"))} onClick={take}>{busy ? t("Přebírám…", "Taking over…") : t("Převzít změny", "Take over")}</button>
          </div>
        </>
      )}
    </Dialog>
  );
}

/** In the publish preview: how many of the unpublished changes are reviewed (only a warning: publishing works anyway). */
export function ReviewStatus({ dir, revision, onReview }) {
  const [c, setC] = useState(null);
  useEffect(() => { call("changes:list", dir, "unpublished").then((d) => setC(d.counts), () => setC(null)); }, [dir, revision]);
  if (!c?.total) return null;
  const left = c.total - c.reviewed;
  return (
    <div className={`cv-card hp-rev${left ? " warn" : ""}`}>
      <Ico name={left ? "alert" : "check"} />
      <span className="grow">{left ? t(`Zrevidováno ${c.reviewed} z ${c.total} změn (vy ${c.reviewedByMe ?? 0} · kolegové ${c.reviewedByOthers ?? 0}) – ${left} zatím nikdo neprošel.`, `Reviewed ${c.reviewed} of ${c.total} changes (you ${c.reviewedByMe ?? 0} · colleagues ${c.reviewedByOthers ?? 0}) – ${left} not reviewed yet.`) : t(`Všech ${c.total} změn je zrevidovaných (vy ${c.reviewedByMe ?? 0} · kolegové ${c.reviewedByOthers ?? 0}).`, `All ${c.total} changes are reviewed (you ${c.reviewedByMe ?? 0} · colleagues ${c.reviewedByOthers ?? 0}).`)}</span>
      {left > 0 && onReview && <button type="button" onClick={() => onReview("unpublished")}>{t("Projít nezrevidované", "Review the rest")}</button>}
    </div>
  );
}
