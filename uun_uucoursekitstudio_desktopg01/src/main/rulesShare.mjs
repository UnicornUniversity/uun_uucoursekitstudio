// Sharing rules with another author: a zip (manifest.json + the Markdown of the rules + README.md), as uu5Mock Studio exports its
// templates; importing reads such a zip, or a plain .md / .txt with rules, and adds the rules that are not there yet (or replaces all).
import JSZip from "jszip";
import { parseRules } from "../renderer/src/rulesDoc.js";
import { addRule, GENERAL } from "./rules.mjs";

export const KIND = "uucoursekit-rules";
const FILE = { global: "GLOBAL_RULES.md", course: "rules.md" };
const norm = (s) => String(s ?? "").replace(/^\s*[RG]-\d+\s+/, "").replace(/\s+/g, " ").trim().toLowerCase();

/** The rules of a text: [{ section, text }] (ids left out: the importing side gives its own). */
export function rulesOf(md) {
  let section = GENERAL;
  const out = [];
  for (const l of parseRules(md)) {
    if (l.kind === "h2") section = l.text.trim();
    else if (l.kind === "item" && l.text.trim()) out.push({ section, text: l.text.trim() });
  }
  return out;
}

/** The zip of the rules of one scope: Buffer. */
export async function packRules({ scope, text, title = "", appVersion = "" }) {
  const zip = new JSZip(), count = rulesOf(text).length;
  zip.file("manifest.json", JSON.stringify({ kind: KIND, version: 1, scope, title, count, file: FILE[scope], exportedAt: new Date().toISOString(), app: `uuCourseKit Studio ${appVersion}`.trim() }, null, 2));
  zip.file(FILE[scope], text);
  zip.file("README.md", `# ${title || "Pravidla / Rules"}\n\n${count} pravidel z uuCourseKit Studio (${scope === "global" ? "pro všechny kurzy" : "kurzu"}).\n\nImport: uuCourseKit Studio → Pravidla → Importovat… (nebo zip přetáhněte do pravidel).\n\n${count} rules exported from uuCourseKit Studio. Import: Rules → Import… (or drop the zip on the rules).\n`);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

/** Reads what was given to import: { scope, title, text, count, exportedAt } from a zip of rules, or a .md / .txt with rules. */
export async function readRulesPackage(buf, name = "") {
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b;
  if (!isZip) {
    const text = buf.toString("utf8");
    if (/\u0000/.test(text)) throw new Error("This is not a zip or a text file with rules.");
    const rules = rulesOf(text);
    if (!rules.length) throw new Error("The file has no rules (lines starting with “- ”).");
    return { scope: /GLOBAL/i.test(name) || /\bG-\d+/.test(text) ? "global" : "course", title: name.replace(/\.(md|txt)$/i, ""), text, count: rules.length, rules };
  }
  const zip = await JSZip.loadAsync(buf);
  let manifest = null;
  try { manifest = JSON.parse(await zip.file("manifest.json")?.async("string")); } catch { /* a zip without a manifest: look for the rules */ }
  if (manifest && manifest.kind !== KIND) throw new Error("The zip is not an export of rules from uuCourseKit Studio.");
  const entry = zip.file(manifest?.file ?? "") ?? zip.file(/(^|\/)(GLOBAL_RULES|rules)\.md$/i)[0];
  if (!entry) throw new Error("The zip has no rules (GLOBAL_RULES.md or rules.md).");
  const text = await entry.async("string"), rules = rulesOf(text);
  return { scope: manifest?.scope ?? (/GLOBAL/i.test(entry.name) ? "global" : "course"), title: manifest?.title ?? "", exportedAt: manifest?.exportedAt ?? null, text, count: rules.length, rules };
}

/** Adds the rules of `incoming` missing in `target` into their sections, with new ids of `prefix`: { out, added, skipped }. */
export function mergeRules(target, incoming, prefix) {
  const have = new Set(rulesOf(target).map((r) => norm(r.text)));
  let out = target, added = 0, skipped = 0;
  for (const r of rulesOf(incoming)) {
    if (have.has(norm(r.text))) { skipped++; continue; }
    out = addRule(out, r.text, r.section, prefix).out; have.add(norm(r.text)); added++;
  }
  return { out, added, skipped };
}

/** The whole text with fresh ids of `prefix` (replacing the rules of a scope by another export): ids of the other scope renumbered. */
export function renumber(text, prefix) {
  let n = 0;
  return String(text).replace(/^(\s*[-*]\s+)(?:[RG]-\d+\s+)?(?=\S)/gm, (m, lead) => `${lead}${prefix}-${String(++n).padStart(3, "0")} `);
}
