// The plan over the whole canvas (after uu5Mock Studio, the plan card in #docview): the proposed structure of the course as an
// editable outline (blocks → topics → lessons → cards and questions), the summary of the agent, its questions, and the actions —
// full screen, back to the agent's proposal, discard, carry out. Edits are kept in the chat entry (and sent with the approval).
import React from "react";
import { useState, useEffect, useRef } from "uu5g05";
import { Ico } from "./ui.jsx";
import { markdownDoc as markdown } from "./markdown.js";
import PlanQuestions from "./PlanQuestions.jsx";
import { planCounts } from "./ChatPanel.jsx";
import { ITEM_TYPES, updateNode, removeNode, moveNode, addChild, moveTo, planComments } from "./coursePlan.js";
import { QUESTION_LABEL } from "./editors.jsx";
import { t, plural } from "./i18n.js";

const CHANGE_LABEL = { keep: t("ponechat", "keep"), add: t("nové", "new"), modify: t("upravit", "modify"), remove: t("smazat", "delete") };
const LEVEL = [t("Blok", "Block"), t("Téma", "Topic"), t("Lekce", "Lesson")];
const CHILD = [t("téma", "topic"), t("lekci", "lesson"), t("položku", "item")];
const CARD = t("Kartička", "Card");
const UNTITLED = t("(bez názvu)", "(untitled)");
const typeLabel = (ty) => (ty === "card" ? CARD : `${ty} · ${QUESTION_LABEL[ty] ?? ""}`);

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

const ITEM_SHORT = (ty) => (ty === "card" ? "KC" : ty);
const anchor = (path) => `pl-${path.join("-")}`;

/**
 * Drag and drop in the reading view: `dnd` = { drag, over, start(e, path), overNode(e, path, axis), overInto(e, path), drop(e), end() }.
 * A node goes before / after another of its level, or into an (empty) parent one level up.
 */
function useDnd(plan, onChange, enabled) {
  const [drag, setDrag] = useState(null), [over, setOver] = useState(null);
  const same = (a, b) => a && b && a.join() === b.join();
  return {
    drag, over, enabled,
    props(path, axis = "y") {
      if (!enabled) return {};
      return {
        draggable: true,
        onDragStart: (e) => { e.stopPropagation(); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", path.join(".")); setDrag(path); },
        onDragEnd: () => { setDrag(null); setOver(null); },
        onDragOver: (e) => {
          if (!drag || drag.length !== path.length || same(drag, path)) return;
          e.preventDefault(); e.stopPropagation();
          const r = e.currentTarget.getBoundingClientRect(), where = (axis === "x" ? e.clientX - r.left < r.width / 2 : e.clientY - r.top < r.height / 2) ? "before" : "after";
          if (!same(over?.path, path) || over.where !== where) setOver({ path, where });
        },
        onDrop: (e) => { if (!over || !drag) return; e.preventDefault(); e.stopPropagation(); onChange(moveTo(plan, drag, over.path, over.where)); setDrag(null); setOver(null); },
      };
    },
    /** A parent (topic for lessons, lesson for items, block for topics) that takes a node at its end — e.g. when empty. */
    into(path) {
      if (!enabled) return {};
      return {
        onDragOver: (e) => { if (!drag || drag.length !== path.length + 1 || same(drag.slice(0, -1), path)) return; e.preventDefault(); if (!same(over?.path, path) || over.where !== "into") setOver({ path, where: "into" }); },
        onDrop: (e) => { if (!over || over.where !== "into" || !drag) return; e.preventDefault(); e.stopPropagation(); onChange(moveTo(plan, drag, path, "into")); setDrag(null); setOver(null); },
      };
    },
    cls(path) {
      if (!enabled) return "";
      return `${same(drag, path) ? " dragging" : ""}${same(over?.path, path) ? ` drop-${over.where}` : ""}`;
    },
  };
}

/** The comment of the author on a part of the plan (for a revision by the agent). */
function Comment({ node, path, plan, onChange, open, setOpen, can }) {
  const set = (comment) => onChange(updateNode(plan, path, { comment: comment || undefined }));
  if (!can) return node.comment ? <p className="pv-comment ro">{node.comment}</p> : null;
  if (!open && !node.comment) return null;
  return open
    ? <textarea className="pv-comment-in" autoFocus rows={2} placeholder={t("Komentář pro agenta: co změnit, proč…", "Comment for the agent: what to change, why…")} defaultValue={node.comment ?? ""}
        onBlur={(e) => { set(e.target.value.trim()); setOpen(false); }}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.currentTarget.blur(); } if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } }} />
    : <p className="pv-comment" role="button" tabIndex={0} title={t("Upravit komentář", "Edit comment")} onClick={() => setOpen(true)}>{node.comment}</p>;
}
const CommentBtn = ({ on, onClick }) => (
  <button type="button" className={`pv-cbtn${on ? " on" : ""}`} title={t("Okomentovat", "Comment")} aria-label={t("Okomentovat", "Comment")} onClick={(e) => { e.stopPropagation(); onClick(); }}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H6l-3 3V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z" /></svg>
  </button>
);

/** A heading of a block or topic with the comment bubble next to it and the comment under it. */
function HeadComment({ node, path, plan, onChange, can, children }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className={`pv-hrow${node.comment ? " has-c" : ""}`}>{children}{can && <CommentBtn on={Boolean(node.comment)} onClick={() => setOpen(true)} />}</div>
      <div className="pv-hcom"><Comment node={node} path={path} plan={plan} onChange={onChange} open={open} setOpen={setOpen} can={can} /></div>
    </>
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

/** `handle` from ChatPanel's onPlan: { entry, busy, update(entry), approve(), answer(), discard(), close() }. */
export default function PlanCanvas({ handle }) {
  const { entry: e, busy } = handle;
  const full = true; // a plan is always shown over the whole window; Esc / ✕ closes it and the canvas shows what it showed before
  const [edit, setEdit] = useState(false);
  const [textEdit, setTextEdit] = useState(false);
  const [side, setSide] = useState(() => (e.questions?.length ?? 0) > 0); // the summary and questions panel
  const main = useRef(null);
  const [revOpen, setRevOpen] = useState(false);
  const [note, setNote] = useState("");
  const comments = e.plan ? planComments(e.plan) : [];
  const proposed = e.state === "proposed";
  const editing = proposed && edit && !busy; // while the agent works (it is revising this plan) the plan is read-only
  const edited = JSON.stringify(e.plan) !== JSON.stringify(e.original?.plan) || e.text !== e.original?.text;
  const unanswered = (e.questions ?? []).filter((q) => !(e.answers?.[q.id]?.choices?.length || e.answers?.[q.id]?.other?.trim())).length;
  const setPlan = (plan) => handle.update({ ...e, plan });
  useEffect(() => {
    const k = (ev) => {
      if (ev.key !== "Escape" || ev.target.closest?.("input,textarea,select,[contenteditable]") || document.querySelector("#rules,#confirm")) return;
      ev.stopPropagation(); handle.close();
    };
    document.addEventListener("keydown", k, true);
    return () => document.removeEventListener("keydown", k, true);
  }, [handle]);
  const jump = (path) => main.current?.querySelector(`#${anchor(path)}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <section id="plancanvas" className={`${full ? "full" : ""}${side ? " with-side" : ""}${editing ? " editing" : ""}`} aria-label={t("Plán", "Plan")}>
      <header className="pcv-head">
        <div className="pcv-titles">
          <span className="pcv-k">{t("Plán agenta", "Agent's plan")}<span className={`plan-state ${e.state}`}>{{ proposed: edited ? t("návrh · upravený", "proposal · edited") : t("návrh", "proposal"), approved: t("schválený", "approved"), superseded: t("nahrazený novějším", "superseded"), discarded: t("zahozený", "discarded") }[e.state]}</span></span>
          <h2 className="pcv-name" title={e.title || t("Plán", "Plan")}>{e.title || t("Plán", "Plan")}</h2>
          {e.plan && <span className="pcv-count">{planCounts(e.plan)}</span>}
        </div>
        <div className="pcv-ctl">
          {proposed && e.plan && (
            // the toolbar groups of uu5Mock Studio (.tbgroup), like Course | Plans in the header
            <div className="tbgroup" role="radiogroup" aria-label={t("Režim", "Mode")}>
              <button type="button" role="radio" aria-checked={!edit} className={!edit ? "on" : ""} onClick={() => setEdit(false)}><Ico name="eye" /><span>{t("Číst", "Read")}</span></button>
              <button type="button" role="radio" aria-checked={edit} className={edit ? "on" : ""} disabled={busy} onClick={() => setEdit(true)}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg><span>{t("Upravit", "Edit")}</span></button>
            </div>
          )}
          <div className="tbgroup">
            <button type="button" className={side ? "on" : ""} aria-pressed={side} onClick={() => setSide(!side)} title={t("Shrnutí agenta a jeho otázky", "The agent's summary and questions")}>
              <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><line x1="15" y1="4" x2="15" y2="20" /></svg><span>{e.questions?.length ? t("Shrnutí a otázky", "Summary and questions") : t("Shrnutí", "Summary")}</span>{unanswered > 0 && proposed && <span className="pcv-badge">{unanswered}</span>}
            </button>
          </div>
          <button type="button" className="dlg-x icon" title={t("Zavřít (Esc)", "Close (Esc)")} aria-label={t("Zavřít", "Close")} onClick={handle.close}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" /></svg></button>
        </div>
      </header>

      <div className="pcv-body">
        {full && e.plan && (
          <nav className="pcv-toc" aria-label={t("Obsah plánu", "Plan contents")}>
            {e.plan.blocks.map((b, bi) => (
              <div key={bi}>
                <button type="button" className="toc-b" onClick={() => jump([bi])}><span>{bi + 1}</span>{b.name}</button>
                {b.topics.map((tp, ti) => <button key={ti} type="button" className="toc-t" onClick={() => jump([bi, ti])}>{tp.name}<small>{tp.lessons.length}</small></button>)}
              </div>
            ))}
          </nav>
        )}
        <div className="pcv-main" ref={main}>
          {editing && <p className="pcv-hint">{t("Upravujete plán: názvy, cíle lekcí, typy otázek, pořadí, přidávání a mazání. Změny se pošlou agentovi se schválením.", "You are editing the plan: names, lesson goals, question types, order, adding and removing. The changes go to the agent with the approval.")}</p>}
          {e.plan ? <Structure plan={e.plan} edit={editing} onChange={setPlan} can={proposed && !busy} /> : <div className="md pcv-text solo" dangerouslySetInnerHTML={{ __html: markdown(e.text || "") }} />}
        </div>
        {side && (
          <aside className="pcv-side">
            <div className="pcv-sec-h"><h3>{t("Shrnutí agenta", "Agent's summary")}</h3>{proposed && <button type="button" className="secondary sm" onClick={() => setTextEdit(!textEdit)}>{textEdit ? t("Hotovo", "Done") : t("Upravit text", "Edit text")}</button>}<button type="button" className="dlg-x icon" aria-label={t("Skrýt panel", "Hide panel")} title={t("Skrýt", "Hide")} onClick={() => setSide(false)}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" /></svg></button></div>
            {textEdit ? <textarea className="field pcv-edit" value={e.text} onChange={(ev) => handle.update({ ...e, text: ev.target.value })} />
              : <div className="md pcv-text" dangerouslySetInnerHTML={{ __html: markdown(e.text || "") }} />}
            {e.questions?.length > 0 && <PlanQuestions questions={e.questions} answers={e.answers} onChange={(answers) => handle.update({ ...e, answers })} onSend={handle.answer} busy={busy} readOnly={!proposed} />}
          </aside>
        )}
      </div>

      {proposed && (
        <footer className="pcv-bar">
          <span className="mute">{busy ? <span className="pcv-busy"><span className="dots" aria-hidden="true"><i /><i /><i /></span>{t("Agent pracuje – plán zatím nejde měnit ani provést.", "The agent is working – the plan cannot be changed or carried out yet.")}</span> : edited ? t("Plán jste upravili: agent provede upravenou verzi.", "You edited the plan: the agent will carry out the edited version.") : t("Zkontrolujte plán; můžete ho upravit, odpovědět na otázky nebo ho rovnou provést.", "Review the plan; you can edit it, answer the questions or carry it out right away.")}</span>
          <span className="grow" />
          {edited && <button type="button" disabled={busy} onClick={() => handle.update({ ...e, plan: e.original.plan, text: e.original.text })} title={t("Zahodit úpravy a vrátit se k návrhu agenta", "Discard edits and return to the agent's proposal")}><Ico name="undo" />{t("Návrh agenta", "Agent's proposal")}</button>}
          <span className="pcv-revw">
            <button type="button" disabled={busy} className={revOpen ? "on" : ""} onClick={() => setRevOpen(!revOpen)} title={t("Poslat plán agentovi k přepracování s vašimi komentáři", "Send the plan back to the agent for revision with your comments")}>{t("Revize", "Revise")}{comments.length ? ` (${comments.length})` : ""}</button>
            {revOpen && (
              <div className="pcv-rev" role="dialog" aria-label={t("Revize plánu", "Plan revision")}>
                <b>{t("Revize plánu", "Plan revision")}</b>
                {comments.length ? (
                  <ul>{comments.map((c, i) => <li key={i}><span className="mute">{c.label}</span>{c.comment}</li>)}</ul>
                ) : <p className="mute">{t("Komentáře přidáte bublinou u bloku, tématu, lekce nebo položky. Nebo napište obecnou poznámku.", "Add comments with the bubble next to a block, topic, lesson or item. Or write a general note.")}</p>}
                <textarea className="field" rows={3} autoFocus placeholder={t("Obecná poznámka k plánu: co zkrátit, přidat, změnit…", "General note on the plan: what to shorten, add, change…")} value={note} onChange={(ev) => setNote(ev.target.value)}
                  onKeyDown={(ev) => {
                    // Enter (or ⌘ / Ctrl + Enter) sends, Shift + Enter breaks the line, Esc closes
                    if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); if (!busy && (comments.length || note.trim())) { handle.revise(note); setRevOpen(false); setNote(""); } }
                    else if (ev.key === "Escape") { ev.stopPropagation(); setRevOpen(false); }
                  }} />
                <small className="mute pcv-rev-hint">{t("Enter odešle · Shift + Enter nový řádek", "Enter sends · Shift + Enter new line")}</small>
                <div className="pcv-rev-row"><button type="button" onClick={() => setRevOpen(false)}>{t("Zrušit", "Cancel")}</button><button type="button" className="primary" disabled={busy || (!comments.length && !note.trim())} onClick={() => { handle.revise(note); setRevOpen(false); setNote(""); }}>{t("Poslat k přepracování", "Send for revision")}</button></div>
              </div>
            )}
          </span>
          <button type="button" className="danger" disabled={busy} onClick={handle.discard}>{t("Zahodit plán", "Discard plan")}</button>
          <button type="button" className="primary" disabled={busy} onClick={handle.approve}>{edited ? t("Provést upravený plán", "Carry out edited plan") : t("Provést plán", "Carry out plan")}</button>
        </footer>
      )}
    </section>
  );
}
