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
  const [full, setFull] = useState(false); // publish everything, not only the changes (on request)
  const [partial, setPartial] = useState(false); // publish only the picked part
  const [pick, setPick] = useState([]); // the picked keys (a node picks everything under it)
  const [relayout, setRelayout] = useState(false);
  const toast = useToast();

  // the publish runs in the app, not in this panel: leaving the tab and coming back shows it still running, and its end arrives as an event
  useEffect(() => on("publish:progress", (p) => { if (!p?.dir || p.dir === dir) setProgress(p); }), [dir]);
  const only = (p = partial, k = pick) => (p ? k : null);
  const check = useCallback(async (res = resolutions, f = full, o = only()) => {
    setLoading(true); setResult(null);
    try { setPreview(await call("publish:preview", dir, res, { full: f, only: o })); } catch (e) { toast(t(`Kontrola se nepodařila: ${e.message}`, `Check failed: ${e.message}`), { err: true }); }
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
    else if (r.ok) { toast(t(`Publikováno: ${r.done} operací. Kurz je znovu stažený z uuCourseKit.`, `Published: ${plural(r.done, [], ["operation", "operations"])}. The course is downloaded again from uuCourseKit.`), { ms: 6000 }); setResolutions({}); setFull(false); setPick([]); onDone?.(); await check({}, false, partial ? [] : null); }
    else if (r.blocked) toast(t("Nejdřív rozhodněte konflikty.", "Resolve the conflicts first."), { err: true });
    else { toast(t(`Publikace se zastavila u „${r.failed.op.label}“: ${r.failed.error}`, `Publishing stopped at “${r.failed.op.label}”: ${r.failed.error}`), { err: true, ms: 9000 }); await check(resolutions); setResult(r); }
    // uuCourseKit dropped the picture of a topic: it is back as a new local picture, the next publish uploads it
    if (r.ok && r.lostPictures?.length) {
      const names = r.lostPictures.map((x) => lsiText(x.name, lang)).join(", "), back = r.lostPictures.every((x) => x.restored);
      toast(back ? t(`uuCourseKit při publikaci odpojil obrázek témat: ${names}. Studio je obnovilo ze zálohy, nahrají se další publikací.`, `uuCourseKit dropped the picture of topics when publishing: ${names}. Studio restored them from its copy; the next publish uploads them.`)
        : t(`uuCourseKit při publikaci odpojil obrázek témat: ${names}. Některé se nepodařilo obnovit, nastavte je znovu.`, `uuCourseKit dropped the picture of topics when publishing: ${names}. Some could not be restored; set them again.`), { err: !back, ms: 12000 });
    }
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
    try { await call("publish:run", dir, resolutions, { full, only: only() }); } catch (e) { if (!doneSeen.current) { setRunning(false); setProgress(null); toast(t(`Publikace se nepodařila: ${e.message}`, `Publishing failed: ${e.message}`), { err: true }); } }
  }


  const toggleFull = (f) => { setFull(f); check(resolutions, f); };
  const togglePartial = (p) => { setPartial(p); check(resolutions, full, only(p)); };
  const setPicked = (keys) => { setPick(keys); check(resolutions, full, keys); };
  /** Every card and question in the look of uuCourseKit courses (Section + RichText Block, font sizes by the rules); undo takes it back. */
  async function applyLayout() {
    setRelayout(false);
    try {
      const r = await call("course:mutate", dir, "applyLayoutAll");
      toast(r.result ? t(`Vzhled sjednocen u ${r.result} kartiček a otázek. Zpět vrátí změnu.`, `Look unified for ${plural(r.result, [], ["card or question", "cards and questions"])}. Undo takes it back.`) : t("Všechny kartičky a otázky už mají sjednocený vzhled.", "All cards and questions already have the unified look."), { ms: 6000 });
      onDone?.(); await check();
    } catch (e) { toast(e.message, { err: true }); }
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
      <div className="cv-card pub-opts">
        <label className="ef-toggle">
          <input type="checkbox" className="st-tog" checked={full} disabled={loading || running} onChange={(e) => toggleFull(e.target.checked)} />
          <span><span className="ef-label">{t("Publikovat vše, nejen změny", "Publish everything, not only the changes")}</span>
            <span className="ef-help">{t("Pošle do uuCourseKit znovu všechny bloky, témata, lekce, kartičky, otázky a testy. Změny jen v uuCourseKit se nepřepíšou.", "Sends every block, topic, lesson, card, question and test to uuCourseKit again. Changes made only in uuCourseKit are not overwritten.")}</span></span>
        </label>
        <label className="ef-toggle">
          <input type="checkbox" className="st-tog" checked={partial} disabled={loading || running} onChange={(e) => togglePartial(e.target.checked)} />
          <span><span className="ef-label">{t("Publikovat jen vybrané", "Publish only what you pick")}</span>
            <span className="ef-help">{t("Vyberte bloky, témata, lekce, kartičky, otázky nebo testy. Co vybrané potřebuje (např. novou lekci nové otázky), se přidá samo. Ostatní změny zůstanou nepublikované.", "Pick blocks, topics, lessons, cards, questions or tests. What they need (e.g. the new lesson of a new question) is added by itself. The other changes stay unpublished.")}</span></span>
        </label>
        <button type="button" disabled={loading || running} onClick={() => setRelayout(true)} title={t("Kartička: zadání 28 px tučně na střed, řešení 15 px. Otázka: zadání 18–24 px podle délky na střed, odpovědi 15 px.", "Card: task 28 px bold centred, solution 15 px. Question: task 18–24 px by its length centred, answers 15 px.")}>{t("Sjednotit vzhled kartiček a otázek", "Unify the look of cards and questions")}</button>
      </div>
      {relayout && <Confirm title={t("Sjednotit vzhled kartiček a otázek?", "Unify the look of cards and questions?")} okText={t("Sjednotit", "Unify")} onCancel={() => setRelayout(false)} onOk={applyLayout}
        detail={t("Texty kartiček a otázek celého kurzu se obalí do Uu5Bricks.Section a Uu5RichTextBricks.Block: zadání kartičky 28 px tučně na střed, řešení 15 px; zadání otázky 18–24 px podle délky na střed, odpovědi 15 px. Otázky s mezerami (T01, T09) a texty s vlastní sekcí zůstanou. Změny se pak publikují; Zpět je vrátí.", "The texts of the cards and questions of the whole course are wrapped in Uu5Bricks.Section and Uu5RichTextBricks.Block: card task 28 px bold centred, solution 15 px; question task 18–24 px by its length centred, answers 15 px. Gap questions (T01, T09) and texts with their own section stay. The changes are then published; Undo takes them back.")} />}
      <HandOverCard dir={dir} revision={`${shareRev}:${preview?.changes?.length ?? ""}`} onReview={onReviewChanges} />
      <ShareCard dir={dir} revision={shareRev} />
      {(loading || running) && <div className="cv-progress"><span className="st run" />{running ? (progress?.step === "publish" ? `${progress.label ?? t("Publikuji", "Publishing")} (${progress.done + 1}/${progress.total})` : progress?.step === "refresh" || progress?.step === "lessons" ? t("Stahuji výsledek z uuCourseKit…", "Downloading the result from uuCourseKit…") : t("Publikuji…", "Publishing…")) : progress?.step === "lessons" ? t(`Porovnávám s uuCourseKit (${progress.done}/${progress.total})…`, `Comparing with uuCourseKit (${progress.done}/${progress.total})…`) : t("Porovnávám s uuCourseKit…", "Comparing with uuCourseKit…")}</div>}
      {result && !result.ok && result.failed && (
        <div className="cv-card cv-warn"><b>{t("Publikace se zastavila", "Publishing stopped")}</b><div>{t(`Provedeno ${result.done} z ${result.total} operací. Chyba u „${result.failed.op.label}“: ${result.failed.error}`, `Completed ${result.done} of ${result.total} operations. Error at “${result.failed.op.label}”: ${result.failed.error}`)}</div>{(result.failed.code || result.failed.errorMap) && <details className="pub-err"><summary className="mute">{t("Podrobnosti chyby z uuCourseKit", "Error details from uuCourseKit")}{result.failed.code ? `: ${result.failed.code}` : ""}</summary><pre>{JSON.stringify(result.failed.errorMap ?? { code: result.failed.code }, null, 2)}</pre></details>}<div className="mute">{t("Vytvořené položky už mají id z uuCourseKit, takže opakovaná publikace naváže. Stav před publikací je ve verzích.", "Created items already have their uuCourseKit ids, so publishing again picks up where it stopped. The state before publishing is in Versions.")}</div></div>
      )}
      {partial && preview?.tree?.length > 0 && <PickTree tree={preview.tree} pick={pick} onPick={setPicked} added={preview.added ?? []} lang={lang} disabled={loading || running} />}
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
            const sel = preview.selected ? new Set(preview.selected) : null, changes = sel ? preview.changes.filter((c) => sel.has(c.key)) : preview.changes;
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
        <span className="pub-all"><button type="button" disabled={disabled} onClick={() => onPick(all)}>{t("Vybrat vše", "Pick all")}</button><button type="button" disabled={disabled || !pick.length} onClick={() => onPick([])}>{t("Zrušit výběr", "Clear")}</button></span>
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
