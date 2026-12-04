// uuBml diagram inside a uu5string: an empty diagram to insert, reading and writing its value, and the editor of the diagram
// (UuBml.Draw.Diagram of uu_bml_drawg04 in edit mode — it works outside uuEcc, see docs/phase0-findings.md).
import React from "react";
import { useState, useEffect, BackgroundProvider, AppBackgroundProvider } from "uu5g05";
import { t } from "./i18n.js";

const EMPTY = {
  id: "diagram", size: { width: 960, height: 480 },
  editMode: { frameVisible: true, gridVisible: true, socketsVisible: false, plugsVisible: false, anchorsVisible: false, consoleVisible: false },
  presentationMode: { frameVisible: false, gridVisible: false, socketsVisible: false, plugsVisible: false, anchorsVisible: false },
  elementMap: {}, elementZOrderList: [],
};
// a value inside a uu5string attribute: backslashes and quotes escaped (as uuCourseKit and the generator of the app write it)
const attr = (v) => JSON.stringify(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
export const BML_TEMPLATE = `<UuBml.Draw.Diagram simpleMode=true value="<uu5json/>${attr(EMPTY)}"/>`;

// The text is edited as a string, only inside the tag of the diagram: Utils.Uu5String#toString() of uu5g05 drops the <uu5string/>
// at the start, which turns the whole text into plain text (and it rewrites the rest of the text, too).
const TAG = "<UuBml.Draw.Diagram";
/** The first diagram of a uu5string: { start, end, tag } (quotes and escapes respected), or null. */
function findTag(text) {
  const s = String(text ?? ""), i = s.indexOf(TAG);
  if (i < 0) return null;
  let q = false;
  for (let j = i + TAG.length; j < s.length; j++) {
    const c = s[j];
    if (c === "\\") { j++; continue; }
    if (c === '"') q = !q;
    else if (!q && s.startsWith("/>", j)) return { start: i, end: j + 2, tag: s.slice(i, j + 2) };
  }
  return null;
}
const VALUE = /(\svalue=")((?:\\.|[^"\\])*)"/;
const SIMPLE = /\s+simpleMode=(?:true|false|\\*"(?:true|false)\\*")/g;

/** The value of the first diagram in a uu5string (an object), or null. */
export function bmlValueOf(text) {
  const m = VALUE.exec(findTag(text)?.tag ?? "");
  if (!m) return null;
  try { return JSON.parse(m[2].replace(/\\(.)/g, "$1").replace(/^<uu5json\s*\/>/, "")); } catch { return null; }
}

/** Whether the first diagram of a uu5string is in simple mode (no name, toolbar or download buttons); a new one is. */
export function bmlSimpleOf(text) {
  const d = findTag(text);
  return d ? /\ssimpleMode=\\*"?true/.test(d.tag) : true;
}

/** The text with the value (and the simple mode, if given) of its first diagram replaced; the rest of the text stays as it is. */
export function withBmlValue(text, value, simpleMode) {
  const s = String(text ?? ""), d = findTag(s);
  if (!d) return text;
  const v = typeof value === "string" ? JSON.parse(value.replace(/^<uu5json\s*\/>/, "")) : value;
  let tag = VALUE.test(d.tag) ? d.tag.replace(VALUE, () => ` value="<uu5json/>${attr(v)}"`) : d.tag.replace(/\/>$/, ` value="<uu5json/>${attr(v)}"/>`);
  if (typeof simpleMode === "boolean") tag = tag.replace(SIMPLE, "").replace(TAG, simpleMode ? `${TAG} simpleMode=true` : TAG);
  return s.slice(0, d.start) + tag + s.slice(d.end);
}

let libPromise = null;
/** uu_bml_drawg04 through the uu5 loader (the library registry resolves it, as for uu5strings). */
function loadBml() {
  libPromise ??= (async () => {
    const m = await window.Uu5Loader.import("uu_bml_drawg04");
    const lib = { ...m, ...(m.default ?? {}) };
    if (!lib.Draw?.Diagram) throw new Error("UuBml.Draw.Diagram is not in the library.");
    return lib;
  })();
  libPromise.catch(() => { libPromise = null; });
  return libPromise;
}

/** Full-window editor of a diagram. `onSave(value, simpleMode)` gets the new value of the diagram and its simple mode. */
export default function BmlEditor({ value, simpleMode = true, onSave, onClose }) {
  const [lib, setLib] = useState(null);
  const [simple, setSimple] = useState(simpleMode);
  const [error, setError] = useState(null);
  useEffect(() => { loadBml().then((l) => setLib(() => l), (e) => setError(e.message)); }, []);
  // the light AppBackgroundProvider below paints the body (in its effect, before ours): its colours of the app are read at the first
  // render and given back when the editor closes
  const [bodyStyle] = useState(() => document.body.getAttribute("style"));
  useEffect(() => () => setTimeout(() => { if (bodyStyle == null) document.body.removeAttribute("style"); else document.body.setAttribute("style", bodyStyle); }), []);
  // the editor of uu_bml_drawg04 has no dark variant (dark-blue icons on its panel): it stays light in the dark theme too
  return (
    <AppBackgroundProvider background="light">
    <BackgroundProvider background="light">
    <div id="bml-editor" role="dialog" aria-label={t("Editor diagramu uuBml", "uuBml diagram editor")}>
      {error ? (
        <div className="bml-msg"><p>{t("Editor diagramu se nepodařilo načíst", "Couldn’t load the diagram editor")}: {error}</p><button type="button" onClick={onClose}>{t("Zavřít", "Close")}</button></div>
      ) : !lib ? <div className="bml-msg mute">{t("Načítám editor diagramu…", "Loading the diagram editor…")}</div> : (
        <lib.Draw.Diagram
          value={value ?? EMPTY}
          simpleMode={simple}
          editMode={{
            edit: true,
            onChange: (e) => { if (typeof e?.props?.simpleMode === "boolean") setSimple(e.props.simpleMode); },
            onEditEnd: (e) => { const v = e?.props?.value; if (v) onSave(v, e?.props?.simpleMode ?? simple); else onClose(); },
          }}
        />
      )}
    </div>
    </BackgroundProvider>
    </AppBackgroundProvider>
  );
}
