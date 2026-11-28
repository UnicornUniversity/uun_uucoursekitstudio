import React from "react";
import { useState, useEffect, Utils } from "uu5g05";
import { call, lsiText, KIND_LABEL } from "./api.js";

/** uu5string rendered as uuCourseKit shows it; anything else as text. */
export function Uu5Content({ value }) {
  const text = lsiText(value);
  if (!text) return <span className="mute">—</span>;
  if (!/^\s*<uu5string\s*\/>/.test(text)) return <span>{text}</span>;
  try { return <div className="uu5-content">{new Utils.Uu5String(text).toChildren()}</div>; } catch { return <code>{text}</code>; }
}

/** Read-only detail of a course entity (editing comes in phase 3). */
export default function EntityPanel({ dir, entityKey }) {
  const [entity, setEntity] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { setEntity(null); setError(null); call("course:entity", dir, entityKey).then(setEntity, (e) => setError(e.message)); }, [dir, entityKey]);
  if (error) return <div className="cv-card cv-warn">{error}</div>;
  if (!entity) return <p className="mute">Načítám…</p>;
  const kind = entityKey.split("/")[0], d = entity.data;
  const items = d.itemList ?? [];
  const rows = [
    ["Název", <Uu5Content value={d.name} />],
    ...(kind === "course" ? [["Titulek", <Uu5Content value={d.title} />], ["Úvod", <Uu5Content value={d.intro} />]] : []),
    ["Popis", <Uu5Content value={d.desc} />],
    ...(d.state ? [["Stav", d.state]] : []),
    ...(kind === "lesson" ? [["Obsah lekce", `${items.filter((i) => i.type === "knowledgeCard").length} kartiček, ${items.filter((i) => i.type === "question").length} otázek`], ["Studijní materiál", <Uu5Content value={d.studyMaterial} />]] : []),
  ];
  return (
    <>
      <h2 className="cv-h2">{KIND_LABEL[kind]}: {lsiText(d.name)}</h2>
      {!entity.validation.ok && (
        <div className="cv-card cv-warn"><b>Neodpovídá datovému modelu</b>{entity.validation.issues.slice(0, 6).map((i, n) => <div key={n} className="mute">{i.path || "(celek)"}: {i.message}</div>)}</div>
      )}
      <div className="cv-card cv-kv">{rows.map(([k, v]) => <React.Fragment key={k}><div>{k}</div><div>{v}</div></React.Fragment>)}</div>
      <details className="cv-card">
        <summary className="mute" style={{ cursor: "pointer" }}>Data (JSON)</summary>
        <pre className="cv-pre">{JSON.stringify(d, null, 2)}</pre>
      </details>
    </>
  );
}
