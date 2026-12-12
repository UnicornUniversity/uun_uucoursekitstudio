// The review report on the Check tab: how far the course is reviewed (the fact review of the agent per lesson, the marks of the author,
// what changed since) and what is left to do (the findings with their comments), lesson by lesson. It travels to the other authors with
// the shared data of the branch (ShareCard): they continue on it — accept, edit the proposal, comment, pass findings to the agent.
// Exported as PDF (for an author without the app) or Markdown (copy, save) for e-mail or the agent. Also the comments of a finding and the editor of a proposed fix.
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import { AGENT_STATE, findingText, findingLabel, reportMarkdown, reportHtml } from "./reviewText.js";
import { ShareCard } from "./ShareData.jsx";
import { useNotes, setNote } from "./structureNotes.js";
import { FindingCard } from "./AuditView.jsx";

/** Share the report: export it as PDF (for an author without the app), copy it (Markdown, for e-mail or a chat) or save it as a .md file. */
function ShareMenu({ onCopy, onSave, onPdf }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!e.target.closest?.(".rr-share")) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const pick = (fn) => { setOpen(false); fn(); };
  return (
    <div className="addmenu rr-share">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><Ico name="share" />{t("Sdílet", "Share")}<Ico name="chevD" /></button>
      {open && (
        <div className="addmenu-list rr-share-list" role="menu">
          <button type="button" role="menuitem" onClick={() => pick(onPdf)}><Ico name="file" /><span><b>{t("Exportovat do PDF", "Export to PDF")}</b><span className="mute">{t("Co prošlo, nálezy a komentáře – pro autora bez této aplikace", "What passed, the findings and comments – for an author without this app")}</span></span></button>
          <button type="button" role="menuitem" onClick={() => pick(onCopy)}><Ico name="copy" /><span><b>{t("Kopírovat", "Copy")}</b><span className="mute">{t("Report jako Markdown do schránky", "The report as Markdown to the clipboard")}</span></span></button>
          <button type="button" role="menuitem" onClick={() => pick(onSave)}><Ico name="download" /><span><b>{t("Uložit jako soubor", "Save as a file")}</b><span className="mute">{t("Report jako soubor .md (Markdown)", "The report as a .md file (Markdown)")}</span></span></button>
        </div>
      )}
    </div>
  );
}

const isOpen = (f) => f.status === "open" || f.status === "stale";
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

function Meter({ label, value, total, sub, tone = "" }) {
  return (
    <div className={`rr-stat ${tone}`}>
      <div className="rr-sv"><b>{value}</b><span className="mute"> / {total}</span><span className="grow" /><span className="rr-pct">{pct(value, total)} %</span></div>
      <div className="au-pbar"><span style={{ width: `${pct(value, total)}%` }} /></div>
      <div className="rr-sl">{label}{sub ? <span className="mute"> · {sub}</span> : null}</div>
    </div>
  );
}

/** The changes waiting for a review: the unpublished ones and what the last download brought, with how many are reviewed. */
function ChangesCard({ dir, revision, onReviewChanges }) {
  const [st, setSt] = useState({});
  useEffect(() => {
    for (const scope of ["unpublished", "incoming", "taken"]) call("changes:list", dir, scope).then((d) => setSt((x) => ({ ...x, [scope]: d })), () => setSt((x) => ({ ...x, [scope]: null })));
  }, [dir, revision]);
  const rows = [["unpublished", t("Nepublikované změny", "Unpublished changes")], ["taken", t("Převzaté od kolegy", "Taken over from a colleague")], ["incoming", t("Co přišlo ze serveru", "What came from the server")]].filter(([s]) => st[s]?.counts?.total && !(s === "incoming" && st[s].seenAt));
  const seen = () => call("changes:incomingSeen", dir).then(() => setSt((x) => ({ ...x, incoming: { ...x.incoming, seenAt: new Date().toISOString() } })), () => {});
  if (!rows.length) return null;
  return (
    <section className="cv-card rr-changes">
      <h3 className="od-h">{t("Změny v kurzu", "Changes in the course")}</h3>
      {rows.map(([s, label]) => { const c = st[s].counts; return (
        <div key={s} className="rr-chrow">
          <b>{label}</b>
          <span className="mute">{t(`${plural(c.total, ["položka", "položky", "položek"], [])} · nové ${c.added} · změněné ${c.changed} · odebrané ${c.removed}`, `${c.total} items · new ${c.added} · changed ${c.changed} · removed ${c.removed}`)}</span>
          <span className="grow" />
          <span className="rr-chact">
            <button type="button" onClick={() => onReviewChanges?.(s)}>{t("Projít změny", "Browse changes")}</button>
            {s === "incoming" && <button type="button" title={t("Změny ze serveru už máte v kurzu: skryje je odsud a z řádku s větví. Seznam zůstane v okně Změny v kurzu.", "The changes from the server are already in the course: hides them here and in the branch line. The list stays in the Changes in the course window.")} onClick={seen}><Ico name="check" />{t("Beru na vědomí", "Acknowledge")}</button>}
          </span>
        </div>
      ); })}
    </section>
  );
}

export default function ReviewReport({ dir, lang, revision, names, lessonName, entities, loadEntity, onAccept, onStatus, onOpen, onAsk, onReload, onRun, onReviewChanges }) {
  const toast = useToast();
  const [r, setR] = useState(null);
  const [tick, setTick] = useState(0);
  const [filter, setFilter] = useState({ status: "open", severity: "", comments: false, changed: false });
  const [openLessons, setOpenLessons] = useState(() => new Set());
  const [sel, setSel] = useState(() => new Set());
  const [next, setNext] = useState(null); // { id, n }: the finding that opens after one was resolved; n opens it again when chosen twice
  const notes = useNotes(dir); // a comment written in the preview or on the Structure tab shows here at once
  const load = useCallback(() => call("audit:report", dir).then(setR, (e) => toast(e.message, { err: true })), [dir, toast]);
  useEffect(() => { load(); }, [load, revision, tick, notes]);
  const changed = () => { setTick((n) => n + 1); onReload?.(); };

  if (!r) return <p className="mute">{t("Připravuji report…", "Preparing the report…")}</p>;
  const T = r.totals;
  const pass = (f) => (!filter.status || (filter.status === "open" ? isOpen(f) : filter.status === "resolved" ? f.status === "accepted" || f.status === "rejected" : f.status === filter.status))
    && (!filter.severity || f.severity === filter.severity) && (!filter.comments || f.comments?.length > 0);
  const byLesson = new Map();
  for (const f of r.findings) if (pass(f)) for (const lo of f.lessonOids?.length ? f.lessonOids.slice(0, 1) : ["—"]) { if (!byLesson.has(lo)) byLesson.set(lo, []); byLesson.get(lo).push(f); }
  const rowShown = (l) => (!filter.changed || l.agent === "changed" || l.manual.changed > 0) && (!filter.comments || l.notes.length > 0 || (byLesson.get(l.oid) ?? []).length > 0);
  // the findings in the order they are shown (lessons of blocks and topics, then those outside lessons)
  const shown = [...r.blocks.flatMap((b) => b.topics.flatMap((tp) => tp.lessons.filter(rowShown).flatMap((l) => byLesson.get(l.oid) ?? []))), ...(byLesson.get("—") ?? [])];
  // after a fix is accepted or a finding closed, the next open finding in the list (or the one before, at the end) opens,
  // its lesson unfolds and it comes into view: the author goes on from one finding to the next
  const advance = (fn, when = () => true) => async (f, ...a) => {
    const todo = (x) => x.id !== f.id && isOpen(x), i = shown.findIndex((x) => x.id === f.id);
    const pick = when(...a) ? shown.slice(i + 1).find(todo) ?? shown.slice(0, Math.max(i, 0)).reverse().find(todo) : null;
    await fn(f, ...a);
    await load();
    if (!pick) return;
    const lo = pick.lessonOids?.[0] ?? "—";
    setOpenLessons((s) => (s.has(lo) ? s : new Set(s).add(lo)));
    setNext((cur) => ({ id: pick.id, n: (cur?.n ?? 0) + 1 }));
  };
  // a comment of an author on the course (preview, Structure tab): it goes to the agent with the next chat message
  const noteRow = (n) => (
    <div key={n.key} className="rr-note">
      <span className="rr-noteic" aria-hidden="true">💬</span>
      <div className="grow">
        <div className="rr-ch"><b>{n.label || n.key}</b>{n.where && <span className="mute">{n.where}</span>}<span className="mute">{n.by?.name ? `${n.by.name} · ` : ""}{n.at ? new Date(n.at).toLocaleString() : ""}</span></div>
        <div className="rr-ct">{n.note}</div>
      </div>
      <button type="button" className="quiet" title={t("Smazat komentář (vyřešeno)", "Delete the comment (solved)")} aria-label={t("Smazat komentář", "Delete the comment")} onClick={() => setNote(dir, n.key, "")}><Ico name="trash" /></button>
    </div>
  );
  const openList = r.findings.filter(isOpen);
  const picked = r.findings.filter((f) => sel.has(f.id) && isOpen(f)); // a finding resolved meanwhile drops out of the selection
  const toAgent = (list) => { if (!onAsk || !list.length) return; for (const f of list) onAsk({ label: findingLabel(f, r.names, lang), text: findingText(f) }); setSel(new Set()); toast(t(`Do chatu připojeno: ${plural(list.length, ["nález", "nálezy", "nálezů"], ["finding", "findings"])}. Napište, co s nimi, a odešlete.`, `Attached to the chat: ${plural(list.length, ["finding", "findings"], ["finding", "findings"])}. Say what to do and send.`)); };
  // the bulk "Not a problem": the selected findings leave the open list at once (the Resolved filter has them, each can be reopened)
  const rejectMany = async (list) => {
    if (!list.length) return;
    try {
      await call("audit:setStatus", dir, list.map((f) => f.id), "rejected");
      setSel(new Set()); changed();
      toast(t(`Označeno „Není to chyba“: ${plural(list.length, ["nález", "nálezy", "nálezů"], ["finding", "findings"])}. Najdete je ve filtru Vyřešené, kde je lze znovu otevřít.`, `Marked “Not a problem”: ${plural(list.length, ["finding", "findings"], ["finding", "findings"])}. The Resolved filter has them; each can be reopened.`));
    } catch (e) { toast(e.message, { err: true }); }
  };
  // what the author sees: the open findings of the unfolded lessons and those outside lessons
  const visibleOpen = shown.filter((f) => isOpen(f) && openLessons.has(f.lessonOids?.[0] ?? "—"));
  const md = () => reportMarkdown(r, { lang });
  const copy = async () => { try { await navigator.clipboard.writeText(md()); toast(t("Report zkopírován jako Markdown.", "Report copied as Markdown.")); } catch (e) { toast(e.message, { err: true }); } };
  const save = async () => { try { const p = await call("audit:reportSave", dir, md()); if (p) toast(t(`Report uložen: ${p}`, `Report saved: ${p}`)); } catch (e) { toast(e.message, { err: true }); } };
  const pdf = async () => { try { const p = await call("audit:reportPdf", dir, reportHtml(r, { lang })); if (p) toast(t(`PDF uloženo: ${p}`, `PDF saved: ${p}`)); } catch (e) { toast(e.message, { err: true }); } };
  const toggleLesson = (oid) => setOpenLessons((s) => { const n = new Set(s); if (n.has(oid)) n.delete(oid); else n.add(oid); return n; });
  const select = (f, on) => setSel((s) => { const n = new Set(s); if (on) n.add(f.id); else n.delete(f.id); return n; });
  const chip = (on, label, count, onClick) => <button type="button" className={`fchip${on ? " on" : ""}`} aria-pressed={on} onClick={onClick}>{label}{count != null && <span className="fchip-n">{count}</span>}</button>;
  const card = (f) => (
    <FindingCard key={f.id} f={f} name={names?.[f.key] ?? r.names?.[f.key]} names={r.names} lessonName={lessonName} entity={entities[f.key]} lang={lang}
      onAccept={advance(onAccept)} onStatus={advance(onStatus, (status) => status === "rejected")} onOpen={onOpen} onAsk={onAsk ? (x) => toAgent([x]) : null} loadEntity={loadEntity} busy={false}
      dir={dir} onChanged={changed} focus={next?.id === f.id ? next.n : 0} selected={sel.has(f.id)} onSelect={isOpen(f) ? select : null} />
  );

  return (
    <>
      {onReviewChanges && <ChangesCard dir={dir} revision={`${revision}:${tick}`} onReviewChanges={onReviewChanges} />}
      <section className="cv-card rr-sum">
        <div className="rr-head">
          <h3 className="od-h">{t("Stav revize kurzu", "Review state of the course")}</h3>
          <span className="grow" />
          <ShareMenu onCopy={copy} onSave={save} onPdf={pdf} />
          {onAsk && <button type="button" className="primary" disabled={!openList.length && !picked.length} onClick={() => toAgent(picked.length ? picked : openList)} title={t("Připojí nálezy ke zprávě v chatu; napíšete, co s nimi, a odešlete", "Attaches the findings to a chat message; say what to do and send")}><Ico name="sparkle" />{picked.length ? t(`Předat agentovi (${picked.length})`, `Pass to the agent (${picked.length})`) : t(`Předat agentovi všechny otevřené (${openList.length})`, `Pass all open to the agent (${openList.length})`)}</button>}
        </div>
        <div className="rr-stats">
          <Meter label={t("lekcí zkontrolováno agentem", "lessons checked by the agent")} value={T.checked} total={T.lessons} sub={T.changed ? t(`${T.changed} změněno po kontrole`, `${T.changed} changed since`) : T.lastReviewAt ? `${t("naposledy", "last")} ${new Date(T.lastReviewAt).toLocaleDateString()}` : null} tone={T.changed ? "warn" : ""} />
          <Meter label={t("položek zrevidováno autorem", "items reviewed by an author")} value={T.manualOk} total={T.items} sub={T.manualChanged ? t(`${T.manualChanged} změněno po revizi`, `${T.manualChanged} changed since`) : null} tone={T.manualChanged ? "warn" : ""} />
          <div className="rr-stat">
            <div className="rr-sv"><b>{T.open}</b><span className="mute"> {t("otevřených", "open")}</span></div>
            <div className="rr-sl">{t(`přijato ${T.accepted} · zamítnuto ${T.rejected}`, `accepted ${T.accepted} · rejected ${T.rejected}`)}{T.comments + T.notes ? ` · 💬 ${T.comments + T.notes}` : ""}</div>
          </div>
        </div>
        {!T.checked && !T.changed && <p className="mute rr-hint">{onRun ? <>{t("Agent zatím žádnou lekci nezkontroloval. ", "The agent has not checked any lesson yet. ")}<button type="button" className="link" onClick={onRun}>{t("Spustit věcnou revizi", "Run the fact review")}</button></> : t("Agent zatím žádnou lekci nezkontroloval (bez agenta se počítají jen automatické kontroly a vaše značky revize v náhledu kurzu).", "The agent has not checked any lesson yet (without an agent only the automatic checks and your review marks in the course preview count).")}</p>}
        <ShareCard dir={dir} revision={`${revision}:${tick}:${Object.keys(notes).length}:${r.totals.comments}`} onChanged={changed} />
      </section>

      <section className="cv-card">
        <div className="au-fhead">
          <b className="au-ftitle">{t("Lekce", "Lessons")}</b>
          <div className="fchips" role="group" aria-label={t("Stav nálezů", "State of findings")}>
            {chip(filter.status === "open", t("Otevřené", "Open"), T.open, () => setFilter({ ...filter, status: "open" }))}
            {chip(filter.status === "resolved", t("Vyřešené", "Resolved"), T.accepted + T.rejected, () => setFilter({ ...filter, status: "resolved" }))}
            {chip(filter.status === "", t("Vše", "All"), null, () => setFilter({ ...filter, status: "" }))}
          </div>
          <span className="fsep" />
          <div className="fchips" role="group" aria-label={t("Závažnost", "Severity")}>
            {["error", "warning", "info"].map((k) => <React.Fragment key={k}>{chip(filter.severity === k, <><i className={`fdot ${k}`} />{{ error: t("Chyba", "Error"), warning: t("Varování", "Warning"), info: t("Informace", "Info") }[k]}</>, null, () => setFilter({ ...filter, severity: filter.severity === k ? "" : k }))}</React.Fragment>)}
          </div>
          <span className="fsep" />
          {chip(filter.comments, t("S komentářem", "With comments"), null, () => setFilter({ ...filter, comments: !filter.comments }))}
          {chip(filter.changed, t("Změněno po kontrole", "Changed since the check"), null, () => setFilter({ ...filter, changed: !filter.changed }))}
          {visibleOpen.length > 1 && <><span className="grow" /><button type="button" className="quiet sm" onClick={() => setSel((s) => { const all = visibleOpen.every((f) => s.has(f.id)), n = new Set(s); for (const f of visibleOpen) { if (all) n.delete(f.id); else n.add(f.id); } return n; })} title={t("Vybere otevřené nálezy v rozbalených lekcích", "Selects the open findings in the unfolded lessons")}>{visibleOpen.every((f) => sel.has(f.id)) ? t("Zrušit výběr zobrazených", "Deselect the shown") : t(`Vybrat zobrazené (${visibleOpen.length})`, `Select the shown (${visibleOpen.length})`)}</button></>}
        </div>
        {r.blocks.filter((b) => b.topics.some((tp) => tp.lessons.some(rowShown))).map((b) => (
          <div key={b.oid} className="rr-block">
            <div className="rr-bh">{lsiText(b.name, lang)}</div>
            {b.topics.map((tp) => tp.lessons.filter(rowShown).map((l) => {
              const list = byLesson.get(l.oid) ?? [], open = openLessons.has(l.oid);
              return (
                <div key={l.oid} className={`rr-l${open ? " open" : ""}`}>
                  <button type="button" className="rr-lh" onClick={() => toggleLesson(l.oid)} aria-expanded={open} disabled={!list.length && !l.notes.length}>
                    <Ico name={list.length || l.notes.length ? (open ? "chevD" : "chevR") : "check"} />
                    <span className="rr-ln">{lsiText(l.name, lang)}<small className="mute"> · {lsiText(tp.name, lang)}</small></span>
                    <span className="grow" />
                    <span className={`rr-ag ${l.agent}`} title={l.at ? `${AGENT_STATE[l.agent]} · ${new Date(l.at).toLocaleString()}` : AGENT_STATE[l.agent]}>{l.agent === "checked" ? "✓ " : l.agent === "changed" ? "⚠ " : "— "}{AGENT_STATE[l.agent]}</span>
                    <span className={`rr-man${l.manual.changed ? " warn" : ""}`} title={t("Karty a otázky označené autorem jako zrevidované (v náhledu kurzu)", "Cards and questions marked as reviewed by an author (in the course preview)")}>{t("autor", "author")} {l.manual.ok}/{l.manual.total}{l.manual.changed ? ` ⚠${l.manual.changed}` : ""}</span>
                    {l.notes.length + l.findings.comments > 0 && <span className="rr-ncom" title={t("Komentáře autorů", "Comments of the authors")}>💬 {l.notes.length + l.findings.comments}</span>}
                    <span className={`rr-n${l.findings.open ? " has" : ""}`} title={t("Nálezy", "Findings")}>{list.length}</span>
                  </button>
                  {open && <div className="rr-fs">{l.notes.map(noteRow)}{list.map(card)}</div>}
                </div>
              );
            }))}
          </div>
        ))}
        {r.otherNotes?.length > 0 && <div className="rr-block"><div className="rr-bh">{t("Komentáře ke kurzu, blokům a tématům", "Comments on the course, blocks and topics")}</div><div className="rr-fs">{r.otherNotes.map(noteRow)}</div></div>}
        {byLesson.get("—")?.length > 0 && <div className="rr-block"><div className="rr-bh">{t("Mimo lekce", "Outside lessons")}</div><div className="rr-fs">{byLesson.get("—").map(card)}</div></div>}
        {picked.length > 0 && (
          <div className="stv-bulk rr-bulk" role="toolbar" aria-label={t("Vybrané nálezy", "Selected findings")}>
            <b>{t(`Vybráno: ${plural(picked.length, ["nález", "nálezy", "nálezů"], ["finding", "findings"])}`, `Selected: ${plural(picked.length, ["finding", "findings"], ["finding", "findings"])}`)}</b>
            <span className="grow" />
            <button type="button" onClick={() => rejectMany(picked)} title={t("Uzavře vybrané nálezy jako „Není to chyba“ (ve filtru Vyřešené je lze znovu otevřít)", "Closes the selected findings as “Not a problem” (the Resolved filter can reopen them)")}><Ico name="check" />{t("Není chyba", "Not a problem")}</button>
            {onAsk && <button type="button" className="primary" onClick={() => toAgent(picked)} title={t("Připojí nálezy ke zprávě v chatu; napíšete, co s nimi, a odešlete", "Attaches the findings to a chat message; say what to do and send")}><Ico name="sparkle" />{t("Předat agentovi", "Pass to the agent")}</button>}
            <button type="button" className="icon" aria-label={t("Zrušit výběr", "Clear selection")} title={t("Zrušit výběr", "Clear selection")} onClick={() => setSel(new Set())}><Ico name="cross" /></button>
          </div>
        )}
      </section>
    </>
  );
}

/** The comments of a finding: who, when, what; one's own can be removed. Shared with the data of the branch. */
/** The comments of the authors on a finding. The field for a new one opens only on request (composing), so a finding without comments stays short. */
export function Comments({ dir, f, onChanged, composing = true, onCompose }) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const add = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try { await call("audit:comment", dir, f.id, text); setText(""); onCompose?.(false); onChanged?.(); } catch (e) { toast(e.message, { err: true }); } finally { setBusy(false); }
  };
  const del = async (c) => { try { await call("audit:commentDelete", dir, f.id, c.id); onChanged?.(); } catch (e) { toast(e.message, { err: true }); } };
  return (
    <div className="rr-com">
      {(f.comments ?? []).map((c) => (
        <div key={c.id} className="rr-c">
          <div className="rr-ch"><b>{c.by?.name || t("Autor bez přihlášení", "An author not signed in")}</b><span className="mute">{new Date(c.at).toLocaleString()}</span><span className="grow" /><button type="button" className="quiet" title={t("Smazat komentář", "Delete the comment")} aria-label={t("Smazat komentář", "Delete the comment")} onClick={() => del(c)}><Ico name="trash" /></button></div>
          <div className="rr-ct">{c.text}</div>
        </div>
      ))}
      {!composing ? <div><button type="button" className="link rr-reply" onClick={() => onCompose?.(true)}>{t("Přidat komentář", "Add a comment")}</button></div> : <div className="rr-cadd">
        <textarea className="field" rows={2} autoFocus={Boolean(onCompose)} value={text} placeholder={t("Komentář pro ostatní autory (co s nálezem udělat, proč…)", "A comment for the other authors (what to do with it, why…)")} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) add(); else if (e.key === "Escape" && onCompose) { setText(""); onCompose(false); } }} />
        <div className="rr-cbtns">
          {onCompose && <button type="button" className="quiet" onClick={() => { setText(""); onCompose(false); }}>{t("Zrušit", "Cancel")}</button>}
          <button type="button" className="primary" disabled={busy || !text.trim()} onClick={add} title={t("Odeslat (⌘↵)", "Send (⌘↵)")}>{t("Přidat komentář", "Add comment")}</button>
        </div>
      </div>}
    </div>
  );
}

// ---- the editor of a proposed fix: the texts of the proposal in the language of the course ----
const LSI = /^[a-z]{2}(-[a-z]{2})?$/;
const isLsi = (v) => v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length > 0 && Object.keys(v).every((k) => LSI.test(k));
const strip = (s) => String(s ?? "").replace(/^\s*<uu5string\s*\/>/, "");
const back = (orig, s) => (/^\s*<uu5string\s*\/>/.test(String(orig ?? "")) ? `<uu5string/>${s}` : s);
/** Field → [path, text] pairs the author can edit: texts of an LSI, the answers (LSI each), plain strings. Other values stay as they are. */
function textsOf(v, lang, path = []) {
  if (typeof v === "string") return [[path, strip(v), v]];
  if (isLsi(v)) { const l = lang in v ? lang : Object.keys(v)[0]; return typeof v[l] === "string" ? [[[...path, l], strip(v[l]), v[l]]] : []; }
  if (Array.isArray(v)) return v.flatMap((x, i) => textsOf(x, lang, [...path, i]));
  return [];
}
const setIn = (obj, path, val) => { if (!path.length) return val; const c = Array.isArray(obj) ? [...obj] : { ...obj }; c[path[0]] = setIn(obj?.[path[0]], path.slice(1), val); return c; };

export function ProposalEditor({ dir, f, lang, onDone }) {
  const toast = useToast();
  const [prop, setProp] = useState(f.proposal);
  const [card, setCard] = useState(f.newCard);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await call("audit:editProposal", dir, f.id, { ...(f.proposal ? { proposal: prop } : {}), ...(f.newCard ? { newCard: card } : {}) }); toast(t("Návrh upraven.", "Proposal edited.")); onDone(true); }
    catch (e) { toast(e.message, { err: true }); } finally { setBusy(false); }
  };
  return (
    <div className="rr-pe">
      {card && (
        <div className="rr-peg">
          <b>{t("Nová kartička", "New card")}</b>
          <label className="ef wide"><span className="ef-label">{t("Název", "Name")}</span><input className="field" value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} /></label>
          <label className="ef wide"><span className="ef-label">{t("Líc", "Front")}</span><textarea className="field" rows={3} value={strip(card.task)} onChange={(e) => setCard({ ...card, task: back(f.newCard.task, e.target.value) })} /></label>
          <label className="ef wide"><span className="ef-label">{t("Rub", "Back")}</span><textarea className="field" rows={4} value={strip(card.solution)} onChange={(e) => setCard({ ...card, solution: back(f.newCard.solution, e.target.value) })} /></label>
        </div>
      )}
      {prop && (
        <div className="rr-peg">
          <b>{t("Úprava položky", "Change of the item")}</b>
          {Object.entries(prop).map(([k, v]) => {
            const texts = textsOf(v, lang);
            if (!texts.length) return <div key={k} className="mute rr-pek">{k}: {t("nelze upravit zde (zůstane, jak ho agent navrhl)", "cannot be edited here (stays as the agent proposed)")}</div>;
            return texts.map(([p, txt, orig]) => (
              <label key={`${k}.${p.join(".")}`} className="ef wide"><span className="ef-label">{k}{p.length ? ` ${p.filter((x) => typeof x === "number").map((x) => x + 1).join(".")}` : ""}</span>
                <textarea className="field" rows={Math.min(6, Math.max(1, Math.ceil(txt.length / 80)))} value={txt} onChange={(e) => setProp((cur) => ({ ...cur, [k]: setIn(cur[k], p, back(orig, e.target.value)) }))} />
              </label>
            ));
          })}
        </div>
      )}
      <p className="mute rr-pek">{t("Texty jsou v zápisu uu5String (značky se zachovají). Návrh se ověří proti datovému modelu; původní návrh agenta zůstane uložený.", "The texts are uu5String (tags are kept). The proposal is checked against the data model; the agent's original proposal stays stored.")}</p>
      <div className="au-act">
        <button type="button" className="primary" disabled={busy} onClick={save}>{t("Uložit návrh", "Save proposal")}</button>
        <button type="button" onClick={() => onDone(false)}>{t("Zrušit", "Cancel")}</button>
      </div>
    </div>
  );
}
