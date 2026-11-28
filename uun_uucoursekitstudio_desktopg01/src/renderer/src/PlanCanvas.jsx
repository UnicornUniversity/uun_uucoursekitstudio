// The plan over the whole canvas (after uu5Mock Studio, the plan card in #docview): the proposed structure of the course as an
// editable outline (blocks → topics → lessons → cards and questions), the summary of the agent, its questions, and the actions —
// full screen, back to the agent's proposal, discard, carry out. Edits are kept in the chat entry (and sent with the approval).
import React from "react";
import { useState, useEffect, useRef } from "uu5g05";
import { Ico } from "./ui.jsx";
import { markdown } from "./markdown.js";
import PlanQuestions from "./PlanQuestions.jsx";
import { planCounts } from "./ChatPanel.jsx";
import { ITEM_TYPES, updateNode, removeNode, moveNode, addChild } from "./coursePlan.js";
import { QUESTION_LABEL } from "./editors.jsx";

const CHANGE_LABEL = { keep: "ponechat", add: "nové", modify: "upravit", remove: "smazat" };
const LEVEL = ["Blok", "Téma", "Lekce"];
const CHILD = ["téma", "lekci", "položku"];
const typeLabel = (t) => (t === "card" ? "Kartička" : `${t} · ${QUESTION_LABEL[t] ?? ""}`);

function Tools({ path, len, edit, onChange, plan, childLabel }) {
  if (!edit) return null;
  const i = path.at(-1);
  return (
    <span className="pl-tools">
      {childLabel && <button type="button" className="pl-add" title={`Přidat ${childLabel}`} onClick={() => onChange(addChild(plan, path))}><Ico name="plus" />{childLabel}</button>}
      <button type="button" className="icon" title="Nahoru" aria-label="Nahoru" disabled={i === 0} onClick={() => onChange(moveNode(plan, path, -1))}>↑</button>
      <button type="button" className="icon" title="Dolů" aria-label="Dolů" disabled={i >= len - 1} onClick={() => onChange(moveNode(plan, path, 1))}>↓</button>
      <button type="button" className="icon" title="Odebrat" aria-label="Odebrat" onClick={() => onChange(removeNode(plan, path))}><Ico name="cross" /></button>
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
        {edit ? <input className="pl-name" value={node.name} onChange={(e) => set({ name: e.target.value })} aria-label={`Název: ${LEVEL[level]}`} /> : <span className="pl-name">{node.name}</span>}
        {edit ? (
          // what the plan does with this part of the course; none given = it stays as it is
          <select className={`pl-change c-${node.change ?? "keep"}`} value={node.change ?? "keep"} onChange={(e) => set({ change: e.target.value === "keep" ? undefined : e.target.value })} aria-label="Co plán udělá" title="Co plán s touto částí kurzu udělá">
            {Object.entries(CHANGE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        ) : node.change ? <span className={`pl-chip c-${node.change}`}>{CHANGE_LABEL[node.change]}</span> : null}
        <Tools path={path} len={len} edit={edit} onChange={onChange} plan={plan} childLabel={CHILD[level]} />
      </div>
      {level === 2 && (edit
        ? <input className="pl-goal" value={node.goal ?? ""} placeholder="Cíl lekce: co student zvládne" onChange={(e) => set({ goal: e.target.value })} aria-label="Cíl lekce" />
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
                  <select className="pl-type" value={it.type} onChange={(e) => setIt({ type: e.target.value })} aria-label="Typ položky">{ITEM_TYPES.map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}</select>
                ) : <span className={`li-kind ${it.type === "card" ? "knowledgeCard" : ""}`} title={typeLabel(it.type)}>{it.type === "card" ? "Kartička" : it.type}</span>}
                <div className="pl-item-b">
                  {edit ? <input className="pl-iname" value={it.name} onChange={(e) => setIt({ name: e.target.value })} aria-label="Název položky" /> : <span>{it.name}</span>}
                  {edit ? <input className="pl-note" value={it.note ?? ""} placeholder="Poznámka: co se ptá / vysvětluje" onChange={(e) => setIt({ note: e.target.value || undefined })} aria-label="Poznámka" /> : it.note ? <small className="mute">{it.note}</small> : null}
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

const ITEM_SHORT = (t) => (t === "card" ? "K" : t);
const plural = (n, one, few, many) => `${n} ${n === 1 ? one : n > 1 && n < 5 ? few : many}`;
const anchor = (path) => `pl-${path.join("-")}`;

/** A lesson as a card of the plan (reading). */
function LessonCard({ l, path, edit, plan, onChange, lessons }) {
  const cards = l.items.filter((i) => i.type === "card").length, qs = l.items.length - cards;
  if (edit) return <Node node={l} path={path} len={lessons} plan={plan} edit onChange={onChange} />;
  return (
    <article className={`pv-lesson${l.change ? ` c-${l.change}` : ""}`} id={anchor(path)}>
      <header>
        <span className="pv-num">{path[2] + 1}</span>
        <h4>{l.name || "(bez názvu)"}</h4>
        {l.change && l.change !== "keep" && <span className={`pl-chip c-${l.change}`}>{CHANGE_LABEL[l.change]}</span>}
      </header>
      {l.goal && <p className="pv-goal">{l.goal}</p>}
      {l.items.length > 0 && (
        <ul className="pv-items">
          {l.items.map((it, i) => (
            <li key={i} title={it.note || undefined}>
              <span className={`pv-t ${it.type === "card" ? "card" : "q"}`} title={typeLabel(it.type)}>{ITEM_SHORT(it.type)}</span>
              <span className="pv-in">{it.name}{it.note && <small>{it.note}</small>}</span>
            </li>
          ))}
        </ul>
      )}
      <footer className="mute">{[cards && plural(cards, "kartička", "kartičky", "kartiček"), qs && plural(qs, "otázka", "otázky", "otázek")].filter(Boolean).join(" · ") || "zatím bez obsahu"}</footer>
    </article>
  );
}

/** The structure for reading (blocks → topics → a grid of lesson cards), or for editing (the outline with fields). */
function Structure({ plan, edit, onChange }) {
  if (edit) return (
    <div className="pl-tree">
      {plan.blocks.map((b, i) => <Node key={i} node={b} path={[i]} len={plan.blocks.length} plan={plan} edit onChange={onChange} />)}
      <button type="button" className="pl-add-block" onClick={() => onChange(addChild(plan, []))}><Ico name="plus" />Blok</button>
    </div>
  );
  return (
    <div className="pvw">
      {plan.blocks.map((b, bi) => (
        <section key={bi} className={`pv-block${b.change ? ` c-${b.change}` : ""}`} id={anchor([bi])}>
          <h3 className="pv-bh"><span className="pv-bk">Blok {bi + 1}</span>{b.name || "(bez názvu)"}{b.change && b.change !== "keep" && <span className={`pl-chip c-${b.change}`}>{CHANGE_LABEL[b.change]}</span>}</h3>
          {b.topics.map((t, ti) => (
            <div key={ti} className="pv-topic" id={anchor([bi, ti])}>
              <h4 className="pv-th">{t.name || "(bez názvu)"}<span className="mute">{plural(t.lessons.length, "lekce", "lekce", "lekcí")}</span></h4>
              <div className="pv-grid">{t.lessons.map((l, li) => <LessonCard key={li} l={l} path={[bi, ti, li]} plan={plan} lessons={t.lessons.length} />)}</div>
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
  const [full, setFull] = useState(true); // a plan opens over the whole window
  const [edit, setEdit] = useState(false);
  const [textEdit, setTextEdit] = useState(false);
  const [side, setSide] = useState(() => (e.questions?.length ?? 0) > 0); // the summary and questions panel
  const main = useRef(null);
  const proposed = e.state === "proposed";
  const editing = proposed && edit;
  const edited = JSON.stringify(e.plan) !== JSON.stringify(e.original?.plan) || e.text !== e.original?.text;
  const unanswered = (e.questions ?? []).filter((q) => !(e.answers?.[q.id]?.choices?.length || e.answers?.[q.id]?.other?.trim())).length;
  const setPlan = (plan) => handle.update({ ...e, plan });
  useEffect(() => {
    const k = (ev) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.shiftKey && ev.key.toLowerCase() === "f") { ev.preventDefault(); setFull((f) => !f); }
      else if (ev.key === "Escape" && full && !ev.target.closest?.("input,textarea,select")) { ev.stopPropagation(); setFull(false); }
    };
    document.addEventListener("keydown", k, true);
    return () => document.removeEventListener("keydown", k, true);
  }, [full]);
  useEffect(() => { document.body.classList.toggle("plan-full", full); return () => document.body.classList.remove("plan-full"); }, [full]);
  const jump = (path) => main.current?.querySelector(`#${anchor(path)}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <section id="plancanvas" className={`${full ? "full" : ""}${side ? " with-side" : ""}${editing ? " editing" : ""}`} aria-label="Plán">
      <header className="pcv-head">
        <div className="pcv-titles">
          <span className="pcv-k">Plán agenta<span className={`plan-state ${e.state}`}>{{ proposed: edited ? "návrh · upravený" : "návrh", approved: "schválený", superseded: "nahrazený novějším", discarded: "zahozený" }[e.state]}</span></span>
          <h2 className="pcv-name" title={e.title || "Plán"}>{e.title || "Plán"}</h2>
          {e.plan && <span className="pcv-count">{planCounts(e.plan)}</span>}
        </div>
        <div className="pcv-ctl">
          {proposed && e.plan && (
            // the toolbar groups of uu5Mock Studio (.tbgroup), like Course | Plans in the header
            <div className="tbgroup" role="radiogroup" aria-label="Režim">
              <button type="button" role="radio" aria-checked={!edit} className={!edit ? "on" : ""} onClick={() => setEdit(false)}><Ico name="eye" /><span>Číst</span></button>
              <button type="button" role="radio" aria-checked={edit} className={edit ? "on" : ""} onClick={() => setEdit(true)}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg><span>Upravit</span></button>
            </div>
          )}
          <div className="tbgroup">
            <button type="button" className={side ? "on" : ""} aria-pressed={side} onClick={() => setSide(!side)} title="Shrnutí agenta a jeho otázky">
              <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><line x1="15" y1="4" x2="15" y2="20" /></svg><span>Shrnutí{e.questions?.length ? " a otázky" : ""}</span>{unanswered > 0 && proposed && <span className="pcv-badge">{unanswered}</span>}
            </button>
            <button type="button" className="pcv-full" title={full ? "Zmenšit (Esc, ⇧⌘F)" : "Celá obrazovka (⇧⌘F)"} aria-label={full ? "Zmenšit" : "Celá obrazovka"} onClick={() => setFull(!full)}>
              <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">{full ? <><polyline points="4 14 10 14 10 20" /><polyline points="20 10 14 10 14 4" /><line x1="14" y1="10" x2="21" y2="3" /><line x1="3" y1="21" x2="10" y2="14" /></> : <><polyline points="15 3 21 3 21 9" /><polyline points="9 21 3 21 3 15" /><line x1="21" y1="3" x2="14" y2="10" /><line x1="3" y1="21" x2="10" y2="14" /></>}</svg>
            </button>
            <button type="button" title="Zavřít plán" aria-label="Zavřít plán" onClick={handle.close}><Ico name="cross" /></button>
          </div>
        </div>
      </header>

      <div className="pcv-body">
        {full && e.plan && (
          <nav className="pcv-toc" aria-label="Obsah plánu">
            {e.plan.blocks.map((b, bi) => (
              <div key={bi}>
                <button type="button" className="toc-b" onClick={() => jump([bi])}><span>{bi + 1}</span>{b.name}</button>
                {b.topics.map((t, ti) => <button key={ti} type="button" className="toc-t" onClick={() => jump([bi, ti])}>{t.name}<small>{t.lessons.length}</small></button>)}
              </div>
            ))}
          </nav>
        )}
        <div className="pcv-main" ref={main}>
          {editing && <p className="pcv-hint">Upravujete plán: názvy, cíle lekcí, typy otázek, pořadí, přidávání a mazání. Změny se pošlou agentovi se schválením.</p>}
          {e.plan ? <Structure plan={e.plan} edit={editing} onChange={setPlan} /> : <div className="md pcv-text solo" dangerouslySetInnerHTML={{ __html: markdown(e.text || "") }} />}
        </div>
        {side && (
          <aside className="pcv-side">
            <div className="pcv-sec-h"><b>Shrnutí</b>{proposed && <button type="button" className="pcv-mini" onClick={() => setTextEdit(!textEdit)}>{textEdit ? "Hotovo" : "Upravit"}</button>}<button type="button" className="icon pcv-sidex" aria-label="Skrýt panel" title="Skrýt" onClick={() => setSide(false)}><Ico name="cross" /></button></div>
            {textEdit ? <textarea className="field pcv-edit" value={e.text} onChange={(ev) => handle.update({ ...e, text: ev.target.value })} />
              : <div className="md pcv-text" dangerouslySetInnerHTML={{ __html: markdown(e.text || "") }} />}
            {e.questions?.length > 0 && <PlanQuestions questions={e.questions} answers={e.answers} onChange={(answers) => handle.update({ ...e, answers })} onSend={handle.answer} busy={busy} readOnly={!proposed} />}
          </aside>
        )}
      </div>

      {proposed && (
        <footer className="pcv-bar">
          <span className="mute">{edited ? "Plán jste upravili: agent provede upravenou verzi." : "Zkontrolujte plán; můžete ho upravit, odpovědět na otázky nebo ho rovnou provést."}</span>
          <span className="grow" />
          {edited && <button type="button" onClick={() => handle.update({ ...e, plan: e.original.plan, text: e.original.text })} title="Zahodit úpravy a vrátit se k návrhu agenta"><Ico name="undo" />Návrh agenta</button>}
          <button type="button" className="danger" onClick={handle.discard}>Zahodit plán</button>
          <button type="button" className="primary" disabled={busy} onClick={handle.approve}>{edited ? "Provést upravený plán" : "Provést plán"}</button>
        </footer>
      )}
    </section>
  );
}
