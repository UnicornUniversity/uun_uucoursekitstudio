// A page for the hidden window that draws the pictures uuCourseKit generates from the logo (logoRender.mjs): social (Plus4U5Elements.Logo
// "_center", 1200 px wide) and icon (Uu5Elements.TouchButton "s"); when drawn, their rectangles are in window.__logoRects.
import React from "react";
import { useEffect, useRef, useState } from "uu5g05";
import { loadPlus4U } from "./CourseLogo.jsx";
import { logoProps, iconProps } from "./logoProps.js";

export default function LogoRender({ logo, types }) {
  const [libs, setLibs] = useState(null);
  const refs = { social: useRef(null), icon: useRef(null) };
  useEffect(() => {
    // the rounded corners show the page: transparent (inline !important beats the theme's body background in styles.css)
    for (const el of [document.documentElement, document.body]) el.style.setProperty("background", "transparent", "important");
    Promise.all([loadPlus4U(), window.Uu5Loader.import("uu5g05-elements").then((m) => m.default ?? m)])
      .then(([P, E]) => setLibs({ P, E }), (e) => { window.__logoError = String(e?.message ?? e); });
  }, []);
  useEffect(() => {
    if (!libs) return;
    // the pictures inside (the logo image) load first: wait for every <img> of the page
    const imgs = [...document.images].filter((i) => !i.complete);
    Promise.all(imgs.map((i) => new Promise((r) => { i.onload = i.onerror = r; }))).then(() => requestAnimationFrame(() => {
      const rect = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }; };
      window.__logoRects = Object.fromEntries(types.filter((t) => refs[t].current).map((t) => [t, rect(refs[t].current.firstElementChild ?? refs[t].current)]));
    }));
  }, [libs]);
  if (!libs) return null;
  return (
    <div style={{ background: "transparent", padding: 0 }}>
      {types.includes("social") && <div ref={refs.social} data-logo="social" style={{ width: 1200 }}><libs.P.Logo.View type="_center" {...logoProps(logo, "en")} /></div>}
      {types.includes("icon") && <div ref={refs.icon} data-logo="icon" style={{ display: "inline-block", marginTop: 20 }}><libs.E.TouchButton size="s" {...iconProps(logo)} /></div>}
    </div>
  );
}
