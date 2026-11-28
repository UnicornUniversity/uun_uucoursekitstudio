// Blocks → topics → lessons of the course, in the order of uuCourseKit; rows look like the dashboard navigation of uu5Mock Studio.
import React from "react";
import { useState } from "uu5g05";
import { lsiText } from "./api.js";
import { Ico } from "./ui.jsx";

function Row({ depth, label, meta, open, onToggle, active, onClick }) {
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
      <span className="ct-tw" onClick={(e) => { if (onToggle) { e.stopPropagation(); onToggle(); } }}>{onToggle && <Ico name={open ? "chevD" : "chevR"} />}</span>
      <span className="ct-label">{label}</span>
      {meta != null && <span className="ct-n">{meta}</span>}
    </button>
  );
}

export default function CourseTree({ tree, selected, onSelect }) {
  const [closed, setClosed] = useState({});
  const toggle = (key) => setClosed((c) => ({ ...c, [key]: !c[key] }));
  return (
    <div role="tree" aria-label="Struktura kurzu">
      <Row depth={0} label="Nastavení kurzu" active={selected === "course"} onClick={() => onSelect("course")} />
      {tree.blocks.map((b) => {
        const bk = `block/${b.oid}`;
        return (
          <div key={bk}>
            <Row depth={0} label={lsiText(b.name)} open={!closed[bk]} onToggle={() => toggle(bk)} active={selected === bk} onClick={() => onSelect(bk)} />
            {!closed[bk] && b.topics.map((t) => {
              const tk = `topic/${t.oid}`;
              return (
                <div key={tk}>
                  <Row depth={1} label={lsiText(t.name)} open={!closed[tk]} onToggle={() => toggle(tk)} active={selected === tk} onClick={() => onSelect(tk)} />
                  {!closed[tk] && t.lessons.map((l) => <Row key={l.oid} depth={2} label={lsiText(l.name)} meta={l.itemList?.length ?? 0} active={selected === `lesson/${l.oid}`} onClick={() => onSelect(`lesson/${l.oid}`)} />)}
                </div>
              );
            })}
          </div>
        );
      })}
      {tree.missing?.length > 0 && <p className="mute" style={{ padding: "6px 10px", color: "#e0a030" }}>Chybí {tree.missing.length} položek struktury.</p>}
    </div>
  );
}
