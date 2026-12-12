// The card Course logo on the Graphics tab: the logo as uuCourseKit draws it (logo, icon, sharing) and the fields of the tab Basic of
// its Visual settings. Edits are saved a moment after typing (course:logoSet) and uploaded with the next publish.
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call, on, lsiText } from "./api.js";
import { MoreMenu, useToast } from "./ui.jsx";
import { t } from "./i18n.js";
import CourseLogo, { CourseIcon } from "./CourseLogo.jsx";

const FIELD_LABEL = { title: () => t("název", "title"), subtitle: () => t("podnadpis", "subtitle"), textBackground: () => t("barva textu", "text colour"), background: () => t("pozadí", "background"), imageUri: () => t("obrázek", "picture"), imagePlacement: () => t("umístění obrázku", "picture placement"), companyLogoUri: () => t("patička", "footer") };
export const logoFieldLabels = (fields) => (fields ?? []).map((f) => FIELD_LABEL[f]?.() ?? f).join(", ");

export default function LogoCard({ dir, lang, kit, courseName, onAsk }) {
  const toast = useToast();
  const [logo, setLogo] = useState(null);
  const [draft, setDraft] = useState(null); // the fields being typed, saved after a pause
  const [view, setView] = useState("hero");
  const load = () => call("course:logo", dir).then(setLogo, () => setLogo(null));
  useEffect(() => { load(); return on("course:logoChanged", (e) => { if (!e?.dir || e.dir === dir) load(); }); }, [dir]);
  useEffect(() => {
    if (!draft) return undefined;
    const h = setTimeout(() => { call("course:logoSet", dir, draft).then(setLogo, (e) => toast(e.message, { err: true })); setDraft(null); }, 450);
    return () => clearTimeout(h);
  }, [draft]);
  if (!logo) return <div className="cv-card lg-card"><b>{t("Logo kurzu", "Course logo")}</b><p className="mute">{t("Logo se stáhne s kurzem.", "The logo comes with the course download.")}</p></div>;

  const shown = { ...logo, ...(draft ?? {}) };
  if (draft && "imageUri" in draft) shown.imageUrl = draft.imageUri;
  const set = (patch) => setDraft({ ...(draft ?? {}), ...patch });
  const setLsi = (key, text) => set({ [key]: { ...(shown[key] ?? {}), [lang]: text } });
  const bg = shown.background ?? { from: "#083da8", to: "#0094dd", direction: "bottomRight" };
  const defaultImage = kit?.baseUri ? `${kit.baseUri}/public/assets/default-logo.svg` : null;
  const imageMode = !shown.imageUri ? "none" : shown.imageUri === defaultImage ? "default" : "link";
  const pending = logo.pending ?? [];
  const settingsUrl = kit?.baseUri && kit?.bid ? `${kit.baseUri}/visualSettings?bid=${kit.bid}` : null;

  return (
    <div className="cv-card lg-card">
      <div className="gv-head">
        <b>{t("Logo kurzu", "Course logo")}</b>
        <span className="grow" />
        {pending.length > 0 && <span className="bg-state new" title={logoFieldLabels(pending)}>{t("čeká na publikaci", "waits for publish")}</span>}
        <MoreMenu items={[
          pending.length > 0 && { label: t("Vrátit změny loga", "Take back the logo changes"), hint: logoFieldLabels(pending), onClick: () => call("course:logoDiscard", dir).then(setLogo) },
          { label: t("Obnovit obrázky loga", "Refresh the logo pictures"), hint: t("Znovu vykreslí a nahraje obrázek pro sdílení a ikonu", "Draws and uploads the sharing picture and the icon again"), onClick: () => call("course:logoRefreshImages", dir).then((r) => toast(r.ok ? t("Obrázky loga nahrány.", "Logo pictures uploaded.") : r.error, { err: !r.ok }), (e) => toast(e.message, { err: true })) },
          settingsUrl && { label: t("Otevřít Vizuální nastavení v uuCourseKit", "Open Visual settings in uuCourseKit"), hint: t("Další nastavení: logo, sociální sítě, ikona, horní lišta", "More settings: logo, social, icon, top bar"), onClick: () => window.open(settingsUrl, "_blank") },
          onAsk && { label: t("Požádat agenta", "Ask the agent"), onClick: () => onAsk(t("Navrhni logo kurzu (course_logo_get) podle pravidel v oddílu Grafika: název, podnadpis, barvy pozadí a textu. Po mém souhlasu ho nastav (course_logo_set).", "Propose the course logo (course_logo_get) by the rules in the section Grafika: title, subtitle, background and text colours. Once I agree, set it (course_logo_set).")) },
        ]} />
      </div>
      <div className="lg-body">
        <div className="lg-preview">
          {view === "icon" ? <CourseIcon logo={shown} size="xl" /> : <CourseLogo logo={shown} lang={view === "social" ? "en" : lang} type={view === "social" ? "_center" : "hero"} fallbackTitle={courseName} />}
          <div className="seg" role="tablist">
            {[["hero", t("Logo", "Logo")], ["icon", t("Ikona", "Icon")], ["social", t("Sdílení", "Sharing")]].map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={view === k} className={view === k ? "on" : ""} onClick={() => setView(k)}>{l}</button>)}
          </div>
        </div>
        <div className="lg-form">
          <label>{t("Název", "Title")}<input className="field" value={lsiText(shown.title, lang) ?? ""} onChange={(e) => setLsi("title", e.target.value)} /></label>
          {courseName && lsiText(shown.title, lang) !== courseName && <button type="button" className="link lg-use" onClick={() => setLsi("title", courseName)}>{t("Použít název kurzu", "Use the course name")}</button>}
          <label>{t("Podnadpis", "Subtitle")}<input className="field" value={lsiText(shown.subtitle, lang) ?? ""} placeholder={t("nepovinné", "optional")} onChange={(e) => setLsi("subtitle", e.target.value)} /></label>
          <div className="lg-row"><span>{t("Text", "Text")}</span>
            <div className="seg">{[["dark", t("Světlé", "Light")], ["light", t("Tmavé", "Dark")]].map(([k, l]) => <button key={k} type="button" className={(shown.textBackground ?? "dark") === k ? "on" : ""} title={k === "dark" ? t("Světlý text na tmavém pozadí", "Light text on a dark background") : t("Tmavý text na světlém pozadí", "Dark text on a light background")} onClick={() => set({ textBackground: k })}>{l}</button>)}</div>
          </div>
          <div className="lg-row"><span>{t("Pozadí", "Background")}</span>
            <input type="color" aria-label={t("První barva", "First colour")} value={bg.from} onChange={(e) => set({ background: { ...bg, from: e.target.value } })} />
            <input type="color" aria-label={t("Druhá barva", "Second colour")} value={bg.to ?? bg.from} onChange={(e) => set({ background: { ...bg, to: e.target.value } })} />
            <select className="field" aria-label={t("Směr přechodu", "Gradient direction")} value={bg.direction ?? "bottomRight"} onChange={(e) => set({ background: { ...bg, direction: e.target.value } })}><option value="bottomRight">↘</option><option value="topRight">↗</option></select>
          </div>
          <div className="lg-row"><span>{t("Obrázek", "Picture")}</span>
            <select className="field" value={imageMode} onChange={(e) => set({ imageUri: e.target.value === "none" ? null : e.target.value === "default" ? defaultImage : (imageMode === "link" ? shown.imageUri : "https://") })}>
              {defaultImage && <option value="default">{t("výchozí uuCourseKit", "uuCourseKit default")}</option>}
              <option value="link">{t("odkaz…", "link…")}</option>
              <option value="none">{t("žádný", "none")}</option>
            </select>
            {imageMode !== "none" && <div className="seg">{[["upFront", t("V popředí", "Up front")], ["watermark", t("Vodoznak", "Watermark")]].map(([k, l]) => <button key={k} type="button" className={(shown.imagePlacement ?? "upFront") === k ? "on" : ""} onClick={() => set({ imagePlacement: k })}>{l}</button>)}</div>}
          </div>
          {imageMode === "link" && <input className="field" value={shown.imageUri ?? ""} placeholder="https://…" onChange={(e) => set({ imageUri: e.target.value.trim() || null })} />}
          <label>{t("Patička", "Footer")}<input className="field" value={shown.companyLogoUri ?? ""} placeholder={t("odkaz na obrázek (nepovinné)", "picture address (optional)")} onChange={(e) => set({ companyLogoUri: e.target.value.trim() || null })} /></label>
        </div>
      </div>
    </div>
  );
}
