// The tab States: how far the course is (lessons, cards, questions in each state), one-click steps of the workflow (in preparation →
// in review → published, publishing what was reviewed in the preview), and setting states of many entities at once (pick rows of the
// structure, then a state). Every change is local and can be undone (⌘Z) until the course is published.
import React from "react";
import { useState, useEffect, useMemo } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import { STATE_LIST, StateDot, StateBar, stateLabel } from "@uun/uustudio-ui/states.jsx";

const ITEM_SHORT = (it) => (it.type === "knowledgeCard" ? "KC" : it.qtype ?? "?");
const st = (x) => x?.state ?? "initial";
const countBy = (list) => list.reduce((a, x) => ((a[st(x)] = (a[st(x)] ?? 0) + 1), a), {});

export default function StatesView({ dir, tree, tests = [], lang, revision, onSetState, onOpen, onOpenItem }) {
  const [filter, setFilter] = useState(null); // a state: only what is in it
  const [picked, setPicked] = useState(new Set());
  const [withContent, setWithContent] = useState(true);
  const [open, setOpen] = useState({}); // lessons with their items shown
  const [review, setReview] = useState({});
  useEffect(() => { call("review:get", dir).then(setReview, () => {}); }, [dir, revision]);

  const lessons = useMemo(() => tree.blocks.flatMap((b) => b.topics.flatMap((tp) => tp.lessons)), [tree]);
  const items = useMemo(() => { const m = new Map(); for (const l of lessons) for (const it of l.items ?? []) m.set(`${it.type}/${it.oid}`, it); return [...m.values()]; }, [lessons]);
  const cards = items.filter((i) => i.type === "knowledgeCard"), questions = items.filter((i) => i.type === "question");
  const all = [...tree.blocks, ...tree.blocks.flatMap((b) => b.topics), ...lessons, ...items, ...tests];
  const kinds = [[t("Lekce", "Lessons"), lessons], [t("Kartičky", "Cards"), cards], [t("Otázky", "Questions"), questions], ...(tests.length ? [[t("Testy", "Tests"), tests]] : [])];

  // the steps of the workflow
  const toReview = all.filter((x) => ["initial", "underConstruction"].includes(st(x))).length;
  const reviewedKeys = Object.entries(review).filter(([, v]) => v === "ok").map(([k]) => k);
  const byKey = useMemo(() => { const m = {}; for (const b of tree.blocks) { m[`block/${b.oid}`] = b; for (const tp of b.topics) { m[`topic/${tp.oid}`] = tp; for (const l of tp.lessons) { m[`lesson/${l.oid}`] = l; for (const it of l.items ?? []) m[`${it.type}/${it.oid}`] = it; } } } for (const x of tests) m[`test/${x.oid}`] = x; return m; }, [tree, tests]);
  const reviewedToPublish = reviewedKeys.filter((k) => byKey[k] && st(byKey[k]) !== "published");
  const inReview = all.filter((x) => st(x) === "onReview").length;

  // what is shown: with a filter only the matching items and lessons (and the topics and blocks above them)
  const match = (x) => !filter || st(x) === filter;
  const shownItems = (l) => (l.items ?? []).filter(match);
  const lessonShown = (l) => match(l) || shownItems(l).length > 0;
  const topicShown = (tp) => match(tp) || tp.lessons.some(lessonShown);
  const blockShown = (b) => match(b) || b.topics.some(topicShown);
  const itemsOpen = (l) => open[l.oid] ?? (Boolean(filter) && shownItems(l).length > 0);

  /** The keys of a row and the rows shown under it (ticking a topic ticks its lessons). */
  const keysUnder = (kind, node) => {
    const out = [`${kind}/${node.oid}`];
    if (kind === "block") for (const tp of node.topics.filter(topicShown)) out.push(...keysUnder("topic", tp));
    if (kind === "topic") for (const l of node.lessons.filter(lessonShown)) out.push(...keysUnder("lesson", l));
    if (kind === "lesson" && itemsOpen(node)) for (const it of shownItems(node)) out.push(`${it.type}/${it.oid}`);
    return out;
  };
  const toggle = (keys) => { const next = new Set(picked), on = !keys.every((k) => next.has(k)); for (const k of keys) on ? next.add(k) : next.delete(k); setPicked(next); };
  const box = (kind, node) => { const keys = keysUnder(kind, node), n = keys.filter((k) => picked.has(k)).length; return <input type="checkbox" checked={n === keys.length} ref={(el) => el && (el.indeterminate = n > 0 && n < keys.length)} onChange={() => toggle(keys)} aria-label={t("Vybrat", "Select")} />; };
  const apply = async (state) => { if (await onSetState([...picked], state, { withContent })) setPicked(new Set()); };

  const name = (x) => lsiText(x.name, lang) || t("(bez názvu)", "(untitled)");
  const contentOf = (l) => <StateBar counts={countBy(l.items ?? [])} />;
  const Row = ({ kind, node, depth, children, extra }) => (
    <div className={`sv-row d${depth}${picked.has(`${kind}/${node.oid}`) ? " on" : ""}`}>
      {box(kind, node)}
      {children}
      <StateDot state={node.state} />
      <button type="button" className="sv-name" onClick={() => onOpen(`${kind}/${node.oid}`)} title={t("Otevřít", "Open")}>{name(node)}</button>
      <span className="sv-st">{stateLabel(st(node))}</span>
      {extra}
    </div>
  );

  return (
    <div className="states-view">
      <div className="cv-card stv-sum">
        {kinds.map(([label, list]) => (
          <div key={label} className="stv-kind">
            <span className="stv-k">{label}</span>
            <StateBar counts={countBy(list)} />
            <span className="stv-n">{list.length ? `${Math.round((100 * list.filter((x) => st(x) === "published").length) / list.length)} % ${t("publikováno", "published")}` : "—"}</span>
          </div>
        ))}
        <div className="stv-legend">{STATE_LIST.map(([s, label]) => <span key={s}><StateDot state={s} />{label}</span>)}</div>
      </div>

      <div className="stv-steps">
        <button type="button" disabled={!toReview} onClick={() => onSetState(["course"], "onReview", { withContent: true, from: ["initial", "underConstruction"] })} title={t("Bloky, témata, lekce, kartičky, otázky a testy v přípravě půjdou k revizi", "Blocks, topics, lessons, cards, questions and tests in preparation go to review")}>
          <StateDot state="onReview" />{t(`Vše v přípravě k revizi (${toReview})`, `Send all in preparation to review (${toReview})`)}
        </button>
        <button type="button" disabled={!reviewedToPublish.length} onClick={() => onSetState(reviewedToPublish, "published")} title={t("Kartičky, otázky a lekce, které jste v náhledu označili jako v pořádku", "Cards, questions and lessons you marked OK in the preview")}>
          <StateDot state="published" />{t(`Označit zrevidované jako publikované (${reviewedToPublish.length})`, `Mark what you reviewed as published (${reviewedToPublish.length})`)}
        </button>
        <button type="button" disabled={!inReview} onClick={() => onSetState(["course"], "published", { withContent: true, from: ["onReview"] })}>
          <StateDot state="published" />{t(`Označit vše v revizi jako publikované (${inReview})`, `Mark everything in review as published (${inReview})`)}
        </button>
      </div>

      <div className="stv-filter ef-seg" role="radiogroup" aria-label={t("Zobrazit", "Show")}>
        <button type="button" role="radio" aria-checked={!filter} onClick={() => setFilter(null)}>{t("Vše", "All")}</button>
        {[...STATE_LIST.map((x) => x[0]), "initial"].map((s) => { const n = all.filter((x) => st(x) === s).length; return n || filter === s ? <button key={s} type="button" role="radio" aria-checked={filter === s} onClick={() => setFilter(filter === s ? null : s)}><StateDot state={s} />{stateLabel(s)} {n}</button> : null; })}
      </div>

      <div className="stv-tree">
        {tree.blocks.filter(blockShown).map((b) => (
          <div key={b.oid}>
            <Row kind="block" node={b} depth={0} />
            {b.topics.filter(topicShown).map((tp) => (
              <div key={tp.oid}>
                <Row kind="topic" node={tp} depth={1} />
                {tp.lessons.filter(lessonShown).map((l) => (
                  <div key={l.oid}>
                    <Row kind="lesson" node={l} depth={2} extra={<span className="sv-items">{contentOf(l)}<small>{plural((l.items ?? []).length, ["položka", "položky", "položek"], ["item", "items"])}</small></span>}>
                      <button type="button" className="sv-tw" disabled={!(l.items ?? []).length} aria-expanded={itemsOpen(l)} aria-label={t("Položky lekce", "Lesson items")} onClick={() => setOpen((o) => ({ ...o, [l.oid]: !itemsOpen(l) }))}><Ico name={itemsOpen(l) ? "chevD" : "chevR"} /></button>
                    </Row>
                    {itemsOpen(l) && shownItems(l).map((it) => {
                      const k = `${it.type}/${it.oid}`;
                      return (
                        <div key={k} className={`sv-row d3${picked.has(k) ? " on" : ""}`}>
                          <input type="checkbox" checked={picked.has(k)} onChange={() => toggle([k])} aria-label={t("Vybrat", "Select")} />
                          <StateDot state={it.state} />
                          <span className={`ct-kind ${it.type}`}>{ITEM_SHORT(it)}</span>
                          <button type="button" className="sv-name" onClick={() => onOpenItem(l.oid, k)}>{name(it)}</button>
                          <span className="sv-st">{stateLabel(st(it))}{review[k] === "ok" ? ` · ${t("zrevidováno", "reviewed")}` : ""}</span>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            ))}
          </div>
        ))}
        {tests.filter(match).length > 0 && <div className="ct-head">{t("Testy", "Tests")}</div>}
        {tests.filter(match).map((x) => <Row key={x.oid} kind="test" node={x} depth={0} />)}
        {filter && !tree.blocks.some(blockShown) && !tests.some(match) && <p className="mute">{t(`Nic není ve stavu „${stateLabel(filter)}“.`, `Nothing is “${stateLabel(filter)}”.`)}</p>}
      </div>

      {picked.size > 0 && (
        <div className="stv-bulk" role="toolbar" aria-label={t("Hromadná změna stavu", "Set state of selected")}>
          <b>{t(`Vybráno ${picked.size}`, `${picked.size} selected`)}</b>
          <span className="grow" />
          {STATE_LIST.map(([s, label]) => <button key={s} type="button" onClick={() => apply(s)}><StateDot state={s} />{label}</button>)}
          <label className="stv-wc" title={t("Bloky a témata i se vším pod nimi, lekce i s kartičkami a otázkami", "Blocks and topics with everything under them, lessons with their cards and questions")}><input type="checkbox" checked={withContent} onChange={(e) => setWithContent(e.target.checked)} />{t("včetně obsahu", "with content")}</label>
          <button type="button" className="icon" aria-label={t("Zrušit výběr", "Clear selection")} onClick={() => setPicked(new Set())}><Ico name="cross" /></button>
        </div>
      )}
    </div>
  );
}
