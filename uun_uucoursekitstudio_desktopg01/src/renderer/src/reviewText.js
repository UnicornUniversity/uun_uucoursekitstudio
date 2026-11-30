// Words of the check (categories, severities, statuses) and the texts made from it: one finding for the agent (the chat attachment) and
// the whole review report as Markdown (export, copy, the agent). Pure: the Node tests import it.
import { t } from "./i18n.js";
import { lsiText } from "./api.js";

export const CAT = {
  factual: t("Nepravdivé tvrzení", "Not true"), outdated: t("Zastaralé", "Outdated"), wrongAnswer: t("Špatný klíč odpovědí", "Wrong answer key"), ambiguous: t("Nejednoznačné", "Ambiguous"),
  weakDistractor: t("Slabý distraktor", "Weak distractor"), notCovered: t("Lekce to neučí", "Not taught in the lesson"), language: t("Jazyk a terminologie", "Language and terms"), duplicate: t("Duplicita", "Duplicate"),
  tooEasy: t("Příliš snadné", "Too easy"), tooHard: t("Příliš těžké", "Too hard"), bloom: t("Úroveň mimo cíl", "Level off target"), time: t("Čas", "Time"), other: t("Ostatní", "Other"),
};
export const ORIGIN = { fact: t("Věcná revize", "Fact review"), persona: t("Persona", "Persona"), auto: t("Automatická kontrola", "Automatic check") };
export const SEV = { error: t("Chyba", "Error"), warning: t("Varování", "Warning"), info: t("Informace", "Info") };
export const STATUS = { gone: t("Položka odebrána", "Item removed"), replaced: t("Nahrazeno návrhem opravy", "Replaced by a proposed fix"), open: t("Otevřené", "Open"), stale: t("Položka změněna", "Item changed"), accepted: t("Přijato", "Accepted"), rejected: t("Zamítnuto", "Rejected"), running: t("běží", "running"), done: t("dokončeno", "done"), stopped: t("zastaveno", "stopped"), failed: t("chyba", "failed"), interrupted: t("přerušeno (aplikace byla zavřena)", "interrupted (the app was closed)") };
export const AGENT_STATE = { checked: t("Zkontrolováno", "Checked"), changed: t("Změněno po kontrole", "Changed since the check"), unchecked: t("Nezkontrolováno", "Not checked") };

const who = (by) => by?.name || t("autor bez přihlášení", "an author not signed in");
const day = (ts) => (ts ? String(ts).slice(0, 16).replace("T", " ") : "");

/** One finding as text for the agent: what, where, why, the sources, the proposed fix and the comments of the authors. */
export function findingText(f, { comments = f.comments } = {}) {
  const fix = f.proposal || f.newCard ? JSON.stringify({ ...(f.proposal ? { proposal: f.proposal } : {}), ...(f.newCard ? { newCard: f.newCard } : {}) }) : "";
  const notes = (comments ?? []).map((c) => `- ${who(c.by)} (${day(c.at)}): ${c.text}`).join("\n");
  return t(
    `Nález kontroly k ${f.key} (${CAT[f.category] ?? f.category}, ${SEV[f.severity] ?? f.severity}): ${f.claim}\n${f.explanation ?? ""}${f.sources?.length ? `\nZdroje: ${f.sources.map((s) => s.url).join(", ")}` : ""}${fix ? `\nNavržená oprava (zatím nepřijatá): ${fix}` : ""}${notes ? `\nKomentáře autorů:\n${notes}` : ""}`,
    `Check finding on ${f.key} (${CAT[f.category] ?? f.category}, ${SEV[f.severity] ?? f.severity}): ${f.claim}\n${f.explanation ?? ""}${f.sources?.length ? `\nSources: ${f.sources.map((s) => s.url).join(", ")}` : ""}${fix ? `\nProposed fix (not accepted yet): ${fix}` : ""}${notes ? `\nComments of the authors:\n${notes}` : ""}`,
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
