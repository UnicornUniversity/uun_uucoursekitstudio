// Publish: what changed here and in uuCourseKit since the last download, the conflicts to decide, the calls that will be made, and the
// publish itself with its progress. Nothing is written to uuCourseKit until the author confirms.
import React from "react";
import { useState, useEffect, useCallback, useRef } from "uu5g05";
import { call, on, lsiText, KIND_LABEL } from "./api.js";
import { Ico, Confirm, useToast } from "./ui.jsx";
import { t, plural } from "./i18n.js";
import { ShareCard } from "./ShareData.jsx";
import { HandOverCard } from "./ChangePack.jsx";

const LIST_MAX = 8; // rows of a group shown before "Show all"
const GROUPS = [
  ["create", t("Nové – vytvoří se v uuCourseKit", "New – will be created in uuCourseKit")],
  ["update", t("Změněné – uloží se do uuCourseKit", "Changed – will be saved to uuCourseKit")],
  ["delete", t("Smazané – smažou se v uuCourseKit", "Deleted – will be deleted in uuCourseKit")],
  ["conflict", t("Konflikty – změněno tady i v uuCourseKit", "Conflicts – changed here and in uuCourseKit")],
  ["incoming", t("Změny v uuCourseKit – stáhnou se po publikaci", "Changes in uuCourseKit – downloaded after publishing")],
  ["remoteDeleted", t("Smazané v uuCourseKit", "Deleted in uuCourseKit")],
];

export default function PublishPanel({ dir, lang, account, onAccountChange, onDone, onReviewChanges }) {
  const [preview, setPreview] = useState(null);
  const [shareRev, setShareRev] = useState(0);
  const [openAll, setOpenAll] = useState({}); // the groups of changes shown in full
  const [resolutions, setResolutions] = useState({});
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState(null);
  const toast = useToast();

  // the publish runs in the app, not in this panel: leaving the tab and coming back shows it still running, and its end arrives as an event
  useEffect(() => on("publish:progress", (p) => { if (!p?.dir || p.dir === dir) setProgress(p); }), [dir]);
  const check = useCallback(async (res = resolutions) => {
    setLoading(true); setResult(null);
    try { setPreview(await call("publish:preview", dir, res)); } catch (e) { toast(t(`Kontrola se nepodařila: ${e.message}`, `Check failed: ${e.message}`), { err: true }); }
    finally { setLoading(false); setProgress(null); }
  }, [dir, resolutions, toast]);
  useEffect(() => {
    if (!account?.signedIn) return;
    let live = true;
    call("publish:status", dir).then((st) => { if (!live) return; if (st.running) { setRunning(true); setProgress(st.progress); } else check({}); }, () => live && check({}));
    return () => { live = false; };
  }, [dir, account?.signedIn]);
  const doneSeen = useRef(false);
  async function finish(r) {
    setRunning(false); setProgress(null); setResult(r);
    if (r.ok && r.nothing) toast(t("Není co publikovat.", "Nothing to publish."));
    else if (r.ok) { toast(t(`Publikováno: ${r.done} operací. Kurz je znovu stažený z uuCourseKit.`, `Published: ${plural(r.done, [], ["operation", "operations"])}. The course is downloaded again from uuCourseKit.`), { ms: 6000 }); setResolutions({}); onDone?.(); await check({}); }
    else if (r.blocked) toast(t("Nejdřív rozhodněte konflikty.", "Resolve the conflicts first."), { err: true });
    else { toast(t(`Publikace se zastavila u „${r.failed.op.label}“: ${r.failed.error}`, `Publishing stopped at “${r.failed.op.label}”: ${r.failed.error}`), { err: true, ms: 9000 }); await check(resolutions); setResult(r); }
    // the shared data went to the branch attachments with it: say so only when it did not go smoothly
    if (r.ok && r.share?.error) toast(t(`Sdílená data se do větve nenahrála: ${r.share.error}`, `The shared data was not uploaded to the branch: ${r.share.error}`), { err: true, ms: 9000 });
    else if (r.ok && r.share?.conflict) toast(t("Sdílená data se nenahrála: ve větvi jsou novější od jiného autora. Viz Sdílená data kurzu níže.", "The shared data was not uploaded: the branch has newer data from another author. See Shared course data below."), { err: true, ms: 9000 });
    setShareRev((n) => n + 1);
  }
  useEffect(() => on("publish:done", (e) => {
    if (e?.dir && e.dir !== dir) return;
    doneSeen.current = true;
    if (e.result) finish(e.result);
    else { setRunning(false); setProgress(null); toast(t(`Publikace se nepodařila: ${e.error}`, `Publishing failed: ${e.error}`), { err: true }); }
  }), [dir, resolutions]);

  const decide = (key, v) => { const r = { ...resolutions, [key]: v }; setResolutions(r); check(r); };
  /** One choice for every row of a group (Restore all mine, Delete all, All mine, All from uuCourseKit). */
  const chooseAll = (keys, v) => { const r = { ...resolutions }; for (const k of keys) r[k] = v; setResolutions(r); check(r); };
  async function run() {
    setConfirm(false); setRunning(true); doneSeen.current = false;
    // the result comes as publish:done (also to a panel opened again while it ran); a refusal before the start comes only here
    try { await call("publish:run", dir, resolutions); } catch (e) { if (!doneSeen.current) { setRunning(false); setProgress(null); toast(t(`Publikace se nepodařila: ${e.message}`, `Publishing failed: ${e.message}`), { err: true }); } }
  }


  if (!account?.signedIn) return <SignInCard account={account} onAccountChange={onAccountChange} />;
  const changes = preview?.changes ?? [];
  const toSend = preview?.ops?.length ?? 0;
  return (
    <>
      <div className="ed-head">
        <h2 className="cv-h2">{t("Publikace do uuCourseKit", "Publish to uuCourseKit")}</h2><span className="grow" />
        <button type="button" disabled={loading || running} onClick={() => check()}><Ico name="sync" />{t("Zkontrolovat znovu", "Check again")}</button>
        <button type="button" className="primary" disabled={loading || running || !toSend || preview?.blocked?.length > 0} onClick={() => setConfirm(true)}>{running ? t("Publikuji…", "Publishing…") : `${t("Publikovat", "Publish")}${toSend ? ` (${toSend})` : ""}`}</button>
      </div>
      {preview?.target && <p className="mute" style={{ margin: 0, fontSize: 12 }}>{t(`Cíl: větev ${preview.target.bid} kurzu ${preview.target.awid}. Před publikací se uloží verze „Před publikací“.`, `Target: branch ${preview.target.bid} of course ${preview.target.awid}. A “Before publishing” version is saved before publishing.`)}</p>}
      <HandOverCard dir={dir} revision={`${shareRev}:${preview?.changes?.length ?? ""}`} onReview={onReviewChanges} />
      <ShareCard dir={dir} revision={shareRev} />
      {(loading || running) && <div className="cv-progress"><span className="st run" />{running ? (progress?.step === "publish" ? `${progress.label ?? t("Publikuji", "Publishing")} (${progress.done + 1}/${progress.total})` : progress?.step === "refresh" || progress?.step === "lessons" ? t("Stahuji výsledek z uuCourseKit…", "Downloading the result from uuCourseKit…") : t("Publikuji…", "Publishing…")) : progress?.step === "lessons" ? t(`Porovnávám s uuCourseKit (${progress.done}/${progress.total})…`, `Comparing with uuCourseKit (${progress.done}/${progress.total})…`) : t("Porovnávám s uuCourseKit…", "Comparing with uuCourseKit…")}</div>}
      {result && !result.ok && result.failed && (
        <div className="cv-card cv-warn"><b>{t("Publikace se zastavila", "Publishing stopped")}</b><div>{t(`Provedeno ${result.done} z ${result.total} operací. Chyba u „${result.failed.op.label}“: ${result.failed.error}`, `Completed ${result.done} of ${result.total} operations. Error at “${result.failed.op.label}”: ${result.failed.error}`)}</div>{(result.failed.code || result.failed.errorMap) && <details className="pub-err"><summary className="mute">{t("Podrobnosti chyby z uuCourseKit", "Error details from uuCourseKit")}{result.failed.code ? `: ${result.failed.code}` : ""}</summary><pre>{JSON.stringify(result.failed.errorMap ?? { code: result.failed.code }, null, 2)}</pre></details>}<div className="mute">{t("Vytvořené položky už mají id z uuCourseKit, takže opakovaná publikace naváže. Stav před publikací je ve verzích.", "Created items already have their uuCourseKit ids, so publishing again picks up where it stopped. The state before publishing is in Versions.")}</div></div>
      )}
      {preview && !loading && changes.length === 0 && <div className="cv-card">{t("Kurz je stejný jako v uuCourseKit. Není co publikovat.", "The course is the same as in uuCourseKit. Nothing to publish.")}</div>}
      {preview && changes.length > 0 && (
        // a short summary first: a new course has hundreds of new items, the lists below show only their start
        <div className="pub-sum">{GROUPS.map(([status, title]) => { const n = changes.filter((c) => c.status === status).length; return n ? <a key={status} href={`#pub-${status}`} className={`pub-chip ${status}`} onClick={(e) => { e.preventDefault(); document.getElementById(`pub-${status}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>{title.split(" – ")[0]} <b>{n}</b></a> : null; })}</div>
      )}
      {preview && GROUPS.map(([status, title]) => {
        const items = changes.filter((c) => c.status === status);
        if (!items.length) return null;
        const needsChoice = status === "conflict" || status === "remoteDeleted"; // these need a decision on every row: always all of them
        const shown = needsChoice || openAll[status] ? items : items.slice(0, LIST_MAX);
        return (
          <div key={status} id={`pub-${status}`} className={`cv-card pub-group ${status}`}>
            <div className="pub-ghead"><b>{title} ({items.length})</b>
              {needsChoice && items.length > 1 && (
                <span className="pub-all">
                  {[["mine", status === "remoteDeleted" ? t("Obnovit všechny moje", "Restore all mine") : t("Vše moje", "All mine")], ["theirs", status === "remoteDeleted" ? t("Smazat všechny", "Delete all") : t("Vše z uuCourseKit", "All from uuCourseKit")]].map(([v, l]) => (
                    <button key={v} type="button" disabled={loading || running} aria-pressed={items.every((c) => resolutions[c.key] === v)} onClick={() => chooseAll(items.map((c) => c.key), v)}>{l}</button>
                  ))}
                </span>
              )}
            </div>
            {shown.map((c) => (
              <div key={c.key} className="pub-row">
                <span className="li-kind">{KIND_LABEL[c.kind] ?? c.kind}</span>
                <span className="grow">{lsiText(c.name, lang) || c.oid || t("Nastavení kurzu", "Course settings")}{c.fields?.length ? <span className="mute"> · {c.fields.slice(0, 5).join(", ")}{c.fields.length > 5 ? "…" : ""}</span> : null}</span>
                {(status === "conflict" || status === "remoteDeleted") && (
                  <span className="ef-seg" role="radiogroup" aria-label={t("Která verze platí", "Which version applies")}>
                    {[["mine", status === "remoteDeleted" ? t("Obnovit moji", "Restore mine") : t("Moje", "Mine")], ["theirs", status === "remoteDeleted" ? t("Smazat", "Delete") : t("Z uuCourseKit", "From uuCourseKit")]].map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={resolutions[c.key] === v} onClick={() => decide(c.key, v)}>{l}</button>)}
                  </span>
                )}
              </div>
            ))}
            {shown.length < items.length && <button type="button" className="link pub-more" onClick={() => setOpenAll((o) => ({ ...o, [status]: true }))}>{t(`Zobrazit všech ${items.length}`, `Show all ${items.length}`)}</button>}
            {!needsChoice && openAll[status] && items.length > LIST_MAX && <button type="button" className="link pub-more" onClick={() => setOpenAll((o) => ({ ...o, [status]: false }))}>{t("Zobrazit méně", "Show less")}</button>}
          </div>
        );
      })}
      {preview?.warnings?.length > 0 && <div className="cv-card cv-warn"><b>{t("Upozornění", "Warnings")}</b>{preview.warnings.map((w, i) => <div key={i} className="mute">{w.message}</div>)}</div>}
      {preview?.blocked?.length > 0 && <div className="cv-card cv-warn"><b>{t(`Rozhodněte ${preview.blocked.length} konfliktů`, `Resolve ${plural(preview.blocked.length, [], ["conflict", "conflicts"])}`)}</b><div className="mute">{t("U každého zvolte, jestli platí vaše verze, nebo verze z uuCourseKit. Vaše verze zůstane i ve verzi „Před publikací“.", "For each, choose whether your version or the uuCourseKit version applies. Your version is also kept in the “Before publishing” version.")}</div></div>}
      {toSend > 0 && (
        <details className="cv-card">
          <summary className="mute" style={{ cursor: "pointer" }}>{t("Operace v uuCourseKit", "Operations in uuCourseKit")} ({toSend})</summary>
          <ol className="pub-ops">{preview.ops.map((o) => <li key={o.id}><span>{o.label}</span> <code className="mute">{o.cmd}</code></li>)}</ol>
        </details>
      )}
      {confirm && (
        <Confirm title={t("Publikovat do uuCourseKit?", "Publish to uuCourseKit?")} okText={`${t("Publikovat", "Publish")} (${toSend})`} onCancel={() => setConfirm(false)} onOk={run}
          detail={(() => {
            const nNew = changes.filter((c) => c.status === "create").length;
            const nChanged = changes.filter((c) => c.status === "update" || (c.status === "conflict" && resolutions[c.key] === "mine")).length;
            const nDeleted = changes.filter((c) => c.status === "delete").length;
            return t(`Do větve ${preview.target.bid} se zapíše ${toSend} operací (${nNew} nových, ${nChanged} změněných, ${nDeleted} smazaných). Smazání v uuCourseKit nejde vrátit. Potom se kurz znovu stáhne.`,
              `${plural(toSend, [], ["operation", "operations"])} will be written to branch ${preview.target.bid} (${nNew} new, ${nChanged} changed, ${nDeleted} deleted). Deletions in uuCourseKit cannot be undone. The course is then downloaded again.`);
          })()} />
      )}
    </>
  );
}

/** Signed out (or the sign-in expired): why there is nothing to publish, and the sign-in right here. */
function SignInCard({ account, onAccountChange }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function signIn() {
    setBusy(true);
    try { const r = await call("account:login"); toast(t(`Přihlášeno do Plus4U jako ${r?.name ?? ""}.`, `Signed in to Plus4U as ${r?.name ?? ""}.`)); }
    catch (e) { if (!/cancel/i.test(e.message)) toast(t(`Přihlášení do Plus4U se nepodařilo: ${e.message}`, `Couldn’t sign in to Plus4U: ${e.message}`), { err: true }); }
    finally { setBusy(false); onAccountChange?.(); }
  }
  return (
    <>
      <div className="ed-head"><h2 className="cv-h2">{t("Publikace do uuCourseKit", "Publish to uuCourseKit")}</h2></div>
      <div className="cv-card pub-signin">
        <div className="grow">
          <b>{account?.expired ? t("Přihlášení do Plus4U vypršelo", "Your Plus4U sign-in has expired") : t("Nejste přihlášeni do Plus4U", "You are not signed in to Plus4U")}</b>
          <div className="mute">{t("Publikace zapisuje do uuCourseKit vaším účtem, proto je potřeba přihlášení. Vaše lokální změny zůstávají, po přihlášení je uvidíte tady.", "Publishing writes to uuCourseKit with your account, so it needs a sign-in. Your local changes stay; after signing in you see them here.")}</div>
        </div>
        <button type="button" className="primary" disabled={busy} onClick={signIn}>{busy ? t("Přihlašuji…", "Signing in…") : t("Přihlásit do Plus4U", "Sign in to Plus4U")}</button>
      </div>
    </>
  );
}
