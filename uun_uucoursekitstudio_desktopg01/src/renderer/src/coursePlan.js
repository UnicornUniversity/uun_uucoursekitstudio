// The plan of the agent in Plan mode as data (after uu5Mock Studio, planTree.js): the course structure it proposes (```course-plan)
// and its questions to the author (```course-questions), cut out of the answer; editing the structure; and the messages that answer
// the questions or approve the (edited) plan. Pure functions: the window and the tests use them.
import { t } from "@uun/uustudio-ui/i18n.js";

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
          items: (Array.isArray(l?.items) ? l.items : []).map((it) => ({ type: ITEM_TYPES.includes(it?.type) ? it.type : /^card|kart/i.test(it?.type ?? "") ? "card" : "T02", name: str(it?.name), ...(str(it?.note) ? { note: str(it.note) } : {}), ...(it?.hidden === true || it?.hidden === "true" ? { hidden: true } : {}) })),
        })),
      })),
    })),
    ...(Array.isArray(p?.tests) && p.tests.length ? { tests: p.tests.slice(0, 20).map((x) => ({
      kind: TEST_KINDS.includes(x?.kind) ? x.kind : "checkpoint", name: str(x?.name), ...(str(x?.block) ? { block: str(x.block) } : {}),
      ...(Number.isFinite(Number(x?.questions)) && x?.questions != null ? { questions: Number(x.questions) } : {}), ...(Number.isFinite(Number(x?.minutes)) && x?.minutes != null ? { minutes: Number(x.minutes) } : {}),
      ...(x?.limit === "time" || x?.limit === "questions" ? { limit: x.limit } : {}), ...(Number.isFinite(Number(x?.hiddenShare)) && x?.hiddenShare != null ? { hiddenShare: Number(x.hiddenShare) } : {}),
    })) } : {}),
  };
}
const TEST_KINDS = ["checkpoint", "finalTest", "trialTest", "exam"];

/** Questions as in uu5Mock Studio: [{ id, header, question, multiSelect, options: [{ label, description }] }] (options may come as plain strings). */
export function normalizeQuestions(q) {
  const list = Array.isArray(q?.questions) ? q.questions : Array.isArray(q) ? q : [];
  return list.slice(0, 6).map((x, i) => ({
    id: str(x?.id) || `q${i + 1}`, header: str(x?.header).slice(0, 30), question: str(x?.question), multiSelect: Boolean(x?.multiSelect),
    options: (Array.isArray(x?.options) ? x.options : []).slice(0, 6).map((o) => (typeof o === "string" ? { label: o.trim() } : { label: str(o?.label), ...(str(o?.description) ? { description: str(o.description) } : {}) })).filter((o) => o.label),
  })).filter((x) => x.question);
}

/**
 * A structure from a Markdown outline (plans written before the course-plan block, or when the agent forgets it): lines
 * "Block 5 – …" / "Blok", "Topic 5.1 – …" / "Téma", "L18 …" / "Lekce …", "Cíl: …" / "Goal: …", and bullets "K: …" (a card) and
 * "Q T07: …" (a question); "name → note". Null when there is no lesson.
 */
export function parseOutline(md) {
  const plan = { blocks: [] };
  let block = null, topic = null, lesson = null;
  const clean = (t) => t.replace(/\*\*|__|`/g, "").replace(/^\*|\*$/g, "").replace(/\s*\[[^\]]*\]\s*$/, "").trim();
  const ensureTopic = () => { if (!block) { block = { name: t("Blok", "Block"), topics: [] }; plan.blocks.push(block); } if (!topic) { topic = { name: t("Téma", "Topic"), lessons: [] }; block.topics.push(topic); } };
  for (const raw of String(md ?? "").split("\n")) {
    const bullet = /^\s*[-*•]\s+/.test(raw);
    const line = clean(raw.replace(/^\s*(#{1,6}\s+|[-*•]\s+|\d+[.)]\s+)/, ""));
    if (!line) continue;
    let m;
    if (!bullet && (m = /^(?:Block|Blok)\s*[\d.]*\s*[–:.-]?\s*(.+)$/i.exec(line))) { block = { name: clean(m[1]), topics: [] }; plan.blocks.push(block); topic = null; lesson = null; }
    else if (!bullet && (m = /^(?:Topic|Téma)\s*[\d.]*\s*[–:.-]?\s*(.+)$/i.exec(line))) { if (!block) { block = { name: t("Blok", "Block"), topics: [] }; plan.blocks.push(block); } topic = { name: clean(m[1]), lessons: [] }; block.topics.push(topic); lesson = null; }
    else if (!bullet && (m = /^(?:L\d+|Lekce\s*\d*|Lesson\s*\d*)\s*[–:.-]?\s+(.+)$/i.exec(line))) { ensureTopic(); lesson = { name: clean(m[1]), goal: "", items: [] }; topic.lessons.push(lesson); }
    else if (lesson && (m = /^(?:Cíl|Goal)\s*:\s*(.+)$/i.exec(line))) lesson.goal = clean(m[1]);
    else if (lesson && (m = /^(K|Card|Kartička|Q|Otázka|Question)\s*(T0[1-9])?\s*:\s*(.+)$/i.exec(line))) {
      const [name, ...rest] = m[3].split(/\s*→\s*/);
      lesson.items.push({ type: /^(K|Card|Kartička)$/i.test(m[1]) ? "card" : m[2]?.toUpperCase() ?? "T02", name: clean(name), ...(rest.length ? { note: clean(rest.join(" → ")) } : {}) });
    }
  }
  return plan.blocks.some((b) => b.topics.some((t) => t.lessons.length)) ? normalizePlan(plan) : null;
}

/** { title, text, plan, questions } of an answer; plan / questions null when the answer has none. */
export function extractPlan(answer) {
  let { text, json: planJson } = cut(String(answer ?? ""), "course-plan");
  const q = cut(text, "course-questions"); text = q.text;
  const title = /^#\s+(.+)$/m.exec(text)?.[1]?.trim() ?? null;
  const plan = planJson !== undefined ? normalizePlan(planJson) : parseOutline(text);
  const questions = q.json !== undefined ? normalizeQuestions(q.json) : [];
  return { title, text: text.replace(/^#\s+.+\n?/m, "").trim(), plan, questions };
}
/** Whether an answer of Plan mode is a plan (a block, or the level-1 heading the instructions ask for). */
export const isPlanAnswer = (answer) => /```course-(plan|questions)/.test(answer) || /^#\s+\S/m.test(answer);

export function countPlan(plan) {
  const c = { blocks: 0, topics: 0, lessons: 0, cards: 0, questions: 0, hidden: 0, tests: plan?.tests?.length ?? 0 };
  for (const b of plan?.blocks ?? []) {
    c.blocks++;
    for (const t of b.topics) { c.topics++; for (const l of t.lessons) { c.lessons++; for (const it of l.items) { if (it.type === "card") c.cards++; else { c.questions++; if (it.hidden) c.hidden++; } } } }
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
export const newNode = (level) => (level === 0 ? { name: t("Nový blok", "New block"), change: "add", topics: [] } : level === 1 ? { name: t("Nové téma", "New topic"), change: "add", lessons: [] } : level === 2 ? { name: t("Nová lekce", "New lesson"), goal: "", change: "add", items: [] } : { type: "T02", name: t("Nová otázka", "New question") });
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
    const parts = [...(a?.choices ?? []), ...(str(a?.other) ? [t(`jiné: ${str(a.other)}`, `other: ${str(a.other)}`)] : [])];
    return parts.length ? `- ${q.header ? `${q.header}: ` : ""}${q.question} → ${parts.join("; ")}` : null;
  }).filter(Boolean).join("\n");
}
const planBlock = (plan) => "```course-plan\n" + JSON.stringify(plan, null, 2) + "\n```";
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** The answers to the questions, sent in Plan mode: the agent updates the plan (keeping the author's edits). */
export function answerMessage(entry) {
  const answers = answersText(entry.questions, entry.answers) || t("(žádné)", "(none)");
  const current = entry.plan
    ? t(`\nToto je aktuální struktura včetně mých úprav; zachovej je, pokud odpovědi nevedou jinam:\n${planBlock(entry.plan)}`, `\nThis is the current structure including my edits; keep them unless the answers lead elsewhere:\n${planBlock(entry.plan)}`)
    : "";
  return t(
    `Moje odpovědi na tvé otázky:\n${answers}\n\nUprav podle nich plán a pošli ho celý znovu s úplným blokem \`\`\`course-plan. Ulož rozhodnutí, která jsou pravidly kurzu (cílová skupina, úroveň, styl…), nástrojem rules_add.${current}`,
    `My answers to your questions:\n${answers}\n\nUpdate the plan accordingly and send the whole plan again with a complete \`\`\`course-plan block. Save the decisions that are rules of the course (target audience, level, style…) with the rules_add tool.${current}`,
  );
}

/** Approval of the plan, sent in Agent mode: exactly as proposed, or the edited version to follow. */
export function approvalMessage(entry) {
  const edited = entry.plan && entry.original?.plan && !sameJson(stripComments(entry.plan), entry.original.plan);
  const textEdited = entry.original && entry.text !== entry.original.text;
  const unanswered = (entry.questions ?? []).filter((q) => !(entry.answers?.[q.id]?.choices?.length || str(entry.answers?.[q.id]?.other)));
  const answered = answersText(entry.questions ?? [], entry.answers);
  const parts = [edited || textEdited ? t("Plán schválen. Autor plán upravil, proveď přesně tuto upravenou verzi, ne původní návrh.", "Plan approved. The author edited the plan; carry out exactly this edited version, not the original proposal.") : t("Plán schválen: proveď ho přesně tak, jak je navržený.", "Plan approved: carry it out exactly as proposed.")];
  if (textEdited) parts.push(t(`Text plánu:\n${entry.text}`, `Plan text:\n${entry.text}`));
  if (edited) parts.push(t(`Struktura (JSON):\n${planBlock(stripComments(entry.plan))}`, `Structure (JSON):\n${planBlock(stripComments(entry.plan))}`));
  if (answered) parts.push(t(`Odpovědi autora na tvé otázky:\n${answered}`, `The author's answers to your questions:\n${answered}`));
  if (unanswered.length) { const names = unanswered.map((q) => q.header || q.question).join(", "); parts.push(t(`Nezodpovězeno (rozhodni sám a napiš, co jsi zvolil): ${names}`, `Unanswered (decide yourself and say what you chose): ${names}`)); };
  return parts.join("\n\n");
}

/** Plans in older chats were plain answers: an answer to a Plan-mode message that looks like a plan becomes a plan entry. */
/** A proposed plan the author then had carried out by a message in Agent mode (the agent worked after it) is approved, not waiting. */
function settlePlans(list) {
  let out = list;
  list.forEach((e, i) => {
    if (e.kind !== "plan" || e.state !== "proposed") return;
    const after = list.slice(i + 1), u = after.findIndex((x) => x.kind === "user" && !x.plan && !x.rulesOnly);
    if (u >= 0 && after.slice(u + 1).some((x) => x.kind === "steps")) { if (out === list) out = [...list]; out[i] = { ...e, state: "approved" }; }
  });
  return out;
}

export function plansFromHistory(entries) {
  return settlePlans(plansFromRaw(entries));
}

function plansFromRaw(entries) {
  let lastUser = null, changed = false;
  const list = entries.map((e) => {
    if (e.kind === "user") { lastUser = e; return e; }
    if (e.kind !== "ai" || !lastUser?.plan || !isPlanAnswer(e.text ?? "")) return e;
    const body = String(e.text).replace(/\n?<next-step>[\s\S]*?<\/next-step>\s*$/, "");
    const r = extractPlan(body);
    if (!r.plan && !r.questions.length && !r.title) return e;
    changed = true;
    return { kind: "plan", title: r.title, text: r.text, plan: r.plan, questions: r.questions, answers: {}, original: { text: r.text, plan: r.plan }, state: "superseded" };
  });
  // a plan without a structure (a revision sent as a table) takes over the structure of the plan before it
  let prev = null;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (e.kind !== "plan") continue;
    if (!e.plan && prev && !e.inherited) { const plan = inheritStructure(e.text, prev); list[i] = { ...e, plan, original: { ...(e.original ?? {}), text: e.original?.text ?? e.text, plan }, inherited: true }; changed = true; }
    prev = list[i].plan ?? prev;
  }
  if (!changed) return entries;
  // the newest plan stays a proposal unless a later message (Agent mode) carried something out after it
  const last = list.map((e, i) => (e.kind === "plan" ? i : -1)).filter((i) => i >= 0).at(-1);
  if (last != null && !list.slice(last + 1).some((e) => e.kind === "user" && !e.plan)) list[last] = { ...list[last], state: "proposed" };
  return list.filter((e) => e.kind !== "planAction");
}

/**
 * Moves the node at `from` to the place of the node at `to` (same level): `where` "before" | "after" it. With `where` "into", `to`
 * is a node of the level above and the node goes to the end of its children (an empty topic or lesson). Returns the new plan.
 */
export function moveTo(plan, from, to, where = "before") {
  const depth = from.length;
  if (where === "into" ? to.length !== depth - 1 : to.length !== depth) return plan;
  if (where !== "into" && from.join() === to.join()) return plan;
  if (to.length >= from.length && from.every((x, i) => to[i] === x)) return plan; // into itself
  const p = clone(plan);
  const src = listAt(p, from), [node] = src.splice(from.at(-1), 1);
  // the target path may shift when the source was before it in the same list
  const t = [...to];
  const sameParent = (a, b) => a.length === b.length && a.slice(0, -1).every((x, i) => x === b[i]);
  if (where !== "into" && sameParent(from, t) && from.at(-1) < t.at(-1)) t[t.length - 1]--;
  else for (let d = 0; d < Math.min(from.length, t.length); d++) { // an earlier sibling of an ancestor of the target was taken out
    if (d === from.length - 1 && from.slice(0, d).every((x, i) => x === t[i]) && from[d] < t[d]) { t[d]--; break; }
  }
  if (where === "into") { (t.length ? nodeAt(p, t)[LEVELS[t.length]] : p.blocks).push(node); return p; }
  const dst = listAt(p, t);
  dst.splice(t.at(-1) + (where === "after" ? 1 : 0), 0, node);
  return p;
}

// ---- revision: comments of the author on parts of the plan
const LEVEL_CS = [t("Blok", "Block"), t("Téma", "Topic"), t("Lekce", "Lesson"), t("Položka", "Item")];
/** [{ path, label, comment }] of every commented node. */
export function planComments(plan) {
  const out = [];
  const walk = (list, path, ctx) => list.forEach((n, i) => {
    const pth = [...path, i], label = `${LEVEL_CS[pth.length - 1]} ${t("„", "“")}${n.name || t("(bez názvu)", "(untitled)")}“${ctx ? ` (${ctx})` : ""}`;
    if (str(n.comment)) out.push({ path: pth, label, comment: str(n.comment) });
    const kids = n.topics ?? n.lessons ?? n.items;
    if (kids) walk(kids, pth, pth.length === 3 ? t(`lekce ${n.name}`, `lesson ${n.name}`) : "");
  });
  walk(plan?.blocks ?? [], [], "");
  return out;
}
const stripComments = (plan) => JSON.parse(JSON.stringify(plan, (k, v) => (k === "comment" ? undefined : v)));

/** The revision sent in Plan mode: the comments and a general note; the agent sends the whole plan again. */
export function revisionMessage(entry, note) {
  const list = planComments(entry.plan).map((c) => `- ${c.label}: ${c.comment}`);
  return [
    t("Přepracuj plán podle mých komentářů a pošli ho celý znovu, vždy s úplným blokem ```course-plan (všechny bloky, témata a lekce s položkami, i když se mění jen názvy).", "Revise the plan according to my comments and send the whole plan again, always with a complete ```course-plan block (all blocks, topics and lessons with their items, even if only names change)."),
    list.length ? t(`Komentáře:\n${list.join("\n")}`, `Comments:\n${list.join("\n")}`) : "",
    str(note) ? t(`Obecně: ${str(note)}`, `In general: ${str(note)}`) : "",
    entry.plan ? t(`Aktuální struktura (včetně mých úprav):\n${planBlock(stripComments(entry.plan))}`, `Current structure (including my edits):\n${planBlock(stripComments(entry.plan))}`) : "",
  ].filter(Boolean).join("\n\n");
}

/**
 * A revised plan without the course-plan block (the agent sent only a table of the changes): the previous structure is taken over and
 * the renames of a table "| … | current name | new name |" are applied to it, so the plan can still be drawn and edited.
 */
export function inheritStructure(text, prevPlan) {
  if (!prevPlan) return null;
  const plan = JSON.parse(JSON.stringify(prevPlan));
  const renames = new Map();
  for (const line of String(text ?? "").split("\n")) {
    const cells = line.split("|").map((c) => c.replace(/\*\*|`/g, "").trim()).filter((c, i, a) => !(i === 0 && c === "") && !(i === a.length - 1 && c === ""));
    const to = cells[cells.length - 1]?.replace(/\s*\((beze změny|bez změny|unchanged|no change)\)\s*$/i, "").trim();
    if (cells.length >= 2 && to && !/^[-–—]+$/.test(to) && !/^-+$/.test(cells[0]) && !/^(#|současný|current)/i.test(cells[0])) renames.set(cells[cells.length - 2].toLowerCase(), to);
  }
  const walk = (list) => list.forEach((n) => { const to = renames.get(String(n.name).toLowerCase()); if (to && to !== n.name) { n.name = to; n.change = n.change ?? "modify"; } (n.topics ?? n.lessons ?? []).length && walk(n.topics ?? n.lessons); });
  walk(plan.blocks);
  return plan;
}
