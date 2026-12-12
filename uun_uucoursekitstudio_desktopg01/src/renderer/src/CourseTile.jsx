// The tile of a course as uuCourseKit draws it from Visual settings: the colour gradient, the product type, the title and the picture.
import React from "react";
import { lsiText } from "./api.js";
import { t } from "@uun/uustudio-ui/i18n.js";

const DIRECTION = { bottomRight: "135deg", topRight: "45deg" };
const SPEC = { course: t("Kurz", "Course") };

export default function CourseTile({ logo, fallbackTitle, lang = "cs" }) {
  const bg = logo?.background;
  const style = bg?.from ? { background: `linear-gradient(${DIRECTION[bg.direction] ?? "135deg"}, ${bg.from}, ${bg.to ?? bg.from})` } : undefined;
  const title = lsiText(logo?.title, lang) || fallbackTitle;
  const dark = logo?.textBackground !== "light";
  return (
    <div className={`ctile${dark ? "" : " tone-light"}`} style={style}>
      <div className="ctile-top">
        <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 9l10-5 10 5-10 5z" /><path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5" /></svg>
        <span>{SPEC[logo?.spec] ?? t("Kurz", "Course")}</span>
      </div>
      {logo?.titleLogoUri ? <img className="ctile-titleimg" src={logo.titleLogoUri} alt={title} /> : <div className="ctile-title">{title}</div>}
      {lsiText(logo?.subtitle, lang) && <div className="ctile-sub">{lsiText(logo.subtitle, lang)}</div>}
      {logo?.imageUrl && <img className={`ctile-img${logo?.imagePlacement === "watermark" ? " watermark" : ""}`} src={logo.imageUrl} alt="" />}
    </div>
  );
}
