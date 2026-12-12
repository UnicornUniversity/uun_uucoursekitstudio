// The props of Plus4U5Elements.Logo and of the icon (Uu5Elements.TouchButton) from the Visual settings of a course, as VisualSettingsModal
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
    background: backgroundCss(logo?.background), textBackground: logo?.textBackground ?? undefined,
    imageUri: logo?.imageUrl ?? logo?.imageUri ?? undefined, imagePlacement: logo?.imagePlacement ?? undefined,
    titleLogoUri: logo?.titleLogoUri ?? undefined, companyLogoUri: logo?.companyLogoUri ?? undefined,
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}
export const iconProps = (logo) => ({ cssBackground: backgroundCss(logo?.background), cssColor: logo?.textBackground === "dark" ? "#ffffff" : "#000000" });
