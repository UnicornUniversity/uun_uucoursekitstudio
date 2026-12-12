// The plan of a course for the shared plan canvas (PlanCanvas.jsx of @uun/uustudio-ui): the proposed structure of the course
// (blocks → topics → lessons → cards and questions) for reading — lesson cards, drag and drop, comments — or as an editable outline,
// with its counts, its comments for a revision and its contents. `coursePlanModel` is the `model` prop of PlanCanvas.
import React from "react";
import { useState } from "uu5g05";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { PLAN_CHANGE_LABEL as CHANGE_LABEL, planAnchor as anchor, usePlanDnd, PlanComment, PlanCommentBtn as CommentBtn, PlanHeadComment } from "@uun/uustudio-ui/PlanCanvas.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import { ITEM_TYPES, updateNode, removeNode, moveNode, addChild, moveTo, planComments, countPlan } from "./coursePlan.js";
import { QUESTION_LABEL } from "./editors.jsx";

const LEVEL = [t("Blok", "Block"), t("Téma", "Topic"), t("Lekce", "Lesson")];
const CHILD = [t("téma", "topic"), t("lekci", "lesson"), t("položku", "item")];
const CARD = t("Kartička", "Card");
const UNTITLED = t("(bez názvu)", "(untitled)");
const typeLabel = (ty) => (ty === "card" ? CARD : `${ty} · ${QUESTION_LABEL[ty] ?? ""}`);
const Comment = (props) => <PlanComment {...props} updateNode={updateNode} />;
const HeadComment = (props) => <PlanHeadComment {...props} updateNode={updateNode} />;
const useDnd = (plan, onChange, can) => usePlanDnd(plan, onChange, can, moveTo);

const ITEM_SHORT = (ty) => (ty === "card" ? "KC" : ty);


function Tools({ path, len, edit, onChange, plan, childLabel }) {
  if (!edit) return null;
  const i = path.at(-1);
  return (
    <span className="pl-tools">
      {childLabel && <button type="button" className="secondary sm pl-add" title={t(`Přidat ${childLabel}`, `Add ${childLabel}`)} onClick={() => onChange(addChild(plan, path))}><Ico name="plus" />{childLabel}</button>}
      <button type="button" className="icon" title={t("Nahoru", "Move up")} aria-label={t("Nahoru", "Move up")} disabled={i === 0} onClick={() => onChange(moveNode(plan, path, -1))}>↑</button>
      <button type="button" className="icon" title={t("Dolů", "Move down")} aria-label={t("Dolů", "Move down")} disabled={i >= len - 1} onClick={() => onChange(moveNode(plan, path, 1))}>↓</button>
      <button type="button" className="icon" title={t("Odebrat", "Remove")} aria-label={t("Odebrat", "Remove")} onClick={() => onChange(removeNode(plan, path))}><Ico name="cross" /></button>
    </span>
  );
}

function Node({ node, path, len, plan, edit, onChange }) {
  const level = path.length - 1; // 0 block, 1 topic, 2 lesson
  const set = (patch) => onChange(updateNode(plan, path, patch));
  const kids = level === 0 ? node.topics : level === 1 ? node.lessons : node.items;
  return (
    <div className={`pl-node l${level}${node.change ? ` c-${node.change}` : ""}`}>
      <div className="pl-row">
        <span className="pl-kind">{LEVEL[level]}</span>
        {edit ? <input className="pl-name" value={node.name} onChange={(e) => set({ name: e.target.value })} aria-label={t(`Název: ${LEVEL[level]}`, `Name: ${LEVEL[level]}`)} /> : <span className="pl-name">{node.name}</span>}
        {edit ? (
          // what the plan does with this part of the course; none given = it stays as it is
          <select className={`pl-change c-${node.change ?? "keep"}`} value={node.change ?? "keep"} onChange={(e) => set({ change: e.target.value === "keep" ? undefined : e.target.value })} aria-label={t("Co plán udělá", "What the plan does")} title={t("Co plán s touto částí kurzu udělá", "What the plan does with this part of the course")}>
            {Object.entries(CHANGE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        ) : node.change ? <span className={`pl-chip c-${node.change}`}>{CHANGE_LABEL[node.change]}</span> : null}
        <Tools path={path} len={len} edit={edit} onChange={onChange} plan={plan} childLabel={CHILD[level]} />
      </div>
      {level === 2 && (edit
        ? <input className="pl-goal" value={node.goal ?? ""} placeholder={t("Cíl lekce: co student zvládne", "Lesson goal: what the student will master")} onChange={(e) => set({ goal: e.target.value })} aria-label={t("Cíl lekce", "Lesson goal")} />
        : node.goal ? <div className="pl-goal mute">{node.goal}</div> : null)}
      {level < 2 ? (
        <div className="pl-kids">{kids.map((k, i) => <Node key={i} node={k} path={[...path, i]} len={kids.length} plan={plan} edit={edit} onChange={onChange} />)}</div>
      ) : kids.length > 0 && (
        <div className="pl-items">
          {kids.map((it, i) => {
            const ip = [...path, i], setIt = (patch) => onChange(updateNode(plan, ip, patch));
            return (
              <div key={i} className={`pl-item ${it.type === "card" ? "card" : "q"}`}>
                {edit ? (
                  <select className="pl-type" value={it.type} onChange={(e) => setIt({ type: e.target.value })} aria-label={t("Typ položky", "Item type")}>{ITEM_TYPES.map((ty) => <option key={ty} value={ty}>{typeLabel(ty)}</option>)}</select>
                ) : <span className={`li-kind ${it.type === "card" ? "knowledgeCard" : ""}`} title={typeLabel(it.type)}>{it.type === "card" ? CARD : it.type}</span>}
                <div className="pl-item-b">
                  {edit ? <input className="pl-iname" value={it.name} onChange={(e) => setIt({ name: e.target.value })} aria-label={t("Název položky", "Item name")} /> : <span>{it.name}</span>}
                  {edit ? <input className="pl-note" value={it.note ?? ""} placeholder={t("Poznámka: co se ptá / vysvětluje", "Note: what it asks / explains")} onChange={(e) => setIt({ note: e.target.value || undefined })} aria-label={t("Poznámka", "Note")} /> : it.note ? <small className="mute">{it.note}</small> : null}
                </div>
                <Tools path={ip} len={kids.length} edit={edit} onChange={onChange} plan={plan} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}


/** A lesson as a card of the plan (reading): drag it, drag its items, comment on it and its items. */
function LessonCard({ l, path, plan, onChange, dnd, can }) {
  const [open, setOpen] = useState(null); // "lesson" | item index whose comment is being written
  const cards = l.items.filter((i) => i.type === "card").length, qs = l.items.length - cards;
  return (
    <article className={`pv-lesson${l.change ? ` c-${l.change}` : ""}${dnd.cls(path)}`} id={anchor(path)} {...dnd.props(path, "x")}>
      <header>
        <span className="pv-num">{path[2] + 1}</span>
        <h4>{l.name || UNTITLED}</h4>
        {l.change && l.change !== "keep" && <span className={`pl-chip c-${l.change}`}>{CHANGE_LABEL[l.change]}</span>}
        {can && <CommentBtn on={Boolean(l.comment)} onClick={() => setOpen("lesson")} />}
      </header>
      {l.goal && <p className="pv-goal">{l.goal}</p>}
      <Comment node={l} path={path} plan={plan} onChange={onChange} open={open === "lesson"} setOpen={(v) => setOpen(v ? "lesson" : null)} can={can} />
      <ul className={`pv-items${dnd.cls(path).includes("drop-into") ? " drop-into" : ""}`} {...dnd.into(path)}>
        {l.items.map((it, i) => {
          const ip = [...path, i];
          return (
            <li key={i} className={`${it.comment ? "has-c" : ""}${dnd.cls(ip)}`} {...dnd.props(ip, "y")}>
              <span className={`pv-t ${it.type === "card" ? "card" : "q"}`} title={typeLabel(it.type)}>{ITEM_SHORT(it.type)}</span>
              <span className="pv-in">{it.name}{it.note && <small>{it.note}</small>}
                <Comment node={it} path={ip} plan={plan} onChange={onChange} open={open === i} setOpen={(v) => setOpen(v ? i : null)} can={can} />
              </span>
              {can && <CommentBtn on={Boolean(it.comment)} onClick={() => setOpen(i)} />}
            </li>
          );
        })}
        {!l.items.length && <li className="pv-empty mute">{t("Přetáhněte sem kartičky a otázky", "Drag cards and questions here")}</li>}
      </ul>
      <footer className="mute">{[cards && plural(cards, ["kartička", "kartičky", "kartiček"], ["card", "cards"]), qs && plural(qs, ["otázka", "otázky", "otázek"], ["question", "questions"])].filter(Boolean).join(" · ") || t("zatím bez obsahu", "no content yet")}</footer>
    </article>
  );
}

/** The structure for reading (blocks → topics → a grid of lesson cards: drag and drop, comments), or for editing (the outline with fields). */
function Structure({ plan, edit, onChange, can }) {
  const dnd = useDnd(plan, onChange, can);
  if (edit) return (
    <div className="pl-tree">
      {plan.blocks.map((b, i) => <Node key={i} node={b} path={[i]} len={plan.blocks.length} plan={plan} edit onChange={onChange} />)}
      <button type="button" className="pl-add-block" onClick={() => onChange(addChild(plan, []))}><Ico name="plus" />{t("Blok", "Block")}</button>
    </div>
  );
  return (
    <div className={`pvw${dnd.drag ? " dnd-on" : ""}`}>
      {can && <p className="pv-tip mute">{t("Tip: lekce, kartičky, otázky, témata i bloky přesunete myší. Bublinou u bloku, tématu, lekce nebo položky přidáte komentář pro agenta.", "Tip: drag lessons, cards, questions, topics and blocks with the mouse. Use the bubble next to a block, topic, lesson or item to add a comment for the agent.")}</p>}
      {plan.blocks.map((b, bi) => (
        <section key={bi} className={`pv-block${b.change ? ` c-${b.change}` : ""}${dnd.cls([bi])}`} id={anchor([bi])} {...dnd.into([bi])}>
          <HeadComment node={b} path={[bi]} plan={plan} onChange={onChange} can={can}>
            <h3 className="pv-bh" {...dnd.props([bi], "y")}><span className="pv-bk">{t("Blok", "Block")} {bi + 1}</span>{b.name || UNTITLED}{b.change && b.change !== "keep" && <span className={`pl-chip c-${b.change}`}>{CHANGE_LABEL[b.change]}</span>}</h3>
          </HeadComment>
          {b.topics.map((tp, ti) => (
            <div key={ti} className={`pv-topic${dnd.cls([bi, ti])}`} id={anchor([bi, ti])}>
              <HeadComment node={tp} path={[bi, ti]} plan={plan} onChange={onChange} can={can}>
                <h4 className="pv-th" {...dnd.props([bi, ti], "y")}><span className="pv-bk pv-tk">{t("Téma", "Topic")} {bi + 1}.{ti + 1}</span>{tp.name || UNTITLED}<span className="mute">{plural(tp.lessons.length, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])}</span>{tp.change && tp.change !== "keep" && <span className={`pl-chip c-${tp.change}`}>{CHANGE_LABEL[tp.change]}</span>}</h4>
              </HeadComment>
              <div className={`pv-grid${dnd.cls([bi, ti]).includes("drop-into") ? " drop-into" : ""}`} {...dnd.into([bi, ti])}>
                {tp.lessons.map((l, li) => <LessonCard key={li} l={l} path={[bi, ti, li]} plan={plan} onChange={onChange} dnd={dnd} can={can} />)}
                {!tp.lessons.length && <div className="pv-empty mute">{t("Přetáhněte sem lekci", "Drag a lesson here")}</div>}
              </div>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

/** The counts of a plan: "2 bloky · 5 témat · 14 lekcí · …". */
export const planCounts = (plan) => {
  if (!plan) return "";
  const c = countPlan(plan), n = (k, cs, en) => (c[k] ? plural(c[k], cs, en) : null);
  return [n("blocks", ["blok", "bloky", "bloků"], ["block", "blocks"]), n("topics", ["téma", "témata", "témat"], ["topic", "topics"]), n("lessons", ["lekce", "lekce", "lekcí"], ["lesson", "lessons"]), n("cards", ["kartička", "kartičky", "kartiček"], ["card", "cards"]), n("questions", ["otázka", "otázky", "otázek"], ["question", "questions"]), n("hidden", ["skrytá", "skryté", "skrytých"], ["hidden", "hidden"]), n("tests", ["test", "testy", "testů"], ["test", "tests"])].filter(Boolean).join(" · ");
};

/** The contents of the plan: the blocks, under each its topics with the number of their lessons. */
const toc = (plan) => plan.blocks.map((b, bi) => ({ path: [bi], num: bi + 1, label: b.name, items: b.topics.map((tp, ti) => ({ path: [bi, ti], label: tp.name, count: tp.lessons.length })) }));

/** The `model` of PlanCanvas for a course. */
export const coursePlanModel = { Structure, counts: planCounts, comments: planComments, toc };
