// The props of Plus4U5Elements.Logo and of the icon (Uu5Elements.TouchButton as IconLogo of uuCourseKit) from the Visual settings of a course, as VisualSettingsModal
// of Plus4U draws them (its getLogoProps): texts in one language, the picture (the downloaded copy when it is the same), the colours.

const pick = (lsi, lang) => {
  if (lsi == null || typeof lsi !== "object") return lsi || undefined;
  return lsi[lang] || Object.values(lsi).find(Boolean) || undefined;
};
/** The background as Plus4U5Elements.Logo converts it (its getBackground): a gradient 135deg (bottomRight) or 45deg, then the colour. */
export function backgroundCss(bg) {
  if (typeof bg === "string") return bg || undefined;
  const parts = [];
  if (bg?.from && bg?.to) parts.push(`linear-gradient(${bg.direction === "bottomRight" ? 135 : 45}deg, ${bg.from} 0%, ${bg.to} 100%)`);
  if (bg?.color) parts.push(bg.color);
  return parts.join(",") || undefined;
}
export function logoProps(logo, lang = "cs") {
  const out = {
    title: pick(logo?.title, lang), subtitle: pick(logo?.subtitle, lang), spec: logo?.spec ?? "course",
    background: backgroundCss(logo?.background) ?? (logo?.primaryColor || undefined), textBackground: logo?.textBackground ?? undefined,
    imageUri: logo?.imageUrl ?? logo?.imageUri ?? undefined, imagePlacement: logo?.imagePlacement ?? undefined,
    titleLogoUri: logo?.titleLogoUri ?? undefined, companyLogoUri: logo?.companyLogoUri ?? undefined,
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}
/**
 * The icon as uuCourseKit generates it (VisualSettingsModal › ImageGroupGenerator › IconImage › IconLogo): Uu5Elements.TouchButton "s"
 * with { icon, text } and cssBackground = getCssBackground({ imageUri (not with an icon or a text), background, backgroundUri,
 * backgroundAlignment }) — the picture "center / contain" over the background — and cssColor by textBackground (default "light").
 * The props of the logo, the icon's own settings (typeMap.icon, without logoUri) over them.
 */
export function iconProps(logo) {
  const { logoUri, ...own } = logo?.typeMap?.icon ?? {}; // eslint-disable-line no-unused-vars
  const p = {
    background: backgroundCss(logo?.background) ?? (logo?.primaryColor || undefined), backgroundUri: logo?.backgroundUri, backgroundAlignment: logo?.backgroundAlignment,
    textBackground: logo?.textBackground, imageUri: logo?.imageUrl ?? logo?.imageUri,
  };
  for (const k of ["imageUri", "icon", "text", "backgroundUri", "backgroundAlignment", "textBackground"]) if (own[k] != null && own[k] !== "") p[k] = own[k];
  const layers = [];
  if (p.imageUri && !(p.icon || p.text)) layers.push(`url(${p.imageUri}) center / contain`);
  if (p.backgroundUri) layers.push(`url(${p.backgroundUri})${p.backgroundAlignment ? ` ${p.backgroundAlignment}` : ""}`);
  if (p.background) layers.push(p.background);
  const out = { icon: p.icon || undefined, text: p.text || undefined, cssBackground: layers.join(","), cssColor: (p.textBackground ?? "light") === "dark" ? "#ffffff" : "#000000" };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}
