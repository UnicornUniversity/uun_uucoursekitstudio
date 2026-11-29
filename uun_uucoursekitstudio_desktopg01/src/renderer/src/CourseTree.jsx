// The course in the sidebar: settings and rules, blocks → topics → lessons (order of uuCourseKit), tests; rows look like the
// dashboard navigation of uu5Mock Studio.
import React from "react";
import { useState } from "uu5g05";
import { lsiText } from "./api.js";
import { t as tr } from "./i18n.js";
import { Ico } from "./ui.jsx";

function Row({ depth, label, meta, open, onToggle, active, onClick, icon, noted }) {
  return (
    <button
      type="button"
      role="treeitem"
      aria-expanded={onToggle ? open : undefined}
      aria-selected={active}
      className={`ct-row l${depth}${active ? " on" : ""}`}
      style={{ paddingLeft: 8 + depth * 14 }}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === "ArrowRight" && onToggle && !open) onToggle(); if (e.key === "ArrowLeft" && onToggle && open) onToggle(); }}
    >
      <span className="ct-tw" onClick={(e) => { if (onToggle) { e.stopPropagation(); onToggle(); } }}>{onToggle ? <Ico name={open ? "chevD" : "chevR"} /> : icon ? <Ico name={icon} /> : null}</span>
      <span className="ct-label">{label}</span>
      {noted && <span className="ct-note" title={tr(`Komentář pro agenta: ${noted}`, `Comment for the agent: ${noted}`)}>💬</span>}
      {meta != null && <span className="ct-n">{meta}</span>}
    </button>
  );
}

const ITEM_KIND = (it) => (it.type === "knowledgeCard" ? tr("ZK", "KC") : it.qtype ?? "?");

export default function CourseTree({ notes = {}, tree, tests = [], selected, item, onSelect, onSelectItem, lang, onAddBlock }) {
  const [closed, setClosed] = useState({});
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
            <Row depth={0} label={lsiText(b.name, lang) || tr("(bez názvu)", "(untitled)")} open={!closed[bk]} onToggle={() => toggle(bk)} active={sel(bk)} onClick={() => onSelect(bk)} noted={notes[bk]?.note} />
            {!closed[bk] && b.topics.map((t) => {
              const tk = `topic/${t.oid}`;
              return (
                <div key={tk}>
                  <Row depth={1} label={lsiText(t.name, lang) || tr("(bez názvu)", "(untitled)")} open={!closed[tk]} onToggle={() => toggle(tk)} active={sel(tk)} onClick={() => onSelect(tk)} noted={notes[tk]?.note} />
                  {!closed[tk] && t.lessons.map((l) => {
                    const lk = `lesson/${l.oid}`, items = l.items ?? [];
                    return (
                      <div key={lk}>
                        <Row depth={2} label={lsiText(l.name, lang) || tr("(bez názvu)", "(untitled)")} meta={items.length} open={lessonOpen(lk)} onToggle={items.length ? () => setOpenLessons((o) => ({ ...o, [lk]: !lessonOpen(lk) })) : undefined}
                          active={sel(lk) && !item} onClick={() => onSelect(lk)} noted={notes[lk]?.note} />
                        {lessonOpen(lk) && items.map((it) => {
                          const ik = `${it.type}/${it.oid}`;
                          return (
                            <button key={ik} type="button" role="treeitem" aria-selected={item === ik && selected === lk} className={`ct-row ct-item l3${item === ik && selected === lk ? " on" : ""}`} style={{ paddingLeft: 8 + 3 * 14 }} onClick={() => onSelectItem(l.oid, ik)}>
                              <span className={`ct-kind ${it.type}`}>{ITEM_KIND(it)}</span>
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
      {tests.length > 0 && <div className="ct-head">{tr("Testy", "Tests")}</div>}
      {tests.map((t) => <Row key={t.oid} depth={0} label={lsiText(t.name, lang) || tr("(bez názvu)", "(untitled)")} icon="list" active={selected === `test/${t.oid}`} onClick={() => onSelect(`test/${t.oid}`)} />)}
      {tree.missing?.length > 0 && <p className="mute" style={{ padding: "6px 10px", color: "#e0a030" }}>{tr(`Chybí ${tree.missing.length} položek struktury.`, `Missing structure items: ${tree.missing.length}.`)}</p>}
    </div>
  );
}
