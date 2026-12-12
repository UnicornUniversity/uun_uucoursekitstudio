// The history of the course (journal.mjs): who changed what and when — the author's edits, the agent, downloads, publishing, changes taken
// over from a colleague and restores. HistoryView is the whole course (a timeline by days with the versions as milestones); useItemHistory
// gives an editor its "History" button and the dialog with the versions of that one item. Both show a change as ChangeDiff does in the
// review of changes and can put it back.
import React from "react";
import { useState, useEffect, useCallback, useMemo } from "uu5g05";
import { call, on, lsiText, KIND_LABEL } from "./api.js";
import { Ico, Confirm, Dialog, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t, plural, locale } from "@uun/uustudio-ui/i18n.js";
import { ChangeDiff, fieldName } from "./ChangeDiff.jsx";
import { PersonPhoto } from "./PersonPicker.jsx";

export const SOURCE = {
  edit: { label: t("Úprava", "Edit"), icon: "file" },
  undo: { label: t("Zpět", "Undo"), icon: "undo" },
  redo: { label: t("Znovu", "Redo"), icon: "undo" },
  agent: { label: t("Agent", "Agent"), icon: "sparkle" },
  pull: { label: t("Stažení", "Download"), icon: "download" },
  publish: { label: t("Publikace", "Publish"), icon: "upload" },
  take: { label: t("Převzetí", "Taken over"), icon: "copy" },
  restore: { label: t("Obnova", "Restore"), icon: "history" },
};
const CHANGE = { added: t("nové", "new"), removed: t("odebráno", "removed"), changed: t("změněno", "changed"), published: t("publikováno", "published") };
const SNAP = { manual: t("Ruční verze", "Manual version"), pull: t("Verze ze stažení", "Version from a download"), "before-pull": t("Verze před stažením", "Version before a download"), "before-restore": t("Verze před obnovením", "Version before a restore"), "before-publish": t("Verze před publikací", "Version before publishing"), "before-take": t("Verze před převzetím změn", "Version before taking changes over") };

const time = (iso) => new Date(iso).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
const dateTime = (iso) => new Date(iso).toLocaleString(locale(), { dateStyle: "medium", timeStyle: "short" });
function dayLabel(iso) {
  const d = new Date(iso), today = new Date(), y = new Date(); y.setDate(today.getDate() - 1);
  const same = (a, b) => a.toDateString() === b.toDateString();
  if (same(d, today)) return t("Dnes", "Today");
  if (same(d, y)) return t("Včera", "Yesterday");
  return d.toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}
const who = (by) => (by?.agent ? `${by.agent}${by.name ? ` · ${t("pro", "for")} ${by.name}` : ""}` : by?.name || t("Bez přihlášení", "Not signed in"));
const fieldsText = (it) => (it.fields?.length ? [...new Set(it.fields.map((f) => fieldName(f.split(".")[0], it.key.startsWith("knowledgeCard/"))))].slice(0, 4).join(", ") + (it.fields.length > 4 ? "…" : "") : "");

/** The journal of the course as the window keeps it: loads again when the course or the journal changes. */
function useJournal(dir, filter) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const key = JSON.stringify(filter ?? {});
  const load = useCallback(() => call("journal:list", dir, JSON.parse(key)).then((d) => { setData(d); setErr(null); }, (e) => setErr(e.message)), [dir, key]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const mine = (p) => p?.dir?.split(/[\\/]/).pop() === dir.split(/[\\/]/).pop();
    const a = on("journal:changed", (p) => { if (mine(p)) load(); }), b = on("course:changed", (p) => { if (mine(p)) load(); });
    return () => { a(); b(); };
  }, [dir, load]);
  return { data, err, load };
}

function Who({ by, size = 22 }) {
  return by?.agent
    ? <span className="hj-agent" style={{ width: size, height: size }} aria-hidden="true"><Ico name="sparkle" /></span>
    : <PersonPhoto uuIdentity={by?.uuIdentity} name={by?.name} size={size} />;
}

/** Putting items back as an entry had them; asks before overwriting what changed since. `which` "before" | "after". */
function useRevert(dir, onDone) {
  const toast = useToast();
  const [ask, setAsk] = useState(null); // { id, keys, which, conflicts }
  const run = useCallback(async (id, keys, which, force = false) => {
    try {
      const r = await call("journal:revert", dir, id, keys, { which, force });
      if (r.conflicts?.length && !force) return setAsk({ id, keys, which, conflicts: r.conflicts });
      setAsk(null);
      toast(r.restored ? t(`Hotovo: ${plural(r.restored, ["položka", "položky", "položek"], [])}. Předchozí stav je v historii i ve verzích.`, `Done: ${plural(r.restored, [], ["item", "items"])}. The previous state is in the history and among the versions.`) : t("Položky už tuto podobu mají.", "The items already look like this."));
      onDone?.();
    } catch (e) { setAsk(null); toast(e.message, { err: true }); }
  }, [dir, toast, onDone]);
  const confirm = ask && (
    <Confirm danger title={t("Přepsat pozdější změny?", "Overwrite later changes?")}
      detail={t(`${plural(ask.conflicts.length, ["položka se", "položky se", "položek se"], [])} od té doby změnil${ask.conflicts.length === 1 ? "a" : ask.conflicts.length < 5 ? "y" : "o"}. Vrácením se tyto pozdější změny přepíšou. Aktuální stav se předtím uloží jako verze a zůstane v historii.`, `${plural(ask.conflicts.length, [], ["item has", "items have"])} changed since. Putting the change back overwrites those later changes. The current state is saved as a version first and stays in the history.`)}
      okText={t("Přepsat", "Overwrite")} onOk={() => run(ask.id, ask.keys, ask.which, true)} onCancel={() => setAsk(null)} />
  );
  return { run, confirm };
}

/** One changed item of an entry: its name, what changed, and (opened) the diff with Open / Put back. */
function ItemRow({ dir, entry, it, lang, names, open, onToggle, onOpen, revert, showName = true }) {
  const [diff, setDiff] = useState(null);
  const toast = useToast();
  useEffect(() => { if (open && !diff) call("journal:entry", dir, entry.id, it.key).then(setDiff, (e) => toast(e.message, { err: true })); }, [open, dir, entry.id, it.key]);
  const kind = it.key.split("/")[0];
  return (
    <div className={`hj-item${open ? " open" : ""}`}>
      <button type="button" className="hj-ihead" aria-expanded={open} onClick={onToggle}>
        <Ico name={open ? "chevD" : "chevR"} />
        {showName && <span className="hj-iname"><span className="mute">{KIND_LABEL[kind] ?? kind}:</span> {lsiText(it.name, lang) || t("(bez názvu)", "(untitled)")}</span>}
        <span className={`hj-ch ${it.change}`}>{CHANGE[it.change] ?? it.change}</span>
        {fieldsText(it) && <span className="mute hj-f">{fieldsText(it)}</span>}
      </button>
      {open && (
        <div className="hj-body">
          {it.change === "published"
            ? <p className="mute">{t("Tato podoba položky odešla do uuCourseKitu.", "This version of the item went to uuCourseKit.")}</p>
            : !diff ? <p className="mute">{t("Načítám…", "Loading…")}</p> : <ChangeDiff before={diff.before} after={diff.after} lang={lang} names={names} />}
          <div className="cv-row hj-acts">
            {it.exists && onOpen && <button type="button" onClick={() => onOpen(it)}><Ico name="open" />{t("Otevřít položku", "Open the item")}</button>}
            {it.change !== "published" && <button type="button" onClick={() => revert.run(entry.id, [it.key], "before")} title={t("Vrátí položku do stavu před touto změnou", "Puts the item back as it was before this change")}><Ico name="undo" />{t("Vrátit tuto změnu", "Undo this change")}</button>}
            {it.change !== "published" && !it.current && it.after && <button type="button" onClick={() => revert.run(entry.id, [it.key], "after")} title={t("Položka dostane podobu, jakou měla po této změně", "The item gets the content it had after this change")}><Ico name="history" />{t("Obnovit tuto verzi", "Restore this version")}</button>}
            {it.current && <span className="mute hj-now">{t("Takto položka vypadá teď.", "This is how the item looks now.")}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

/** One entry of the timeline: when, who, what kind of change, its name; opened: its items grouped by lesson. */
function EntryRow({ dir, e, lang, data, open, onToggle, onOpen, revert }) {
  const [openItem, setOpenItem] = useState(null);
  const groups = useMemo(() => {
    const m = new Map();
    for (const it of e.items) { const lo = it.lessons?.[0] ?? (it.key.startsWith("lesson/") ? it.key.slice(7) : ""); if (!m.has(lo)) m.set(lo, []); m.get(lo).push(it); }
    return [...m.entries()];
  }, [e]);
  const src = SOURCE[e.source] ?? { label: e.source, icon: "clock" };
  const undoable = e.source !== "publish" && e.items.some((i) => i.change !== "published");
  return (
    <div className={`hj-entry${open ? " open" : ""}`}>
      <button type="button" className="hj-head" aria-expanded={open} onClick={onToggle}>
        <span className="hj-time">{time(e.updatedAt ?? e.at)}</span>
        <Who by={e.by} />
        <span className={`hj-src ${e.source}`}><Ico name={src.icon} />{src.label}</span>
        <span className="hj-label">{e.label || src.label}</span>
        <span className="mute hj-who">{who(e.by)}</span>
        <span className="hj-n">{plural(e.items.length, ["položka", "položky", "položek"], ["item", "items"])}</span>
      </button>
      {open && (
        <div className="hj-items">
          {e.updatedAt && e.updatedAt !== e.at && <p className="mute hj-span">{t(`Od ${time(e.at)} do ${time(e.updatedAt)}`, `From ${time(e.at)} to ${time(e.updatedAt)}`)}</p>}
          {groups.map(([lo, items]) => (
            <div key={lo || "-"} className="hj-group">
              {lo && data.lessons[lo] && <div className="hj-glabel">{t("Lekce", "Lesson")} {lsiText(data.lessons[lo], lang)}</div>}
              {items.map((it) => <ItemRow key={it.key} dir={dir} entry={e} it={it} lang={lang} names={data.names} open={openItem === it.key} onToggle={() => setOpenItem(openItem === it.key ? null : it.key)} onOpen={onOpen} revert={revert} />)}
            </div>
          ))}
          {undoable && e.items.length > 1 && <div className="hj-acts"><button type="button" onClick={() => revert.run(e.id, null, "before")}><Ico name="undo" />{t(`Vrátit celou změnu (${e.items.length})`, `Undo the whole change (${e.items.length})`)}</button></div>}
        </div>
      )}
    </div>
  );
}

/**
 * The history of the whole course. `onOpen(key)` / `onOpenItem(lessonOid, key)` open an editor, `onReviewChanges(scope)` the review of the
 * changes since a version.
 */
export default function HistoryView({ dir, lang, onOpen, onOpenItem, onReviewChanges, focus = null }) {
  const [limit, setLimit] = useState(200);
  const { data, err, load } = useJournal(dir, { limit });
  const [source, setSource] = useState("");
  const [author, setAuthor] = useState("");
  const [kind, setKind] = useState("");
  const [q, setQ] = useState("");
  const [unpublished, setUnpublished] = useState(Boolean(focus?.unpublished));
  const [group, setGroup] = useState(focus?.group ?? null); // only the entry of one request to the agent (opened from the chat)
  const [open, setOpen] = useState(null);
  useEffect(() => { if (group && data) setOpen(data.entries.find((e) => e.group === group)?.id ?? null); }, [group, data]);
  const revert = useRevert(dir, load);

  const authors = useMemo(() => {
    const m = new Map();
    for (const e of data?.entries ?? []) { const k = e.by?.agent ? `agent:${e.by.agent}` : e.by?.uuIdentity ?? "-"; if (!m.has(k)) m.set(k, e.by?.agent ?? e.by?.name ?? t("Bez přihlášení", "Not signed in")); }
    return [...m.entries()];
  }, [data]);
  const shown = useMemo(() => {
    if (!data) return [];
    // unpublished: what happened since the last publish or download (both make the working state the branch)
    const cut = unpublished ? data.entries.findIndex((e) => e.source === "publish" || e.source === "pull") : -1;
    const list = cut >= 0 ? data.entries.slice(0, cut) : data.entries;
    const needle = q.trim().toLowerCase();
    return list.map((e) => {
      if (group && e.group !== group) return null;
      if (source && e.source !== source) return null;
      if (author && (e.by?.agent ? `agent:${e.by.agent}` : e.by?.uuIdentity ?? "-") !== author) return null;
      const items = e.items.filter((it) => (!kind || it.key.split("/")[0] === kind) && (!needle || lsiText(it.name, lang).toLowerCase().includes(needle) || String(e.label ?? "").toLowerCase().includes(needle)));
      return items.length ? { ...e, items } : null;
    }).filter(Boolean);
  }, [data, source, author, kind, q, unpublished, lang, group]);

  if (err) return <p className="cv-warn cv-card">{err}</p>;
  if (!data) return <p className="mute">{t("Načítám…", "Loading…")}</p>;

  // the timeline: the entries and the versions (milestones) by time, in days
  const filtered = Boolean(source || author || kind || q.trim() || unpublished || group);
  const oldest = shown.at(-1)?.at;
  const milestones = filtered ? [] : data.snapshots.filter((s) => !data.more || !oldest || s.createdAt >= oldest).map((s) => ({ mile: true, ...s, at: s.createdAt }));
  const rows = [...shown, ...milestones].sort((a, b) => String(b.updatedAt ?? b.at).localeCompare(String(a.updatedAt ?? a.at)));
  const days = [];
  for (const r of rows) { const d = new Date(r.updatedAt ?? r.at).toDateString(); if (days.at(-1)?.d !== d) days.push({ d, label: dayLabel(r.updatedAt ?? r.at), rows: [] }); days.at(-1).rows.push(r); }
  const openIt = (it) => { const k = it.key.split("/")[0]; if ((k === "question" || k === "knowledgeCard") && it.lessons?.[0]) onOpenItem(it.lessons[0], it.key); else onOpen(it.key); };

  return (
    <div className="hj">
      <div className="cv-row hj-filters" role="search">
        <select className="field" value={source} onChange={(e) => setSource(e.target.value)} aria-label={t("Druh změny", "Kind of change")}>
          <option value="">{t("Všechny změny", "All changes")}</option>
          {Object.entries(SOURCE).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
        </select>
        <select className="field" value={author} onChange={(e) => setAuthor(e.target.value)} aria-label={t("Kdo", "Who")}>
          <option value="">{t("Všichni autoři", "All authors")}</option>
          {authors.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>
        <select className="field" value={kind} onChange={(e) => setKind(e.target.value)} aria-label={t("Druh položky", "Kind of item")}>
          <option value="">{t("Všechny položky", "All items")}</option>
          {["course", "block", "topic", "lesson", "knowledgeCard", "question", "test"].map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
        <input className="field grow" type="search" placeholder={t("Hledat v názvech…", "Search the names…")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("Hledat", "Search")} />
        {group && <button type="button" className="hj-chip" onClick={() => setGroup(null)} title={t("Zobrazit celou historii", "Show the whole history")}>{t("Jen tento požadavek na agenta", "Only this request to the agent")} ✕</button>}
        <label className="hj-check"><input type="checkbox" checked={unpublished} onChange={(e) => setUnpublished(e.target.checked)} />{t("Jen od poslední publikace", "Only since the last publish")}</label>
      </div>
      {!data.entries.length ? (
        <div className="cv-card mute">{t("Historie je zatím prázdná. Zapisuje se sem každá úprava kurzu – vaše i agenta – a každé stažení, publikace, převzetí a obnova.", "The history is empty so far. Every change of the course is recorded here – yours and the agent's – and every download, publish, take-over and restore.")}</div>
      ) : !rows.length ? (
        <div className="cv-card mute">{t("Filtru neodpovídá žádná změna.", "No change matches the filter.")}</div>
      ) : days.map((d) => (
        <section key={d.d} className="hj-day">
          <h3>{d.label}</h3>
          <div className="hj-list">
            {d.rows.map((r) => r.mile ? (
              <div key={`s:${r.id}`} className="hj-mile">
                <span className="hj-time">{time(r.at)}</span>
                <Ico name="layers" />
                <span className="grow">{r.kind === "manual" && r.label ? r.label : SNAP[r.kind] ?? r.kind}</span>
                {onReviewChanges && <button type="button" className="hj-link" onClick={() => onReviewChanges(`snapshot/${r.id}`)}>{t("Změny od této verze", "Changes since this version")}</button>}
              </div>
            ) : <EntryRow key={r.id} dir={dir} e={r} lang={lang} data={data} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} onOpen={openIt} revert={revert} />)}
          </div>
        </section>
      ))}
      {data.more && <div className="hj-more"><button type="button" onClick={() => setLimit((n) => n + 500)}>{t("Načíst starší", "Load older")}</button></div>}
      {revert.confirm}
    </div>
  );
}

/**
 * The history of one item for its editor: { button, dialog }. `related` (a lesson: the keys of its cards and questions) can be shown
 * with it. The button says how many changes the item has.
 */
export function useItemHistory(dir, entityKey, { label = "", lang = "cs", related = null } = {}) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(null);
  useEffect(() => setOpen(false), [entityKey]);
  useEffect(() => {
    let live = true;
    const get = () => call("journal:list", dir, { keys: [entityKey], limit: 100 }).then((d) => live && setCount(d.entries.length + (d.more ? "+" : "")), () => {});
    get();
    const mine = (p) => p?.dir?.split(/[\\/]/).pop() === dir.split(/[\\/]/).pop();
    const off = on("journal:changed", (p) => { if (mine(p)) get(); });
    return () => { live = false; off(); };
  }, [dir, entityKey]);
  const button = (
    <button type="button" aria-pressed={open} onClick={() => setOpen(!open)} title={t("Kdo a kdy tuto položku měnil, s rozdíly; starší verzi jde obnovit", "Who changed this item and when, with the differences; an older version can be restored")}>
      <Ico name="history" />{t("Historie", "History")}{count ? <span className="hj-bn">{count}</span> : null}
    </button>
  );
  const dialog = open && <ItemHistory dir={dir} entityKey={entityKey} label={label} lang={lang} related={related} onClose={() => setOpen(false)} />;
  return { button, dialog };
}

function ItemHistory({ dir, entityKey, label, lang, related, onClose }) {
  const [withRelated, setWithRelated] = useState(false);
  const keys = withRelated && related?.length ? [entityKey, ...related] : [entityKey];
  const { data, err, load } = useJournal(dir, { keys, limit: 300 });
  const [openKey, setOpenKey] = useState(null);
  const revert = useRevert(dir, load);
  const kind = entityKey.split("/")[0];
  return (
    <Dialog boxId="itemhistory" title={`${t("Historie", "History")}: ${label || KIND_LABEL[kind]}`} onClose={onClose}>
      {related?.length > 0 && <label className="hj-check"><input type="checkbox" checked={withRelated} onChange={(e) => setWithRelated(e.target.checked)} />{t("Včetně kartiček a otázek lekce", "Including the cards and questions of the lesson")}</label>}
      {err ? <p className="cv-warn">{err}</p> : !data ? <p className="mute">{t("Načítám…", "Loading…")}</p> : !data.entries.length ? (
        <p className="mute">{t("Tato položka zatím nemá v historii žádnou změnu.", "This item has no change in the history yet.")}</p>
      ) : (
        <div className="hj-ilist">
          {data.entries.map((e) => (
            <div key={e.id} className="hj-version">
              <div className="hj-vhead">
                <Who by={e.by} size={20} />
                <span className="hj-vwhen">{dateTime(e.updatedAt ?? e.at)}</span>
                <span className={`hj-src ${e.source}`}><Ico name={(SOURCE[e.source] ?? {}).icon ?? "clock"} />{(SOURCE[e.source] ?? {}).label ?? e.source}</span>
                <span className="mute hj-who">{who(e.by)}</span>
              </div>
              {e.label && <div className="hj-vlabel">{e.label}</div>}
              {e.items.map((it) => <ItemRow key={it.key} dir={dir} entry={e} it={it} lang={lang} names={data.names} showName={withRelated} open={openKey === `${e.id}|${it.key}`} onToggle={() => setOpenKey(openKey === `${e.id}|${it.key}` ? null : `${e.id}|${it.key}`)} revert={revert} />)}
            </div>
          ))}
          {data.more && <p className="mute">{t("Zobrazeno 300 nejnovějších změn.", "The newest 300 changes are shown.")}</p>}
        </div>
      )}
      {revert.confirm}
    </Dialog>
  );
}
