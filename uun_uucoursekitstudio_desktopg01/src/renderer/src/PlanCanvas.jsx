// The plan over the whole canvas (after uu5Mock Studio, the plan card in #docview): the proposed structure of the course as an
// editable outline (blocks → topics → lessons → cards and questions), the summary of the agent, its questions, and the actions —
// full screen, back to the agent's proposal, discard, carry out. Edits are kept in the chat entry (and sent with the approval).
import React from "react";
import { useState, useEffect } from "uu5g05";
import { Ico } from "./ui.jsx";
import { markdown } from "./markdown.js";
import PlanQuestions from "./PlanQuestions.jsx";
import { planCounts } from "./ChatPanel.jsx";
import { ITEM_TYPES, updateNode, removeNode, moveNode, addChild } from "./coursePlan.js";
import { QUESTION_LABEL } from "./editors.jsx";

const CHANGE_LABEL = { add: "nové", modify: "změna", keep: "beze změny", remove: "smazat" };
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
          <select className="pl-change" value={node.change ?? ""} onChange={(e) => set({ change: e.target.value || undefined })} aria-label="Změna">
            <option value="">—</option>{Object.entries(CHANGE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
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

/** `handle` from ChatPanel's onPlan: { entry, busy, update(entry), approve(), answer(), discard(), close() }. */
export default function PlanCanvas({ handle }) {
  const { entry: e, busy } = handle;
  const [full, setFull] = useState(false);
  const [textEdit, setTextEdit] = useState(false);
  const proposed = e.state === "proposed";
  const edited = JSON.stringify(e.plan) !== JSON.stringify(e.original?.plan) || e.text !== e.original?.text;
  const setPlan = (plan) => handle.update({ ...e, plan });
  useEffect(() => {
    const k = (ev) => { if (ev.key === "Escape" && full && !ev.target.closest?.("input,textarea,select")) { ev.stopPropagation(); setFull(false); } };
    document.addEventListener("keydown", k, true);
    return () => document.removeEventListener("keydown", k, true);
  }, [full]);
  useEffect(() => { document.body.classList.toggle("plan-full", full); return () => document.body.classList.remove("plan-full"); }, [full]);

  return (
    <section id="plancanvas" className={full ? "full" : ""} aria-label="Plán">
      <header className="pc-head">
        <div className="pc-titles">
          <span className="mute pc-k">Plán agenta</span>
          <h2 className="pc-name">{e.title || "Plán"}</h2>
          <span className={`plan-state ${e.state}`}>{{ proposed: edited ? "návrh · upravený" : "návrh", approved: "schválený", superseded: "nahrazený novějším", discarded: "zahozený" }[e.state]}</span>
          {e.plan && <span className="mute pc-count">{planCounts(e.plan)}</span>}
        </div>
        <div className="pc-ctl">
          {proposed && edited && <button type="button" onClick={() => handle.update({ ...e, plan: e.original.plan, text: e.original.text })} title="Vrátit úpravy a vrátit se k návrhu agenta"><Ico name="undo" />Návrh agenta</button>}
          <button type="button" className="icon" title={full ? "Zmenšit (Esc)" : "Celá obrazovka"} aria-label={full ? "Zmenšit" : "Celá obrazovka"} onClick={() => setFull(!full)}>
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">{full ? <><polyline points="4 14 10 14 10 20" /><polyline points="20 10 14 10 14 4" /><line x1="14" y1="10" x2="21" y2="3" /><line x1="3" y1="21" x2="10" y2="14" /></> : <><polyline points="15 3 21 3 21 9" /><polyline points="9 21 3 21 3 15" /><line x1="21" y1="3" x2="14" y2="10" /><line x1="3" y1="21" x2="10" y2="14" /></>}</svg>
          </button>
          {proposed && <button type="button" className="danger" onClick={handle.discard}>Zahodit</button>}
          {proposed && <button type="button" className="primary" disabled={busy} onClick={handle.approve}>{edited ? "Provést upravený plán" : "Provést plán"}</button>}
          <button type="button" className="icon dlg-x" title="Zavřít plán" aria-label="Zavřít plán" onClick={handle.close}><Ico name="cross" /></button>
        </div>
      </header>
      <div className="pc-cols">
        <div className="pc-main">
          {e.plan ? (
            <>
              <div className="pc-sec-h"><b>Struktura kurzu</b>{proposed && <span className="mute">Upravujte přímo: názvy, cíle lekcí, typy otázek, pořadí. Změny se pošlou agentovi se schválením.</span>}</div>
              <div className="pl-tree">
                {e.plan.blocks.map((b, i) => <Node key={i} node={b} path={[i]} len={e.plan.blocks.length} plan={e.plan} edit={proposed} onChange={setPlan} />)}
                {proposed && <button type="button" className="pl-add-block" onClick={() => setPlan(addChild(e.plan, []))}><Ico name="plus" />Blok</button>}
              </div>
            </>
          ) : <div className="pc-empty mute">Plán nemá strukturu kurzu, jen text (vpravo).</div>}
        </div>
        <aside className="pc-side">
          <div className="pc-sec-h"><b>Shrnutí</b>{proposed && <button type="button" className="pc-mini" onClick={() => setTextEdit(!textEdit)}>{textEdit ? "Hotovo" : "Upravit"}</button>}</div>
          {textEdit ? <textarea className="field pc-edit" value={e.text} onChange={(ev) => handle.update({ ...e, text: ev.target.value })} />
            : <div className="md pc-text" dangerouslySetInnerHTML={{ __html: markdown(e.text || "") }} />}
          {e.questions?.length > 0 && <PlanQuestions questions={e.questions} answers={e.answers} onChange={(answers) => handle.update({ ...e, answers })} onSend={handle.answer} busy={busy} readOnly={!proposed} />}
        </aside>
      </div>
    </section>
  );
}
