// Words of the check (categories, severities, statuses) and the texts made from it: one finding for the agent (the chat attachment) and
// the whole review report as Markdown (export, copy, the agent). Pure: the Node tests import it.
import { t } from "@uun/uustudio-ui/i18n.js";
import { lsiText } from "./api.js";

export const CAT = {
  factual: t("Nepravdivé tvrzení", "Not true"), outdated: t("Zastaralé", "Outdated"), wrongAnswer: t("Špatný klíč odpovědí", "Wrong answer key"), ambiguous: t("Nejednoznačné", "Ambiguous"),
  weakDistractor: t("Slabý distraktor", "Weak distractor"), notCovered: t("Lekce to neučí", "Not taught in the lesson"), language: t("Jazyk a terminologie", "Language and terms"), duplicate: t("Duplicita", "Duplicate"),
  tooEasy: t("Příliš snadné", "Too easy"), guessable: t("Uhodnutelné z formulace", "Guessable from wording"), tooHard: t("Příliš těžké", "Too hard"), bloom: t("Úroveň mimo cíl", "Level off target"), time: t("Čas", "Time"), other: t("Ostatní", "Other"), translation: t("Překlad", "Translation"),
};
export const ORIGIN = { fact: t("Věcná revize", "Fact review"), persona: t("Persona", "Persona"), auto: t("Automatická kontrola", "Automatic check"), translation: t("Revize překladu", "Translation review") };
export const SEV = { error: t("Chyba", "Error"), warning: t("Varování", "Warning"), info: t("Informace", "Info") };
export const STATUS = { gone: t("Položka odebrána", "Item removed"), replaced: t("Nahrazeno návrhem opravy", "Replaced by a proposed fix"), cleared: t("Při nové revizi nenalezeno", "Not found again"), retired: t("Zastaralá kontrola", "Outdated check"), open: t("Otevřené", "Open"), stale: t("Položka změněna", "Item changed"), accepted: t("Přijato", "Accepted"), rejected: t("Zamítnuto", "Rejected"), running: t("běží", "running"), done: t("dokončeno", "done"), stopped: t("zastaveno", "stopped"), failed: t("chyba", "failed"), interrupted: t("přerušeno (aplikace byla zavřena)", "interrupted (the app was closed)") };
export const AGENT_STATE = { checked: t("Zkontrolováno", "Checked"), changed: t("Změněno po kontrole", "Changed since the check"), unchecked: t("Nezkontrolováno", "Not checked") };

const who = (by) => by?.name || t("autor bez přihlášení", "an author not signed in");
const day = (ts) => (ts ? String(ts).slice(0, 16).replace("T", " ") : "");

/** One finding as text for the agent: what, where, why, the sources, the proposed fix and the comments of the authors. */
export function findingText(f, { comments = f.comments } = {}) {
  const fix = f.proposal || f.newCard ? JSON.stringify({ ...(f.proposal ? { proposal: f.proposal } : {}), ...(f.newCard ? { newCard: f.newCard } : {}) }) : "";
  const notes = (comments ?? []).map((c) => `- ${who(c.by)} (${day(c.at)}): ${c.text}`).join("\n");
  return t(
    `Nález kontroly ${f.id} k ${f.key} (${CAT[f.category] ?? f.category}, ${SEV[f.severity] ?? f.severity}): ${f.claim}\n${f.explanation ?? ""}${f.sources?.length ? `\nZdroje: ${f.sources.map((s) => s.url).join(", ")}` : ""}${fix ? `\nNavržená oprava (zatím nepřijatá): ${fix}` : ""}${notes ? `\nKomentáře autorů:\n${notes}` : ""}`,
    `Check finding ${f.id} on ${f.key} (${CAT[f.category] ?? f.category}, ${SEV[f.severity] ?? f.severity}): ${f.claim}\n${f.explanation ?? ""}${f.sources?.length ? `\nSources: ${f.sources.map((s) => s.url).join(", ")}` : ""}${fix ? `\nProposed fix (not accepted yet): ${fix}` : ""}${notes ? `\nComments of the authors:\n${notes}` : ""}`,
  ).replace(/\n\n+/g, "\n");
}

/** The label of a finding in the chat: its category and item. */
export const findingLabel = (f, names, lang) => `${CAT[f.category] ?? f.category}: ${lsiText(names?.[f.key]?.name, lang) || f.key}`;

const isOpen = (f) => f.status === "open" || f.status === "stale";
const cell = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)} %` : "—");

/** The review report (audit:report) as Markdown: the summary, the lessons with their state, the open findings by lesson. */
export function reportMarkdown(r, { lang = "cs", onlyOpen = true } = {}) {
  const T = r.totals, out = [];
  out.push(`# ${t("Report revize", "Review report")}${r.courseName ? ` – ${r.courseName}` : ""}`, "");
  out.push(`${t("Vytvořeno", "Made")}: ${day(r.at)}`, "");
  out.push(`## ${t("Souhrn", "Summary")}`, "");
  out.push(`- ${t("Lekce zkontrolované agentem", "Lessons checked by the agent")}: ${T.checked} / ${T.lessons} (${pct(T.checked, T.lessons)})${T.changed ? t(`, ${T.changed} změněno po kontrole`, `, ${T.changed} changed since`) : ""}`);
  out.push(`- ${t("Položky zrevidované autorem", "Items reviewed by the author")}: ${T.manualOk} / ${T.items} (${pct(T.manualOk, T.items)})${T.manualChanged ? t(`, ${T.manualChanged} změněno po revizi`, `, ${T.manualChanged} changed since`) : ""}`);
  out.push(`- ${t("Nálezy", "Findings")}: ${t("otevřené", "open")} ${T.open}, ${t("přijaté", "accepted")} ${T.accepted}, ${t("zamítnuté", "rejected")} ${T.rejected}${T.comments ? `, ${t("komentáře k nálezům", "comments on findings")} ${T.comments}` : ""}`);
  out.push(`- ${t("Komentáře autorů ke kurzu", "Comments of the authors on the course")}: ${T.notes ?? 0}`, "");
  out.push(`## ${t("Lekce", "Lessons")}`, "");
  out.push(`| ${t("Lekce", "Lesson")} | ${t("Agent", "Agent")} | ${t("Autor", "Author")} | ${t("Otevřené", "Open")} | ${t("Přijaté", "Accepted")} | ${t("Zamítnuté", "Rejected")} |`, "|---|---|---|---|---|---|");
  for (const b of r.blocks) for (const tp of b.topics) for (const l of tp.lessons) {
    out.push(`| ${cell(lsiText(l.name, lang))} | ${AGENT_STATE[l.agent]}${l.at ? ` (${day(l.at).slice(0, 10)})` : ""} | ${l.manual.ok}/${l.manual.total}${l.manual.changed ? ` (⚠ ${l.manual.changed})` : ""} | ${l.findings.open} | ${l.findings.accepted} | ${l.findings.rejected} |`);
  }
  out.push("");
  const lessonName = Object.fromEntries(r.blocks.flatMap((b) => b.topics.flatMap((tp) => tp.lessons.map((l) => [l.oid, lsiText(l.name, lang)]))));
  const notes = [...r.blocks.flatMap((b) => b.topics.flatMap((tp) => tp.lessons.flatMap((l) => (l.notes ?? []).map((n) => ({ ...n, lesson: lsiText(l.name, lang) }))))), ...(r.otherNotes ?? [])];
  if (notes.length) {
    out.push(`## ${t("Komentáře autorů ke kurzu", "Comments of the authors on the course")}`, "");
    for (const n of notes) out.push(`- **${cell(n.label || n.key)}**${n.lesson ? ` (${cell(n.lesson)})` : ""}${n.where ? ` · ${cell(n.where)}` : ""} \`${n.key}\`${n.by?.name ? ` – ${n.by.name}` : ""}: ${cell(n.note)}`);
    out.push("");
  }
  const list = r.findings.filter((f) => !onlyOpen || isOpen(f));
  out.push(`## ${onlyOpen ? t("Otevřené nálezy", "Open findings") : t("Nálezy", "Findings")}`, "");
  if (!list.length) out.push(t("Žádné.", "None."), "");
  const groups = new Map();
  for (const f of list) { const lo = f.lessonOids?.[0] ?? "—"; if (!groups.has(lo)) groups.set(lo, []); groups.get(lo).push(f); }
  for (const [lo, fs] of groups) {
    out.push(`### ${lo === "—" ? t("Mimo lekce", "Outside lessons") : lessonName[lo] ?? lo}`, "");
    for (const f of fs) {
      out.push(`- **${SEV[f.severity] ?? f.severity} · ${CAT[f.category] ?? f.category}** – ${cell(lsiText(r.names?.[f.key]?.name, lang) || f.key)} (\`${f.key}\`)${f.status !== "open" ? ` · ${STATUS[f.status] ?? f.status}` : ""}`);
      out.push(`  ${cell(f.claim)}`);
      if (f.explanation) out.push(`  ${cell(f.explanation)}`);
      if (f.proposal || f.newCard) out.push(`  ${t("Navržená oprava", "Proposed fix")}: \`${cell(JSON.stringify({ ...(f.proposal ? { proposal: f.proposal } : {}), ...(f.newCard ? { newCard: f.newCard } : {}) }))}\``);
      for (const c of f.comments ?? []) out.push(`  > ${who(c.by)} (${day(c.at)}): ${cell(c.text)}`);
    }
    out.push("");
  }
  return out.join("\n");
}

// ---- the review report as a printable page (→ PDF for an author without the app) ----
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** A text of the course without uu5String markup: the tags dropped, the line breaks kept. */
const plain = (s) => String(s ?? "").replace(/^\s*<uu5string\s*\/>/, "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/?[A-Za-z][\w.]*(\s[^<>]*)?\/?>/g, "").replace(/\n{3,}/g, "\n\n").trim();
const LSI_KEY = /^[a-z]{2}(-[a-z]{2})?$/;
/** A proposed value as readable text: an LSI in the language of the report, a list item by item, the rest as short JSON. */
function valueText(v, lang) {
  if (v == null) return "";
  if (typeof v === "string") return plain(v);
  if (typeof v !== "object") return String(v);
  if (Array.isArray(v)) return v.map((x, i) => `${i + 1}. ${valueText(x, lang)}`).join("\n");
  const keys = Object.keys(v);
  if (keys.length && keys.every((k) => LSI_KEY.test(k))) return valueText(v[lang] ?? v[keys[0]], lang);
  return keys.map((k) => `${k}: ${valueText(v[k], lang)}`).join("\n");
}
/** The result of a lesson at a glance: passed (checked, nothing open), to fix, changed since the check, not checked. */
export function lessonVerdict(l) {
  if (l.findings.open) return { tone: "bad", text: t(`K opravě (${l.findings.open})`, `To fix (${l.findings.open})`) };
  if (l.agent === "changed" || l.manual.changed) return { tone: "warn", text: t("Změněno po kontrole", "Changed since the check") };
  if (l.agent === "checked" || (l.manual.total && l.manual.ok === l.manual.total)) return { tone: "ok", text: t("Prošlo", "Passed") };
  return { tone: "none", text: t("Nezkontrolováno", "Not checked") };
}

const PRINT_CSS = `
@page{size:A4;margin:16mm 14mm 18mm}
*{box-sizing:border-box}
body{margin:0;font:10pt/1.45 -apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color:#1d2330;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1{font-size:19pt;margin:0 0 2pt;letter-spacing:-.01em}
h2{font-size:13pt;margin:18pt 0 6pt;padding-bottom:3pt;border-bottom:1.5pt solid #1d2330}
h3{font-size:11pt;margin:12pt 0 4pt;break-after:avoid}
h4{font-size:10pt;margin:8pt 0 3pt;color:#4a5263;break-after:avoid}
.mute{color:#6b7385}
.sub{color:#6b7385;margin:0 0 10pt}
.stats{display:flex;gap:8pt;margin:8pt 0}
.stat{flex:1;border:1px solid #d9dde5;border-radius:6pt;padding:7pt 9pt}
.stat b{font-size:15pt}
.bar{height:4pt;background:#e8ebf0;border-radius:2pt;margin:4pt 0 3pt;overflow:hidden}
.bar span{display:block;height:100%;background:#2f9e6b}
.stat.warn .bar span{background:#d98a00}
table{width:100%;border-collapse:collapse;font-size:9pt}
th{text-align:left;font-weight:600;color:#4a5263;border-bottom:1px solid #b9c0cc;padding:4pt 5pt}
td{border-bottom:1px solid #e8ebf0;padding:4pt 5pt;vertical-align:top}
tr{break-inside:avoid}
td.n{text-align:right;white-space:nowrap;width:1%}
tr.blk td{background:#f2f4f7;font-weight:600;padding-top:6pt}
.pill{display:inline-block;padding:1pt 6pt;border-radius:8pt;font-size:8.5pt;font-weight:600;white-space:nowrap}
.pill.ok{background:#dff3e8;color:#1c7048}.pill.bad{background:#fbe1e1;color:#a52a2a}.pill.warn{background:#fdf0d5;color:#8a5a00}.pill.none{background:#eceef2;color:#5b6375}
.pill.error{background:#fbe1e1;color:#a52a2a}.pill.warning{background:#fdf0d5;color:#8a5a00}.pill.info{background:#e2ecfb;color:#24539c}
.pill.st{background:#eceef2;color:#3d4555}
.f{border:1px solid #d9dde5;border-left:3pt solid #b9c0cc;border-radius:5pt;padding:6pt 8pt;margin:0 0 6pt;break-inside:avoid}
.f.error{border-left-color:#d64545}.f.warning{border-left-color:#e0a020}.f.info{border-left-color:#4a7fd0}.f.done{opacity:.8}
.fh{display:flex;gap:5pt;align-items:baseline;flex-wrap:wrap;margin-bottom:3pt}
.claim{font-weight:600;white-space:pre-wrap}
.expl{white-space:pre-wrap;margin-top:2pt}
.fix{margin-top:4pt;padding:4pt 6pt;background:#f3f8f4;border-radius:4pt;white-space:pre-wrap;font-size:9pt}
.fix b{display:block;font-size:8.5pt;color:#1c7048;margin-bottom:1pt}
.src{margin-top:3pt;font-size:8.5pt;word-break:break-all}
.c{margin-top:4pt;padding:4pt 6pt;background:#f6f4fb;border-left:2pt solid #8a6fd1;border-radius:3pt;font-size:9pt;white-space:pre-wrap;break-inside:avoid}
.c .who{font-weight:600}
.key{font-family:ui-monospace,Menlo,monospace;font-size:8pt;color:#8b93a3}
.legend{font-size:8.5pt;color:#6b7385;margin-top:6pt}
.legend .pill{margin-right:3pt}
`;

/**
 * The review report (audit:report) as one self-contained HTML page made for printing to PDF: the summary, every lesson with its result
 * (passed / to fix / changed since the check / not checked), then lesson by lesson the comments of the authors and the findings with their
 * state, explanation, proposed fix (as readable text) and comments. For an author who does not have the app.
 */
export function reportHtml(r, { lang = "cs", onlyOpen = false } = {}) {
  const T = r.totals, L = (x) => lsiText(x, lang), h = [];
  const meter = (label, value, total, sub, warn) => `<div class="stat${warn ? " warn" : ""}"><b>${value}</b><span class="mute"> / ${total} · ${pct(value, total)}</span><div class="bar"><span style="width:${total ? Math.round((value / total) * 100) : 0}%"></span></div><div>${esc(label)}${sub ? `<span class="mute"> · ${esc(sub)}</span>` : ""}</div></div>`;
  const title = `${t("Report revize", "Review report")}${r.courseName ? ` – ${r.courseName}` : ""}`;
  h.push(`<h1>${esc(title)}</h1><p class="sub">${esc(t("Vytvořeno", "Made"))} ${esc(day(r.at))} · uuCourseKit Studio</p>`);
  h.push(`<div class="stats">`
    + meter(t("lekcí zkontrolováno agentem", "lessons checked by the agent"), T.checked, T.lessons, T.changed ? t(`${T.changed} změněno po kontrole`, `${T.changed} changed since`) : "", T.changed)
    + meter(t("položek zrevidováno autorem", "items reviewed by an author"), T.manualOk, T.items, T.manualChanged ? t(`${T.manualChanged} změněno po revizi`, `${T.manualChanged} changed since`) : "", T.manualChanged)
    + `<div class="stat"><b>${T.open}</b><span class="mute"> ${esc(t("otevřených nálezů", "open findings"))}</span><div>${esc(t(`přijato ${T.accepted} · zamítnuto ${T.rejected}`, `accepted ${T.accepted} · rejected ${T.rejected}`))}</div><div class="mute">${esc(t(`komentáře: ${T.comments + (T.notes ?? 0)}`, `comments: ${T.comments + (T.notes ?? 0)}`))}</div></div>`
    + `</div>`);

  // the overview: every lesson with its result
  h.push(`<h2>${esc(t("Přehled lekcí", "Lessons at a glance"))}</h2>`);
  h.push(`<table><thead><tr><th>${esc(t("Lekce", "Lesson"))}</th><th>${esc(t("Výsledek", "Result"))}</th><th>${esc(t("Kontrola agentem", "Agent check"))}</th><th class="n">${esc(t("Autor", "Author"))}</th><th class="n">${esc(t("Přijato", "Accepted"))}</th><th class="n">${esc(t("Zamítnuto", "Rejected"))}</th><th class="n">💬</th></tr></thead><tbody>`);
  for (const b of r.blocks) {
    h.push(`<tr class="blk"><td colspan="7">${esc(L(b.name))}</td></tr>`);
    for (const tp of b.topics) for (const l of tp.lessons) {
      const v = lessonVerdict(l), com = (l.notes?.length ?? 0) + l.findings.comments;
      h.push(`<tr><td>${esc(L(l.name))}<div class="mute">${esc(L(tp.name))}</div></td><td><span class="pill ${v.tone}">${esc(v.text)}</span></td><td>${esc(AGENT_STATE[l.agent])}${l.at ? `<div class="mute">${esc(day(l.at).slice(0, 10))}</div>` : ""}</td><td class="n">${l.manual.ok}/${l.manual.total}${l.manual.changed ? ` ⚠${l.manual.changed}` : ""}</td><td class="n">${l.findings.accepted || ""}</td><td class="n">${l.findings.rejected || ""}</td><td class="n">${com || ""}</td></tr>`);
    }
  }
  h.push(`</tbody></table>`);
  h.push(`<p class="legend"><span class="pill ok">${esc(t("Prošlo", "Passed"))}</span>${esc(t("zkontrolováno, nic otevřeného", "checked, nothing open"))} &nbsp; <span class="pill bad">${esc(t("K opravě", "To fix"))}</span>${esc(t("otevřené nálezy", "open findings"))} &nbsp; <span class="pill warn">${esc(t("Změněno po kontrole", "Changed since the check"))}</span>${esc(t("obsah se od kontroly změnil", "the content changed since"))} &nbsp; <span class="pill none">${esc(t("Nezkontrolováno", "Not checked"))}</span> · ${esc(t("Autor = karty a otázky označené autorem jako zrevidované", "Author = cards and questions marked as reviewed by an author"))}</p>`);

  // lesson by lesson: the comments of the authors and the findings
  const note = (n) => `<div class="c"><span class="who">${esc(n.label || n.key)}</span>${n.where ? ` <span class="mute">· ${esc(n.where)}</span>` : ""}<span class="mute"> · ${esc(n.by?.name ? `${n.by.name}, ` : "")}${esc(day(n.at))}</span>\n${esc(n.note)}</div>`;
  const finding = (f) => {
    const done = !isOpen(f), fix = [];
    if (f.newCard) fix.push(`${t("Nová kartička", "New card")}: ${plain(f.newCard.name)}\n${t("Líc", "Front")}: ${plain(f.newCard.task)}\n${t("Rub", "Back")}: ${plain(f.newCard.solution)}`);
    if (f.proposal) for (const [k, v] of Object.entries(f.proposal)) fix.push(`${k}: ${valueText(v, lang)}`);
    return `<div class="f ${esc(f.severity)}${done ? " done" : ""}"><div class="fh"><span class="pill ${esc(f.severity)}">${esc(SEV[f.severity] ?? f.severity)}</span><span class="pill st">${esc(STATUS[f.status] ?? f.status)}</span><b>${esc(CAT[f.category] ?? f.category)}</b>${L(r.names?.[f.key]?.name) ? `<span>– ${esc(L(r.names[f.key].name))}</span>` : ""}<span class="key">${esc(f.key)}</span></div>`
      + `<div class="claim">${esc(f.claim)}</div>${f.explanation ? `<div class="expl">${esc(f.explanation)}</div>` : ""}`
      + (fix.length ? `<div class="fix"><b>${esc(f.status === "accepted" ? t("Přijatá oprava", "Accepted fix") : t("Navržená oprava", "Proposed fix"))}</b>${esc(fix.join("\n"))}</div>` : "")
      + (f.sources?.length ? `<div class="src mute">${esc(t("Zdroje", "Sources"))}: ${f.sources.map((s) => esc(s.title ? `${s.title} (${s.url})` : s.url)).join(" · ")}</div>` : "")
      + (f.comments ?? []).map((c) => `<div class="c"><span class="who">${esc(who(c.by))}</span><span class="mute"> · ${esc(day(c.at))}</span>\n${esc(c.text)}</div>`).join("")
      + `</div>`;
  };
  const shown = r.findings.filter((f) => !onlyOpen || isOpen(f)).sort((a, b) => Number(!isOpen(a)) - Number(!isOpen(b)));
  const byLesson = new Map();
  for (const f of shown) { const lo = f.lessonOids?.[0] ?? "—"; if (!byLesson.has(lo)) byLesson.set(lo, []); byLesson.get(lo).push(f); }
  const detail = [];
  for (const b of r.blocks) {
    const parts = [];
    for (const tp of b.topics) for (const l of tp.lessons) {
      const fs = byLesson.get(l.oid) ?? [], ns = l.notes ?? [];
      if (!fs.length && !ns.length) continue;
      const v = lessonVerdict(l);
      parts.push(`<h3>${esc(L(l.name))} <span class="pill ${v.tone}">${esc(v.text)}</span></h3><div class="mute">${esc(L(tp.name))}</div>`);
      if (ns.length) parts.push(`<h4>${esc(t("Komentáře autorů", "Comments of the authors"))}</h4>${ns.map(note).join("")}`);
      if (fs.length) parts.push(`<h4>${esc(t("Nálezy", "Findings"))}</h4>${fs.map(finding).join("")}`);
    }
    if (parts.length) detail.push(`<h2>${esc(L(b.name))}</h2>`, ...parts);
  }
  if (r.otherNotes?.length) detail.push(`<h2>${esc(t("Komentáře ke kurzu, blokům a tématům", "Comments on the course, blocks and topics"))}</h2>`, r.otherNotes.map(note).join(""));
  if (byLesson.get("—")?.length) detail.push(`<h2>${esc(t("Nálezy mimo lekce", "Findings outside lessons"))}</h2>`, byLesson.get("—").map(finding).join(""));
  if (detail.length) h.push(...detail);
  else h.push(`<h2>${esc(t("Nálezy a komentáře", "Findings and comments"))}</h2><p class="mute">${esc(t("Žádné nálezy ani komentáře.", "No findings and no comments."))}</p>`);

  return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${PRINT_CSS}</style></head><body>${h.join("\n")}</body></html>`;
}
