// Form fields of the editors, in the look of uu5Mock Studio (its inputs, buttons, segmented controls).
// LSI values are maps language → text; the editors edit one language at a time (`lang`).
import React from "react";
import { useState, useMemo, Utils } from "uu5g05";
import { Ico } from "./ui.jsx";
import BmlEditor, { BML_TEMPLATE, bmlValueOf, withBmlValue } from "./BmlEditor.jsx";

export const UU5 = "<uu5string/>";
export const isUu5 = (t) => /^\s*<uu5string\s*\/>/.test(String(t ?? ""));
export const setLsi = (map, lang, text) => ({ ...(map ?? {}), [lang]: text });
export const getLsi = (map, lang) => (map && typeof map === "object" ? map[lang] ?? "" : typeof map === "string" ? map : "");

export function Field({ label, help, children, wide }) {
  return (
    <label className={`ef${wide ? " wide" : ""}`}>
      <span className="ef-label">{label}</span>
      {children}
      {help && <span className="ef-help">{help}</span>}
    </label>
  );
}

export function Text({ label, help, value, onChange, placeholder, wide }) {
  return <Field label={label} help={help} wide={wide}><input className="field" value={value ?? ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} /></Field>;
}

export function NumberField({ label, help, value, onChange, min, max }) {
  return <Field label={label} help={help}><input className="field" type="number" min={min} max={max} value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} /></Field>;
}

export function Select({ label, help, value, onChange, options, wide }) {
  return (
    <Field label={label} help={help} wide={wide}>
      <select className="field" value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)}>
        {options.map(([v, l]) => <option key={String(v)} value={v ?? ""}>{l}</option>)}
      </select>
    </Field>
  );
}

export function Toggle({ label, help, value, onChange }) {
  return (
    <label className="ef ef-toggle">
      <input type="checkbox" className="st-tog" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
      <span><span className="ef-label">{label}</span>{help && <span className="ef-help">{help}</span>}</span>
    </label>
  );
}

/** Plain text of one language of an LSI map. */
export function LsiText({ label, help, value, lang, onChange, placeholder, wide }) {
  const others = Object.entries(value ?? {}).filter(([l, t]) => l !== lang && t);
  return (
    <Field label={<>{label} <span className="ef-lang">{lang}</span></>} help={help ?? (others.length && !getLsi(value, lang) ? `Jiné jazyky: ${others.map(([l, t]) => `${l}: ${String(t).slice(0, 40)}`).join(" · ")}` : undefined)} wide={wide}>
      <input className="field" value={getLsi(value, lang)} placeholder={placeholder} onChange={(e) => onChange(setLsi(value, lang, e.target.value))} />
    </Field>
  );
}

/** Rendered uu5string (as uuCourseKit shows it). */
export function Uu5Preview({ text }) {
  const children = useMemo(() => {
    if (!text) return null;
    if (!isUu5(text)) return text;
    try { return new Utils.Uu5String(text).toChildren(); } catch (e) { return <span className="ef-err">Chyba v uu5stringu: {String(e.message ?? e)}</span>; }
  }, [text]);
  return <div className="uu5-content ef-preview">{children ?? <span className="mute">—</span>}</div>;
}

/**
 * uu5string content of one language: the source and its live preview side by side. The toolbar inserts a uuBml diagram and opens the
 * diagram editor (UuBml.Draw.Diagram in edit mode) for a diagram in the text.
 */
export function Uu5Field({ label, help, value, lang, onChange, rows = 5, plain = false }) {
  const text = getLsi(value, lang);
  const [mode, setMode] = useState("split"); // split | source | preview
  const [bml, setBml] = useState(false);
  const set = (t) => onChange(setLsi(value, lang, t));
  const hasBml = /<UuBml\.Draw\.Diagram\b/.test(text);
  const insertBml = () => set(`${isUu5(text) ? text : UU5 + (text || "")}\n${BML_TEMPLATE}`);
  return (
    <div className="ef wide">
      <div className="ef-head">
        <span className="ef-label">{label} <span className="ef-lang">{lang}</span></span>
        <span className="grow" />
        {!plain && (
          <>
            <button type="button" className="ef-tool" onClick={insertBml} title="Vloží prázdný uuBml diagram"><Ico name="plus" />uuBml diagram</button>
            {hasBml && <button type="button" className="ef-tool" onClick={() => setBml(true)} title="Otevře editor diagramu"><Ico name="settings" />Upravit diagram</button>}
          </>
        )}
        <span className="ef-seg" role="radiogroup" aria-label="Zobrazení">
          {[["source", "Zdroj"], ["split", "Obojí"], ["preview", "Náhled"]].map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={mode === v} onClick={() => setMode(v)}>{l}</button>)}
        </span>
      </div>
      <div className={`ef-uu5 ${mode}`}>
        {mode !== "preview" && <textarea className="field mono" rows={rows} spellCheck={false} value={text} placeholder={plain ? "" : `${UU5}Text…`} onChange={(e) => set(e.target.value)} />}
        {mode !== "source" && <Uu5Preview text={text} />}
      </div>
      {help && <span className="ef-help">{help}</span>}
      {bml && <BmlEditor value={bmlValueOf(text)} onClose={() => setBml(false)} onSave={(v) => { set(withBmlValue(text, v)); setBml(false); }} />}
    </div>
  );
}

/** A list editor: rows with move up / down / remove, an add button; `min` / `max` from the data model. */
export function ListEditor({ items, onChange, render, make, min = 0, max = 99, addLabel = "Přidat", marker }) {
  const move = (i, d) => { const l = [...items]; const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; onChange(l); };
  return (
    <div className="le">
      {items.map((it, i) => (
        <div key={i} className="le-row">
          <span className="le-n">{marker ? marker(i) : `${i + 1}.`}</span>
          <div className="le-body">{render(it, (v) => onChange(items.map((x, n) => (n === i ? v : x))), i)}</div>
          <span className="le-tools">
            <button type="button" className="icon" title="Nahoru" aria-label="Nahoru" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
            <button type="button" className="icon" title="Dolů" aria-label="Dolů" disabled={i === items.length - 1} onClick={() => move(i, 1)}>↓</button>
            <button type="button" className="icon" title="Odebrat" aria-label="Odebrat" disabled={items.length <= min} onClick={() => onChange(items.filter((_, n) => n !== i))}><Ico name="cross" /></button>
          </span>
        </div>
      ))}
      <button type="button" className="ef-tool" disabled={items.length >= max} onClick={() => onChange([...items, make()])}><Ico name="plus" />{addLabel}</button>
    </div>
  );
}

/** Issues of the schema for the editor: { path → message }. */
export function issuesByPath(validation) {
  const out = {};
  for (const i of validation?.issues ?? []) (out[i.path || ""] ??= []).push(i.message);
  return out;
}

export function Issues({ validation }) {
  if (!validation || validation.ok) return null;
  return (
    <div className="cv-card cv-warn">
      <b>Neodpovídá datovému modelu uuCourseKit</b> <span className="mute">(uloží se jako rozpracované, publikovat půjde po opravě)</span>
      {validation.issues.slice(0, 8).map((i, n) => <div key={n} className="mute">{i.path || "(celek)"}: {i.message}</div>)}
    </div>
  );
}
