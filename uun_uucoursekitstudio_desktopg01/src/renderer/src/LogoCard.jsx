// The card Course logo on the Graphics tab: the logo as uuCourseKit draws it (logo, icon, sharing) and the fields of the tab Basic of
// its Visual settings. Edits are saved a moment after typing (course:logoSet) and uploaded with the next publish; the picture of the
// logo can be generated (course:logoGenerate). Layout: the switch of the views in the header, a preview stage of one fixed size for
// all views (the logo scaled to fit), the settings as a form in groups.
import React, { useLayoutEffect } from "react";
import { useState, useEffect, useRef } from "uu5g05";
import { call, on } from "./api.js";
import { Ico, MoreMenu, useToast } from "./ui.jsx";
import { t } from "./i18n.js";
import CourseLogo, { CourseIcon } from "./CourseLogo.jsx";
import { backgroundCss } from "./logoProps.js";

const FIELD_LABEL = { title: () => t("název", "title"), subtitle: () => t("podnadpis", "subtitle"), textBackground: () => t("barva textu", "text colour"), background: () => t("pozadí", "background"), imageUri: () => t("obrázek", "picture"), imagePlacement: () => t("umístění obrázku", "picture placement"), companyLogoUri: () => t("patička", "footer") };
export const logoFieldLabels = (fields) => (fields ?? []).map((f) => FIELD_LABEL[f]?.() ?? f).join(", ");

/** The natural width of what is drawn in each view (the Logo lays itself out by its width): scaled to the stage. */
const NATURAL = { hero: 440, social: 1200 };

/** Draws `children` at their own size and scales them to fit the box (contain, centred); the layout never depends on them. */
function Fit({ children, width, className = "" }) {
  const outer = useRef(null), inner = useRef(null);
  const [k, setK] = useState(0);
  useLayoutEffect(() => {
    const measure = () => {
      const o = outer.current, i = inner.current;
      if (!o || !i || !i.offsetWidth || !i.offsetHeight) return;
      setK(Math.min(o.clientWidth / i.offsetWidth, o.clientHeight / i.offsetHeight));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(outer.current); ro.observe(inner.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div className={`lg-fit ${className}`} ref={outer}>
      <div className="lg-fit-in" ref={inner} style={{ width, transform: `translate(-50%, -50%) scale(${k || 1})`, visibility: k ? "visible" : "hidden" }}>{children}</div>
    </div>
  );
}

/** A segmented switch: [value, label, title?] options. */
function Seg({ value, options, onChange, label }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([k, l, title]) => <button key={k} type="button" aria-pressed={value === k} className={value === k ? "on" : ""} title={title} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  );
}

/** A button with a small menu of choices ("Vybrat…"). */
function PickMenu({ label, items, disabled }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <span className="addmenu lg-pick" ref={box}>
      <button type="button" disabled={disabled} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
      {open && (
        <div className="addmenu-list lg-pick-list" role="menu">
          {items.filter(Boolean).map((it) => <button key={it.label} type="button" role="menuitem" aria-checked={it.on} onClick={() => { setOpen(false); it.onClick(); }}><span><b>{it.on ? "✓ " : ""}{it.label}</b>{it.hint && <span className="mute">{it.hint}</span>}</span></button>)}
        </div>
      )}
    </span>
  );
}

export default function LogoCard({ dir, lang, kit, courseName, onAsk }) {
  const toast = useToast();
  const [logo, setLogo] = useState(null);
  const [draft, setDraft] = useState(null); // the fields being typed, saved after a pause
  const [view, setView] = useState("hero");
  const [linkOpen, setLinkOpen] = useState(false); // the "own link" mode of the picture while its address is being typed
  // what runs now, each action on its own (one finishing never clears another): images (refreshing the pictures), generate (the picture)
  const [busyMap, setBusyMap] = useState({});
  const busyRef = useRef({});
  const setBusy = (k, v) => { busyRef.current = { ...busyRef.current, [k]: v }; setBusyMap(busyRef.current); };
  const busy = Object.values(busyMap).some(Boolean);
  const genOn = Boolean(busyMap.generate);
  const [genSec, setGenSec] = useState(0); // how long the picture has been generating (the preview says it)
  useEffect(() => {
    if (!genOn) return undefined;
    const t0 = Date.now(); setGenSec(0);
    const id = setInterval(() => setGenSec(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, [genOn]);
  const [wish, setWish] = useState(null); // the panel Generate: the wish for the model
  const draftRef = useRef(null);
  draftRef.current = draft;
  const load = () => call("course:logo", dir).then(setLogo, () => setLogo(null));
  // the event carries the real path of the course (it may differ from `dir` through a link): the same course by the folder name, as CourseScreen
  const sameCourse = (d) => d?.split(/[\\/]/).pop() === dir.split(/[\\/]/).pop();
  useEffect(() => { load(); return on("course:logoChanged", (e) => { if (!e?.dir || sameCourse(e.dir)) load(); }); }, [dir]);
  useEffect(() => {
    if (!draft) return undefined;
    const sent = draft;
    // the draft stays shown until the save is back, and goes only when nothing was typed meanwhile
    const h = setTimeout(() => { call("course:logoSet", dir, sent).then((l) => { setLogo(l); setDraft((d) => (d === sent ? null : d)); }, (e) => { toast(e.message, { err: true }); setDraft((d) => (d === sent ? null : d)); }); }, 450);
    return () => clearTimeout(h);
  }, [draft]);
  useEffect(() => () => { if (draftRef.current) call("course:logoSet", dir, draftRef.current).catch(() => {}); }, [dir]); // a draft not saved yet goes on leaving
  const refreshImages = () => {
    setBusy("images", true);
    call("course:logoRefreshImages", dir).then((r) => {
      if (!r?.ok) toast(r?.error ?? t("Obrázky loga se nepodařilo nahrát.", "The logo pictures could not be uploaded."), { err: true });
      else if (r.types?.length) toast(t(`Nahráno: ${r.types.join(", ")}.`, `Uploaded: ${r.types.join(", ")}.`));
      else toast(t("Nebylo co nahrát: obrázky loga jsou aktuální nebo je nelze vykreslit.", "Nothing to upload: the logo pictures are up to date or cannot be drawn."));
    }, (e) => toast(e.message, { err: true })).finally(() => setBusy("images", false));
  };
  const generate = async (extra) => {
    if (Object.values(busyRef.current).some(Boolean)) return;
    setWish(null); setBusy("generate", true);
    try {
      // what was typed goes first, so the generated picture is not overwritten by a draft saved after it; the draft goes only once saved
      if (draftRef.current) {
        const d = draftRef.current;
        const l = await call("course:logoSet", dir, d);
        setLogo(l); setDraft((x) => (x === d ? null : x));
      }
      setLinkOpen(false);
      const r = await call("course:logoGenerate", dir, { extra, lang });
      if (r?.logo) setLogo(r.logo);
      if (!r?.ok) toast(r?.message ?? t("Obrázek se nepodařilo vygenerovat.", "The picture could not be generated."), { err: true, ms: 9000 });
      else if (r.reused) toast(t("Obrázek loga je stejný jako minule (použit už vygenerovaný); do uuCourseKit se nahraje při publikaci.", "The logo picture is the same as before (an already generated one was used); uploaded to uuCourseKit when you publish."), { ms: 7000 });
      else toast(t("Obrázek loga vygenerován; do uuCourseKit se nahraje při publikaci.", "Logo picture generated; uploaded to uuCourseKit when you publish."));
    } catch (e) { toast(e.message, { err: true, ms: 9000 }); }
    finally { setBusy("generate", false); }
  };
  if (!logo) return <div className="cv-card lg-card"><b>{t("Logo kurzu", "Course logo")}</b><p className="mute">{t("Logo se stáhne s kurzem.", "The logo comes with the course download.")}</p></div>;

  const shown = { ...logo, ...(draft ?? {}) };
  if (draft && "imageUri" in draft) shown.imageUrl = draft.imageUri;
  const set = (patch) => setDraft({ ...(draft ?? {}), ...patch });
  const setLsi = (key, text) => set({ [key]: { ...(shown[key] ?? {}), [lang]: text } });
  const own = (key) => shown[key]?.[lang] ?? "";
  const bg = shown.background ?? { from: "#083da8", to: "#0094dd", direction: "bottomRight" };
  const defaultImage = kit?.baseUri ? `${kit.baseUri}/public/assets/default-logo.svg` : null;
  const generated = /^data:/.test(shown.imageUri ?? "");
  const imageMode = linkOpen ? "link" : !shown.imageUri ? "none" : shown.imageUri === defaultImage ? "default" : generated ? "generated" : "link";
  const IMAGE_NAME = { none: t("bez obrázku", "no picture"), default: t("výchozí uuCourseKit", "uuCourseKit default"), generated: t("vygenerovaný", "generated"), link: t("vlastní odkaz", "own link") };
  const pending = logo.pending ?? [];
  const settingsUrl = kit?.baseUri && kit?.bid ? `${kit.baseUri}/visualSettings?bid=${kit.bid}` : null;
  const textTone = shown.textBackground ?? "dark";
  // where each view is used (all three listed, the one shown stressed: the same height in every view)
  const USES = [
    ["hero", t("Logo", "Logo"), t("dlaždice kurzu v Plus4U a v uuCourseKit", "the course tile in Plus4U and uuCourseKit")],
    ["icon", t("Ikona", "Icon"), t("záložka prohlížeče a seznamy; vytvoří se z loga při publikaci", "browser tab and lists; made from the logo on publish")],
    ["social", t("Sdílení", "Sharing"), t("náhled odkazu na sociálních sítích (anglicky, 1200 px); vytvoří se z loga při publikaci", "link preview on social networks (English, 1200 px); made from the logo on publish")],
  ];

  return (
    <div className="cv-card lg-card">
      <div className="gv-head lg-head">
        <b>{t("Logo kurzu", "Course logo")}</b>
        {pending.length > 0 && <span className="bg-state new" title={logoFieldLabels(pending)}>{t("čeká na publikaci", "waits for publish")}</span>}
        {genOn && <span className="gv-prog"><span className="au-spin" />{t("Generuji obrázek loga…", "Generating the logo picture…")}</span>}
        <span className="grow" />
        <Seg label={t("Náhled", "Preview")} value={view} onChange={setView} options={[["hero", t("Logo", "Logo")], ["icon", t("Ikona", "Icon")], ["social", t("Sdílení", "Sharing")]]} />
        <MoreMenu items={[
          pending.length > 0 && { label: t("Vrátit změny loga", "Take back the logo changes"), hint: logoFieldLabels(pending), onClick: () => { setDraft(null); setLinkOpen(false); call("course:logoDiscard", dir).then(setLogo, (e) => toast(e.message, { err: true })); } },
          { label: t("Obnovit obrázky loga", "Refresh the logo pictures"), hint: t("Znovu vykreslí a nahraje obrázek pro sdílení a ikonu", "Draws and uploads the sharing picture and the icon again"), disabled: busy, onClick: refreshImages },
          settingsUrl && { label: t("Otevřít Vizuální nastavení v uuCourseKit", "Open Visual settings in uuCourseKit"), hint: t("Další nastavení: logo, sociální sítě, ikona, horní lišta", "More settings: logo, social, icon, top bar"), onClick: () => window.open(settingsUrl, "_blank") },
          onAsk && { label: t("Požádat agenta", "Ask the agent"), hint: t("Navrhne celé logo: texty, barvy i obrázek", "Proposes the whole logo: texts, colours and the picture"), onClick: () => onAsk(t("Navrhni celé logo kurzu (course_logo_get) podle pravidel v oddílu Grafika: název, podnadpis, barvy pozadí a textu a obrázek loga (jednoduchý symbol tématu kurzu). Po mém souhlasu ho nastav (course_logo_set) a obrázek vygeneruj (course_logo_picture_generate).", "Propose the whole course logo (course_logo_get) by the rules in the section Grafika: title, subtitle, background and text colours, and the logo picture (a simple symbol of the subject). Once I agree, set it (course_logo_set) and generate the picture (course_logo_picture_generate).")) },
        ]} />
      </div>
      <div className="lg-body">
        <div className="lg-side">
          <div className={`lg-stage view-${view}`} aria-label={t("Náhled loga", "Logo preview")}>
            {view === "icon" ? (
              <div className="lg-icons">
                <Fit className="lg-icon-big"><CourseIcon logo={shown} size="s" /></Fit>
                <figure className="lg-icon-real">
                  <Fit className="lg-icon-32"><CourseIcon logo={shown} size="s" /></Fit>
                  <figcaption>32 px</figcaption>
                </figure>
              </div>
            ) : (
              <Fit key={view} className="lg-fit-logo" width={NATURAL[view]}>
                <CourseLogo logo={shown} lang={view === "social" ? "en" : lang} type={view === "social" ? "_center" : "hero"} fallbackTitle={courseName} />
              </Fit>
            )}
            {genOn && (
              <div className="lg-gen-over" role="status" aria-live="polite">
                <span className="lg-gen-spin" />
                <b>{t("Generuji obrázek loga…", "Generating the logo picture…")}</b>
                <span>{t(`${genSec} s · obvykle do minuty`, `${genSec} s · usually within a minute`)}</span>
              </div>
            )}
          </div>
          <ul className="lg-uses">
            {USES.map(([k, name, where]) => <li key={k} className={view === k ? "on" : ""}><b>{name}</b><span>{where}</span></li>)}
          </ul>
        </div>
        <div className="lg-form">
          <section className="lg-group">
            <h4>{t("Text", "Text")}</h4>
            <div className="lg-field">
              <label htmlFor="lg-title">{t("Název", "Title")}</label>
              <div className="lg-ctl">
                <input id="lg-title" className="field" value={own("title")} onChange={(e) => setLsi("title", e.target.value)} />
                {courseName && own("title") !== courseName && <button type="button" className="link lg-use" onClick={() => setLsi("title", courseName)}>{t("Použít název kurzu", "Use the course name")}</button>}
              </div>
            </div>
            <div className="lg-field">
              <label htmlFor="lg-sub">{t("Podnadpis", "Subtitle")}</label>
              <input id="lg-sub" className="field" value={own("subtitle")} placeholder={t("nepovinné", "optional")} onChange={(e) => setLsi("subtitle", e.target.value)} />
            </div>
            <div className="lg-field">
              <label>{t("Barva textu", "Text colour")}</label>
              <div className="lg-ctl lg-inline">
                <Seg label={t("Barva textu", "Text colour")} value={textTone} onChange={(k) => set({ textBackground: k })} options={[["dark", t("Světlé", "Light"), t("Světlý text na tmavém pozadí", "Light text on a dark background")], ["light", t("Tmavé", "Dark"), t("Tmavý text na světlém pozadí", "Dark text on a light background")]]} />
              </div>
            </div>
          </section>
          <section className="lg-group">
            <h4>{t("Pozadí", "Background")}</h4>
            <div className="lg-field">
              <label>{t("Přechod", "Gradient")}</label>
              <div className="lg-ctl lg-inline">
                <span className="lg-chip" style={{ background: backgroundCss({ ...bg, to: bg.to ?? bg.from }) }} aria-hidden="true" />
                <input type="color" className="lg-color" aria-label={t("První barva", "First colour")} title={t("První barva", "First colour")} value={bg.from} onChange={(e) => set({ background: { ...bg, from: e.target.value } })} />
                <input type="color" className="lg-color" aria-label={t("Druhá barva", "Second colour")} title={t("Druhá barva", "Second colour")} value={bg.to ?? bg.from} onChange={(e) => set({ background: { ...bg, to: e.target.value } })} />
                <select className="field lg-dir" aria-label={t("Směr přechodu", "Gradient direction")} value={bg.direction ?? "bottomRight"} onChange={(e) => set({ background: { ...bg, direction: e.target.value } })}>
                  <option value="bottomRight">↘ {t("dolů vpravo", "down right")}</option><option value="topRight">↗ {t("nahoru vpravo", "up right")}</option>
                </select>
              </div>
            </div>
          </section>
          <section className="lg-group">
            <h4>{t("Obrázek", "Picture")}</h4>
            <div className="lg-field">
              <label>{t("Obrázek", "Picture")}</label>
              <div className="lg-ctl lg-inline">
                <span className={`lg-thumb${shown.imageUrl ? "" : " empty"}${genOn ? " gen" : ""}`} style={shown.imageUrl ? { background: backgroundCss({ ...bg, to: bg.to ?? bg.from }) } : undefined} title={IMAGE_NAME[imageMode]}>
                  {genOn ? <span className="au-spin" /> : shown.imageUrl ? <img src={shown.imageUrl} alt="" /> : "—"}
                </span>
                <button type="button" className={wish != null ? "on" : ""} disabled={busy} aria-expanded={wish != null} onClick={() => setWish(wish == null ? "" : null)} title={t("Obrázek loga přes OpenAI podle pravidel grafiky a obsahu kurzu (zapíná se v Nastavení)", "The logo picture with OpenAI by the graphics rules and the content of the course (turned on in Settings)")}>{genOn ? <><span className="au-spin" />{t("Generuji…", "Generating…")}</> : <><Ico name="sparkle" />{t("Vygenerovat…", "Generate…")}</>}</button>
                <PickMenu label={t("Vybrat…", "Choose…")} disabled={busy} items={[
                  defaultImage && { label: t("výchozí uuCourseKit", "uuCourseKit default"), on: imageMode === "default", onClick: () => { setLinkOpen(false); set({ imageUri: defaultImage }); } },
                  { label: t("vlastní odkaz", "own link"), hint: t("adresa obrázku https://…", "a picture address https://…"), on: imageMode === "link", onClick: () => { setLinkOpen(true); if (shown.imageUri === defaultImage || generated) set({ imageUri: null }); } },
                  { label: t("žádný", "none"), on: imageMode === "none", onClick: () => { setLinkOpen(false); set({ imageUri: null }); } },
                ]} />
                <button type="button" disabled={busy || (!shown.imageUri && !linkOpen)} onClick={() => { setLinkOpen(false); set({ imageUri: null }); }}>{t("Odebrat", "Remove")}</button>
                <span className="lg-kind mute">{IMAGE_NAME[imageMode]}</span>
              </div>
            </div>
            {wish != null && (
              <div className="lg-field">
                <span />
                <div className="lg-gen" role="group" aria-label={t("Vygenerovat obrázek loga", "Generate the logo picture")}>
                  <input className="field" autoFocus value={wish} maxLength={300} disabled={busy} placeholder={t("např. anténa LoRa, IoT uzly", "e.g. a LoRa antenna, IoT nodes")} aria-label={t("Co má obrázek ukazovat (nepovinné)", "What the picture should show (optional)")}
                    onChange={(e) => setWish(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setWish(null); if (e.key === "Enter" && !busy) generate(wish); }} />
                  <button type="button" disabled={busy} onClick={() => setWish(null)}>{t("Zrušit", "Cancel")}</button>
                  <button type="button" className="primary" disabled={busy} onClick={() => generate(wish)}><Ico name="sparkle" />{t("Vygenerovat", "Generate")}</button>
                </div>
              </div>
            )}
            {imageMode === "link" && (
              <div className="lg-field">
                <label htmlFor="lg-link">{t("Odkaz", "Address")}</label>
                <input id="lg-link" className="field" value={shown.imageUri === defaultImage || generated ? "" : shown.imageUri ?? ""} placeholder="https://…" onChange={(e) => { const v = e.target.value.trim(); if (v === "" || v === "https://" || v === "http://") { if (shown.imageUri) set({ imageUri: null }); } else set({ imageUri: v }); }} />
              </div>
            )}
            <div className="lg-field">
              <label>{t("Umístění", "Placement")}</label>
              <div className="lg-ctl lg-inline">
                <Seg label={t("Umístění obrázku", "Picture placement")} value={shown.imagePlacement ?? "upFront"} onChange={(k) => set({ imagePlacement: k })} options={[["upFront", t("V popředí", "Up front")], ["watermark", t("Vodoznak", "Watermark")]]} />
              </div>
            </div>
          </section>
          <details className="lg-more">
            <summary>{t("Další", "More")}</summary>
            <div className="lg-field">
              <label htmlFor="lg-foot">{t("Patička", "Footer")}</label>
              <input id="lg-foot" className="field" value={shown.companyLogoUri ?? ""} placeholder={t("odkaz na logo firmy (nepovinné)", "company logo address (optional)")} onChange={(e) => set({ companyLogoUri: e.target.value.trim() || null })} />
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
