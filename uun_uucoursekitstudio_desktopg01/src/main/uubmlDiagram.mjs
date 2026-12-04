// uuBml diagrams in the texts of the course, made in the app: the agent writes Mermaid, the generator of the uu-uubml-diagram plugin
// (src/main/vendor/uubml, MIT) lays it out into a UuBml.Draw.Diagram, which goes into a uu5string text. The other way, a diagram of a text
// is read back as Mermaid, so the agent can change it and generate it again. No Node.js of the agent's own is needed.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { parseMermaid } = require("./vendor/uubml/mermaid-parse.cjs");
const { layoutDiagram } = require("./vendor/uubml/bml-layout.cjs");
const { applyOverlay } = require("./vendor/uubml/mermaid-convert.cjs");
const { parseDiagram, toReadableMermaid, summarize } = require("./vendor/uubml/bml-to-mermaid.cjs");

const UU5 = "<uu5string/>";
const TAG = "<UuBml.Draw.Diagram";

/** Simple mode of the diagram (prop of the brick): shown without name, description, toolbar and download buttons, as a picture of the text. */
export function withSimpleMode(tag, on = true) {
  const rest = tag.slice(TAG.length).replace(/\s+simpleMode=(?:true|false|\\*"(?:true|false)\\*")/g, "");
  return `${TAG}${on ? " simpleMode=true" : ""}${rest}`;
}

/** The text with simple mode on / off for its diagram number `index` (all its diagrams when not given). Returns { text, count }. */
export function withDiagramsSimpleMode(text, on = true, index) {
  let s = String(text ?? ""), count = 0;
  const all = diagramsIn(s);
  if (index != null && !all[index]) throw new Error(`The text has no diagram number ${index} (it has ${all.length}).`);
  for (const [i, d] of [...all.entries()].reverse()) {
    if (index != null && i !== index) continue;
    s = s.slice(0, d.start) + withSimpleMode(s.slice(d.start, d.end), on) + s.slice(d.end);
    count++;
  }
  return { text: s, count };
}

/**
 * A diagram from Mermaid (flowchart / graph, stateDiagram-v2, classDiagram, erDiagram, C4, mindmap, timeline).
 * `overlay` adds what Mermaid cannot say (icon type, importance, badge … per node id; see the plugin's mermaid-convert).
 * Returns { tag: the <UuBml.Draw.Diagram …/> element, report: { nodes, edges, groups, notes, crossings, layoutIssues, warnings } }.
 */
export function diagramFromMermaid(mermaid, { direction, overlay, simpleMode = true } = {}) {
  let ir = parseMermaid(String(mermaid ?? ""));
  if (direction) ir.direction = direction;
  if (overlay) ir = applyOverlay(ir, overlay);
  const { builder, report } = layoutDiagram(ir);
  const tag = withSimpleMode(builder.toUu5String().replace(/^<uu5string\/>/, ""), simpleMode);
  return {
    tag,
    report: {
      nodes: report.nodes, edges: report.edges, groups: report.groups, notes: report.notes, crossings: report.crossings,
      layoutIssues: (report.layoutIssues ?? []).map((i) => i.type ?? String(i)), warnings: [...new Set([...(ir.warnings ?? []), ...(report.warnings ?? [])])].slice(0, 20),
    },
  };
}

/** The diagrams of a uu5string: [{ start, end, value }]; `value` is null for one nested in an attribute of another brick (escaped deeper). */
export function diagramsIn(text) {
  const s = String(text ?? ""), out = [];
  for (let i = s.indexOf(TAG); i >= 0; i = s.indexOf(TAG, i + 1)) {
    let q = false, j = i + TAG.length;
    for (; j < s.length; j++) {
      const c = s[j];
      if (c === "\\") { j++; continue; }
      if (c === '"') q = !q;
      else if (!q && s.startsWith("/>", j)) break;
    }
    if (j >= s.length) break;
    const end = j + 2, tag = s.slice(i, end);
    const m = /\bvalue="((?:\\.|[^"\\])*)"/.exec(tag);
    let value = null;
    if (m) { try { value = JSON.parse(m[1].replace(/\\(.)/g, "$1").replace(/^<uu5json\s*\/>/, "")); } catch { value = null; } }
    out.push({ start: i, end, value });
    i = end - 1;
  }
  return out;
}

/** The text with a diagram put in: `mode` append | prepend | replace (the diagram number `index` of the text, from 0). */
export function withDiagram(text, tag, { mode = "append", index = 0 } = {}) {
  const s = String(text ?? "");
  const body = s.replace(/^\s*<uu5string\s*\/>/, "");
  if (mode === "replace") {
    const d = diagramsIn(s)[index];
    if (!d) throw new Error(`The text has no diagram number ${index} to replace (it has ${diagramsIn(s).length}).`);
    return s.slice(0, d.start) + tag + s.slice(d.end);
  }
  if (mode === "prepend") return `${UU5}${tag}${body.trim() ? `\n${body}` : ""}`;
  return `${UU5}${body}${body.trim() ? "\n" : ""}${tag}`;
}

/** The diagrams of a text as Mermaid, to read or change: [{ index, mermaid, summary }]. */
export function readDiagrams(text) {
  return diagramsIn(text).map((d, index) => {
    if (!d.value) return { index, error: "The value of the diagram does not parse." };
    try {
      const model = parseDiagram(d.value);
      return { index, mermaid: toReadableMermaid(model), summary: summarize(model) };
    } catch (e) { return { index, error: String(e?.message ?? e) }; }
  });
}
