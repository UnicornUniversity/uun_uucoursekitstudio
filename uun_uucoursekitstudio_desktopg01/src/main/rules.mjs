// The rules the agent follows, as plain Markdown (after uu5Mock Studio, src/main/rules.mjs): rules.md of the course (`- R-001 …`)
// and GLOBAL_RULES.md in the folder of the courses for all courses (`- G-001 …`), in sections (`## Obecné`, `## Lekce: …`).
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { RULES_FILE } from "./courseStore.mjs";

export const GLOBAL_FILE = "GLOBAL_RULES.md";
export const GENERAL = "Obecné";
export const TEMPLATE = `# Pravidla kurzu

Pravidla, omezení a rozhodnutí pro tento kurz (cílová skupina, jazyk, tón, obtížnost, typy otázek…). Udržuje je autor i agent; agent je dodržuje při návrhu struktury a obsahu.

## ${GENERAL}

`;
export const GLOBAL_TEMPLATE = `# Pravidla pro všechny kurzy

Pravidla, která platí ve všech kurzech (styl, struktura kartiček a otázek, konvence uu5stringu…). Agent je čte v každém kurzu.

## ${GENERAL}

`;

const read = async (p) => { try { return await readFile(p, "utf8"); } catch { return ""; } };
export const readRules = (dir) => read(path.join(dir, RULES_FILE));
export const writeRules = (dir, text) => writeFile(path.join(dir, RULES_FILE), String(text ?? ""), "utf8");
export const readGlobalRules = (root) => read(path.join(root, GLOBAL_FILE));
export const writeGlobalRules = (root, text) => writeFile(path.join(root, GLOBAL_FILE), String(text ?? ""), "utf8");

/** `R-012` style id following the highest one in the text (`G-nnn` for the rules of all courses). */
export function nextRuleId(text, prefix = "R") {
  const max = [...String(text).matchAll(new RegExp(`\\b${prefix}-(\\d{1,6})\\b`, "g"))].reduce((m, x) => Math.max(m, Number(x[1])), 0);
  return `${prefix}-${String(max + 1).padStart(3, "0")}`;
}

/** Adds `- <prefix>-nnn text` to a section (default Obecné), creating it when missing: { out, id }. */
export function addRule(before, text, section, prefix) {
  const rule = String(text).replace(/\s+/g, " ").trim();
  if (!rule) throw new Error("Pravidlo je prázdné.");
  const id = nextRuleId(before, prefix), heading = `## ${section || GENERAL}`;
  const lines = String(before).replace(/\s+$/, "").split("\n"), line = `- ${id} ${rule}`;
  const at = lines.findIndex((l) => l.trim() === heading);
  if (at < 0) lines.push("", heading, "", line);
  else {
    let end = at + 1; while (end < lines.length && !/^## /.test(lines[end])) end++;
    while (end - 1 > at && lines[end - 1].trim() === "") end--;
    lines.splice(end, 0, ...(end === at + 1 ? ["", line] : [line]));
  }
  return { out: lines.join("\n") + "\n", id };
}

export async function appendRule(dir, text, section) {
  const { out, id } = addRule((await readRules(dir)) || TEMPLATE, text, section, "R");
  await writeRules(dir, out);
  return { id, content: out };
}
export async function appendGlobalRule(root, text, section) {
  const { out, id } = addRule((await readGlobalRules(root)) || GLOBAL_TEMPLATE, text, section, "G");
  await writeGlobalRules(root, out);
  return { id, content: out };
}
