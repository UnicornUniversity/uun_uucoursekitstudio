// uuBml diagram inside a uu5string: an empty diagram to insert, reading and writing its value, and the editor of the diagram
// (UuBml.Draw.Diagram of uu_bml_drawg04 in edit mode — it works outside uuEcc, see docs/phase0-findings.md).
import React from "react";
import { useState, useEffect, Utils } from "uu5g05";
import { t } from "./i18n.js";

const EMPTY = {
  id: "diagram", size: { width: 960, height: 480 },
  editMode: { frameVisible: true, gridVisible: true, socketsVisible: false, plugsVisible: false, anchorsVisible: false, consoleVisible: false },
  presentationMode: { frameVisible: false, gridVisible: false, socketsVisible: false, plugsVisible: false, anchorsVisible: false },
  elementMap: {}, elementZOrderList: [],
};
const attr = (v) => JSON.stringify(v).replace(/"/g, '\\"');
export const BML_TEMPLATE = `<UuBml.Draw.Diagram value="<uu5json/>${attr(EMPTY)}"/>`;

/** The uu5string objects of a text (Utils.Uu5String of uu5g05), or null when it does not parse. */
function parse(text) {
  try { return new Utils.Uu5String(text); } catch { return null; }
}
function findDiagram(node) {
  for (const c of node?.content ?? node?.children ?? []) {
    if (c && typeof c === "object") {
      if (c.tag === "UuBml.Draw.Diagram") return c;
      const inner = findDiagram(c);
      if (inner) return inner;
    }
  }
  return null;
}
const asObject = (v) => (typeof v === "string" ? (() => { try { return JSON.parse(v.replace(/^<uu5json\s*\/>/, "")); } catch { return null; } })() : v);

/** The value of the first diagram in a uu5string (an object), or null. */
export function bmlValueOf(text) {
  const d = findDiagram(parse(text));
  return d ? asObject(d.props?.value) : null;
}

/** The text with the value of its first diagram replaced. */
export function withBmlValue(text, value) {
  const doc = parse(text);
  const d = findDiagram(doc);
  if (!d) return text;
  d.props = { ...d.props, value };
  return doc.toString();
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

/** Full-window editor of a diagram. `onSave(value)` gets the new value of the diagram. */
export default function BmlEditor({ value, onSave, onClose }) {
  const [lib, setLib] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { loadBml().then((l) => setLib(() => l), (e) => setError(e.message)); }, []);
  return (
    <div id="bml-editor" role="dialog" aria-label={t("Editor diagramu uuBml", "uuBml diagram editor")}>
      {error ? (
        <div className="bml-msg"><p>{t("Editor diagramu se nepodařilo načíst", "Couldn’t load the diagram editor")}: {error}</p><button type="button" onClick={onClose}>{t("Zavřít", "Close")}</button></div>
      ) : !lib ? <div className="bml-msg mute">{t("Načítám editor diagramu…", "Loading the diagram editor…")}</div> : (
        <lib.Draw.Diagram
          value={value ?? EMPTY}
          editMode={{
            edit: true,
            onChange: () => {},
            onEditEnd: (e) => { const v = e?.props?.value; if (v) onSave(v); else onClose(); },
          }}
        />
      )}
    </div>
  );
}
