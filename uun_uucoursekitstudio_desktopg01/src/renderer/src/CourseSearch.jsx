// The search across the whole course above the tree in the sidebar (⌘F): while something is typed, the results stand in for the
// tree – the name of the block, topic, lesson, card, question or test, where it is and a piece of the text with the words marked.
// A click opens the item like a click in the tree; a hit is dragged into the chat like a row of the tree (dragItem.js). The search runs in the main process (course:search) on the saved model.
import React from "react";
import { useState, useEffect, useRef } from "uu5g05";
import { call } from "./api.js";
import { t } from "@uun/uustudio-ui/i18n.js";
import { esc } from "@uun/uustudio-ui/markdown.js";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { dragProps } from "./dragItem.js";

const KIND = { course: t("Kurz", "Course"), block: t("Blok", "Block"), topic: t("Téma", "Topic"), lesson: t("Lekce", "Lesson"), test: t("Test", "Test") };
const FIELD = { sources: t("zdroje", "sources"), desc: t("popis", "description"), startDesc: t("úvod", "intro"), endDesc: t("závěr", "ending"), task: t("zadání", "task"), solution: t("řešení", "solution"), instruction: t("pokyn", "instruction"), answerList: t("odpovědi", "answers"), successFeedback: t("zpětná vazba", "feedback"), errorFeedback: t("zpětná vazba", "feedback"), resultFeedback: t("zpětná vazba", "feedback"), title: t("titulek", "title"), intro: t("úvod", "intro") };

const fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** HTML of `text` with the query words marked (matched without case and diacritics). */
export function markWords(text, query) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length || !text) return esc(text ?? "");
  const f = fold(text), on = new Array(text.length).fill(false);
  for (const w of words) for (let i = f.indexOf(w); i >= 0; i = f.indexOf(w, i + w.length)) for (let k = i; k < i + w.length; k++) on[k] = true;
  let out = "", open = false;
  for (let i = 0; i < text.length; i++) {
    if (on[i] !== open) { out += on[i] ? "<mark>" : "</mark>"; open = on[i]; }
    out += esc(text[i]);
  }
  return open ? `${out}</mark>` : out;
}

/** `children` is the tree, shown while the field is empty. `lessonName(oid)` names the lesson of a card or question. */
export default function CourseSearch({ dir, lang, revision, lessonName, onPick, focusRef, children }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState(null);
  const [cur, setCur] = useState(0);
  const input = useRef(null);
  if (focusRef) focusRef.current = () => { input.current?.focus(); input.current?.select(); };
  useEffect(() => {
    if (!q.trim()) { setRes(null); return; }
    let live = true;
    const tm = setTimeout(() => call("course:search", dir, q, lang).then((r) => { if (live) { setRes(r); setCur(0); } }, () => live && setRes({ hits: [], total: 0 })), 120);
    return () => { live = false; clearTimeout(tm); };
  }, [q, dir, lang, revision]);
  const hits = res?.hits ?? [];
  const pick = (h) => onPick(h);
  return (
    <>
      <label className="cs-find">
        <Ico name="search" />
        <input ref={input} type="search" value={q} placeholder={t("Hledat v kurzu (⌘F)", "Search the course (⌘F)")} aria-label={t("Hledat v celém kurzu", "Search the whole course")} spellCheck={false} autoComplete="off"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") { if (q) { e.stopPropagation(); setQ(""); } else input.current?.blur(); }
            else if (e.key === "ArrowDown" && hits.length) { e.preventDefault(); setCur((c) => Math.min(hits.length - 1, c + 1)); }
            else if (e.key === "ArrowUp" && hits.length) { e.preventDefault(); setCur((c) => Math.max(0, c - 1)); }
            else if (e.key === "Enter" && hits[cur]) { e.preventDefault(); pick(hits[cur]); }
          }} />
        {res && <span className="cs-find-n mute">{res.total}</span>}
      </label>
      {!q.trim() ? children : !res ? <p className="mute ct-empty">{t("Hledám…", "Searching…")}</p> : (
        <div className="cs-hits" role="listbox" aria-label={t("Výsledky hledání", "Search results")}>
          {!hits.length && <p className="mute ct-empty">{t("Nic nenalezeno.", "Nothing found.")}</p>}
          {hits.map((h, i) => {
            const kind = h.kind === "knowledgeCard" ? <span className="ct-kind knowledgeCard">{"KC"}</span> : h.kind === "question" ? <span className="ct-kind question">{h.type}</span> : <span className="cs-hk">{KIND[h.kind] ?? h.kind}</span>;
            const where = [h.lessonOid ? lessonName(h.lessonOid) : "", h.snippet ? FIELD[h.field] ?? h.field : ""].filter(Boolean).join(" · ");
            const dragKind = h.kind === "knowledgeCard" ? t("Kartička", "Card") : h.kind === "question" ? t(`Otázka ${h.type ?? ""}`.trim(), `Question ${h.type ?? ""}`.trim()) : KIND[h.kind] ?? h.kind;
            const drag = dragProps({ key: h.key, kind: dragKind, name: h.name || t("(bez názvu)", "(untitled)"), ...(h.lessonOid ? { where: t(`lekce ${lessonName(h.lessonOid)}`, `lesson ${lessonName(h.lessonOid)}`) } : {}) });
            return (
              <button key={h.key + i} type="button" role="option" aria-selected={i === cur} className={`cs-hit${i === cur ? " on" : ""}`} onMouseEnter={() => setCur(i)} onClick={() => pick(h)} {...drag}>
                <span className="cs-hn">{kind}{h.hidden && <Ico name="hidden" />}<span className="cs-hname" dangerouslySetInnerHTML={{ __html: markWords(h.name || t("(bez názvu)", "(untitled)"), q) }} /></span>
                {where && <span className="cs-hw mute">{where}</span>}
                {h.snippet && <span className="cs-hs" dangerouslySetInnerHTML={{ __html: markWords(h.snippet, q) }} />}
              </button>
            );
          })}
          {res.total > hits.length && <p className="mute ct-empty">{t(`a dalších ${res.total - hits.length} – upřesněte hledání`, `and ${res.total - hits.length} more – refine the search`)}</p>}
        </div>
      )}
    </>
  );
}
