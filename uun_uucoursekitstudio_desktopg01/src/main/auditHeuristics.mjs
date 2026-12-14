// Checks of questions and cards that need no model: they run every time the check is opened and cost nothing.
// Each returns findings in the shape of audit.mjs (origin "auto", no proposal); the id is stable (code + key), so the author can dismiss one.
import { plainText, lsiOf } from "./audit.mjs";
import { missingIn } from "./courseModel/translation.mjs";

/** Text for comparing tasks: letters and digits only (wording, not punctuation). */
const norm = (s) => plainText(s).toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
/** Text for comparing answers: every sign counts ("+" ≠ "#", "−127 dB" ≠ "127 dB"); only case, spaces and a final full stop do not. */
const answerText = (s) => plainText(s).toLowerCase().replace(/[\u2212\u2013]/g, "-").replace(/\s+/g, " ").replace(/[.;,]$/, "").trim();
const ALL_OF = /^(vše(chny)?( výše)? uvedené|všechny odpovědi|žádná( z (výše )?uvedených)?|all of the above|none of the above|both a and b|obě (možnosti|odpovědi))$/i;

/** [{ id, key, origin: "auto", category, severity, claim }] for the questions and cards of a model. */
export function heuristicFindings(model, lang = "cs") {
  const out = [];
  const add = (code, key, category, severity, claim, data) => out.push({ id: `auto:${code}:${key}`, key, origin: "auto", code, category, severity, claim, explanation: "", sources: [], proposal: null, status: "open", ...(data ? { data } : {}) });
  const seen = new Map();
  for (const q of Object.values(model.question ?? {})) {
    if (q.state === "closed") continue;
    const key = `question/${q.oid}`;
    const task = norm(lsiOf(q.task, lang));
    if (task.length > 12) {
      const prev = seen.get(task);
      if (prev) {
        const same = JSON.stringify(q.answerList ?? q.correctAnswer) === JSON.stringify(model.question[prev.split("/")[1]]?.answerList ?? model.question[prev.split("/")[1]]?.correctAnswer);
        add("duplicate", key, "duplicate", "warning", same ? "Otázka je kopií jiné otázky (stejné zadání i odpovědi)." : "Jiná otázka má stejné zadání (odpovědi se liší).", { otherKey: prev, sameAnswers: same });
      } else seen.set(task, key);
    }
    const ans = (q.answerList ?? []).filter((a) => !Array.isArray(a) && !(a && typeof a === "object" && "imageOid" in a));
    if (["T01", "T02", "T03"].includes(q.type) && ans.length >= 3) {
      const texts = ans.map((a) => answerText(lsiOf(a, lang)));
      const dup = texts.map((x, i) => x && texts.indexOf(x) !== i ? [texts.indexOf(x) + 1, i + 1] : null).filter(Boolean);
      if (dup.length) add("sameAnswers", key, "weakDistractor", "error", `Odpovědi ${dup.map(([a, b]) => `${a} a ${b}`).join(", ")} mají stejný text „${plainText(lsiOf(ans[dup[0][1] - 1], lang))}“${dup.some(([a]) => a === 1) && ["T01", "T02"].includes(q.type) ? " – jedna z nich je správná odpověď, takže otázka má dvě správné" : ""}.`, { pairs: dup });
      if (texts.some((x) => ALL_OF.test(x))) add("allOf", key, "weakDistractor", "warning", "Odpověď typu „všechny / žádná z uvedených“ – nahraďte věcným distraktorem.");
      if (q.type !== "T03") {
        const len = texts.map((x) => x.length), others = len.slice(1);
        const avg = others.reduce((a, b) => a + b, 0) / others.length;
        if (len[0] > 20 && len[0] >= 1.8 * avg && len[0] > Math.max(...others)) add("longestCorrect", key, "weakDistractor", "warning", "Správná odpověď je výrazně nejdelší – student ji pozná podle délky.");
      }
    }
    if (q.type === "T03" && (q.correctAnswerIndexList ?? []).length === ans.length && ans.length) add("allCorrect", key, "weakDistractor", "info", "Všechny odpovědi jsou správné.");
    const words = (plainText(lsiOf(q.task, lang)) + " " + ans.map((a) => plainText(lsiOf(a, lang))).join(" ")).split(/\s+/).filter(Boolean).length;
    if (q.timeLimit && words > 0) {
      const need = Math.round(words / 3 + 10); // about 3 words a second to read, plus time to think
      if (q.timeLimit < need * 0.6) add("timeShort", key, "time", "info", `Časový limit ${q.timeLimit} s je na ${words} slov krátký (odhad ${need} s).`);
    }
    const fb = [q.successFeedback, q.errorFeedback, q.resultFeedback].some((f) => plainText(lsiOf(f, lang)));
    if (!fb) add("noFeedback", key, "other", "info", "Otázka nemá žádnou zpětnou vazbu – vysvětlení po odpovědi pomáhá učení.");
    if (!q.usageList?.some((u) => u.type === "lesson")) add("noLesson", key, "other", "warning", "Otázka není v žádné lekci (žádný test ji nevybere).");
  }
  for (const c of Object.values(model.knowledgeCard ?? {})) {
    if (c.state === "closed") continue;
    const key = `knowledgeCard/${c.oid}`;
    if (!plainText(lsiOf(c.solution, lang))) add("emptyBack", key, "other", "error", "Kartička nemá rub (vysvětlení).");
    else if (plainText(lsiOf(c.solution, lang)).length < 25) add("shortBack", key, "other", "info", "Rub kartičky je velmi krátký.");
  }
  // the other languages of the course: a text the checked language has and another one lacks (a warning when students see that
  // language, a note while it is not published yet)
  const others = (model.course?.languages ?? []).filter((l) => l !== lang), published = model.course?.publishedLanguages ?? [];
  for (const [kind, list] of [["knowledgeCard", model.knowledgeCard], ["question", model.question]]) for (const e of Object.values(list ?? {})) {
    if (e.state === "closed") continue;
    for (const to of others) {
      const paths = missingIn(kind, e, lang, to);
      if (paths.length) add(`missingTranslation-${to}`, `${kind}/${e.oid}`, "translation", published.includes(to) ? "warning" : "info", `Chybí překlad do jazyka ${to}: ${paths.length === 1 ? "1 text" : paths.length < 5 ? `${paths.length} texty` : `${paths.length} textů`} (${paths.slice(0, 4).join(", ")}${paths.length > 4 ? ", …" : ""}).`, { to, paths });
    }
  }
  return out;
}
