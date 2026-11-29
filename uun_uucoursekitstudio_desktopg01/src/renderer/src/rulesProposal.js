// Rules proposed by the agent from a guide (RULES MODE): a ```course-rules block with { scope, rules: [{ section, text, replaces? }] }.
// The chat shows them as a card; the author picks which to record and the app writes them (rules:add / rules:update).

/** { text (the answer without the block), scope, rules } or null when the answer has no valid block. */
export function extractRulesProposal(answer) {
  const s = String(answer ?? "");
  const m = /```course-rules\s*\n([\s\S]*?)```/.exec(s);
  if (!m) return null;
  let data;
  try { data = JSON.parse(m[1]); } catch { return null; }
  const rules = (Array.isArray(data?.rules) ? data.rules : [])
    .map((r) => ({ section: String(r?.section ?? "").trim(), text: String(r?.text ?? "").replace(/\s+/g, " ").trim(), replaces: /^[RG]-\d+$/.test(String(r?.replaces ?? "")) ? String(r.replaces) : null }))
    .filter((r) => r.text);
  if (!rules.length) return null;
  return { text: (s.slice(0, m.index) + s.slice(m.index + m[0].length)).replace(/\n{3,}/g, "\n\n").trim(), scope: data.scope === "global" ? "global" : "course", rules };
}

/** The rules grouped by section, in the order they came: [[section, [{ ...rule, i }]]]. */
export function bySection(rules) {
  const out = new Map();
  rules.forEach((r, i) => { const k = r.section || ""; if (!out.has(k)) out.set(k, []); out.get(k).push({ ...r, i }); });
  return [...out];
}
