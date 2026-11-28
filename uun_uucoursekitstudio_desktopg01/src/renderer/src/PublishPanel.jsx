// Publish: what changed here and in uuCourseKit since the last download, the conflicts to decide, the calls that will be made, and the
// publish itself with its progress. Nothing is written to uuCourseKit until the author confirms.
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, on, lsiText, KIND_LABEL } from "./api.js";
import { Ico, Confirm, useToast } from "./ui.jsx";

const GROUPS = [
  ["create", "Nové – vytvoří se v uuCourseKit"],
  ["update", "Změněné – uloží se do uuCourseKit"],
  ["delete", "Smazané – smažou se v uuCourseKit"],
  ["conflict", "Konflikty – změněno tady i v uuCourseKit"],
  ["incoming", "Změny v uuCourseKit – stáhnou se po publikaci"],
  ["remoteDeleted", "Smazané v uuCourseKit"],
];

export default function PublishPanel({ dir, lang, account, onDone }) {
  const [preview, setPreview] = useState(null);
  const [resolutions, setResolutions] = useState({});
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState(null);
  const toast = useToast();

  useEffect(() => on("publish:progress", (p) => setProgress(p)), []);
  const check = useCallback(async (res = resolutions) => {
    setLoading(true); setResult(null);
    try { setPreview(await call("publish:preview", dir, res)); } catch (e) { toast(`Kontrola se nepodařila: ${e.message}`, { err: true }); }
    finally { setLoading(false); setProgress(null); }
  }, [dir, resolutions, toast]);
  useEffect(() => { if (account?.signedIn) check({}); }, [dir, account?.signedIn]);

  const decide = (key, v) => { const r = { ...resolutions, [key]: v }; setResolutions(r); check(r); };
  async function run() {
    setConfirm(false); setRunning(true);
    try {
      const r = await call("publish:run", dir, resolutions);
      setResult(r);
      if (r.ok && r.nothing) toast("Není co publikovat.");
      else if (r.ok) { toast(`Publikováno: ${r.done} operací. Kurz je znovu stažený z uuCourseKit.`, { ms: 6000 }); setResolutions({}); onDone?.(); await check({}); }
      else if (r.blocked) toast("Nejdřív rozhodněte konflikty.", { err: true });
      else toast(`Publikace se zastavila u „${r.failed.op.label}“: ${r.failed.error}`, { err: true, ms: 9000 });
    } catch (e) { toast(`Publikace se nepodařila: ${e.message}`, { err: true }); }
    finally { setRunning(false); setProgress(null); }
  }

  if (!account?.signedIn) return <div className="cv-card">Pro publikaci se přihlaste do Plus4U.</div>;
  const changes = preview?.changes ?? [];
  const toSend = preview?.ops?.length ?? 0;
  return (
    <>
      <div className="ed-head">
        <h2 className="cv-h2">Publikace do uuCourseKit</h2><span className="grow" />
        <button type="button" disabled={loading || running} onClick={() => check()}><Ico name="sync" />Zkontrolovat znovu</button>
        <button type="button" className="primary" disabled={loading || running || !toSend || preview?.blocked?.length > 0} onClick={() => setConfirm(true)}>{running ? "Publikuji…" : `Publikovat${toSend ? ` (${toSend})` : ""}`}</button>
      </div>
      {preview?.target && <p className="mute" style={{ margin: 0, fontSize: 12 }}>Cíl: větev {preview.target.bid} kurzu {preview.target.awid}. Před publikací se uloží verze „Před publikací“.</p>}
      {(loading || running) && <div className="cv-progress"><span className="st run" />{running ? (progress?.step === "publish" ? `${progress.label ?? "Publikuji"} (${progress.done + 1}/${progress.total})` : progress?.step === "refresh" || progress?.step === "lessons" ? "Stahuji výsledek z uuCourseKit…" : "Publikuji…") : progress?.step === "lessons" ? `Porovnávám s uuCourseKit (${progress.done}/${progress.total})…` : "Porovnávám s uuCourseKit…"}</div>}
      {result && !result.ok && result.failed && (
        <div className="cv-card cv-warn"><b>Publikace se zastavila</b><div>Provedeno {result.done} z {result.total} operací. Chyba u „{result.failed.op.label}“: {result.failed.error}</div><div className="mute">Vytvořené položky už mají id z uuCourseKit, takže opakovaná publikace naváže. Stav před publikací je ve verzích.</div></div>
      )}
      {preview && !loading && changes.length === 0 && <div className="cv-card">Kurz je stejný jako v uuCourseKit. Není co publikovat.</div>}
      {preview && GROUPS.map(([status, title]) => {
        const items = changes.filter((c) => c.status === status);
        if (!items.length) return null;
        return (
          <div key={status} className={`cv-card pub-group ${status}`}>
            <b>{title} ({items.length})</b>
            {items.map((c) => (
              <div key={c.key} className="pub-row">
                <span className="li-kind">{KIND_LABEL[c.kind] ?? c.kind}</span>
                <span className="grow">{lsiText(c.name, lang) || c.oid || "Nastavení kurzu"}{c.fields?.length ? <span className="mute"> · {c.fields.slice(0, 5).join(", ")}{c.fields.length > 5 ? "…" : ""}</span> : null}</span>
                {(status === "conflict" || status === "remoteDeleted") && (
                  <span className="ef-seg" role="radiogroup" aria-label="Která verze platí">
                    {[["mine", status === "remoteDeleted" ? "Obnovit moji" : "Moje"], ["theirs", status === "remoteDeleted" ? "Smazat" : "Z uuCourseKit"]].map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={resolutions[c.key] === v} onClick={() => decide(c.key, v)}>{l}</button>)}
                  </span>
                )}
              </div>
            ))}
          </div>
        );
      })}
      {preview?.warnings?.length > 0 && <div className="cv-card cv-warn"><b>Upozornění</b>{preview.warnings.map((w, i) => <div key={i} className="mute">{w.message}</div>)}</div>}
      {preview?.blocked?.length > 0 && <div className="cv-card cv-warn"><b>Rozhodněte {preview.blocked.length} konfliktů</b><div className="mute">U každého zvolte, jestli platí vaše verze, nebo verze z uuCourseKit. Vaše verze zůstane i ve verzi „Před publikací“.</div></div>}
      {toSend > 0 && (
        <details className="cv-card">
          <summary className="mute" style={{ cursor: "pointer" }}>Operace v uuCourseKit ({toSend})</summary>
          <ol className="pub-ops">{preview.ops.map((o) => <li key={o.id}><span>{o.label}</span> <code className="mute">{o.cmd}</code></li>)}</ol>
        </details>
      )}
      {confirm && (
        <Confirm title="Publikovat do uuCourseKit?" okText={`Publikovat (${toSend})`} onCancel={() => setConfirm(false)} onOk={run}
          detail={`Do větve ${preview.target.bid} se zapíše ${toSend} operací (${changes.filter((c) => c.status === "create").length} nových, ${changes.filter((c) => c.status === "update" || (c.status === "conflict" && resolutions[c.key] === "mine")).length} změněných, ${changes.filter((c) => c.status === "delete").length} smazaných). Smazání v uuCourseKit nejde vrátit. Potom se kurz znovu stáhne.`} />
      )}
    </>
  );
}
