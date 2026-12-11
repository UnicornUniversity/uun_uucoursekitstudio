// Preview of a link to a uuBookKit book or a uuManagementKit document before it becomes a study material (as in uu5Mock Studio): the
// structure of its pages (nested as in the book), pick which pages and subpages to download; a parent ticks its subpages with it.
import React from "react";
import { useState, useEffect, useMemo } from "uu5g05";
import { call, on } from "./api.js";
import { Dialog } from "./ui.jsx";
import { t, plural } from "./i18n.js";

/** The pages under page `i` (the next pages with a deeper indent). */
function subtree(pages, i) {
  const out = [], base = pages[i].indent;
  for (let j = i + 1; j < pages.length && pages[j].indent > base; j++) out.push(j);
  return out;
}

/** `onAdd({ title, pages })`: pages = the codes picked, or null for all. */
export default function LinkPreview({ url, onCancel, onAdd }) {
  const [data, setData] = useState(null); // { kind, title, pages } | { error }
  const [picked, setPicked] = useState(new Set());
  const [q, setQ] = useState("");
  const [signing, setSigning] = useState(false); // the app is signing in to Plus4U for this uuApp
  useEffect(() => on("auth:signing", (p) => setSigning(Boolean(p?.on))), []);
  useEffect(() => {
    let live = true;
    call("sources:preview", url).then((r) => {
      if (!live) return;
      setData(r);
      // the link points at a page (?code= of a book, pageOid= of a document): that page and its subpages are picked, else all
      let at = -1;
      try { const q = new URL(url).searchParams; const c = q.get("code") || q.get("pageOid"); at = c ? r.pages.findIndex((p) => p.code === c) : -1; } catch { /* not a URL */ }
      setPicked(new Set(at >= 0 && r.pages.length > 1 ? [at, ...subtree(r.pages, at)] : r.pages.map((_, i) => i)));
    }, (e) => live && setData({ error: e.message }));
    return () => { live = false; };
  }, [url]);
  const pages = data?.pages ?? [];
  const min = pages.length ? Math.min(...pages.map((p) => p.indent)) : 0;
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return pages.map((p, i) => ({ p, i })).filter(({ p }) => !s || p.title.toLowerCase().includes(s));
  }, [pages, q]);
  function toggle(i) {
    const next = new Set(picked), on = !next.has(i);
    for (const j of [i, ...subtree(pages, i)]) on ? next.add(j) : next.delete(j);
    setPicked(next);
  }
  const all = picked.size === pages.length;
  const add = () => onAdd({ title: data.title, pages: all ? null : pages.filter((_, i) => picked.has(i)).map((p) => p.code) });
  const what = data?.kind === "managementkit" ? t("dokument uuManagementKit", "uuManagementKit document") : t("kniha uuBookKit", "uuBookKit book");
  return (
    <Dialog boxId="linkprev" title={data?.title ? data.title : t("Načítám obsah odkazu…", "Loading the link…")} onClose={onCancel}>
      {!data ? <p className="mute">{signing ? t("Přihlašuji se do Plus4U… Pokud se v prohlížeči otevře přihlášení, dokončete ho (máte-li zapnuté MFA, potvrďte ho).", "Signing in to Plus4U… If a sign-in opens in your browser, complete it (confirm MFA if you have it on).") : t("Načítám strukturu stránek…", "Loading the pages…")}</p>
        : data.error ? <p className="err">{data.error}</p>
        : (
          <>
            <p className="mute lp-about">{what} · {plural(pages.length, ["stránka", "stránky", "stránek"], ["page", "pages"])}. {t("Vyberte, které stránky a podstránky se mají načíst; zaškrtnutí stránky zahrne i její podstránky.", "Pick the pages and subpages to download; ticking a page includes its subpages.")}</p>
            {pages.length > 12 && <input className="field lp-search" placeholder={t("Hledat stránku…", "Find a page…")} value={q} onChange={(e) => setQ(e.target.value)} />}
            <div className="lp-tree" role="tree">
              {shown.map(({ p, i }) => (
                <label key={p.code} className={`lp-row${picked.has(i) ? " on" : ""}`} style={{ paddingLeft: 8 + (p.indent - min) * 18 }} role="treeitem" aria-checked={picked.has(i)}>
                  <input type="checkbox" checked={picked.has(i)} onChange={() => toggle(i)} />
                  <span className="lp-t">{p.title}</span>
                  {subtree(pages, i).length > 0 && <small className="mute">{subtree(pages, i).length}</small>}
                </label>
              ))}
              {!shown.length && <p className="mute">{t("Nic nenalezeno.", "Nothing found.")}</p>}
            </div>
          </>
        )}
      <div className="row lp-acts">
        {pages.length > 1 && <button type="button" onClick={() => setPicked(all ? new Set() : new Set(pages.map((_, i) => i)))}>{all ? t("Zrušit výběr", "Select none") : t("Vybrat vše", "Select all")}</button>}
        <span className="grow" />
        <button type="button" onClick={onCancel}>{t("Zrušit", "Cancel")}</button>
        <button type="button" className="primary" disabled={!data || data.error || (pages.length > 0 && !picked.size)} onClick={add}>
          {pages.length ? t(`Načíst ${all ? "vše" : `vybrané (${picked.size})`}`, `Download ${all ? "all" : `selected (${picked.size})`}`) : t("Přidat", "Add")}
        </button>
      </div>
    </Dialog>
  );
}
