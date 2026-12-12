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

test("iconProps: the colour of the text as uuCourseKit draws the icon", () => {
  assert.deepEqual(iconProps(LOGO), { cssBackground: "linear-gradient(135deg, #083da8 0%, #0094dd 100%)", cssColor: "#ffffff" });
  assert.equal(iconProps({ ...LOGO, textBackground: "light" }).cssColor, "#000000");
});
