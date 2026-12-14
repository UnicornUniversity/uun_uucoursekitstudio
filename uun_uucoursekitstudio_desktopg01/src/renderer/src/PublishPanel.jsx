// Publish: what changed here and in uuCourseKit since the last download, the conflicts to decide, the calls that will be made, and the
// publish itself with its progress. Nothing is written to uuCourseKit until the author confirms.
import React from "react";
import { useState, useEffect, useCallback, useRef } from "uu5g05";
import { call, on, lsiText, KIND_LABEL } from "./api.js";
import { Ico, Confirm, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import { HandOverCard } from "./ChangePack.jsx";
import { logoFieldLabels } from "./LogoCard.jsx";

const LIST_MAX = 8; // rows of a group shown before "Show all"
const GROUPS = [
  ["create", t("Nové – vytvoří se v uuCourseKit", "New – will be created in uuCourseKit")],
  ["update", t("Změněné – uloží se do uuCourseKit", "Changed – will be saved to uuCourseKit")],
  ["delete", t("Smazané – smažou se v uuCourseKit", "Deleted – will be deleted in uuCourseKit")],
  ["conflict", t("Konflikty – změněno tady i v uuCourseKit", "Conflicts – changed here and in uuCourseKit")],
  ["incoming", t("Změny v uuCourseKit – stáhnou se po publikaci", "Changes in uuCourseKit – downloaded after publishing")],
  ["remoteDeleted", t("Smazané v uuCourseKit", "Deleted in uuCourseKit")],
];

export default function PublishPanel({ dir, lang, account, branchName, onAccountChange, onDone, onReviewChanges }) {
  const [preview, setPreview] = useState(null);
  const [shareRev, setShareRev] = useState(0);
  const [openAll, setOpenAll] = useState({}); // the groups of changes shown in full
  const [resolutions, setResolutions] = useState({});
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState(null);
  const [full, setFull] = useState(false); // publish everything, not only the changes (on request)
  const [partial, setPartial] = useState(false); // publish only the picked part
  const [pick, setPick] = useState([]); // the picked keys (a node picks everything under it)
  const [checkedAt, setCheckedAt] = useState(null); // when uuCourseKit was compared last
  const toast = useToast();

  // the publish runs in the app, not in this panel: leaving the tab and coming back shows it still running, and its end arrives as an event
  useEffect(() => on("publish:progress", (p) => { if (!p?.dir || p.dir === dir) setProgress(p); }), [dir]);
  const only = (p = partial, k = pick) => (p ? k : null);
  const check = useCallback(async (res = resolutions, f = full, o = only()) => {
    setLoading(true); setResult(null);
    try { setPreview(await call("publish:preview", dir, res, { full: f, only: o })); setCheckedAt(new Date()); } catch (e) { toast(t(`Kontrola se nepodařila: ${e.message}`, `Check failed: ${e.message}`), { err: true }); }
    finally { setLoading(false); setProgress(null); }
  }, [dir, resolutions, full, partial, pick, toast]);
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
    else if (r.ok && r.logo && r.total === 1 && !r.keys?.length) { // only the logo went (or was refused): no "published N operations"
      if (r.logo.ok) { toast(t("Logo kurzu je uložené v uuCourseKit.", "The course logo is saved in uuCourseKit."), { ms: 6000 }); setPick((k) => k.filter((x) => x !== "logo")); onDone?.(); }
      await check(resolutions, full, only());
    }
    else if (r.ok && r.notDownloaded) { toast(t(`Publikováno: ${r.done} operací. Kurz se ale nepodařilo znovu stáhnout: stáhněte ho (Stáhnout), než budete publikovat dál.`, `Published: ${plural(r.done, [], ["operation", "operations"])}. The course could not be downloaded again: download it (Download) before publishing more.`), { err: true, ms: 12000 }); setResolutions({}); setFull(false); setPartial(false); setPick([]); onDone?.(); await check({}, false, null); }
    else if (r.ok) { toast(t(`Publikováno: ${r.done} operací. Kurz je znovu stažený z uuCourseKit.`, `Published: ${plural(r.done, [], ["operation", "operations"])}. The course is downloaded again from uuCourseKit.`), { ms: 6000 }); setResolutions({}); setFull(false); setPartial(false); setPick([]); onDone?.(); await check({}, false, null); }
    else if (r.blocked) toast(t("Nejdřív rozhodněte konflikty.", "Resolve the conflicts first."), { err: true });
    else { toast(t(`Publikace se zastavila u „${r.failed.op.label}“: ${r.failed.error}`, `Publishing stopped at “${r.failed.op.label}”: ${r.failed.error}`), { err: true, ms: 9000 }); await check(resolutions); setResult(r); }
    // uuCourseKit dropped the picture of a topic: it is back as a new local picture, the next publish uploads it
    if (r.ok && r.lostPictures?.length) {
      const names = r.lostPictures.map((x) => lsiText(x.name, lang)).join(", "), back = r.lostPictures.every((x) => x.restored);
      toast(back ? t(`uuCourseKit při publikaci odpojil obrázek témat: ${names}. Studio je obnovilo ze zálohy, nahrají se další publikací.`, `uuCourseKit dropped the picture of topics when publishing: ${names}. Studio restored them from its copy; the next publish uploads them.`)
        : t(`uuCourseKit při publikaci odpojil obrázek témat: ${names}. Některé se nepodařilo obnovit, nastavte je znovu.`, `uuCourseKit dropped the picture of topics when publishing: ${names}. Some could not be restored; set them again.`), { err: !back, ms: 12000 });
    }
    if (r.logo && !r.logo.ok) toast(r.logo.denied ? t("Logo se nepodařilo uložit: nemáte v uuCourseKit právo měnit vizuální nastavení. Změna zůstává a čeká.", "The logo could not be saved: you may not change Visual settings in uuCourseKit. The change stays and waits.") : t(`Logo se nepodařilo uložit: ${r.logo.error}`, `The logo could not be saved: ${r.logo.error}`), { err: true, ms: 10000 });
    if (r.logo?.ok && r.logo.imageRefused) toast(r.logo.message ?? t("Obrázek loga uuCourseKit nepřijal, ostatní změny loga jsou publikované; obrázek zůstal jen v aplikaci.", "uuCourseKit did not accept the logo picture; the other logo changes are published, the picture stays only in the app."), { err: true, ms: 12000 });
    if (r.logo?.ok && r.logo.images && !r.logo.images.ok) toast(t(`Logo je uložené, ale jeho obrázky se nenahrály: ${r.logo.images.error}. V Grafice → Logo kurzu → ⋯ je zkuste obnovit.`, `The logo is saved but its pictures were not uploaded: ${r.logo.images.error}. Try again in Graphics → Course logo → ⋯.`), { err: true, ms: 10000 });
    // the shared data went to the branch attachments with it: say so only when it did not go smoothly
    if (r.ok && r.share?.error) toast(t(`Sdílená data se do větve nenahrála: ${r.share.error}`, `The shared data was not uploaded to the branch: ${r.share.error}`), { err: true, ms: 9000 });
    else if (r.ok && r.share?.conflict) toast(t("Sdílená data se nenahrála: ve větvi jsou novější od jiného autora. Viz Kontrola → Report → Sdílená data.", "The shared data was not uploaded: the branch has newer data from another author. See Check → Report → Shared data."), { err: true, ms: 9000 });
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
    try { await call("publish:run", dir, resolutions, { full, only: only() }); } catch (e) { if (!doneSeen.current) { setRunning(false); setProgress(null); toast(t(`Publikace se nepodařila: ${e.message}`, `Publishing failed: ${e.message}`), { err: true }); } }
  }


  const toggleFull = (f) => { setFull(f); check(resolutions, f, only()); };
  // with "everything again" on, picking chooses from every item: that re-publishes chosen items that did not change
  const togglePartial = (p) => { setPartial(p); check(resolutions, full, only(p)); };
  const setPicked = (keys) => { setPick(keys); check(resolutions, full, keys); };
  if (!account?.signedIn) return <SignInCard account={account} onAccountChange={onAccountChange} />;
  const changes = preview?.changes ?? [];
  const toSend = preview?.ops?.length ?? 0;
  const logoPicked = pick.includes("logo");
  const nothing = Boolean(preview && !loading && !running && changes.length === 0 && !toSend); // the course is the same as in uuCourseKit
  const nBlocked = preview?.blocked?.length ?? 0;
  // why Publish cannot be clicked now: said next to it, a disabled button tells nothing by itself
  const why = !preview || nothing || running ? null
    : loading ? t("Čekejte, porovnávám s uuCourseKit…", "Wait, comparing with uuCourseKit…")
    : nBlocked ? (partial ? t(`Ve vybraném je ${nBlocked} nerozhodnutých konfliktů: u každého zvolte Moje, nebo Z uuCourseKit.`, `The picked part has ${plural(nBlocked, [], ["undecided conflict", "undecided conflicts"])}: choose Mine or From uuCourseKit for each.`)
      : t(`Nejdřív rozhodněte ${nBlocked} konfliktů: u každého zvolte Moje, nebo Z uuCourseKit.`, `First resolve ${plural(nBlocked, [], ["conflict", "conflicts"])}: choose Mine or From uuCourseKit for each.`))
    : !toSend ? (partial ? (pick.length ? t("Vybrané nemá co odeslat.", "The picked part has nothing to send.") : t("Zaškrtněte ve stromu, co publikovat.", "Tick in the tree what to publish.")) : null)
    : null;
  const toConflicts = () => document.getElementById("pub-conflict")?.scrollIntoView({ behavior: "smooth", block: "start" });
  return (
    <>
      <div className="ed-head">
        <h2 className="cv-h2">{t("Publikace do uuCourseKit", "Publish to uuCourseKit")}</h2><span className="grow" />
        <button type="button" disabled={loading || running} onClick={() => check()}><Ico name="sync" />{t("Zkontrolovat znovu", "Check again")}</button>
        {!nothing && <button type="button" className="primary" disabled={loading || running || !toSend || nBlocked > 0} title={why ?? undefined} onClick={() => setConfirm(true)}>{running ? t("Publikuji…", "Publishing…") : `${t("Publikovat", "Publish")}${toSend ? ` (${toSend})` : ""}`}</button>}
      </div>
      {why && <div className={`pub-why${nBlocked && !loading ? " warn" : ""}`} role="status"><Ico name={nBlocked && !loading ? "alert" : "clock"} /><span className="grow">{why}</span>{nBlocked > 0 && !loading && <button type="button" className="link" onClick={toConflicts}>{t("Ukázat konflikty", "Show the conflicts")}</button>}</div>}
      {preview?.target && <p className="mute" style={{ margin: 0, fontSize: 12 }} title={t(`Větev ${preview.target.bid} kurzu ${preview.target.awid}`, `Branch ${preview.target.bid} of course ${preview.target.awid}`)}>{branchName ? t(`Do větve „${branchName}“ v uuCourseKit.`, `To the branch “${branchName}” in uuCourseKit.`) : t("Do propojené větve v uuCourseKit.", "To the linked branch in uuCourseKit.")}</p>}
      {preview && (
        // what goes: the changes or everything again, all of it or a picked part. One row at the top: switching it changes only what is below
        <div className="pub-scope">
          <span className="ef-seg" role="radiogroup" aria-label={t("Co publikovat", "What to publish")}>
            <button type="button" role="radio" aria-checked={!partial} disabled={loading || running} onClick={() => partial && togglePartial(false)}>{full ? t("Vše", "Everything") : t(`Všechny změny${changes.length ? ` (${changes.length})` : ""}`, `All changes${changes.length ? ` (${changes.length})` : ""}`)}</button>
            <button type="button" role="radio" aria-checked={partial} disabled={loading || running || (!partial && !full && !changes.length)} onClick={() => !partial && togglePartial(true)} title={t("Vyberte bloky, témata, lekce, kartičky, otázky nebo testy. Co vybrané potřebuje (např. novou lekci nové otázky), se přidá samo. Ostatní zůstane nepublikované.", "Pick blocks, topics, lessons, cards, questions or tests. What they need (e.g. the new lesson of a new question) is added by itself. The rest stays unpublished.")}>{t("Vybrat…", "Pick…")}</button>
          </span>
          <label className="pub-full" title={t("Pošle do uuCourseKit znovu i bloky, témata, lekce, kartičky, otázky a testy beze změny (např. po změně formátu). Změny jen v uuCourseKit se nepřepíšou.", "Sends blocks, topics, lessons, cards, questions and tests without a change to uuCourseKit again too (e.g. after a change of the format). Changes made only in uuCourseKit are not overwritten.")}>
            <input type="checkbox" className="st-tog" checked={full} disabled={loading || running} onChange={(e) => toggleFull(e.target.checked)} />
            {t("I nezměněné (poslat znovu)", "Unchanged too (send again)")}
          </label>
        </div>
      )}
      {nothing && <div className="cv-card pub-done"><Ico name="check" /><span className="grow"><b>{t("Vše je publikované", "Everything is published")}</b>{checkedAt && <span className="mute">{t(" · ověřeno ", " · checked ")}{checkedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>}<div className="mute">{t("Kurz je stejný jako v uuCourseKit.", "The course is the same as in uuCourseKit.")}</div></span></div>}
      <HandOverCard dir={dir} revision={`${shareRev}:${preview?.changes?.length ?? ""}`} onReview={onReviewChanges} />
      {(loading || running) && <div className="cv-progress"><span className="st run" />{running ? (progress?.step === "publish" ? `${progress.label ?? t("Publikuji", "Publishing")} (${progress.done + 1}/${progress.total})` : progress?.step === "refresh" || progress?.step === "lessons" ? t("Stahuji výsledek z uuCourseKit…", "Downloading the result from uuCourseKit…") : t("Publikuji…", "Publishing…")) : progress?.step === "lessons" ? t(`Porovnávám s uuCourseKit (${progress.done}/${progress.total})…`, `Comparing with uuCourseKit (${progress.done}/${progress.total})…`) : t("Porovnávám s uuCourseKit…", "Comparing with uuCourseKit…")}</div>}
      {result && !result.ok && result.failed && (
        <div className="cv-card cv-warn"><b>{t("Publikace se zastavila", "Publishing stopped")}</b><div>{t(`Provedeno ${result.done} z ${result.total} operací. Chyba u „${result.failed.op.label}“: ${result.failed.error}`, `Completed ${result.done} of ${result.total} operations. Error at “${result.failed.op.label}”: ${result.failed.error}`)}</div>{(result.failed.code || result.failed.errorMap) && <details className="pub-err"><summary className="mute">{t("Podrobnosti chyby z uuCourseKit", "Error details from uuCourseKit")}{result.failed.code ? `: ${result.failed.code}` : ""}</summary><pre>{JSON.stringify(result.failed.errorMap ?? { code: result.failed.code }, null, 2)}</pre></details>}<div className="mute">{t("Vytvořené položky už mají id z uuCourseKit, takže opakovaná publikace naváže. Stav před publikací je ve verzích.", "Created items already have their uuCourseKit ids, so publishing again picks up where it stopped. The state before publishing is in Versions.")}</div></div>
      )}
      {preview?.logo && <div className="cv-card pub-logo"><Ico name="sparkle" /><span className="grow"><b>{t("Logo kurzu", "Course logo")}</b><span className="mute"> · {logoFieldLabels(preview.logo.fields)}</span><div className="mute">{partial && !logoPicked ? t("Není vybráno: při této publikaci se neodešle.", "Not picked: it is not sent with this publish.") : t("Uloží se do Vizuálního nastavení kurzu a vygenerují se z něj obrázky pro sdílení a ikona.", "Saved to the Visual settings of the course; the sharing picture and the icon are generated from it.")}</div></span>{partial && <label className="pub-logo-pick"><input type="checkbox" checked={logoPicked} disabled={loading || running} onChange={(e) => setPicked(e.target.checked ? [...pick, "logo"] : pick.filter((k) => k !== "logo"))} /> {t("Publikovat", "Publish")}</label>}</div>}
      {nBlocked > 0 && <div className="cv-card cv-warn pub-conf"><span className="grow"><b>{t(`Rozhodněte ${nBlocked} konfliktů`, `Resolve ${plural(nBlocked, [], ["conflict", "conflicts"])}`)}</b><div className="mute">{t("Změněno tady i v uuCourseKit. U každého zvolte, jestli platí vaše verze, nebo verze z uuCourseKit. Vaše verze zůstane i ve verzi „Před publikací“.", "Changed here and in uuCourseKit. For each, choose whether your version or the uuCourseKit version applies. Your version is also kept in the “Before publishing” version.")}{partial ? t(" Konflikty mimo vybrané publikaci nebrání a počkají.", " Conflicts outside the picked part do not stop the publish and wait.") : ""}</div></span><button type="button" onClick={toConflicts}>{t("Ukázat konflikty", "Show the conflicts")}</button></div>}
      {partial && preview?.tree?.length > 0 && <PickTree tree={preview.tree} pick={pick} onPick={setPicked} added={preview.added ?? []} lang={lang} disabled={loading || running} />}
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
                  <span className="ef-seg" role="radiogroup" aria-label={t("Co platí", "What applies")}>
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
      {toSend > 0 && (
        <details className="cv-card pub-adv">
          <summary><Ico name="list" /><span className="pub-adv-t">{t("Operace v uuCourseKit", "Operations in uuCourseKit")}</span><span className="mute pub-adv-h">{t(`${toSend} volání v pořadí, v jakém proběhnou`, `${toSend} calls in the order they run`)}</span><span className="pub-adv-chev"><Ico name="chevD" /></span></summary>
          <ol className="pub-ops">{preview.ops.map((o) => <li key={o.id}><span>{o.label}</span> <code className="mute">{o.cmd}</code></li>)}</ol>
        </details>
      )}
      {confirm && (
        <Confirm title={t("Publikovat do uuCourseKit?", "Publish to uuCourseKit?")} okText={`${t("Publikovat", "Publish")} (${toSend})`} onCancel={() => setConfirm(false)} onOk={run}
          detail={(() => {
            const sel = preview.selected ? new Set(preview.selected) : null, changes = sel ? preview.changes.filter((c) => sel.has(c.key)) : preview.changes;
            const nNew = changes.filter((c) => c.status === "create").length;
            const nChanged = changes.filter((c) => c.status === "update" || (c.status === "conflict" && resolutions[c.key] === "mine")).length;
            const nDeleted = changes.filter((c) => c.status === "delete").length;
            return t(`Do větve ${preview.target.bid} se zapíše ${toSend} operací (${nNew} nových, ${nChanged} změněných, ${nDeleted} smazaných). Smazání v uuCourseKit nejde vrátit. Před publikací se uloží verze „Před publikací“, potom se kurz znovu stáhne. S publikací se do příloh větve nahrají i pravidla, materiály a výsledky kontroly.`,
              `${plural(toSend, [], ["operation", "operations"])} will be written to branch ${preview.target.bid} (${nNew} new, ${nChanged} changed, ${nDeleted} deleted). Deletions in uuCourseKit cannot be undone. A “Before publishing” version is saved first, then the course is downloaded again. The rules, materials and check results go to the branch attachments with it.`);
          })()} />
      )}
    </>
  );
}

const STATUS_LABEL = { create: t("nové", "new"), update: t("změněné", "changed"), delete: t("smazané", "deleted"), conflict: t("konflikt", "conflict"), remoteDeleted: t("smazané v uuCourseKit", "deleted in uuCourseKit") };
/** Every key with a change in a node and under it. */
const keysOf = (n) => [...(n.status ? [n.key] : []), ...n.children.flatMap(keysOf)];
const nameOf = (tree, key) => { for (const n of tree) { if (n.key === key) return n; const f = nameOf(n.children, key); if (f) return f; } return null; };

/** One node of the tree of changes: its check box picks everything under it. */
function PickNode({ n, depth, set, toggle, open, setOpen, lang, disabled }) {
  const keys = keysOf(n), on = keys.filter((k) => set.has(k)).length;
  const isOpen = open[n.key] ?? depth < 2;
  return (
    <li>
      <div className="pk-row" style={{ paddingLeft: depth * 18 }}>
        {n.children.length ? <button type="button" className="pk-tw" aria-expanded={isOpen} aria-label={isOpen ? t("Sbalit", "Collapse") : t("Rozbalit", "Expand")} onClick={() => setOpen((o) => ({ ...o, [n.key]: !isOpen }))}>{isOpen ? "▾" : "▸"}</button> : <span className="pk-tw" />}
        <input type="checkbox" checked={keys.length > 0 && on === keys.length} ref={(el) => { if (el) el.indeterminate = on > 0 && on < keys.length; }} disabled={disabled} onChange={(e) => toggle(keys, e.target.checked)} aria-label={lsiText(n.name, lang) || n.key} />
        <span className="li-kind">{n.kind === "question" && n.type ? n.type : n.kind === "knowledgeCard" ? "KC" : KIND_LABEL[n.kind] ?? n.kind}</span>
        <span className="grow">{n.kind === "course" ? t("Nastavení kurzu", "Course settings") : lsiText(n.name, lang) || t("(bez názvu)", "(untitled)")}</span>
        {n.status ? <span className={`pk-st ${n.status}`}>{STATUS_LABEL[n.status] ?? n.status}</span> : <span className="mute pk-n">{keys.length}</span>}
      </div>
      {isOpen && n.children.length > 0 && <ul>{n.children.map((c) => <PickNode key={c.key} n={c} depth={depth + 1} set={set} toggle={toggle} open={open} setOpen={setOpen} lang={lang} disabled={disabled} />)}</ul>}
    </li>
  );
}

/** The changes as the tree of the course with check boxes: a node picks everything under it. */
function PickTree({ tree, pick, onPick, added, lang, disabled }) {
  const [open, setOpen] = useState({}); // expanded / collapsed nodes, kept while the preview is checked again
  const set = new Set(pick);
  const all = tree.flatMap(keysOf);
  const toggle = (keys, on) => { const s = new Set(pick); for (const k of keys) { if (on) s.add(k); else s.delete(k); } onPick([...s]); };
  const addedNames = added.map((k) => { const n = nameOf(tree, k); return n ? `${KIND_LABEL[n.kind] ?? n.kind} ${lsiText(n.name, lang) || ""}`.trim() : k; });
  const picked = pick.filter((k) => all.includes(k)).length;
  return (
    <div className="cv-card pk-card">
      <div className="pub-ghead"><b>{t(`Co publikovat (vybráno ${picked} z ${all.length})`, `What to publish (${picked} of ${all.length} picked)`)}</b>
        <span className="pub-all"><button type="button" disabled={disabled} onClick={() => onPick(pick.includes("logo") ? [...all, "logo"] : all)}>{t("Vybrat vše", "Pick all")}</button><button type="button" disabled={disabled || !pick.length} onClick={() => onPick([])}>{t("Zrušit výběr", "Clear")}</button></span>
      </div>
      <ul className="pk-tree">{tree.map((n) => <PickNode key={n.key} n={n} depth={0} set={set} toggle={toggle} open={open} setOpen={setOpen} lang={lang} disabled={disabled} />)}</ul>
      {addedNames.length > 0 && <p className="mute pk-added">{t(`Kvůli návaznosti se publikuje i: ${addedNames.join(", ")}.`, `Published too, because the picked changes need it: ${addedNames.join(", ")}.`)}</p>}
    </div>
  );
}

/** Signed out (or the sign-in expired): why there is nothing to publish, and the sign-in right here. */
function SignInCard({ account, onAccountChange }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function signIn() {
    setBusy(true);
    try { const r = await call("account:login"); toast(r?.name ? t(`Přihlášeno do Plus4U jako ${r.name}.`, `Signed in to Plus4U as ${r.name}.`) : t("Přihlášeno do Plus4U.", "Signed in to Plus4U.")); }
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
