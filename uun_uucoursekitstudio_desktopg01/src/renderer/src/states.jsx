// States of blocks, topics, lessons, cards, questions and tests (the workflow of uuCourseKit): their names and colours, the dot shown in
// the tree, and the menu that sets a state (right click in the tree) — for one entity or with everything under it.
import React from "react";
import { useEffect, useRef } from "uu5g05";
import { t } from "./i18n.js";

/** [state, label, colour] the author can set, in the order of the workflow. */
export const STATE_LIST = [
  ["underConstruction", t("V přípravě", "In preparation"), "#8b95a1"],
  ["onReview", t("Prochází revizí", "In review"), "#e0a030"],
  ["published", t("Publikováno", "Published"), "#1e9e5a"],
  ["passive", t("Pasivní", "Passive"), "#8a63d2"],
];
const OTHER = { initial: [t("Nový", "New"), "#c4cad1"], closed: [t("Uzavřeno", "Closed"), "#c94a4a"] };
export const stateLabel = (s) => STATE_LIST.find((x) => x[0] === s)?.[1] ?? OTHER[s ?? "initial"]?.[0] ?? s;
export const stateColor = (s) => STATE_LIST.find((x) => x[0] === s)?.[2] ?? OTHER[s ?? "initial"]?.[1] ?? "#c4cad1";

export function StateDot({ state, size = 8 }) {
  return <span className="st-dot" style={{ width: size, height: size, background: stateColor(state) }} title={stateLabel(state ?? "initial")} aria-label={stateLabel(state ?? "initial")} />;
}

/** The parts of a lesson / topic / block in each state: a thin bar of colours. counts = { [state]: n } */
export function StateBar({ counts, total }) {
  const n = total ?? Object.values(counts).reduce((a, b) => a + b, 0);
  if (!n) return <span className="st-bar empty" />;
  return (
    <span className="st-bar" title={Object.entries(counts).filter(([, v]) => v).map(([s, v]) => `${stateLabel(s)}: ${v}`).join("\n")}>
      {[...STATE_LIST.map((x) => x[0]), "initial", "closed"].map((s) => counts[s] ? <i key={s} style={{ flexGrow: counts[s], background: stateColor(s) }} /> : null)}
    </span>
  );
}

/**
 * The menu at the mouse: `at` { x, y, key, kind, state, name, count } (count = entities under it); `onPick(state, withContent)`.
 */
export function StateMenu({ at, onPick, onClose }) {
  const box = useRef(null);
  useEffect(() => {
    const away = (e) => { if (!box.current?.contains(e.target)) onClose(); };
    const esc = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    box.current?.querySelector("button")?.focus();
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, []);
  const tree = at.count > 0;
  const x = Math.min(at.x, window.innerWidth - 270), y = Math.min(at.y, window.innerHeight - (tree ? 330 : 200));
  const row = (withContent) => STATE_LIST.map(([s, label, color]) => (
    <button key={s} type="button" role="menuitem" className={!withContent && at.state === s ? "cur" : ""} onClick={() => { onPick(s, withContent); onClose(); }}>
      <span className="st-dot" style={{ background: color }} />{label}{!withContent && at.state === s && <span className="sm-cur">✓</span>}
    </button>
  ));
  return (
    <div className="state-menu" ref={box} role="menu" style={{ left: x, top: y }}>
      <div className="sm-head">{at.name}</div>
      {tree && <div className="sm-sec">{t("Jen tato položka", "Only this item")}</div>}
      {row(false)}
      {tree && <div className="sm-sec">{t(`Včetně obsahu (${at.count})`, `With its content (${at.count})`)}</div>}
      {tree && row(true)}
    </div>
  );
}
