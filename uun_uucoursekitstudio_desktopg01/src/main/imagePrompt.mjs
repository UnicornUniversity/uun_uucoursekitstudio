// The prompt of a topic picture: the style of the course (rules in a section about graphics) + what the topic is about. One style for
// all topics, so the pictures of a course look like one set; never text in the picture (it would be in one language only).
import path from "node:path";
import { readRules, readGlobalRules } from "./rules.mjs";
import { parseRules } from "../renderer/src/rulesDoc.js";
import { plainText as uu5Plain } from "./courseModel/layout.mjs";
import { parseHex, luminance } from "./courseBackground.mjs";

const GRAPHIC = /grafik|obráz|ilustr|vizuál|graphic|image|picture|illustr|visual/i;
const plain = (v, lang) => uu5Plain((v && typeof v === "object" ? v[lang] ?? Object.values(v).find(Boolean) : v) ?? "");
// the look of the topic pictures of uuCourseKit: a small wide tile (176 × 96) with a simple flat icon on a transparent background
export const DEFAULT_STYLE = "simple flat icon composition like the topic tiles of an e-learning app: a few clean shapes with even outlines, one or two harmonious colours, lots of empty space, no shading, no photo realism";

/** The rules about pictures of this course and of all courses (lines of their graphics sections, and rules that speak of pictures). */
export async function styleRules(dir) {
  const out = [];
  for (const md of [await readGlobalRules(path.dirname(dir)), await readRules(dir)]) {
    let inGraphic = false;
    for (const l of parseRules(md)) {
      if (l.kind === "h2") inGraphic = GRAPHIC.test(l.text);
      else if (l.kind === "item" && l.text.trim() && !/:\s*$/.test(l.text) && (inGraphic || /styl ilustrac|illustration style/i.test(l.text))) out.push(l.text.trim());
    }
  }
  return out;
}

/** The prompt for the picture of topic `oid` of `model`; `extra` = what the author adds. */
export function topicPrompt(model, oid, { style = [], extra = "", lang } = {}) {
  const t = model.topic?.[oid];
  if (!t) throw new Error(`topic ${oid} does not exist.`);
  const l = lang || model.course?.primaryLanguage || model.course?.languages?.[0] || "cs";
  const lessons = (t.lessonOidList ?? []).map((x) => plain(model.lesson?.[x]?.name, l)).filter(Boolean);
  return [
    `Illustration for the topic "${plain(t.name, l)}" of the online course "${plain(model.course?.name, l)}".`,
    plain(t.desc, l) && `The topic is about: ${plain(t.desc, l).replace(/[.!?]+$/, "")}.`,
    lessons.length && `Its lessons: ${lessons.join("; ")}.`,
    extra && `Author's wish: ${extra}.`,
    `Style: ${DEFAULT_STYLE}.`,
    style.length && `Follow the course rules for pictures (they may be in another language): ${style.join(" ")}`,
    "Show the idea with one clear visual metaphor that reads well even when small (the picture is shown at about 176 × 96 pixels). Plain pure white background (#FFFFFF) with nothing else on it — no frame, no shadow, no ground (it is made transparent afterwards); the drawing itself must not use white. Wide composition, the subject centred. No text, letters, numbers or logos in the picture.",
  ].filter(Boolean).join(" ");
}

// ---- the background of the course (uuStudyEngine shows it around the white content: course menu, lessons, tests) ----
const BACKGROUND = /pozad|background/i;
const COURSE_LOOK = /pozadí (celého )?kurzu|pozadí stránek|course background|background of the course|barvy kurzu|barva kurzu|course colou?rs?|colou?rs? of the course|palet/i;

/**
 * The rules for the background of the course: the items of a section about the background (## Pozadí kurzu) and the items of the
 * graphics sections that speak of the background of the course or of its colours ("pozadí kurzu", "barvy kurzu", "paleta"); rules
 * about other pictures (a white background of topic icons, of answers) are left out.
 */
export async function backgroundRules(dir) {
  const out = [];
  for (const md of [await readGlobalRules(path.dirname(dir)), await readRules(dir)]) {
    let inBg = false, inGraphic = false;
    for (const l of parseRules(md)) {
      if (l.kind === "h2") { inBg = BACKGROUND.test(l.text); inGraphic = GRAPHIC.test(l.text); }
      else if (l.kind === "item" && l.text.trim() && !/:\s*$/.test(l.text) && (inBg || (inGraphic && COURSE_LOOK.test(l.text)))) out.push(l.text.trim());
    }
  }
  return out;
}

/** The prompt of the background picture of the course: its subject, the colours of the course, the rules and a wish of the author. */
export function backgroundPrompt(model, { rules = [], colors = null, extra = "", lang } = {}) {
  const l = lang || model.course?.primaryLanguage || model.course?.languages?.[0] || "cs";
  const topics = Object.values(model.topic ?? {}).map((t) => plain(t.name, l)).filter(Boolean).slice(0, 12);
  return [
    `Full-screen background picture for the online course "${plain(model.course?.name, l)}" in a study app.`,
    plain(model.course?.desc, l) && `The course is about: ${plain(model.course?.desc, l).replace(/[.!?]+$/, "")}.`,
    topics.length && `Its topics include: ${topics.join("; ")}.`,
    colors && `Unless the rules below say otherwise, use the colours of the course, ${colors.first} to ${colors.second}, as the dominant colours (a calm gradient feel).`,
    "The app shows white cards with text in the middle of the screen over this picture, so: an abstract or softly illustrated scene that hints at the subject, low contrast, no busy details and no strong focal point in the centre, the interest towards the edges and corners (e.g. a drawing in one corner); it is cropped to any screen shape, so nothing important at the very edges. Unless the rules say otherwise, even mid or dark tones that white cards stand out against; a light background (e.g. light grey with a fine drawing) works too when the rules ask for it.",
    extra && `Author's wish: ${extra}.`,
    rules.length && `Follow the course rules for the background and pictures (they may be in another language): ${rules.join(" ")}`,
    "No text, letters, numbers, logos, user interface or people's faces in the picture. Wide 3:2 composition.",
  ].filter(Boolean).join(" ");
}

// ---- the picture of the course logo (Plus4U5Elements.Logo: the illustration in the corner of the tile, the icon is made from it) ----
/**
 * The prompt of the logo picture: one simple emblem of the subject, readable even at 32 px (the icon), drawn on white (made
 * transparent afterwards) in colours that stand out on the background of the logo. `rules` = the graphics rules of the course.
 */
/** The name of the hue of a colour [r, g, b] (grey for an unsaturated one), for the prompt. */
function hueName([r, g, b]) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 24) return "grey";
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return h < 15 ? "red" : h < 45 ? "orange" : h < 70 ? "yellow" : h < 160 ? "green" : h < 190 ? "teal" : h < 255 ? "blue" : h < 290 ? "purple" : h < 335 ? "pink" : "red";
}

/**
 * What the logo picture must stand out against: { dark, hue, key } — whether the background of the logo is dark (by the gradient,
 * else by the tone of the text: light text means a dark background), the hue of the gradient, and the plain background the model
 * draws on (made transparent afterwards): black under a light picture for a dark logo, white under a dark one.
 */
export function logoContrast(background = null, textBackground = null) {
  const cs = [background?.from, background?.to].map((c) => (c ? parseHex(c) : null)).filter(Boolean);
  let dark = textBackground ? textBackground === "light" : true; // uuCourseKit's default: light text on a dark background
  let hue = null;
  if (cs.length) {
    const avg = [0, 1, 2].map((k) => cs.reduce((a, c) => a + c[k], 0) / cs.length);
    dark = luminance(avg) < 0.36;
    hue = hueName(avg);
  }
  return { dark, hue, key: dark ? "#000000" : "#FFFFFF" };
}

export function logoPicturePrompt(model, { rules = [], extra = "", lang, background = null, textBackground = null, variation = null } = {}) {
  const l = lang || model.course?.primaryLanguage || model.course?.languages?.[0] || "cs";
  // only the gist of the subject: a long description and a list of topics make the model draw a busy collage
  let gist = (plain(model.course?.desc, l).match(/^[^.!?]+/)?.[0] ?? "").trim(); // the first sentence
  if (gist.length > 160) gist = gist.slice(0, 160).replace(/[,;:]?\s+\S*$/, "") + "…"; // at most ~160 characters, at a word
  // the rules about the logo and the colours of the course; those about pictures of topics (thin lines, two symbols…), questions,
  // charts or videos are not for the logo and make the model draw a busy line drawing
  const logoRulesOnly = rules.filter((r) => /logo|barv|colou?r|palet/i.test(String(r)) && !/obrázk\S* témat|topic pictures?|otázk|question|graf|chart|video/i.test(String(r)));
  const wish = String(extra ?? "").trim();
  const c = logoContrast(background, textBackground);
  const over = background?.from ? `a ${c.dark ? "dark" : "light"} ${c.hue && c.hue !== "grey" ? `${c.hue} ` : ""}gradient from ${background.from} to ${background.to ?? background.from}` : `a ${c.dark ? "dark" : "light"} background`;
  const tones = c.dark
    ? "light, bright tones (white, pale or bright warm accents such as yellow, amber or orange)"
    : "dark, saturated tones (deep navy, charcoal or a strong accent colour)";
  const avoid = c.hue && c.hue !== "grey" ? ` Do not use ${c.hue} or tones close to it in the drawing: it would melt into the background.` : "";
  const keyName = c.dark ? "black" : "white";
  return [
    wish && `The author's wish takes precedence over everything below: ${wish}.`,
    `Square logo symbol for the online course "${plain(model.course?.name, l)}"${gist ? ` (${gist})` : ""}.`,
    variation && `Variant ${variation}: a fresh take, different from earlier versions.`,
    "Draw ONE single bold glyph, like an app icon or a Material / SF Symbols pictogram: at most 2–3 simple geometric shapes, thick strokes (about a tenth of the width), solid fills, at most two colours, generous empty space inside. No networks of many nodes, no circuits, no several objects around a centre, no small parts or thin lines: it must stay clear at 32 × 32 pixels (the app icon is made from it).",
    logoRulesOnly.length && `Course rules for the logo and its colours (they may be in another language): ${logoRulesOnly.join(" ")}`,
    `Contrast (this takes precedence over any colour rule): the picture is shown over ${over}, so draw it in ${tones}, with strong contrast against that background.${avoid}`,
    `Plain pure ${keyName} background (${c.key}) with nothing else on it — no frame, no badge, no circle behind the symbol, no shadow, no ground (it is made transparent afterwards); the drawing itself must not use ${keyName}. The symbol centred, filling most of the square. No text, letters, numbers or logos of companies.`,
  ].filter(Boolean).join(" ");
}

/** The rules for the logo picture: the graphics rules of the course (style of pictures, colours of the course), each once. */
export async function logoRules(dir) {
  return [...new Set([...(await styleRules(dir)), ...(await backgroundRules(dir))])];
}
