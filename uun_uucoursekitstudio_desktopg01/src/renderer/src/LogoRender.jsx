// A page for the hidden window (logo-render.html: no app stylesheets or theme) that draws the pictures uuCourseKit generates from the logo (logoRender.mjs): social (Plus4U5Elements.Logo
// "_center", 1200 px wide) and icon (Uu5Elements.TouchButton "s" with the picture over the background, as IconLogo of uuCourseKit); when drawn, their rectangles are in window.__logoRects.
import React from "react";
import { useEffect, useRef, useState } from "uu5g05";
import { loadPlus4U } from "./CourseLogo.jsx";
import { logoProps, iconProps } from "./logoProps.js";

export default function LogoRender({ logo, types }) {
  const [libs, setLibs] = useState(null);
  const refs = { social: useRef(null), icon: useRef(null) };
  useEffect(() => {
    Promise.all([loadPlus4U(), window.Uu5Loader.import("uu5g05-elements").then((m) => m.default ?? m)])
      .then(([P, E]) => setLibs({ P, E }), (e) => { window.__logoError = String(e?.message ?? e); });
  }, []);
  useEffect(() => {
    if (!libs) return;
    let gone = false;
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    // a picture loaded (or failed): decode() for an <img> (resolves at once when it is there), a fresh Image for a CSS background
    const loaded = (img) => (img.complete && img.naturalWidth ? img.decode().catch(() => {}) : new Promise((r) => { img.addEventListener("load", r, { once: true }); img.addEventListener("error", r, { once: true }); }).then(() => img.decode?.().catch(() => {})));
    const cssImages = () => [...document.querySelectorAll("[data-logo] *")].flatMap((el) => [...getComputedStyle(el).backgroundImage.matchAll(/url\("?([^")]+)"?\)/g)].map((m) => m[1]));
    (async () => {
      // the components settle first (the Logo lays out its texts and pictures), then the fonts and every picture present at that moment
      await frame(); await frame();
      await document.fonts.ready;
      await Promise.all([...document.images].map(loaded));
      await Promise.all(cssImages().map((src) => { const i = new Image(); i.src = src; return loaded(i); }));
      await document.fonts.ready;
      await frame();
      if (gone) return;
      const rect = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }; };
      window.__logoRects = Object.fromEntries(types.filter((t) => refs[t].current).map((t) => [t, rect(refs[t].current.firstElementChild ?? refs[t].current)]));
    })().catch((e) => { window.__logoError = String(e?.message ?? e); });
    return () => { gone = true; };
  }, [libs]);
  if (!libs) return null;
  return (
    <div style={{ background: "transparent", padding: 0 }}>
      {types.includes("social") && <div ref={refs.social} data-logo="social" style={{ width: 1200 }}><libs.P.Logo.View type="_center" {...logoProps(logo, "en")} /></div>}
      {types.includes("icon") && <div ref={refs.icon} data-logo="icon" style={{ display: "inline-block", marginTop: 20 }}><libs.E.TouchButton size="s" {...iconProps(logo)} /></div>}
    </div>
  );
}
