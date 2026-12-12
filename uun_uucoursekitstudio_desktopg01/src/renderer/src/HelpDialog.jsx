// Help → User Guide… (as uu5Mock Studio, helpDialog.js): the chapters of docs/user/<lang> in a
// window over the app. On the left the search field and either the contents (chapters, the sections of the open one) or the results
// of a search; on the right the chapter. Links between the chapters open there, ← goes back, the searched words are marked.
import React from "react";
import { useState, useEffect, useRef, useMemo } from "uu5g05";
import { call } from "./api.js";
import { markdownDoc } from "./markdown.js";
import { parseChapters, searchDocs, queryWords, headingSlug } from "@uun/uustudio-core/helpDocs";
import { Ico } from "./ui.jsx";
import { t, uiLang } from "./i18n.js";

/** `at` { file, anchor } to open at; `search` words put into the search field (Show All Help Topics of the macOS Help menu). */
export default function HelpDialog({ at = null, search = "", onClose }) {
  const [chapters, setChapters] = useState(null);
  const [error, setError] = useState("");
  const [cur, setCur] = useState(null); // { file, anchor, mark, n }
  const [query, setQuery] = useState(search);
  const [shownQuery, setShownQuery] = useState(search);
  const history = useRef([]);
  const docRef = useRef(null), qRef = useRef(null);
  const title = t("Uživatelská příručka", "User guide");

  useEffect(() => {
    setChapters(null); setError(""); history.current = [];
    call("help:docs", uiLang).then((files) => {
      if (!files?.length) throw new Error(t("nenašly se žádné kapitoly", "no chapters were found"));
      const ch = parseChapters(files, t("Přehled", "Overview"));
      setChapters(ch);
      setCur({ file: at?.file && ch.some((c) => c.file === at.file) ? at.file : ch[0].file, anchor: at?.anchor ?? "", mark: "", n: 0 });
    }, (e) => setError(e.message));
  }, []);
  useEffect(() => { qRef.current?.focus(); }, [chapters]);
  useEffect(() => { const id = setTimeout(() => setShownQuery(query), 120); return () => clearTimeout(id); }, [query]);

  const chapter = chapters?.find((c) => c.file === cur?.file) ?? null;
  const html = useMemo(() => (chapter ? markdownDoc(chapter.text, { docLinks: true }) : ""), [chapter]);
  const results = useMemo(() => (chapters && shownQuery.trim() ? searchDocs(chapters, shownQuery) : null), [chapters, shownQuery]);

  /** Opens a chapter (and a heading); `push: false` when going back. */
  const show = (file, anchor = "", { mark = "", push = true } = {}) => {
    if (push && cur) history.current.push({ file: cur.file, top: docRef.current?.scrollTop ?? 0 });
    setCur({ file: file || cur?.file, anchor, mark, n: Date.now() });
  };
  const back = () => { const h = history.current.pop(); if (h) setCur({ file: h.file, anchor: "", mark: "", top: h.top, n: Date.now() }); };

  // after the chapter is painted: the ids of the headings (as the links expect them), the marks of the search, the scroll position
  useEffect(() => {
    const doc = docRef.current; if (!doc || !chapter) return;
    doc.innerHTML = html;
    const seen = new Map();
    for (const h of doc.querySelectorAll("h1, h2, h3, h4")) { const base = headingSlug(h.textContent), n = seen.get(base) ?? 0; seen.set(base, n + 1); h.id = `hp-${n ? `${base}-${n}` : base}`; }
    const words = queryWords(cur.mark), marks = [];
    if (words.length) {
      const re = new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "gi");
      const walker = document.createTreeWalker(doc, NodeFilter.SHOW_TEXT), nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      for (const n of nodes) {
        const s = n.nodeValue; re.lastIndex = 0; if (!re.test(s)) continue;
        const frag = document.createDocumentFragment(); let last = 0; re.lastIndex = 0;
        for (let m; (m = re.exec(s));) { frag.append(s.slice(last, m.index)); const mk = document.createElement("mark"); mk.textContent = m[0]; marks.push(mk); frag.append(mk); last = m.index + m[0].length; }
        frag.append(s.slice(last)); n.replaceWith(frag);
      }
    }
    const target = cur.anchor ? doc.querySelector(`#hp-${CSS.escape(cur.anchor)}`) : null;
    if (target) target.scrollIntoView({ block: "start" }); else if (marks[0]) marks[0].scrollIntoView({ block: "center" }); else doc.scrollTop = cur.top ?? 0;
  }, [html, cur?.n]);

  const onDocClick = (e) => {
    const a = e.target.closest("a"); if (!a) return;
    e.preventDefault();
    if (a.dataset.href) call("help:openUrl", a.dataset.href).catch(() => {});
    else if ("doc" in a.dataset) show(a.dataset.doc || cur.file, a.dataset.anchor);
  };
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (query) setQuery(""); else onClose(); }
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") { e.preventDefault(); qRef.current?.focus(); qRef.current?.select(); }
  };

  return (
    <div id="helpbox" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={onKey}>
      <div className="card" role="dialog" aria-modal="true" aria-labelledby="hp-title">
        <div className="dlg-head">
          <button className="hp-back icon" type="button" title={t("Zpět", "Back")} aria-label={t("Zpět", "Back")} disabled={!history.current.length} onClick={back}>←</button>
          <h2 id="hp-title">{title}</h2>
          <button type="button" className="dlg-x icon" title={t("Zavřít (Esc)", "Close (Esc)")} aria-label={t("Zavřít", "Close")} onClick={onClose}><Ico name="cross" /></button>
        </div>
        <div className="hp-main">
          <nav className="hp-side" aria-label={t("Obsah", "Contents")}>
            <input ref={qRef} className="hp-q" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Hledat v nápovědě", "Search the guide")} aria-label={t("Hledat v nápovědě", "Search the guide")} spellCheck={false}
              onKeyDown={(e) => { if (e.key === "Enter" && results?.[0]) { e.preventDefault(); show(results[0].file, results[0].id, { mark: query }); } }} />
            <div className="hp-list" role="list">
              {results ? (results.length === 0
                ? <p className="hp-none mute">{queryWords(shownQuery).length ? t("Nic nenalezeno. Zkuste jiná slova.", "Nothing found. Try other words.") : t("Napište aspoň dvě písmena.", "Type at least two letters.")}</p>
                : <>
                  <p className="hp-count mute">{results.length === 40 ? "40+" : results.length} {t("výsledků", results.length === 1 ? "result" : "results")}</p>
                  {results.map((r) => <button key={`${r.file}#${r.id}`} type="button" role="listitem" className="hp-res" onClick={() => show(r.file, r.id, { mark: query })}><b>{r.title}</b><small className="mute">{r.chapter}</small><span>{r.snippet}</span></button>)}
                </>)
                : (chapters ?? []).flatMap((c) => [
                  <button key={c.file} type="button" role="listitem" className={`hp-ch${c.file === cur?.file ? " on" : ""}`} onClick={() => show(c.file)}>{c.title}</button>,
                  ...(c.file === cur?.file ? c.sections.filter((s) => s.level === 2).map((s) => <button key={`${c.file}#${s.id}`} type="button" className="hp-sec" onClick={() => show(c.file, s.id)}>{s.title}</button>) : []),
                ])}
            </div>
          </nav>
          {error ? <article className="hp-doc"><p className="err">{t(`Nápovědu se nepodařilo načíst: ${error}`, `The guide could not be read: ${error}`)}</p></article>
            : <article className="hp-doc" tabIndex={-1} ref={docRef} onClick={onDocClick} />}
        </div>
      </div>
    </div>
  );
}
