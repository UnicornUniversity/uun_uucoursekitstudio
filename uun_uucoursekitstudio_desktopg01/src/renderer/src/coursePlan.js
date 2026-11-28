// The plan of the agent in Plan mode as data (after uu5Mock Studio, planTree.js): the course structure it proposes (```course-plan)
// and its questions to the author (```course-questions), cut out of the answer; editing the structure; and the messages that answer
// the questions or approve the (edited) plan. Pure functions: the window and the tests use them.

export const ITEM_TYPES = ["card", "T01", "T02", "T03", "T04", "T05", "T06", "T07", "T08", "T09"];
export const CHANGES = ["add", "modify", "keep", "remove"];

const fence = (lang) => new RegExp("```" + lang + "[^\\n]*\\n([\\s\\S]*?)```");
function cut(text, lang) {
  const m = fence(lang).exec(text);
  if (!m) return { text, json: undefined };
  let json;
  try { json = JSON.parse(m[1]); } catch { return { text, json: undefined }; }
  return { text: (text.slice(0, m.index) + text.slice(m.index + m[0].length)).replace(/\n{3,}/g, "\n\n").trim(), json };
}
const str = (v) => (v == null ? "" : String(v)).trim();
const change = (v) => (CHANGES.includes(v) ? v : undefined);

/** A plan as the app keeps it: { blocks: [{ name, oid?, change?, topics: [{ name, oid?, change?, lessons: [{ name, goal, oid?, change?, items: [{ type, name, note? }] }] }] }] }. */
export function normalizePlan(p) {
  const blocks = Array.isArray(p?.blocks) ? p.blocks : Array.isArray(p) ? p : [];
  return {
    blocks: blocks.map((b) => ({
      name: str(b?.name), ...(b?.oid ? { oid: String(b.oid) } : {}), ...(change(b?.change) ? { change: b.change } : {}),
      topics: (Array.isArray(b?.topics) ? b.topics : []).map((t) => ({
        name: str(t?.name), ...(t?.oid ? { oid: String(t.oid) } : {}), ...(change(t?.change) ? { change: t.change } : {}),
        lessons: (Array.isArray(t?.lessons) ? t.lessons : []).map((l) => ({
          name: str(l?.name), goal: str(l?.goal), ...(l?.oid ? { oid: String(l.oid) } : {}), ...(change(l?.change) ? { change: l.change } : {}),
          items: (Array.isArray(l?.items) ? l.items : []).map((it) => ({ type: ITEM_TYPES.includes(it?.type) ? it.type : /^card|kart/i.test(it?.type ?? "") ? "card" : "T02", name: str(it?.name), ...(str(it?.note) ? { note: str(it.note) } : {}) })),
        })),
      })),
    })),
  };
}

/** Questions as in uu5Mock Studio: [{ id, header, question, multiSelect, options: [{ label, description }] }] (options may come as plain strings). */
export function normalizeQuestions(q) {
  const list = Array.isArray(q?.questions) ? q.questions : Array.isArray(q) ? q : [];
  return list.slice(0, 6).map((x, i) => ({
    id: str(x?.id) || `q${i + 1}`, header: str(x?.header).slice(0, 30), question: str(x?.question), multiSelect: Boolean(x?.multiSelect),
    options: (Array.isArray(x?.options) ? x.options : []).slice(0, 6).map((o) => (typeof o === "string" ? { label: o.trim() } : { label: str(o?.label), ...(str(o?.description) ? { description: str(o.description) } : {}) })).filter((o) => o.label),
  })).filter((x) => x.question);
}

/** { title, text, plan, questions } of an answer; plan / questions null when the answer has none. */
export function extractPlan(answer) {
  let { text, json: planJson } = cut(String(answer ?? ""), "course-plan");
  const q = cut(text, "course-questions"); text = q.text;
  const title = /^#\s+(.+)$/m.exec(text)?.[1]?.trim() ?? null;
  const plan = planJson !== undefined ? normalizePlan(planJson) : null;
  const questions = q.json !== undefined ? normalizeQuestions(q.json) : [];
  return { title, text: text.replace(/^#\s+.+\n?/m, "").trim(), plan, questions };
}
/** Whether an answer of Plan mode is a plan (a block, or the level-1 heading the instructions ask for). */
export const isPlanAnswer = (answer) => /```course-(plan|questions)/.test(answer) || /^#\s+\S/m.test(answer);

export function countPlan(plan) {
  const c = { blocks: 0, topics: 0, lessons: 0, cards: 0, questions: 0 };
  for (const b of plan?.blocks ?? []) {
    c.blocks++;
    for (const t of b.topics) { c.topics++; for (const l of t.lessons) { c.lessons++; for (const it of l.items) it.type === "card" ? c.cards++ : c.questions++; } }
  }
  return c;
}

// ---- editing: a node is addressed by its path [blockIndex, topicIndex?, lessonIndex?, itemIndex?]
const LEVELS = ["blocks", "topics", "lessons", "items"];
const clone = (p) => JSON.parse(JSON.stringify(p));
function listAt(plan, path) { // the list that holds the node at `path`
  let list = plan.blocks;
  for (let d = 0; d < path.length - 1; d++) list = list[path[d]][LEVELS[d + 1]];
  return list;
}
export const nodeAt = (plan, path) => listAt(plan, path)[path.at(-1)];
export function updateNode(plan, path, patch) { const p = clone(plan); Object.assign(listAt(p, path)[path.at(-1)], patch); return p; }
export function removeNode(plan, path) { const p = clone(plan); listAt(p, path).splice(path.at(-1), 1); return p; }
export function moveNode(plan, path, delta) {
  const p = clone(plan), list = listAt(p, path), i = path.at(-1), j = i + delta;
  if (j < 0 || j >= list.length) return plan;
  [list[i], list[j]] = [list[j], list[i]];
  return p;
}
export const newNode = (level) => (level === 0 ? { name: "Nový blok", change: "add", topics: [] } : level === 1 ? { name: "Nové téma", change: "add", lessons: [] } : level === 2 ? { name: "Nová lekce", goal: "", change: "add", items: [] } : { type: "T02", name: "Nová otázka" });
/** Adds a child to the node at `path` (path [] = a block to the plan). */
export function addChild(plan, path, node = newNode(path.length)) {
  const p = clone(plan);
  if (!path.length) p.blocks.push(node); else nodeAt(p, path)[LEVELS[path.length]].push(node);
  return p;
}

// ---- messages back to the agent
/** "- header: question → choice; choice; jiné: text" for every answered question. */
export function answersText(questions, answers) {
  return questions.map((q) => {
    const a = answers?.[q.id];
    const parts = [...(a?.choices ?? []), ...(str(a?.other) ? [`jiné: ${str(a.other)}`] : [])];
    return parts.length ? `- ${q.header ? `${q.header}: ` : ""}${q.question} → ${parts.join("; ")}` : null;
  }).filter(Boolean).join("\n");
}
const planBlock = (plan) => "```course-plan\n" + JSON.stringify(plan, null, 2) + "\n```";
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** The answers to the questions, sent in Plan mode: the agent updates the plan (keeping the author's edits). */
export function answerMessage(entry) {
  return `Moje odpovědi na tvé otázky:\n${answersText(entry.questions, entry.answers) || "(žádné)"}\n\nUprav podle nich plán. Ulož rozhodnutí, která jsou pravidly kurzu (cílová skupina, úroveň, styl…), nástrojem rules_add.${entry.plan ? `\nToto je aktuální struktura včetně mých úprav; zachovej je, pokud odpovědi nevedou jinam:\n${planBlock(entry.plan)}` : ""}`;
}

/** Approval of the plan, sent in Agent mode: exactly as proposed, or the edited version to follow. */
export function approvalMessage(entry) {
  const edited = entry.plan && entry.original?.plan && !sameJson(entry.plan, entry.original.plan);
  const textEdited = entry.original && entry.text !== entry.original.text;
  const unanswered = (entry.questions ?? []).filter((q) => !(entry.answers?.[q.id]?.choices?.length || str(entry.answers?.[q.id]?.other)));
  const answered = answersText(entry.questions ?? [], entry.answers);
  const parts = [edited || textEdited ? "Plán schválen. Autor plán upravil, proveď přesně tuto upravenou verzi, ne původní návrh." : "Plán schválen: proveď ho přesně tak, jak je navržený."];
  if (textEdited) parts.push(`Text plánu:\n${entry.text}`);
  if (edited) parts.push(`Struktura (JSON):\n${planBlock(entry.plan)}`);
  if (answered) parts.push(`Odpovědi autora na tvé otázky:\n${answered}`);
  if (unanswered.length) parts.push(`Nezodpovězeno (rozhodni sám a napiš, co jsi zvolil): ${unanswered.map((q) => q.header || q.question).join(", ")}`);
  return parts.join("\n\n");
}
