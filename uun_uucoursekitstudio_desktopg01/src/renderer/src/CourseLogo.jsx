// The logo of a course drawn by Plus4U5Elements.Logo (as uuCourseKit and Plus4U show it), loaded from the CDN on demand; offline or
// before the library loads, the tile of CourseTile.jsx. CourseIcon: the icon as uuCourseKit generates it (Uu5Elements.TouchButton "s").
import React from "react";
import { useState, useEffect } from "uu5g05";
import CourseTile from "./CourseTile.jsx";
import { logoProps, iconProps } from "./logoProps.js";

let lib = null, loading = null;
export function loadPlus4U() {
  if (lib) return Promise.resolve(lib);
  loading ??= (async () => {
    // the build uuCourseKit itself loads (the library registry is not on in the app; the newer cdng02 build needs more libraries)
    const C = "https://cdn.plus4u.net/";
    if (!window.Uu5Loader.config().imports?.["uu_plus4u5g02-elements"]) window.Uu5Loader.config({ imports: {
      "uu_plus4u5g02": `${C}uu-plus4u5g02/1.0.0/uu_plus4u5g02.min.js`, "uu_plus4u5g02/": `${C}uu-plus4u5g02/1.0.0/`,
      "uu_plus4u5g02-elements": `${C}uu-plus4u5g02/1.0.0/uu_plus4u5g02-elements.min.js`,
      "uu_appg01": `${C}uu-appg01/6.0.0/uu_appg01.min.js`, "uu_appg01_core": `${C}uu-appg01-core/6.0.0/uu_appg01_core.min.js`, "uu_appg01_oidc": `${C}uu-appg01-oidc/4.0.0/uu_appg01_oidc.min.js`,
    } });
    const m = await window.Uu5Loader.import("uu_plus4u5g02-elements");
    const L = m.default ?? m;
    if (!L.Logo?.View) throw new Error("Plus4U5Elements.Logo.View is not in the library.");
    return (lib = L);
  })();
  loading.catch(() => { loading = null; });
  return loading;
}

export function usePlus4U() {
  const [L, setL] = useState(lib);
  useEffect(() => { if (!L) loadPlus4U().then(setL, () => {}); }, []);
  return L;
}

export default function CourseLogo({ logo, lang = "cs", type = "hero", fallbackTitle, className }) {
  const L = usePlus4U();
  if (!logo) return null;
  if (!L) return <CourseTile logo={logo} fallbackTitle={fallbackTitle} lang={lang} />;
  return <div className={className}><L.Logo.View type={type} {...logoProps(logo, lang)} /></div>;
}

export function CourseIcon({ logo, size = "s", className }) {
  const [E, setE] = useState(null);
  useEffect(() => { window.Uu5Loader.import("uu5g05-elements").then((m) => setE(m.default ?? m), () => {}); }, []);
  if (!logo) return null;
  if (!E) return <span className={`ctile-icon ${className ?? ""}`} style={{ background: iconProps(logo).cssBackground }} />;
  return <span className={className}><E.TouchButton size={size} {...iconProps(logo)} /></span>;
}
