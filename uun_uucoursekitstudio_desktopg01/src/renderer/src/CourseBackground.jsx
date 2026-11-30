// The background of the course as uuStudyEngine shows it around its white content: "full" on the course pages (menu, topics),
// "dimmed" while the student studies (lessons, tests). A picture (by the screen size m / l / xl) is shown over the gradient or the main
// colour; without a colour config uuStudyEngine takes the colours of the course logo. The card on the Graphics tab shows both variants,
// their colours, and makes a new background: by the image model from the rules, drawn by code from the colours, or from a picture.
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call } from "./api.js";
import { Ico, useToast } from "./ui.jsx";
import { t } from "./i18n.js";

const DIR_CSS = { topRight: "to top right", bottomRight: "to bottom right" };

/** CSS of a variant as BackgroundProvider of uuCourseKit draws it (the picture, else the gradient; the main colour under it). */
export function backgroundStyle(v) {
  if (!v) return undefined;
  const g = v.look?.gradient;
  return {
    backgroundColor: v.look?.mainColor,
    backgroundImage: v.url && v.image !== "removed" ? `url("${v.url}")` : g ? `linear-gradient(${DIR_CSS[g.direction] ?? "to bottom right"}, ${g.firstColor}, ${g.secondColor})` : "none",
    backgroundSize: "cover", backgroundPosition: "center center", backgroundRepeat: "no-repeat",
  };
}

/** The background of the course ({ full, dimmed, pending, rules }), loaded again when `revision` changes. */
export function useCourseBackground(dir, revision) {
  const [bg, setBg] = useState(null);
  useEffect(() => {
    let live = true;
    call("course:background", dir).then((r) => {
      if (!live) return;
      setBg(r);
      // pictures in uuCourseKit not downloaded yet (the course was pulled before): one by one, the rest is shown meanwhile
      for (const v of ["full", "dimmed"]) if (r?.[v]?.download) {
        call("course:backgroundImage", dir, v).then((url) => live && setBg((b) => (b ? { ...b, [v]: { ...b[v], url, download: false } } : b)),
          () => live && setBg((b) => (b ? { ...b, [v]: { ...b[v], download: false, error: t("Obrázek z uuCourseKit se nepodařilo stáhnout.", "The picture from uuCourseKit could not be downloaded.") } } : b)));
      }
    }, () => live && setBg(null));
    return () => { live = false; };
  }, [dir, revision]);
  return bg;
}

const STATE = {
  none: () => t("bez obrázku", "no picture"),
  remote: () => t("obrázek v uuCourseKit", "picture in uuCourseKit"),
  new: () => t("nový · nahraje se při publikaci", "new · uploaded on publish"),
  removed: () => t("odebere se při publikaci", "removed on publish"),
};

function Variant({ name, hint, v, onColors, onPick, busy }) {
  const c = v.config ?? { mainColor: v.look.mainColor, textTone: v.look.textTone, ...(v.look.gradient ? { gradient: v.look.gradient } : {}) };
  const set = (patch) => onColors({ ...c, ...patch });
  const g = c.gradient;
  return (
    <div className="bg-var">
      <div className="bg-shot" style={backgroundStyle(v)} aria-label={t(`Náhled pozadí: ${name}`, `Background preview: ${name}`)}>
        <div className={`bg-shot-title tone-${v.look.textTone}`}>{name}</div>
        <div className="bg-shot-card"><i /><i /><i /></div>
      </div>
      <div className="bg-meta">
        <b>{name}</b><small className="mute">{hint}</small>
        <span className={`bg-state ${v.image}`}>{STATE[v.image]?.()}{v.download ? ` · ${t("stahuji…", "downloading…")}` : ""}{v.error ? ` · ${v.error}` : ""}</span>
        <button type="button" className="bg-pick" disabled={busy} onClick={onPick} title={t("Vlastní obrázek jen pro tuto variantu, použije se tak, jak je", "Your own picture for this variant only, used as it is")}><Ico name="upload" />{t("Nahrát…", "Upload…")}</button>
        {!v.config && <small className="mute">{v.look.source === "logo" ? t("Barvy podle loga kurzu (nastavení barev chybí).", "Colours from the course logo (no colour settings).") : t("Výchozí barva uuCourseKit.", "The default colour of uuCourseKit.")}</small>}
      </div>
      <div className="bg-colors">
        <label title={t("Barva pod obrázkem a bez něj", "The colour under the picture and without it")}>{t("Barva", "Colour")}<input type="color" disabled={busy} value={c.mainColor} onChange={(e) => set({ mainColor: e.target.value })} /></label>
        <label title={t("Barva textu nad pozadím (např. název kurzu)", "The colour of the text over the background (e.g. the course name)")}>{t("Text", "Text")}
          <select className="field" disabled={busy} value={c.textTone} onChange={(e) => set({ textTone: e.target.value })}>
            <option value="light">{t("světlý", "light")}</option><option value="dark">{t("tmavý", "dark")}</option>
          </select>
        </label>
        <label className="bg-gchk" title={t("Přechod se ukáže, když kurz nemá obrázek", "The gradient shows when the course has no picture")}>
          <input type="checkbox" disabled={busy} checked={Boolean(g)} onChange={(e) => set({ gradient: e.target.checked ? { firstColor: c.mainColor, secondColor: c.mainColor, direction: "bottomRight" } : undefined })} />{t("Přechod", "Gradient")}
        </label>
        {g && <>
          <input type="color" aria-label={t("První barva přechodu", "First gradient colour")} disabled={busy} value={g.firstColor} onChange={(e) => set({ gradient: { ...g, firstColor: e.target.value } })} />
          <input type="color" aria-label={t("Druhá barva přechodu", "Second gradient colour")} disabled={busy} value={g.secondColor} onChange={(e) => set({ gradient: { ...g, secondColor: e.target.value } })} />
          <select className="field" aria-label={t("Směr přechodu", "Gradient direction")} disabled={busy} value={g.direction} onChange={(e) => set({ gradient: { ...g, direction: e.target.value } })}>
            <option value="bottomRight">↘</option><option value="topRight">↗</option>
          </select>
        </>}
      </div>
    </div>
  );
}

export default function BackgroundCard({ dir, lang, revision, onChanged, onRules, onAsk }) {
  const toast = useToast();
  const bg = useCourseBackground(dir, revision);
  const [busy, setBusy] = useState(null); // what is being done
  const [wish, setWish] = useState(null); // the wish for the model, before generating
  const [prompt, setPrompt] = useState(null);
  const [copy, setCopy] = useState(null); // the address of the course to take the background from
  // the dimmed variant (studying): a quieter picture of its own, or the same picture as the full one (e.g. a light, calm picture)
  const [dimmed, setDimmed] = useState(() => { try { return localStorage.getItem("ckstudio.bgDimmed") ?? "soft"; } catch { return "soft"; } });
  useEffect(() => { try { localStorage.setItem("ckstudio.bgDimmed", dimmed); } catch { /* per viewer */ } }, [dimmed]);
  const pickFor = (variant) => run("pick", () => call("course:backgroundPick", dir, { variant }), t("Obrázek nastaven; do uuCourseKit se nahraje při publikaci.", "Picture set; uploaded to uuCourseKit when you publish."));

  async function run(label, fn, done) {
    setBusy(label);
    try { const r = await fn(); if (r !== null && done) toast(done); }
    catch (e) { toast(e.message, { err: true, ms: 9000 }); }
    finally { setBusy(null); onChanged?.(); }
  }
  // colours: saved a moment after the last change (the colour picker reports every move)
  const [pending, setPending] = useState(null);
  useEffect(() => {
    if (!pending) return undefined;
    const h = setTimeout(() => { call("course:backgroundColors", dir, pending.variant, pending.config).then(() => onChanged?.(), (e) => toast(e.message, { err: true })); setPending(null); }, 450);
    return () => clearTimeout(h);
  }, [pending]);
  const view = bg && pending ? { ...bg, [pending.variant]: { ...bg[pending.variant], config: pending.config, look: { ...bg[pending.variant].look, ...pending.config, gradient: pending.config.gradient ?? null } } } : bg;

  const generate = (extra) => run("model", () => call("course:backgroundGenerate", dir, { mode: "model", extra, lang, dimmed }), t("Pozadí vygenerováno; do uuCourseKit se nahraje při publikaci.", "Background generated; uploaded to uuCourseKit when you publish."));
  const hasPicture = bg && ["remote", "new"].some((k) => bg.full.image === k || bg.dimmed.image === k);
  return (
    <div className="cv-card bg-card">
      <div className="gv-head">
        <b>{t("Pozadí kurzu", "Course background")}</b>
        <span className="grow" />
        {busy && <span className="gv-prog"><span className="st run" />{busy === "model" ? t("Generuji obrázek…", "Generating the picture…") : busy === "copy" ? t("Stahuji pozadí kurzu…", "Downloading the course background…") : t("Pracuji…", "Working…")}</span>}
      </div>
      <p className="mute bg-intro">{t("uuStudyEngine ukazuje pozadí kolem bílého obsahu: plné na stránkách kurzu, ztlumené při studiu lekcí a testů. Obrázek má přednost před přechodem a barvou.", "uuStudyEngine shows the background around the white content: full on the course pages, dimmed while studying lessons and tests. A picture is shown over the gradient and the colour.")}</p>
      {!view ? <p className="mute">{t("Načítám…", "Loading…")}</p> : (
        <div className="bg-vars">
          <Variant name={t("Plné", "Full")} hint={t("přehled kurzu, témata", "course overview, topics")} v={view.full} busy={Boolean(busy)} onPick={() => pickFor("full")} onColors={(config) => setPending({ variant: "full", config })} />
          <Variant name={t("Ztlumené", "Dimmed")} hint={t("lekce a testy", "lessons and tests")} v={view.dimmed} busy={Boolean(busy)} onPick={() => pickFor("dimmed")} onColors={(config) => setPending({ variant: "dimmed", config })} />
        </div>
      )}
      <div className="bg-rules">
        <span className="mute">{t("Pravidla pro pozadí:", "Rules for the background:")}</span>
        {bg?.rules?.length ? <ul>{bg.rules.map((r, i) => <li key={i}>{r}</li>)}</ul> : <span className="mute"> {t("zatím žádná (oddíl „Pozadí kurzu“; barvy berou v úvahu i oddíl „Grafika“).", "none yet (section “Pozadí kurzu”; colours in the section “Grafika” count too).")}</span>}
        <button type="button" onClick={onRules}>{t("Upravit v pravidlech", "Edit in the rules")}</button>
      </div>
      <label className="bg-dimmed">{t("Ztlumené při studiu:", "Dimmed while studying:")}
        <select className="field" value={dimmed} disabled={Boolean(busy)} onChange={(e) => setDimmed(e.target.value)} title={t("Platí pro nové pozadí (vygenerované, nakreslené i z vybraného obrázku)", "Applies to a new background (generated, drawn or from a chosen picture)")}>
          <option value="soft">{t("klidnější vlastní obrázek (rozmazaný, tmavší)", "a quieter picture of its own (blurred, darker)")}</option>
          <option value="same">{t("stejný obrázek jako plné", "the same picture as the full one")}</option>
        </select>
      </label>
      {copy != null && (
        <div className="bg-copy">
          <input className="field" autoFocus value={copy} placeholder={t("Adresa kurzu v uuCourseKit s ?bid=…", "Address of the course in uuCourseKit with ?bid=…")} onChange={(e) => setCopy(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") setCopy(null); if (e.key === "Enter" && copy.trim()) { const u = copy.trim(); setCopy(null); run("copy", () => call("course:backgroundCopy", dir, u), t("Pozadí převzato; do uuCourseKit se nahraje při publikaci.", "Background taken over; uploaded to uuCourseKit when you publish.")); } }} />
          <button type="button" onClick={() => setCopy(null)}>{t("Zrušit", "Cancel")}</button>
          <button type="button" className="primary" disabled={!copy.trim()} onClick={() => { const u = copy.trim(); setCopy(null); run("copy", () => call("course:backgroundCopy", dir, u), t("Pozadí převzato; do uuCourseKit se nahraje při publikaci.", "Background taken over; uploaded to uuCourseKit when you publish.")); }}>{t("Převzít", "Take over")}</button>
        </div>
      )}
      {wish != null ? (
        <div className="gv-wish">
          <textarea className="field" autoFocus rows={2} value={wish} placeholder={t("Co má pozadí ukazovat? (nepovinné, jinak podle pravidel a obsahu kurzu)", "What should the background show? (optional; else by the rules and the content of the course)")}
            onChange={(e) => setWish(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setWish(null); if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { const x = wish; setWish(null); generate(x); } }} />
          {prompt && <pre className="bg-prompt">{prompt}</pre>}
          <div className="gv-acts">
            <button type="button" onClick={async () => setPrompt(prompt ? null : await call("course:backgroundPrompt", dir, wish, lang).catch((e) => e.message))}>{prompt ? t("Skrýt zadání", "Hide the prompt") : t("Ukázat zadání", "Show the prompt")}</button>
            <button type="button" onClick={() => { setWish(null); setPrompt(null); }}>{t("Zrušit", "Cancel")}</button>
            <button type="button" className="primary" onClick={() => { const x = wish; setWish(null); setPrompt(null); generate(x); }}><Ico name="sparkle" />{t("Vygenerovat", "Generate")}</button>
          </div>
        </div>
      ) : (
        <div className="bg-acts">
          <button type="button" className="primary" disabled={Boolean(busy)} onClick={() => setWish("")} title={t("Dva obrázky přes OpenAI podle pravidel a obsahu kurzu (na šířku a na výšku pro telefony; zapíná se v Nastavení); ztlumená varianta se z nich odvodí", "Two pictures with OpenAI by the rules and the content of the course (wide, and tall for phones; turned on in Settings); the dimmed variant is made from them")}><Ico name="sparkle" />{t("Vygenerovat podle pravidel…", "Generate by the rules…")}</button>
          <button type="button" disabled={Boolean(busy)} onClick={() => run("pattern", () => call("course:backgroundGenerate", dir, { mode: "pattern", dimmed }), t("Pozadí nakresleno z barev kurzu.", "Background drawn from the course colours."))} title={t("Klidný přechod barev kurzu (nastavení barev, jinak logo) s jemnými tvary; bez modelu, zdarma", "A calm gradient of the course colours (colour settings, else the logo) with soft shapes; no model, free")}>{t("Nakreslit z barev", "Draw from the colours")}</button>
          <button type="button" disabled={Boolean(busy)} onClick={() => run("pick", () => call("course:backgroundPick", dir, { dimmed }), t("Pozadí nastaveno z obrázku.", "Background set from the picture."))} title={t("Jeden obrázek pro obě varianty (ztlumená podle volby výše)", "One picture for both variants (the dimmed one as chosen above)")}><Ico name="upload" />{t("Vybrat obrázek…", "Choose a picture…")}</button>
          <button type="button" disabled={Boolean(busy)} onClick={() => setCopy("")} title={t("Stáhnout obrázky i barvy pozadí z jiného kurzu v uuCourseKit", "Download the background pictures and colours from another course in uuCourseKit")}><Ico name="download" />{t("Převzít z kurzu…", "Take over from a course…")}</button>
          {onAsk && <button type="button" disabled={Boolean(busy)} onClick={() => onAsk(t("Navrhni pozadí kurzu podle pravidel (course_background_get). Když pravidla pro pozadí chybí, navrhni je a po mém souhlasu je zapiš do oddílu Pozadí kurzu; pak pozadí vygeneruj (course_background_generate).", "Propose the course background by the rules (course_background_get). If there are no rules for the background, propose them and record them in the section Pozadí kurzu once I agree; then generate the background (course_background_generate)."))}>{t("Požádat agenta", "Ask the agent")}</button>}
          <span className="grow" />
          {bg?.pending && <button type="button" disabled={Boolean(busy)} onClick={() => run("undo", () => call("course:backgroundRemove", dir, "both", true), t("Změna pozadí vrácena.", "Background change taken back."))}><Ico name="undo" />{t("Vrátit změnu", "Take back")}</button>}
          {hasPicture && <button type="button" disabled={Boolean(busy)} onClick={() => run("remove", () => call("course:backgroundRemove", dir, "both"), t("Obrázky pozadí se odeberou při publikaci; zůstane přechod nebo barva.", "The background pictures are removed on publish; the gradient or colour stays."))} title={t("Bez obrázku ukáže uuStudyEngine přechod nebo barvu", "Without a picture uuStudyEngine shows the gradient or the colour")}><Ico name="trash" />{t("Odebrat obrázky", "Remove pictures")}</button>}
        </div>
      )}
    </div>
  );
}
