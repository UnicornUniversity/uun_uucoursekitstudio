// Form fields of the editors, in the look of uu5Mock Studio (its inputs, buttons, segmented controls).
// LSI values are maps language → text; the editors edit one language at a time (`lang`).
import { RichEditor } from "@uun/uustudio-ui/RichEditor.jsx";
import { EccEditor } from "@uun/uustudio-ui/EccEditor.jsx";
import { flushPendingEdits, requestSave } from "@uun/uustudio-ui/pendingEdits.js";
import React from "react";
import { useState, useMemo, useRef, Utils } from "uu5g05";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import BmlEditor, { BML_TEMPLATE, bmlValueOf, bmlSimpleOf, withBmlValue } from "@uun/uustudio-ui/BmlEditor.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { wrap, unlayout, singleWrap } from "../../main/courseModel/layout.mjs";
import { call } from "./api.js";
import { useProjectDir, useShownImages, imageTag } from "@uun/uustudio-ui/inlineImage.js";

export const UU5 = "<uu5string/>";
export const isUu5 = (s) => /^\s*<uu5string\s*\/>/.test(String(s ?? ""));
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
  const others = Object.entries(value ?? {}).filter(([l, s]) => l !== lang && s);
  return (
    <Field label={<>{label} <span className="ef-lang">{lang}</span></>} help={help ?? (others.length && !getLsi(value, lang) ? `${t("Jiné jazyky", "Other languages")}: ${others.map(([l, s]) => `${l}: ${String(s).slice(0, 40)}`).join(" · ")}` : undefined)} wide={wide}>
      <input className="field" value={getLsi(value, lang)} placeholder={placeholder} onChange={(e) => onChange(setLsi(value, lang, e.target.value))} />
    </Field>
  );
}

/** Whether a uu5string holds components (uuBml diagrams, bricks…) beyond the formatting the visual editor handles. */
export const hasComponents = (s) => /<(?:UuBml|Uu5Bricks|Uu5ImagingBricks|UU5|Uu5Elements|Uu5TilesBricks|Uu5CodeKit|Uu5ChartsBricks)[.\w]*\b/.test(String(s ?? ""));

/** Rendered uu5string (as uuCourseKit shows it). */
export function Uu5Preview({ text: raw, bare = false, inline = false }) {
  const text = useShownImages(useMemo(() => singleWrap(raw), [raw])); // a text wrapped twice shows as its inner wrapper
  const children = useMemo(() => {
    if (!text) return null;
    if (!isUu5(text)) return text;
    try { return new Utils.Uu5String(text).toChildren(); } catch (e) { return <span className="ef-err">{t("Chyba v uu5stringu", "Error in the uu5string")}: {String(e.message ?? e)}</span>; }
  }, [text]);
  if (bare) return inline ? <span className="uu5-content">{children}</span> : <div className="uu5-content">{children}</div>;
  return <div className="uu5-content ef-preview">{children ?? <span className="mute">—</span>}</div>;
}

/** The text with a component added at its end (as a uu5string). */
const appendTo = (text, tag) => `${isUu5(text) ? text : UU5 + (text || "")}${text && !/\n$/.test(text) ? "\n" : ""}${tag}`;
const hasBmlIn = (s) => /<UuBml\.Draw\.Diagram\b/.test(String(s ?? ""));

/** "Picture": the author picks a file, it is copied into assets/ of the course; `onPicked(tag)` gets the image brick to put into the text. */
function usePickImage(onPicked) {
  const dir = useProjectDir();
  const [busy, setBusy] = useState(false);
  const pick = async () => {
    if (!dir || busy) return;
    setBusy(true);
    try { const r = await call("assets:pickImage", dir); if (r?.path) onPicked(imageTag(r.path)); } catch (e) { window.alert?.(e.message ?? String(e)); } finally { setBusy(false); }
  };
  return { pick, busy, available: Boolean(dir) };
}

const ImageIco = () => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 17l-5-5-9 8" /></svg>;
const DiagramIco = () => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="6" rx="1" /><rect x="14" y="15" width="7" height="6" rx="1" /><path d="M6.5 9v4.5h11V15" /></svg>;

/** Pictures and diagrams: shown rendered first, their uu5string behind the </> button. */
const hasMedia = (s) => /<(?:Uu5ImagingBricks\.Image|UuBml\.Draw\.Diagram)\b/.test(String(s ?? ""));

/** The rendered text with a </> button in its corner (shown on hover or focus) that switches to its uu5string. */
function PreviewBox({ text, bare = false, source = false, onSource }) {
  return (
    <div className={`u5-prevbox${source ? " src" : ""}`}>
      <Uu5Preview text={text} bare={bare} />
      <button type="button" className={`u5-srcbtn${source ? " on" : ""}`} onClick={onSource}
        title={source ? t("Skrýt uu5string", "Hide the uu5string") : t("Zobrazit uu5string", "Show the uu5string")} aria-label={source ? t("Skrýt uu5string", "Hide the uu5string") : t("Zobrazit uu5string", "Show the uu5string")} aria-pressed={source}>{"</>"}</button>
    </div>
  );
}

/**
 * The text the editor works on: with a `layout` (courseModel/layout.mjs: the Section + RichText Block of card and question texts) the
 * uu5string inside the wrapper (the Blocks joined into one text, a picture or a diagram between them kept where it is); the editor's
 * changes are wrapped again. A text with its own Section is edited as it is.
 */
const shown = (text, layout) => (layout ? unlayout(text) : text);

/** A short uu5string (an answer): the inline RichText editor, or the source when it holds components; a picture or a uuBml diagram can be added. */
export function Uu5Inline({ value, lang, onChange, placeholder, layout }) {
  const text = shown(getLsi(value, lang), layout);
  const media = hasMedia(text);
  // a picture or a diagram is shown rendered, its uu5string behind </>; other components open in the source
  const [src, setSrc] = useState(() => hasComponents(text) && !media);
  const [bml, setBml] = useState(false);
  const set = (s) => onChange(setLsi(value, lang, layout ? wrap(s, layout) : s));
  const add = (tag) => { set(appendTo(text, tag)); setSrc(false); };
  const img = usePickImage(add);
  const hasBml = hasBmlIn(text);
  return (
    <div className="u5i-wrap">
      <div className="u5i">
        {src ? <input className="field mono" value={text} placeholder={placeholder ?? `${UU5}…`} onChange={(e) => set(e.target.value)} />
          : media ? <PreviewBox text={text} bare onSource={() => setSrc(true)} />
          : <RichEditor inline value={text} onChange={set} placeholder={placeholder ?? t("Text odpovědi…", "Answer text…")} />}
        {img.available && <button type="button" className="icon u5i-t" disabled={img.busy} title={t("Vložit obrázek", "Insert a picture")} aria-label={t("Vložit obrázek", "Insert a picture")} onClick={img.pick}><ImageIco /></button>}
        <button type="button" className={`icon u5i-t${hasBml ? " on" : ""}`} title={hasBml ? t("Upravit diagram uuBml", "Edit the uuBml diagram") : t("Vložit diagram uuBml", "Insert a uuBml diagram")} aria-label={hasBml ? t("Upravit diagram", "Edit diagram") : t("Vložit diagram", "Insert diagram")}
          onClick={() => { if (!hasBml) add(BML_TEMPLATE); setBml(true); }}><DiagramIco /></button>
        {(!media || src) && <button type="button" className={`icon u5i-t${src ? " on" : ""}`} title={src ? (media ? t("Zpět na náhled", "Back to the preview") : t("Upravit vizuálně", "Edit visually")) : t("Upravit zdroj (uu5string)", "Edit source (uu5string)")} aria-label={src ? t("Upravit vizuálně", "Edit visually") : t("Upravit zdroj", "Edit source")} onClick={() => setSrc(!src)}>{"</>"}</button>}
      </div>
      {bml && <BmlEditor value={bmlValueOf(hasBml ? text : appendTo(text, BML_TEMPLATE))} simpleMode={hasBml ? bmlSimpleOf(text) : true} onClose={() => setBml(false)} onSave={(v, sm) => { set(withBmlValue(text, v, sm)); setBml(false); requestSave(); }} />}
    </div>
  );
}

/**
 * uu5string content of one language: the source and its live preview side by side. The toolbar inserts a uuBml diagram and opens the
 * diagram editor (UuBml.Draw.Diagram in edit mode) for a diagram in the text.
 */
/** A uu5string field. `single`: one text for all languages (the sources of the course), not an LSI map; no pictures or diagrams. */
/** `plain`: a text without pictures and diagrams (the task of a gap question, T01 / T09): no Picture / uuBml buttons, a bare preview. */
export function Uu5Field({ label, help, value, lang, onChange, rows = 5, plain = false, layout, single = false }) {
  const raw = single ? (typeof value === "string" ? value : "") : getLsi(value, lang);
  const text = shown(raw, layout);
  // the section editor of uuEcc (as in uuCourseKit) for the visual mode: it renders every brick and edits the whole text with its wrapper;
  // a gap task (plain) and the sources (single) keep the RichText editor
  const ecc = !plain && !single;
  // visual (WYSIWYG) | split (source + preview) | preview; with the RichText editor a text with components it does not edit opens rendered,
  // its uu5string behind the </> button in the corner of the preview
  const [mode, setMode] = useState(() => (!ecc && hasComponents(text) ? "preview" : "visual"));
  const [bml, setBml] = useState(false);
  const valueRef = useRef(value);
  valueRef.current = value;
  const set = (s) => onChange(single ? s : setLsi(value, lang, layout ? wrap(s, layout) : s));
  // what the section editor still holds is given out first (it gives it out only when its editing ends)
  const flushed = async () => { await flushPendingEdits(); const v = valueRef.current; return shown(single ? (typeof v === "string" ? v : "") : getLsi(v, lang), layout); };
  const switchMode = async (v) => { if (mode === "visual" && ecc) await flushPendingEdits(); setMode(v); };
  const hasBml = hasBmlIn(text);
  // a new picture or diagram: the section editor shows it; with the RichText editor it is shown rendered (that editor keeps only formatting)
  const add = async (tag) => {
    const cur = ecc && mode === "visual" ? await flushed() : text;
    onChange(single ? appendTo(cur, tag) : setLsi(valueRef.current, lang, layout ? wrap(appendTo(cur, tag), layout) : appendTo(cur, tag)));
    if (!ecc) setMode("preview");
  };
  const insertBml = () => add(BML_TEMPLATE);
  const img = usePickImage(add);
  return (
    <div className="ef wide">
      <div className="ef-head">
        <span className="ef-label">{label} <span className="ef-lang">{single ? t("všechny jazyky", "all languages") : lang}</span></span>
        <span className="grow" />
        {!plain && !single && (
          <>
            {img.available && <button type="button" className="quiet sm" disabled={img.busy} onClick={img.pick} title={t("Vloží obrázek ze souboru; do uuCourseKit se nahraje při publikaci", "Inserts a picture from a file; it is uploaded to uuCourseKit when you publish")}><ImageIco />{t("Obrázek", "Picture")}</button>}
            <button type="button" className="quiet sm" onClick={insertBml} title={t("Vloží prázdný uuBml diagram", "Inserts an empty uuBml diagram")}><Ico name="plus" />uuBml diagram</button>
            {hasBml && <button type="button" className="quiet sm" onClick={async () => { if (ecc && mode === "visual") await flushPendingEdits(); setBml(true); }} title={t("Otevře editor diagramu", "Opens the diagram editor")}><Ico name="settings" />{t("Upravit diagram", "Edit diagram")}</button>}
          </>
        )}
        <span className="ef-seg" role="radiogroup" aria-label={t("Zobrazení", "View")}>
          {[["visual", t("Vizuálně", "Visual")], ["split", t("Zdroj", "Source")], ["preview", t("Náhled", "Preview")]].map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={mode === v} onClick={() => switchMode(v)}>{l}</button>)}
        </span>
      </div>
      {mode === "visual" ? (ecc ? <EccEditor key={lang} value={singleWrap(raw)} onChange={(s) => onChange(setLsi(valueRef.current, lang, layout ? wrap(s, layout) : s))} />
        : <RichEditor value={text} onChange={set} placeholder={t("Pište text…", "Write text…")} />) : <div className={`ef-uu5 ${mode}`}>
        {mode !== "preview" && <textarea className="field mono" rows={rows} spellCheck={false} value={text} placeholder={plain ? "" : `${UU5}${t("Text…", "Text…")}`} onChange={(e) => set(e.target.value)} />}
        {plain ? <Uu5Preview text={text} /> : <PreviewBox text={text} source={mode === "split"} onSource={() => setMode(mode === "split" ? "preview" : "split")} />}
      </div>}
      {help && <span className="ef-help">{help}</span>}
      {bml && <BmlEditor value={bmlValueOf(text)} simpleMode={bmlSimpleOf(text)} onClose={() => setBml(false)} onSave={(v, sm) => { onChange(single ? withBmlValue(valueRef.current, v, sm) : setLsi(valueRef.current, lang, layout ? wrap(withBmlValue(shown(getLsi(valueRef.current, lang), layout), v, sm), layout) : withBmlValue(getLsi(valueRef.current, lang), v, sm))); setBml(false); requestSave(); }} />}
    </div>
  );
}

export function ListEditor({ items, onChange, render, make, min = 0, max = 99, addLabel = t("Přidat", "Add"), marker }) {
  const move = (i, d) => { const l = [...items]; const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; onChange(l); };
  return (
    <div className="le">
      {items.map((it, i) => (
        <div key={i} className="le-row">
          <span className="le-n">{marker ? marker(i) : `${i + 1}.`}</span>
          <div className="le-body">{render(it, (v) => onChange(items.map((x, n) => (n === i ? v : x))), i)}</div>
          <span className="le-tools">
            <button type="button" className="icon" title={t("Nahoru", "Up")} aria-label={t("Nahoru", "Up")} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
            <button type="button" className="icon" title={t("Dolů", "Down")} aria-label={t("Dolů", "Down")} disabled={i === items.length - 1} onClick={() => move(i, 1)}>↓</button>
            <button type="button" className="icon" title={t("Odebrat", "Remove")} aria-label={t("Odebrat", "Remove")} disabled={items.length <= min} onClick={() => onChange(items.filter((_, n) => n !== i))}><Ico name="cross" /></button>
          </span>
        </div>
      ))}
      <button type="button" className="quiet sm" disabled={items.length >= max} onClick={() => onChange([...items, make()])}><Ico name="plus" />{addLabel}</button>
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
      <b>{t("Neodpovídá datovému modelu uuCourseKit", "Doesn’t match the uuCourseKit data model")}</b> <span className="mute">{t("(uloží se jako rozpracované, publikovat půjde po opravě)", "(saved as a draft; it can be published once fixed)")}</span>
      {validation.issues.slice(0, 8).map((i, n) => <div key={n} className="mute">{i.path || t("(celek)", "(whole)")}: {i.message}</div>)}
    </div>
  );
}
