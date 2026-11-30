// The course in the sidebar: settings and rules, blocks → topics → lessons (order of uuCourseKit), tests; rows look like the
// dashboard navigation of uu5Mock Studio.
import React from "react";
import { useState } from "uu5g05";
import { lsiText } from "./api.js";
import { t as tr } from "./i18n.js";
import { Ico } from "./ui.jsx";
import { StateDot, StateMenu } from "./states.jsx";
import { AddTestMenu } from "./TestSlots.jsx";

function Row({ depth, label, meta, badge, open, onToggle, active, onClick, icon, noted, state, onMenu }) {
  return (
    <button
      type="button"
      role="treeitem"
      aria-expanded={onToggle ? open : undefined}
      aria-selected={active}
      className={`ct-row l${depth}${active ? " on" : ""}`}
      style={{ paddingLeft: 8 + depth * 14 }}
      onClick={onClick}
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

const ITEM_KIND = (it) => (it.type === "knowledgeCard" ? tr("ZK", "KC") : it.qtype ?? "?");

const KIND = { checkpoint: tr("Checkpoint", "Checkpoint"), finalTest: tr("Závěrečný test", "Final test"), trialTest: tr("Zkušební test", "Trial test"), exam: tr("Zkouška", "Exam"), other: tr("Test", "Test") };

export default function CourseTree({ notes = {}, course = null, tree, tests = [], testIssues = {}, selected, item, onSelect, onSelectItem, lang, onAddBlock, onAddTest, onOpenTests, onSetState }) {
  const [closed, setClosed] = useState({});
  const testRow = (te, depth) => {
    const tk = `test/${te.oid}`, bad = (testIssues[te.oid] ?? []).some((x) => x.severity === "error");
    const block = te.kind === "checkpoint" ? tree.blocks.find((b) => b.oid === te.blockOid) : null;
    return <Row key={tk} depth={depth} label={<><span className={`ct-tk ${te.kind}`}>{KIND[te.kind]}</span>{lsiText(te.name, lang) || tr("(bez názvu)", "(untitled)")}{block && <span className="ct-sub"> · {lsiText(block.name, lang)}</span>}{bad && <span className="ct-bad" title={tr("Test má chyby v nastavení", "The test has errors in its settings")}>!</span>}</>} icon={te.hideTest ? "hidden" : "check"} active={selected === tk} onClick={() => onSelect(tk)} state={te.state ?? null} onMenu={menuFor(tk, te, 0)} />;
  };
  const [menu, setMenu] = useState(null); // the state menu at the mouse (right click)
  /** Right click on a row: the state of the entity, or of it with all under it. */
  const menuFor = (key, node, count) => onSetState ? (e) => setMenu({ x: e.clientX, y: e.clientY, key, state: node.state ?? "initial", name: lsiText(node.name, lang) || tr("(bez názvu)", "(untitled)"), count }) : undefined;
  const under = { block: (b) => b.topics.reduce((a, t) => a + 1 + under.topic(t), 0), topic: (t) => t.lessons.reduce((a, l) => a + 1 + (l.items?.length ?? 0), 0) };
  const [openLessons, setOpenLessons] = useState({}); // lessons show their items when opened (and always the selected one)
  const toggle = (key) => setClosed((c) => ({ ...c, [key]: !c[key] }));
  const lessonOpen = (lk) => openLessons[lk] ?? selected === lk;
  const sel = (key) => selected === key || (selected?.startsWith?.("lesson-item:") && selected.split(":")[1] === key);
  return (
    <div role="tree" aria-label={tr("Struktura kurzu", "Course structure")}>
      <Row depth={0} label={tr("Nastavení kurzu", "Course settings")} icon="settings" active={selected === "course"} onClick={() => onSelect("course")} />
      <Row depth={0} label={tr("Pravidla kurzu", "Course rules")} icon="book" active={selected === "rules"} onClick={() => onSelect("rules")} />
      <div className="ct-head">{tr("Struktura", "Structure")}</div>
      {tree.blocks.map((b) => {
        const bk = `block/${b.oid}`;
        return (
          <div key={bk}>
            <Row depth={0} label={lsiText(b.name, lang) || tr("(bez názvu)", "(untitled)")} badge={(() => { const cp = tests.find((te) => te.kind === "checkpoint" && te.blockOid === b.oid); return <span className={`ct-cp${cp ? " on" : ""}`} title={cp ? tr(`Checkpoint: ${lsiText(cp.name, lang)}`, `Checkpoint: ${lsiText(cp.name, lang)}`) : tr("Blok nemá checkpoint", "The block has no checkpoint")}>{cp ? "CP ✓" : "CP –"}</span>; })()} open={!closed[bk]} onToggle={() => toggle(bk)} active={sel(bk)} onClick={() => onSelect(bk)} noted={notes[bk]?.note} state={b.state ?? null} onMenu={menuFor(bk, b, under.block(b))} />
            {!closed[bk] && b.topics.map((t) => {
              const tk = `topic/${t.oid}`;
              return (
                <div key={tk}>
                  <Row depth={1} label={lsiText(t.name, lang) || tr("(bez názvu)", "(untitled)")} open={!closed[tk]} onToggle={() => toggle(tk)} active={sel(tk)} onClick={() => onSelect(tk)} noted={notes[tk]?.note} state={t.state ?? null} onMenu={menuFor(tk, t, under.topic(t))} />
                  {!closed[tk] && t.lessons.map((l) => {
                    const lk = `lesson/${l.oid}`, items = l.items ?? [];
                    return (
                      <div key={lk}>
                        <Row depth={2} label={lsiText(l.name, lang) || tr("(bez názvu)", "(untitled)")} meta={items.length} open={lessonOpen(lk)} onToggle={items.length ? () => setOpenLessons((o) => ({ ...o, [lk]: !lessonOpen(lk) })) : undefined}
                          active={sel(lk) && !item} onClick={() => onSelect(lk)} noted={notes[lk]?.note} state={l.state ?? null} onMenu={menuFor(lk, l, items.length)} />
                        {lessonOpen(lk) && items.map((it) => {
                          const ik = `${it.type}/${it.oid}`;
                          return (
                            <button key={ik} type="button" role="treeitem" aria-selected={item === ik && selected === lk} className={`ct-row ct-item l3${item === ik && selected === lk ? " on" : ""}`} style={{ paddingLeft: 8 + 3 * 14 }} onClick={() => onSelectItem(l.oid, ik)} onContextMenu={onSetState ? (e) => { e.preventDefault(); menuFor(ik, it, 0)(e); } : undefined}>
                              <StateDot state={it.state} size={7} />
                              <span className={`ct-kind ${it.type}`}>{ITEM_KIND(it)}</span>{it.hidden && <span className="ct-hid" title={tr("Skrytá otázka – jen v testech", "Hidden question – tests only")}><Ico name="hidden" /></span>}
                              <span className="ct-label">{lsiText(it.name, lang) || tr("(bez názvu)", "(untitled)")}</span>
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
      <button type="button" className="ct-row ct-add" onClick={onAddBlock}><span className="ct-tw"><Ico name="plus" /></span><span className="ct-label">{tr("Přidat blok", "Add block")}</span></button>
      <div className="ct-head ct-headlink">{onOpenTests ? <button type="button" className="link" onClick={onOpenTests} title={tr("Přehled všech testů kurzu", "Overview of all tests of the course")}>{tr(`Testy (${tests.length})`, `Tests (${tests.length})`)}</button> : tr("Testy", "Tests")}</div>
      {tests.length === 0 && <p className="mute ct-empty">{tr("Kurz zatím nemá žádný test.", "The course has no test yet.")}</p>}
      {tests.map((te) => testRow(te, 0))}
      {onAddTest && course && <div className="ct-addwrap"><AddTestMenu course={course} lang={lang} onAddTest={onAddTest} className="ct-atm" /></div>}
      {menu && <StateMenu at={menu} onPick={(state, withContent) => onSetState([menu.key], state, { withContent })} onClose={() => setMenu(null)} />}
      {tree.missing?.length > 0 && <p className="mute" style={{ padding: "6px 10px", color: "#e0a030" }}>{tr(`Chybí ${tree.missing.length} položek struktury.`, `Missing structure items: ${tree.missing.length}.`)}</p>}
    </div>
  );
}
