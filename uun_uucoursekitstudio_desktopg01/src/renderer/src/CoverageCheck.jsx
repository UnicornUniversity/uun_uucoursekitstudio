// "Check coverage" on the Materials tab: the agent goes through the lessons one by one, ticks which materials each lesson is based on
// (the table of the tab) and which sections of them it teaches; then the tab lists what of the materials no lesson covers.
// It runs in the runner of the Check tab (audit:run, kind "coverage"): one check of a course at a time, the same progress and Stop.
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, on, lsiText } from "./api.js";
import { Ico, useToast, NoAgentNote } from "@uun/uustudio-ui/ui.jsx";
import { useAgentAvailable } from "@uun/uustudio-ui/agentAvailability.js";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import { ModelSelect } from "./AuditView.jsx";
import { initialModel, useDefaultModel } from "@uun/uustudio-ui/defaultModel.js";

const MODEL_KEY = "ckstudio.coverageModel";
const sameDir = (a, b) => a?.split(/[\\/]/).pop() === b?.split(/[\\/]/).pop();

/** Which units of a material count: sections with text of their own, pages with text (a page covered through its sections counts). */
const units = (sections) => sections.filter((s) => s.chars > 0);
const covered = (s) => s.lessons.length > 0 || s.viaSections;

export function useCoverage(dir, onChanged) {
  const toast = useToast();
  const [cov, setCov] = useState(null);
  const [run, setRun] = useState(null); // { runId?, index, total, lessonOid, tool, stopping }
  const reload = useCallback(() => call("sources:coverage", dir).then((c) => { setCov(c); if (c.running?.kind === "coverage") setRun((r) => r ?? { ...c.running }); }, () => {}), [dir]);
  useEffect(() => { reload(); }, [reload]);
  useEffect(() => on("audit:progress", (p) => {
    if (!sameDir(p.dir, dir)) return;
    setRun((r) => {
      if (!r || (r.runId && p.runId !== r.runId)) return r; // another check (the Check tab) runs
      if (p.end) {
        setTimeout(() => {
          reload(); onChanged?.();
          if (p.status === "failed") toast(t(`Ověření pokrytí skončilo chybou: ${p.error}`, `The coverage check failed: ${p.error}`), { err: true });
          else toast(p.status === "stopped" ? t("Ověření pokrytí zastaveno.", "Coverage check stopped.") : t("Pokrytí je ověřené.", "Coverage is checked."));
        }, 0);
        return null;
      }
      if (p.stopping) return { ...r, stopping: true };
      // a lesson was recorded: the table ticks it, and its chapter numbers and the gaps below show the new result at once (not at the end)
      if (p.coverage) setTimeout(() => { onChanged?.(); reload(); }, 0);
      return { ...r, ...(p.total != null ? { index: p.index, total: p.total, lessonOid: p.lessonOid } : {}), ...(p.tool ? { tool: p.tool } : {}) };
    });
  }), [dir, reload, onChanged, toast]);
  const start = async (model, scope = "course", onlyNew = false) => {
    try { const r = await call("audit:run", dir, { kind: "coverage", scope, model, onlyNew }); setRun({ runId: r.runId, index: 0, total: r.total }); }
    catch (e) { toast(e.message, { err: true }); }
  };
  const stop = () => { setRun((r) => (r ? { ...r, stopping: true } : r)); call("audit:stop", dir).catch(() => {}); };
  return { cov, run, start, stop, reload };
}

/** The head of the coverage card: the model, Check coverage, and while it runs the progress with Stop. */
export function CoverageRunBar({ cov, run, start, stop, lessons, tree, lang, hasText }) {
  // the scope as on the Check tab: the whole course, a block, or a topic (the results are kept per lesson, so parts add up)
  const [scope, setScope] = useState("course");
  const blocks = tree?.blocks ?? [];
  const scopes = [["course", t("Celý kurz", "Whole course")], ...blocks.flatMap((b) => [[`block/${b.oid}`, `${t("Blok", "Block")}: ${lsiText(b.name, lang)}`], ...b.topics.map((tp) => [`topic/${tp.oid}`, ` — ${lsiText(tp.name, lang)}`])])];
  const scopeOids = scope === "course" || !tree ? lessons.map((l) => l.oid)
    : blocks.flatMap((b) => b.topics.map((tp) => ({ b, tp }))).filter(({ b, tp }) => scope === `block/${b.oid}` || scope === `topic/${tp.oid}`).flatMap(({ tp }) => tp.lessons.map((l) => l.oid));
  const inScope = scopeOids.length;
  // not checked yet, or checked before a material was downloaded again: "Continue" checks only these
  const staleSet = new Set(cov?.stale?.lessons ?? []);
  const staleInScope = scopeOids.filter((oid) => staleSet.has(oid)).length;
  const left = scopeOids.filter((oid) => !cov?.lessons?.[oid] || staleSet.has(oid)).length;
  const [agents, setAgents] = useState(null);
  const [model, setModel] = useState(() => initialModel("coverageModel"));
  useDefaultModel(setModel);
  const avail = useAgentAvailable();
  useEffect(() => { if (avail?.any) call("agent:models").then(setAgents, () => setAgents([])); }, [avail?.any]);
  useEffect(() => { try { localStorage.setItem(MODEL_KEY, model); } catch { /* per viewer */ } }, [model]);
  if (!run && avail && !avail.any) return <NoAgentNote what={t("Ověření pokrytí materiály potřebuje Claude Code nebo Codex; výsledky dřívějších ověření zůstávají vidět.", "The coverage check needs Claude Code or Codex; the results of earlier checks stay visible.")} />;
  if (run) {
    const total = run.total || 0, done = Math.min(run.index ?? 0, total);
    const name = lsiText(lessons.find((l) => l.oid === run.lessonOid)?.name, lang);
    return (
      <div className="cc-live" aria-live="polite">
        <div className="cc-lmain">
          <div className="cc-lhead"><b>{t("Ověřuji pokrytí", "Checking coverage")}</b><span className="grow" /><span className="mute">{total ? t(`lekce ${Math.min(done + 1, total)} z ${total}`, `lesson ${Math.min(done + 1, total)} of ${total}`) : ""}</span></div>
          <div className="au-pbar"><span style={{ width: `${total ? Math.max(2, (done / total) * 100) : 2}%` }} /></div>
          <div className="mute cc-step">{run.stopping ? t("Zastavuji – dokončuje se rozpracovaná lekce…", "Stopping – finishing the current lesson…") : name || t("Spouštím agenta…", "Starting the agent…")}</div>
        </div>
        <button type="button" className={`au-stop${run.stopping ? " stopping" : ""}`} disabled={run.stopping} onClick={stop} title={t("Zastavit", "Stop")} aria-label={t("Zastavit ověření pokrytí", "Stop the coverage check")}>
          {run.stopping ? <span className="au-spin" aria-hidden="true" /> : <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" /></svg>}
        </button>
      </div>
    );
  }
  const last = cov?.lastRun;
  return (
    <div className="cc-run">
      <p className="mute cc-hint">{hasText
        ? t("Agent projde lekci po lekci, zaškrtne v tabulce, ze kterých materiálů vychází, a určí, které kapitoly materiálů učí. Pod tabulkou pak uvidíte, co z materiálů žádná lekce nepokrývá. Nic v kurzu nemění. Na lekci 1 požadavek na agenta. Výsledky se ukládají po lekcích, takže ověření po blocích nebo tématech se sčítají.", "The agent goes lesson by lesson, ticks in the table which materials each is based on and decides which chapters of the materials it teaches. Below the table you then see what of the materials no lesson covers. It changes nothing in the course. 1 agent request per lesson. The results are kept per lesson, so checks of blocks or topics add up.")
        : t("Ověření potřebuje text materiálu: u odkazu nejdřív stáhněte offline kopii.", "The check needs the text of a material: download the offline copy of a link first.")}
        {last && ` ${t("Naposledy", "Last run")}: ${new Date(last.at).toLocaleString()}${last.status !== "done" ? ` (${last.status})` : ""}.`}</p>
      {staleInScope > 0 && <StaleNote stale={cov.stale} count={staleInScope} />}
      <div className="cc-go">
        {blocks.length > 0 && <label className="ef cc-scope"><span className="ef-label">{t("Rozsah", "Scope")}</span><select className="field" value={scope} onChange={(e) => setScope(e.target.value)}>{scopes.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>}
        <ModelSelect value={model} onChange={setModel} agents={agents} label={t("Model", "Model")} />
        {left > 0 && left < inScope
          ? <>
            <button type="button" className="primary" disabled={!hasText} onClick={() => start(model, scope, true)} title={t("Ověří jen lekce, které ještě výsledek nemají; hotové zůstanou.", "Checks only the lessons with no result yet; the done ones stay.")}><Ico name="shield" />{t(`Pokračovat · zbývá ${plural(left, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])}`, `Continue · ${plural(left, ["lesson", "lessons"], ["lesson", "lessons"])} left`)}</button>
            <button type="button" disabled={!hasText} onClick={() => start(model, scope)} title={t("Ověří znovu všechny lekce rozsahu, i ty hotové.", "Checks all the lessons of the scope again, the done ones too.")}>{t(`Ověřit vše znovu · ${inScope}`, `Check all again · ${inScope}`)}</button>
          </>
          : <button type="button" className="primary" disabled={!hasText || !inScope} onClick={() => start(model, scope)}><Ico name="shield" />{left === 0 && inScope ? t(`Ověřit znovu · ${plural(inScope, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])}`, `Check again · ${plural(inScope, ["lesson", "lessons"], ["lesson", "lessons"])}`) : t(`Ověřit pokrytí · ${plural(inScope, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])}`, `Check coverage · ${plural(inScope, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])}`)}</button>}
      </div>
    </div>
  );
}

/** The results of some lessons are of an older text of a material (downloaded again since the check): its new chapters have no lessons. */
function StaleNote({ stale, count }) {
  const mats = (stale?.materials ?? []).map((m) => `„${m.title}“ (${new Date(m.at).toLocaleString()})`).join(", ");
  return (
    <p className="cv-warn cc-partial">{t(
      `Materiál ${mats} se změnil po ověření ${plural(count, ["lekce", "lekcí", "lekcí"], ["lesson", "lessons"])}. Jejich pokrytí je ze starší verze textu, nové kapitoly materiálu zatím žádnou lekci nemají. Ověřte je znovu („Pokračovat“).`,
      `The material ${mats} changed after ${plural(count, ["lesson was", "lessons were"], ["lesson was", "lessons were"])} checked. Their coverage is of an older text, the new chapters of the material have no lessons yet. Check them again (“Continue”).`,
    )}</p>
  );
}

/** What of the materials no lesson covers (after a coverage check), per material, grouped by page. */
export function CoverageGaps({ cov, lessons, lang }) {
  const [open, setOpen] = useState({});
  if (!cov?.lastRun || !cov.materials?.length) return null;
  const nameOf = (oid) => lsiText(lessons.find((l) => l.oid === oid)?.name, lang);
  return (
    <div className="cv-card cc-gaps">
      <b>{t("Co z materiálů kurz nepokrývá", "What of the materials the course does not cover")}</b>
      {(() => { const n = lessons.filter((l) => cov.lessons?.[l.oid]).length; return n < lessons.length && <p className="cv-warn cc-partial">{t(`Ověřeno zatím ${n} z ${lessons.length} lekcí – kapitoly může pokrývat i lekce, která ještě ověřená není.`, `${n} of ${lessons.length} lessons checked so far – a chapter may be covered by a lesson not checked yet.`)}</p>; })()}
      {(() => { const live = new Set(lessons.map((l) => l.oid)); const n = (cov.stale?.lessons ?? []).filter((oid) => live.has(oid)).length; return n > 0 && <StaleNote stale={cov.stale} count={n} />; })()}
      {cov.materials.map((m) => {
        const all = units(m.sections), miss = all.filter((s) => !covered(s));
        const pct = all.length ? Math.round(((all.length - miss.length) / all.length) * 100) : 0;
        // the uncovered sections under their page; a page with nothing covered is one line
        const groups = [];
        for (const s of miss) {
          const page = s.level === 2 ? s.title : s.page ?? "";
          let g = groups.find((x) => x.page === page);
          if (!g) groups.push((g = { page, items: [], whole: false }));
          if (s.level === 2) g.whole = !m.sections.some((x) => x.page === s.title && covered(x)); else g.items.push(s);
        }
        for (const g of groups) if (!g.whole) { const subs = m.sections.filter((x) => x.page === g.page && x.level > 2 && x.chars > 0); g.whole = subs.length > 0 && subs.every((x) => !covered(x)) && !m.sections.find((x) => x.level === 2 && x.title === g.page && covered(x)); }
        const isOpen = open[m.sourceId] ?? miss.length <= 40;
        return (
          <div key={m.sourceId} className="cc-mat">
            <button type="button" className="cc-mh" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [m.sourceId]: !isOpen }))}>
              <Ico name={isOpen ? "chevD" : "chevR"} /><span className="cc-mt">{m.title}</span><span className="grow" />
              <span className="cc-bar" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
              <span className="mute cc-pct">{t(`pokryto ${pct} % · nepokryto ${miss.length} z ${all.length}`, `${pct} % covered · ${miss.length} of ${all.length} not covered`)}</span>
            </button>
            {isOpen && (miss.length === 0 ? <p className="mute cc-none">{t("Každou kapitolu materiálu učí aspoň jedna lekce.", "Every chapter of the material is taught by at least one lesson.")}</p> : (
              <ul className="cc-list">
                {groups.map((g) => (
                  <li key={g.page}>
                    <span className="cc-page">{g.page || t("(úvod)", "(intro)")}</span>{g.whole && <span className="cc-tag">{t("celá kapitola", "whole chapter")}</span>}
                    {!g.whole && g.items.length > 0 && <ul>{g.items.map((s) => <li key={s.n}>{s.title}</li>)}</ul>}
                  </li>
                ))}
              </ul>
            ))}
          </div>
        );
      })}
      {(() => {
        const notes = lessons.map((l) => [l, cov.lessons?.[l.oid]]).filter(([, r]) => r && (!r.sourceIds?.length || r.note));
        const none = notes.filter(([, r]) => !r.sourceIds?.length);
        return none.length > 0 && (
          <div className="cc-mat">
            <b className="cc-sub">{t(`Lekce, které žádný materiál nepokrývá (${none.length})`, `Lessons no material covers (${none.length})`)}</b>
            <ul className="cc-list">{none.map(([l, r]) => <li key={l.oid}><span className="cc-page">{nameOf(l.oid)}</span>{r.note && <div className="mute">{r.note}</div>}</li>)}</ul>
          </div>
        );
      })()}
    </div>
  );
}

/**
 * The chapters of the first level of a material (its `##` headings: the top pages of a book, the `##` of a file), in order:
 * [{ title, units, covered, byLesson: Map(lessonOid → [section titles]) }]. Text before the first chapter is the intro ("").
 * `units` / `covered` count the sections with text of their own as CoverageGaps does; `byLesson` is what the coverage check
 * recorded for each lesson within the chapter.
 */
export function materialChapters(m) {
  const out = [];
  for (const s of m?.sections ?? []) {
    const title = s.level === 2 ? s.title : s.page ?? "";
    let ch = out.at(-1);
    if (!ch || ch.title !== title) out.push((ch = { title, units: 0, covered: 0, byLesson: new Map() }));
    if (s.chars > 0) { ch.units++; if (covered(s)) ch.covered++; }
    for (const oid of s.lessons) { if (!ch.byLesson.has(oid)) ch.byLesson.set(oid, []); ch.byLesson.get(oid).push(s.level === 2 ? t("(úvod kapitoly)", "(chapter intro)") : s.title); }
  }
  // a chapter with no text at all (a heading only, nothing under it) does not get a column
  return out.filter((c) => c.units > 0 || c.byLesson.size);
}

/**
 * The table "lesson × material": the tick of each material (the author's, or the agent's), and for a material with chapters the
 * chapters of its first level beside it — which of them the lesson teaches, as the last coverage check found (read-only), with a
 * row at the bottom of how much of each chapter the course covers.
 */
export function CoverageTable({ list, lessons, cov, lang, toggle }) {
  const byId = Object.fromEntries((cov?.materials ?? []).map((m) => [m.sourceId, m]));
  const chaptersOf = Object.fromEntries(list.map((s) => [s.id, materialChapters(byId[s.id])]));
  const [open, setOpen] = useState({});
  const [detail, setDetail] = useState(null); // the lesson whose note and sections are shown under its row (ⓘ or a number clicked)
  const flip = (oid) => setDetail((d) => (d === oid ? null : oid));
  // a material splits into its chapters when it has two or more; open by default unless it has very many
  const isOpen = (s) => chaptersOf[s.id].length >= 2 && (open[s.id] ?? chaptersOf[s.id].length <= 60);
  const split = list.some(isOpen);
  const checked = (oid) => Boolean(cov?.lessons?.[oid]);
  const head = (s) => (
    <span className="cov-mh">
      {chaptersOf[s.id].length >= 2 && (
        <button type="button" className="cov-tg" aria-expanded={isOpen(s)} onClick={() => setOpen((o) => ({ ...o, [s.id]: !isOpen(s) }))}
          title={isOpen(s) ? t("Skrýt kapitoly", "Hide chapters") : t(`Ukázat kapitoly (${chaptersOf[s.id].length})`, `Show chapters (${chaptersOf[s.id].length})`)}>
          <Ico name={isOpen(s) ? "chevD" : "chevR"} />
        </button>
      )}
      <span>{s.title}</span>
    </span>
  );
  return (
    <div className="cov-wrap">
      <table className="cov">
        <thead>
          <tr>
            <th className="cov-l" rowSpan={split ? 2 : 1}>{t("Lekce", "Lesson")}</th>
            {list.map((s) => isOpen(s)
              ? <th key={s.id} colSpan={1 + chaptersOf[s.id].length} className="cov-grp" title={s.title}>{head(s)}</th>
              : <th key={s.id} rowSpan={split ? 2 : 1} title={s.title}>{head(s)}</th>)}
          </tr>
          {split && (
            <tr>
              {list.filter(isOpen).map((s) => (
                <React.Fragment key={s.id}>
                  <th className="cov-all" title={t("Lekce vychází z materiálu (zaškrtnutí můžete změnit)", "The lesson is based on the material (you can change the tick)")}>{t("Materiál", "Material")}</th>
                  {chaptersOf[s.id].map((c, i) => <th key={i} className="cov-ch" title={c.title || t("(úvod)", "(intro)")}><span>{c.title || t("(úvod)", "(intro)")}</span></th>)}
                </React.Fragment>
              ))}
            </tr>
          )}
        </thead>
        <tbody>
          {lessons.map((l) => {
            const name = lsiText(l.name, lang), note = cov?.lessons?.[l.oid]?.note, shown = detail === l.oid;
            const cols = 1 + list.reduce((n, s) => n + 1 + (isOpen(s) ? chaptersOf[s.id].length : 0), 0);
            return (
              <React.Fragment key={l.oid}>
              <tr className={`${list.some((s) => (s.lessonOids ?? []).includes(l.oid)) ? "" : "uncovered"}${shown ? " cov-open" : ""}`}>
                <td className="cov-l">{name}{checked(l.oid) && (
                  <button type="button" className={`cc-note${shown ? " on" : ""}`} aria-expanded={shown} onClick={() => flip(l.oid)}
                    title={t("Co ověření pokrytí u lekce zjistilo (poznámka a oddíly materiálů)", "What the coverage check found for the lesson (note and sections of the materials)")}
                    aria-label={t(`Výsledek ověření: ${name}`, `Check result: ${name}`)}>ⓘ</button>
                )}</td>
                {list.map((s) => (
                  <React.Fragment key={s.id}>
                    <td className={isOpen(s) ? "cov-all" : undefined}><input type="checkbox" aria-label={`${name} – ${s.title}`} checked={(s.lessonOids ?? []).includes(l.oid)} onChange={(e) => toggle(l.oid, s.id, e.target.checked)} /></td>
                    {isOpen(s) && chaptersOf[s.id].map((c, i) => {
                      const secs = c.byLesson.get(l.oid);
                      return (
                        <td key={i} className={`cov-c${secs ? " on" : checked(l.oid) ? "" : " na"}`}
                          title={secs ? `${c.title || t("(úvod)", "(intro)")}\n${secs.map((x) => `· ${x}`).join("\n")}` : checked(l.oid) ? undefined : t("Lekce zatím nebyla ověřená", "The lesson has not been checked yet")}>
                          {secs ? <button type="button" className="cov-dot" onClick={() => flip(l.oid)} aria-label={t(`Lekce učí ${secs.length} ${secs.length === 1 ? "oddíl" : secs.length < 5 ? "oddíly" : "oddílů"} kapitoly ${c.title}`, `The lesson teaches ${secs.length} section${secs.length === 1 ? "" : "s"} of the chapter ${c.title}`)}>{secs.length}</button> : null}
                        </td>
                      );
                    })}
                  </React.Fragment>
                ))}
              </tr>
              {shown && (
                <tr className="cov-detail"><td colSpan={cols}>
                  {note ? <p className="cov-dnote">{note}</p> : <p className="mute cov-dnote">{t("Agent k lekci nenapsal poznámku.", "The agent wrote no note for the lesson.")}</p>}
                  {list.map((s) => {
                    const chs = chaptersOf[s.id].filter((c) => c.byLesson.has(l.oid));
                    return chs.length > 0 && (
                      <div key={s.id} className="cov-dmat"><b>{s.title}</b>
                        <ul>{chs.map((c, i) => <li key={i}><span className="cc-page">{c.title || t("(úvod)", "(intro)")}</span>: {c.byLesson.get(l.oid).join(", ")}</li>)}</ul>
                      </div>
                    );
                  })}
                  {cov?.lessons?.[l.oid]?.at && <p className="mute cov-dat">{t("Ověřeno", "Checked")} {new Date(cov.lessons[l.oid].at).toLocaleString()}</p>}
                </td></tr>
              )}
              </React.Fragment>
            );
          })}
        </tbody>
        {split && (
          <tfoot>
            <tr>
              <td className="cov-l" title={t("Kolik oddílů kapitoly učí aspoň jedna lekce", "How many sections of the chapter at least one lesson teaches")}>{t("Pokrytí kapitoly", "Chapter coverage")}</td>
              {list.map((s) => (
                <React.Fragment key={s.id}>
                  <td className={isOpen(s) ? "cov-all" : undefined}>{plural(lessons.filter((l) => (s.lessonOids ?? []).includes(l.oid)).length, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])}</td>
                  {isOpen(s) && chaptersOf[s.id].map((c, i) => {
                    const p = c.units ? Math.round((c.covered / c.units) * 100) : c.byLesson.size ? 100 : 0;
                    return <td key={i} className={`cov-p${p === 0 ? " none" : p < 100 ? " part" : ""}`} title={t(`${c.title || "(úvod)"}: pokryto ${c.covered} z ${c.units} oddílů · ${c.byLesson.size} lekcí`, `${c.title || "(intro)"}: ${c.covered} of ${c.units} sections covered · ${c.byLesson.size} lessons`)}>{p} %</td>;
                  })}
                </React.Fragment>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
