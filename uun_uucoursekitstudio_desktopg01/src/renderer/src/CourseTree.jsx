// The course in the sidebar: settings and rules, blocks → topics → lessons (order of uuCourseKit), tests; rows look like the
// dashboard navigation of uu5Mock Studio.
import React from "react";
import { useState } from "uu5g05";
import { lsiText } from "./api.js";
import { t as tr } from "@uun/uustudio-ui/i18n.js";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { StateDot, StateMenu } from "@uun/uustudio-ui/states.jsx";
import { AddTestMenu } from "./TestSlots.jsx";
import { dragProps } from "./dragItem.js";

function Row({ depth, label, meta, badge, open, onToggle, active, onClick, icon, noted, state, onMenu, drag }) {
  return (
    <button
      type="button"
      role="treeitem"
      aria-expanded={onToggle ? open : undefined}
      aria-selected={active}
      className={`ct-row l${depth}${active ? " on" : ""}`}
      style={{ paddingLeft: 8 + depth * 14 }}
      onClick={onClick}
      {...(drag ? dragProps(drag) : {})}
      onContextMenu={onMenu ? (e) => { e.preventDefault(); onMenu(e); } : undefined}
      onKeyDown={(e) => { if (e.key === "ArrowRight" && onToggle && !open) onToggle(); if (e.key === "ArrowLeft" && onToggle && open) onToggle(); }}
    >
      <span className="ct-tw" onClick={(e) => { if (onToggle) { e.stopPropagation(); onToggle(); } }}>{onToggle ? <Ico name={open ? "chevD" : "chevR"} /> : icon ? <Ico name={icon} /> : null}</span>
      {state !== undefined && <StateDot state={state} />}
      <span className="ct-label">{label}</span>
      {noted && <span className="ct-note" title={tr(`Komentář pro agenta: ${noted}`, `Comment for the agent: ${noted}`)}>💬</span>}
      {badge}
      {meta != null && <span className="ct-n">{meta}</span>}
    </button>
  );
}

const ITEM_KIND = (it) => (it.type === "knowledgeCard" ? "KC" : it.qtype ?? "?");

const KIND = { checkpoint: tr("Checkpoint", "Checkpoint"), finalTest: tr("Závěrečný test", "Final test"), trialTest: tr("Zkušební test", "Trial test"), exam: tr("Zkouška", "Exam"), other: tr("Test", "Test") };

const SECTIONS_KEY = "ckstudio.treeSections";
/** The headings Structure and Tests collapse their section (remembered on this computer). */
function useSections() {
  const [shut, setShut] = useState(() => { try { return JSON.parse(localStorage.getItem(SECTIONS_KEY)) ?? {}; } catch { return {}; } });
  const toggle = (id) => setShut((s) => { const n = { ...s, [id]: !s[id] }; try { localStorage.setItem(SECTIONS_KEY, JSON.stringify(n)); } catch { /* per viewer */ } return n; });
  return [shut, toggle];
}
function SectionHead({ id, label, open, onToggle, extra = null }) {
  return (
    <div className="ct-head ct-sec">
      <button type="button" className="ct-sectg" aria-expanded={open} aria-controls={`ct-sec-${id}`} title={open ? tr("Sbalit", "Collapse") : tr("Rozbalit", "Expand")} onClick={onToggle}>
        <Ico name={open ? "chevD" : "chevR"} /><span>{label}</span>
      </button>
      {extra}
    </div>
  );
}

/** The review marks of a list of item keys: { all, ok, changed }. */
const reviewOf = (keys, review) => ({ all: keys.length, ok: keys.filter((k) => review[k] === "ok").length, changed: keys.filter((k) => review[k] === "changed").length });
/** "reviewed/all" of a lesson or topic once something in it is reviewed (else the plain count), ⚠ when a reviewed item changed since. */
function ReviewMeta({ r, count }) {
  if (!r.ok && !r.changed) return count ? <span className="ct-n">{r.all}</span> : null;
  const done = r.ok === r.all;
  return (
    <span className={`ct-n ct-rvn${done ? " done" : ""}`} title={tr(`Zrevidováno ${r.ok} z ${r.all}${r.changed ? `, ${r.changed} změněno po revizi` : ""}`, `Reviewed ${r.ok} of ${r.all}${r.changed ? `, ${r.changed} changed after review` : ""}`)}>
      {r.changed > 0 && <b className="ct-rvw">⚠</b>}{done ? "✓" : `${r.ok}/${r.all}`}
    </span>
  );
}

/** What the structure shows: everything, the cards only, or the cards and questions with graphics (pictures and uuBml diagrams). */
export const TREE_FILTERS = ["all", "cards", "graphics"];
export const matchesFilter = (filter, it) => (filter === "cards" ? it.type === "knowledgeCard" : filter === "graphics" ? Boolean(it.graphics) : true);

export default function CourseTree({ filter = "all", onFilter = null, notes = {}, review = {}, onResumeReview = null, course = null, tree, tests = [], testIssues = {}, selected, item, onSelect, onSelectItem, lang, onAddBlock, onAddTest, onOpenTests, onOpenStructure, onSetState }) {
  const [closed, setClosed] = useState({});
  const [shut, toggleSection] = useSections();
  const testRow = (te, depth) => {
    const tk = `test/${te.oid}`, bad = (testIssues[te.oid] ?? []).some((x) => x.severity === "error");
    const block = te.kind === "checkpoint" ? tree.blocks.find((b) => b.oid === te.blockOid) : null;
    return <Row key={tk} depth={depth} label={<><span className={`ct-tk ${te.kind}`}>{KIND[te.kind]}</span>{lsiText(te.name, lang) || tr("(bez názvu)", "(untitled)")}{block && <span className="ct-sub"> · {lsiText(block.name, lang)}</span>}{bad && <span className="ct-bad" title={tr("Test má chyby v nastavení", "The test has errors in its settings")}>!</span>}</>} icon={te.kind === "exam" ? "hidden" : "check"} active={selected === tk} onClick={() => onSelect(tk)} drag={{ key: tk, kind: KIND[te.kind] ?? "Test", name: lsiText(te.name, lang), ...(block ? { where: tr(`blok ${lsiText(block.name, lang)}`, `block ${lsiText(block.name, lang)}`) } : {}) }} state={te.state ?? null} onMenu={menuFor(tk, te, 0)} />;
  };
  const [menu, setMenu] = useState(null); // the state menu at the mouse (right click)
  /** Right click on a row: the state of the entity, or of it with all under it. */
  const menuFor = (key, node, count) => onSetState ? (e) => setMenu({ x: e.clientX, y: e.clientY, key, state: node.state ?? "initial", name: lsiText(node.name, lang) || tr("(bez názvu)", "(untitled)"), count }) : undefined;
  const under = { block: (b) => b.topics.reduce((a, t) => a + 1 + under.topic(t), 0), topic: (t) => t.lessons.reduce((a, l) => a + 1 + (l.items?.length ?? 0), 0) };
  const [openLessons, setOpenLessons] = useState({}); // lessons show their items when opened (and always the selected one)
  const toggle = (key) => setClosed((c) => ({ ...c, [key]: !c[key] }));
  // a filter shows the matching items of every lesson that has one (open), and hides the lessons, topics and blocks without any
  const filtered = filter !== "all";
  const shownItems = (l) => (l.items ?? []).filter((it) => matchesFilter(filter, it));
  const lessonOpen = (lk) => filtered || (openLessons[lk] ?? selected === lk);
  const allTreeItems = tree.blocks.flatMap((b) => b.topics.flatMap((t) => t.lessons.flatMap((l) => l.items ?? [])));
  const countOf = (f) => new Set(allTreeItems.filter((it) => matchesFilter(f, it)).map((it) => `${it.type}/${it.oid}`)).size;
  const itemKeysOf = (l) => (l.items ?? []).map((it) => `${it.type}/${it.oid}`);
  const allItems = tree.blocks.flatMap((b) => b.topics.flatMap((t) => t.lessons.flatMap(itemKeysOf)));
  const total = reviewOf(allItems, review);
  const sel = (key) => selected === key || (selected?.startsWith?.("lesson-item:") && selected.split(":")[1] === key);
  return (
    <div role="tree" aria-label={tr("Struktura kurzu", "Course structure")}>
      <Row depth={0} label={tr("Nastavení kurzu", "Course settings")} icon="settings" active={selected === "course"} onClick={() => onSelect("course")} />
      <Row depth={0} label={tr("Pravidla kurzu", "Course rules")} icon="book" active={selected === "rules"} onClick={() => onSelect("rules")} />
      <SectionHead id="structure" label={tr("Struktura", "Structure")} open={!shut.structure} onToggle={() => toggleSection("structure")}
        extra={onOpenStructure ? <button type="button" className="link ct-secopen" onClick={onOpenStructure} title={tr("Průchod kurzem: bloky, checkpointy a závěrečný test", "The course from start to end: blocks, checkpoints and the final test")}>{tr("Průchod", "Walk-through")}</button> : null} />
      {!shut.structure && <div id="ct-sec-structure">
      {onFilter && (
        <div className="ef-seg ct-filter" role="radiogroup" aria-label={tr("Co strom ukazuje", "What the tree shows")}>
          {[["all", tr("Vše", "All"), tr("Celá struktura kurzu", "The whole course structure")],
            ["cards", tr("Kartičky", "Cards"), tr("Jen kartičky; ⌥↑ / ⌥↓ v editoru jde po nich přes celý kurz", "Cards only; ⌥↑ / ⌥↓ in the editor goes through them across the course")],
            ["graphics", tr("Grafika", "Graphics"), tr("Kartičky a otázky s obrázkem nebo diagramem uuBml; ⌥↑ / ⌥↓ v editoru jde po nich přes celý kurz", "Cards and questions with a picture or a uuBml diagram; ⌥↑ / ⌥↓ in the editor goes through them across the course")]].map(([f, l, title]) => (
            <button key={f} type="button" role="radio" aria-checked={filter === f} onClick={() => onFilter(f)} title={title}>{l}{f !== "all" && <small>{countOf(f)}</small>}</button>
          ))}
        </div>
      )}
      {filtered && countOf(filter) === 0 && <p className="mute ct-empty">{filter === "cards" ? tr("Kurz zatím nemá žádnou kartičku.", "The course has no card yet.") : tr("Žádná kartička ani otázka nemá obrázek ani diagram uuBml.", "No card or question has a picture or a uuBml diagram.")}</p>}
      {onResumeReview && total.all > 0 && (
        <button type="button" className="ct-row ct-resume" onClick={onResumeReview} title={tr("Otevřít náhled v režimu Revidovat u další nezrevidované položky od místa, kde jste skončili", "Open the preview in Review mode at the next unreviewed item from where you stopped")}>
          <span className="ct-tw"><Ico name="eye" /></span>
          <span className="ct-label">{total.ok === 0 ? tr("Začít revizi", "Start review") : total.ok === total.all && !total.changed ? tr("Revize hotová", "Review done") : tr("Pokračovat v revizi", "Continue review")}</span>
          <span className="ct-rvbar" aria-hidden="true"><i style={{ width: `${(100 * total.ok) / total.all}%` }} /></span>
          <span className="ct-n">{total.ok}/{total.all}</span>
        </button>
      )}
      {tree.blocks.map((b) => {
        const bk = `block/${b.oid}`;
        if (filtered && !b.topics.some((t) => t.lessons.some((l) => shownItems(l).length))) return null;
        return (
          <div key={bk}>
            <Row depth={0} label={lsiText(b.name, lang) || tr("(bez názvu)", "(untitled)")} badge={(() => { const cp = tests.find((te) => te.kind === "checkpoint" && te.blockOid === b.oid); return <span className={`ct-cp${cp ? " on" : ""}`} title={cp ? tr(`Checkpoint: ${lsiText(cp.name, lang)}`, `Checkpoint: ${lsiText(cp.name, lang)}`) : tr("Blok nemá checkpoint", "The block has no checkpoint")}>{cp ? "CP ✓" : "CP –"}</span>; })()} open={!closed[bk]} onToggle={() => toggle(bk)} active={sel(bk)} onClick={() => onSelect(bk)} drag={{ key: bk, kind: tr("Blok", "Block"), name: lsiText(b.name, lang) }} noted={notes[bk]?.note} state={b.state ?? null} onMenu={menuFor(bk, b, under.block(b))} />
            {!closed[bk] && b.topics.map((t) => {
              const tk = `topic/${t.oid}`;
              if (filtered && !t.lessons.some((l) => shownItems(l).length)) return null;
              return (
                <div key={tk}>
                  <Row depth={1} label={lsiText(t.name, lang) || tr("(bez názvu)", "(untitled)")} badge={<ReviewMeta r={reviewOf(t.lessons.flatMap(itemKeysOf), review)} />} open={!closed[tk]} onToggle={() => toggle(tk)} active={sel(tk)} onClick={() => onSelect(tk)} drag={{ key: tk, kind: tr("Téma", "Topic"), name: lsiText(t.name, lang), where: tr(`blok ${lsiText(b.name, lang)}`, `block ${lsiText(b.name, lang)}`) }} noted={notes[tk]?.note} state={t.state ?? null} onMenu={menuFor(tk, t, under.topic(t))} />
                  {!closed[tk] && t.lessons.map((l) => {
                    const lk = `lesson/${l.oid}`, items = shownItems(l);
                    if (filtered && !items.length) return null;
                    return (
                      <div key={lk}>
                        <Row depth={2} label={lsiText(l.name, lang) || tr("(bez názvu)", "(untitled)")} badge={<ReviewMeta r={reviewOf(items.map((it) => `${it.type}/${it.oid}`), review)} count />} open={lessonOpen(lk)} onToggle={items.length && !filtered ? () => setOpenLessons((o) => ({ ...o, [lk]: !lessonOpen(lk) })) : undefined}
                          active={sel(lk) && !item} onClick={() => onSelect(lk)} drag={{ key: lk, kind: tr("Lekce", "Lesson"), name: lsiText(l.name, lang), where: `${lsiText(b.name, lang)} › ${lsiText(t.name, lang)}` }} noted={notes[lk]?.note} state={l.state ?? null} onMenu={menuFor(lk, l, l.items?.length ?? 0)} />
                        {lessonOpen(lk) && items.map((it) => {
                          const ik = `${it.type}/${it.oid}`;
                          return (
                            <button key={ik} type="button" role="treeitem" aria-selected={item === ik && selected === lk} className={`ct-row ct-item l3${item === ik && selected === lk ? " on" : ""}`} style={{ paddingLeft: 8 + 3 * 14 }} onClick={() => onSelectItem(l.oid, ik)} {...dragProps({ key: ik, kind: it.type === "knowledgeCard" ? tr("Kartička", "Card") : tr(`Otázka ${it.qtype ?? ""}`.trim(), `Question ${it.qtype ?? ""}`.trim()), name: lsiText(it.name, lang), where: tr(`lekce ${lsiText(l.name, lang)}`, `lesson ${lsiText(l.name, lang)}`) })} onContextMenu={onSetState ? (e) => { e.preventDefault(); menuFor(ik, it, 0)(e); } : undefined}>
                              <StateDot state={it.state} size={7} />
                              <span className={`ct-kind ${it.type}`}>{ITEM_KIND(it)}</span>{it.hidden && <span className="ct-hid" title={tr("Skrytá otázka – jen v testech", "Hidden question – tests only")}><Ico name="hidden" /></span>}
                              <span className="ct-label">{lsiText(it.name, lang) || tr("(bez názvu)", "(untitled)")}</span>
                              {review[ik] === "ok" && <span className="ct-rv ok" title={tr("Zrevidováno", "Reviewed")}>✓</span>}
                              {review[ik] === "changed" && <span className="ct-rv changed" title={tr("Změněno po revizi: projděte znovu", "Changed after review: check again")}>⚠</span>}
                              {notes[ik] && <span className="ct-note" title={tr(`Komentář pro agenta: ${notes[ik].note}`, `Comment for the agent: ${notes[ik].note}`)}>💬</span>}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        );
      })}
      {!filtered && <button type="button" className="ct-row ct-add" onClick={onAddBlock}><span className="ct-tw"><Ico name="plus" /></span><span className="ct-label">{tr("Přidat blok", "Add block")}</span></button>}
      </div>}
      <SectionHead id="tests" label={tr(`Testy (${tests.length})`, `Tests (${tests.length})`)} open={!shut.tests} onToggle={() => toggleSection("tests")}
        extra={onOpenTests ? <button type="button" className="link ct-secopen" onClick={onOpenTests} title={tr("Přehled všech testů kurzu", "Overview of all tests of the course")}>{tr("Seznam", "List")}</button> : null} />
      {!shut.tests && <div id="ct-sec-tests">
      {tests.length === 0 && <p className="mute ct-empty">{tr("Kurz zatím nemá žádný test.", "The course has no test yet.")}</p>}
      {tests.map((te) => testRow(te, 0))}
      {onAddTest && course && <div className="ct-addwrap"><AddTestMenu course={course} lang={lang} onAddTest={onAddTest} className="ct-atm" row up /></div>}
      </div>}
      {menu && <StateMenu at={menu} onPick={(state, withContent) => onSetState([menu.key], state, { withContent })} onClose={() => setMenu(null)} />}
      {tree.missing?.length > 0 && <p className="mute" style={{ padding: "6px 10px", color: "#e0a030" }}>{tr(`Chybí ${tree.missing.length} položek struktury.`, `Missing structure items: ${tree.missing.length}.`)}</p>}
    </div>
  );
}
