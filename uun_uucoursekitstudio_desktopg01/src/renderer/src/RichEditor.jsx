// WYSIWYG editing of a uu5string: the RichText editor Uu5RichTextForms.Editor / InlineEditor of uu5richtextg01 (loaded on demand). The editor's value is an EditorState; its toString() is the uu5string kept in the course.
import React from "react";
import { useState, useEffect, useRef } from "uu5g05";
import { t } from "./i18n.js";
import { useEditableImages } from "./inlineImage.js";
import { sameUu5 } from "./uu5Same.js";

// uu5richtextg01 from the CDN (the uu5 example config does not map it; its dependencies uu5stringg01 and uu_i18ng01 it does)
const CDN = "https://cdng02.plus4u.net/b686718ad49d3ec4d88936576cd830c2/uu-uu5richtextg01/3.5.1/";
let lib = null, loading = null;
function loadLib() {
  if (lib) return Promise.resolve(lib);
  loading ??= (async () => {
    const imports = window.Uu5Loader.config().imports ?? {};
    if (!imports["uu5richtextg01-elements"]) {
      window.Uu5Loader.config({ imports: Object.fromEntries([["uu5richtextg01/", CDN], ...["uu5richtextg01", "uu5richtextg01-elements", "uu5richtextg01-forms", "uu5richtextg01-bricks"].map((n) => [n, `${CDN}${n}.min.js`])]) });
    }
    const m = await window.Uu5Loader.import("uu5richtextg01-forms");
    const L = m.default ?? m;
    if (!L.Editor) throw new Error("Uu5RichTextForms.Editor is not in the library.");
    return (lib = L);
  })();
  loading.catch(() => { loading = null; });
  return loading;
}

export const UU5 = "<uu5string/>";
// the toolbar for course content: formatting, lists, links, code, icons and raw uu5string (no Plus4U artifact / activity links, speech)
const ACTIONS = ["undo", "redo", "-", "bold", "italic", "underline", "strike", "sup", "sub", "removeFormat", "-", "textColor", "backgroundColor", "-",
  { action: "textAlign", itemList: ["textAlignLeft", "textAlignCenter", "textAlignRight", "textAlignJustify"] }, "indentIncrease", "indentDecrease", "-",
  "ol", "ul", "-", "link", "code", "icon", "uu5String", "-", "openInModal"];
const ACTIONS_INLINE = ["bold", "italic", "underline", "sup", "sub", "removeFormat", "-", "textColor", "-", "link", "code", "icon", "uu5String"];
/** The uu5string of an editor value ("" when the editor is empty). */
const toText = (v) => {
  // a gap $1 of a T01 / T09 task stays $1 (the editor writes "$" as &#36;)
  const s = (v?.toString?.() ?? "").replace(/&(?:#36|#x24|dollar);(?=\d)/gi, "$");
  return s.replace(/^<uu5string\s*\/>\s*$/, "") ? (s.startsWith("<uu5string") ? s : UU5 + s) : "";
};

/**
 * `value` is the uu5string, `onChange(uu5string)`; its pictures are shown loaded (see useEditableImages). The editor keeps its own EditorState while the author types; a value from outside
 * (the source view, the agent) replaces it. The editor writes a text it only opened in its own way (uu5Same.js): such a text is not saved, and a text
 * edited back to what it was when it came gives that very text again, so that no change is left where there is none.
 */
export function RichEditor({ value: raw, onChange: emit, inline = false, placeholder, autoFocus }) {
  // pictures of the course or of uuCourseKit (which need the author's token) are shown as blob URLs; the text given out keeps their src
  const { shown: value, restore } = useEditableImages(raw || "");
  const given = useRef(raw || ""); // the text as it came (from the course, the source view or the agent)
  const last = useRef(raw || ""); // the text last given out
  const onChange = (s) => {
    let out = restore(s);
    if (sameUu5(out, given.current)) out = given.current;
    if (out === last.current) return;
    last.current = out;
    emit(out);
  };
  const [L, setL] = useState(lib);
  const [error, setError] = useState(null);
  const [state, setState] = useState(value || "");
  const emitted = useRef(value || "");
  useEffect(() => { if (!L) loadLib().then(setL, (e) => setError(e.message ?? String(e))); }, []);
  // a text from outside replaces the editor's state; the editor's own text coming back (also the text as it came, given out again) does not
  useEffect(() => { if ((value || "") !== emitted.current && (raw || "") !== last.current) { emitted.current = value || ""; given.current = last.current = raw || ""; setState(value || ""); } }, [value]);
  if (error) return <div className="ef-err">{t("Vizuální editor se nenačetl", "The visual editor failed to load")}: {error}</div>;
  if (!L) return <div className="re-loading mute">{t("Načítám editor…", "Loading the editor…")}</div>;
  // the input of uu5RichText with its own frame and the toolbar inside (not a floating one)
  // (also for short texts: the InlineEditor opens its own "Update content" modal whose cross does not close it)
  const Comp = L.Editor;
  return (
    <div className={`re ${inline ? "re-inline" : "re-block"}`}>
      <Comp value={state} placeholder={placeholder} autoFocus={autoFocus} actionList={inline ? ACTIONS_INLINE : ACTIONS} external={false} initialExpanded={!inline}
        onChange={(e) => { const v = e.data.value; setState(v ?? ""); const s = toText(v); emitted.current = s; onChange(s); }} />
    </div>
  );
}
