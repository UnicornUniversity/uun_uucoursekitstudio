import { test } from "node:test";
import assert from "node:assert/strict";
import { logoProps, iconProps, backgroundCss } from "../src/renderer/src/logoProps.js";

const LOGO = { title: { cs: "Kurz", en: "Course" }, subtitle: { cs: "" }, spec: "course", textBackground: "dark", imagePlacement: "watermark",
  background: { from: "#083da8", to: "#0094dd", direction: "bottomRight" }, imageUri: "https://x/a.svg", imageUrl: "data:image/svg+xml;base64,AA==", companyLogoUri: null };

test("backgroundCss: gradient by the direction, one colour without `to`", () => {
  assert.equal(backgroundCss(LOGO.background), "linear-gradient(135deg, #083da8 0%, #0094dd 100%)");
  assert.equal(backgroundCss({ from: "#111111", to: "#222222", direction: "topRight" }), "linear-gradient(45deg, #111111 0%, #222222 100%)");
  assert.equal(backgroundCss({ from: "#111111", to: "#222222", direction: "bottomRight", color: "#333333" }), "linear-gradient(135deg, #111111 0%, #222222 100%),#333333");
  assert.equal(backgroundCss({ from: "#111111" }), undefined, "one colour without `to` is no gradient (as the library)");
  assert.equal(backgroundCss("red"), "red");
  assert.equal(backgroundCss(null), undefined);
});

test("logoProps: the text in the language, the copy of the picture, empty subtitle left out", () => {
  const p = logoProps(LOGO, "en");
  assert.equal(p.title, "Course");
  assert.equal("subtitle" in p, false);
  assert.equal(p.imageUri, LOGO.imageUrl);
  assert.equal(p.imagePlacement, "watermark");
  assert.equal(p.textBackground, "dark");
  assert.equal(logoProps({ ...LOGO, title: { cs: "Jen česky" } }, "en").title, "Jen česky", "another language when this one is missing");
});

test("iconProps: as uuCourseKit's IconLogo — the picture over the background (contain), the colour of the text", () => {
  const G = "linear-gradient(135deg, #083da8 0%, #0094dd 100%)";
  assert.deepEqual(iconProps(LOGO), { cssBackground: `url(${LOGO.imageUrl}) center / contain,${G}`, cssColor: "#ffffff" });
  assert.equal(iconProps({ ...LOGO, textBackground: "light" }).cssColor, "#000000");
  assert.equal(iconProps({ ...LOGO, textBackground: undefined }).cssColor, "#000000", "IconLogo defaults to light");
  assert.equal(iconProps({ ...LOGO, imageUri: null, imageUrl: null }).cssBackground, G, "no picture: only the background");
  assert.equal(iconProps({ background: null, primaryColor: "#123456" }).cssBackground, "#123456", "the primary colour without a background");
  // the icon's own settings (typeMap.icon) win; an icon or a text drops the picture
  const own = iconProps({ ...LOGO, typeMap: { icon: { text: "M6", textBackground: "light", backgroundUri: "https://x/b.png", backgroundAlignment: "center / cover" } } });
  assert.deepEqual(own, { text: "M6", cssBackground: `url(https://x/b.png) center / cover,${G}`, cssColor: "#000000" });
  assert.equal(iconProps({ ...LOGO, typeMap: { icon: { imageUri: "https://x/i.png" } } }).cssBackground, `url(https://x/i.png) center / contain,${G}`);
});

test("logoProps / iconProps: a generated picture as a data URL (no imageUrl copy) is used as the picture", () => {
  const uri = "data:image/png;base64,iVBORw0KGgo=";
  const logo = { ...LOGO, imageUri: uri, imageUrl: uri };
  assert.equal(logoProps(logo).imageUri, uri);
  assert.equal(logoProps({ ...logo, imageUrl: undefined }).imageUri, uri);
  assert.match(iconProps(logo).cssBackground, /^url\("?data:image\/png;base64,iVBORw0KGgo="?\) center \/ contain,/);
});
