// The prompt of a topic picture: the style of the course (rules in a section about graphics) + what the topic is about. One style for
// all topics, so the pictures of a course look like one set; never text in the picture (it would be in one language only).
import path from "node:path";
import { readRules, readGlobalRules } from "./rules.mjs";
import { parseRules } from "../renderer/src/rulesDoc.js";

const GRAPHIC = /grafik|obráz|ilustr|vizuál|graphic|image|picture|illustr|visual/i;
const plain = (v, lang) => String((v && typeof v === "object" ? v[lang] ?? Object.values(v).find(Boolean) : v) ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
export const DEFAULT_STYLE = "clean modern flat illustration, soft harmonious colours, simple shapes, plain light background, centred subject, friendly and professional";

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
    "Show the idea with a clear visual metaphor. No text, letters, numbers or logos in the picture. Square composition with some space around the subject.",
  ].filter(Boolean).join(" ");
}
