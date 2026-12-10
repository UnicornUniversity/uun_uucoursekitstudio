// Publishing only a part of the changes: the author picks blocks, topics, lessons, cards, questions, tests or the course settings
// (a node of the tree picks everything under it). What the picked changes cannot go without is added (a new lesson of a new question,
// the parent whose list links a new or deleted item, a new question a test range points at); references to new entities that stay
// unpublished are left out of what is sent (lists of children, a final test, a checkpoint), so they stay local changes for later.
import { entityMap } from "../courseModel/normalize.mjs";

const isLocal = (v) => typeof v === "string" && /^local:/.test(v);
/** Fields that list children: a new child that is not published is left out of them; they never pull a child into the selection. */
const CHILD_LISTS = { course: ["blockOidList", "trialTestOidList", "finalTestOid"], block: ["topicOidList", "testOid"], topic: ["lessonOidList"], lesson: ["itemList"] };
const SENT = new Set(["create", "update", "delete", "conflict", "remoteDeleted"]);

/** The local ids an entity refers to, outside its lists of children (its parents, the items of a test range…). */
function refsOf(kind, e) {
  const skip = new Set(CHILD_LISTS[kind] ?? []), out = new Set();
  const walk = (v) => {
    if (isLocal(v)) out.add(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  for (const [k, v] of Object.entries(e ?? {})) if (k !== "oid" && !skip.has(k)) walk(v);
  return out;
}

/** The keys of the entities whose lists of children hold `oid` (in `model`). */
function parentsOf(model, oid) {
  const out = [];
  for (const [key, e] of Object.entries(entityMap(model))) {
    const kind = key.split("/")[0];
    for (const f of CHILD_LISTS[kind] ?? []) {
      const v = e?.[f], has = Array.isArray(v) ? v.some((x) => x === oid || x?.oid === oid) : v === oid;
      if (has) { out.push(key); break; }
    }
  }
  return out;
}

/**
 * The changes to publish for the picked keys: { keys: Set, added: [key] } — the picked changes that can be sent plus what they need.
 * `changes` from compare; `local` the working state; `remote` the branch now (for the parents of items deleted here).
 */
export function selectChanges(changes, only, local, remote) {
  const byKey = new Map(changes.map((c) => [c.key, c]));
  const L = entityMap(local);
  const keys = new Set(), added = [];
  const todo = [...only].filter((k) => byKey.has(k) && SENT.has(byKey.get(k).status));
  const picked = new Set(todo);
  const add = (key) => {
    const c = byKey.get(key);
    if (!c || !SENT.has(c.status) || keys.has(key) || todo.includes(key)) return;
    todo.push(key);
    if (!picked.has(key)) added.push(key);
  };
  while (todo.length) {
    const key = todo.shift();
    if (keys.has(key)) continue;
    keys.add(key);
    const c = byKey.get(key), [kind, oid] = key.split("/");
    // a new entity needs the new entities it refers to (its lesson, its topic, the questions of a test range…)
    for (const ref of refsOf(kind, L[key])) for (const k of [...byKey.keys()].filter((k) => k.endsWith(`/${ref}`))) add(k);
    // a new or deleted item is linked into / out of its parent by the parent's list: the parent's change goes too
    if (c.status === "create" || c.status === "delete" || c.status === "remoteDeleted") {
      for (const p of [...parentsOf(local, oid), ...(c.status === "create" ? [] : parentsOf(remote, oid))]) add(p);
    }
  }
  return { keys, added };
}

/**
 * The working state as a partial publish sends it: references to new entities that are not published now are left out (from lists
 * of children, from a final test or a checkpoint), so no operation needs an entity that will not exist yet.
 */
export function withoutPending(local, pending, { kept = new Set(), remote = null } = {}) {
  if (!pending.size && !kept.size) return local;
  // a child deleted here whose deletion waits: it stays in its parent's list in uuCourseKit, where it was
  const keep = (kind, oid, f, list) => {
    const was = kind === "course" ? remote?.course?.[f] : remote?.[kind]?.[oid]?.[f];
    if (!kept.size || !Array.isArray(was) || !Array.isArray(list)) return list;
    const out = [...list];
    was.forEach((x, i) => { const id = typeof x === "string" ? x : x?.oid; if (kept.has(id) && !out.some((y) => (typeof y === "string" ? y : y?.oid) === id)) out.splice(Math.min(i, out.length), 0, x); });
    return out;
  };
  const drop = (v) => {
    if (typeof v === "string") return pending.has(v) ? undefined : v;
    if (Array.isArray(v)) return v.filter((x) => !(typeof x === "string" ? pending.has(x) : x && typeof x === "object" && pending.has(x.oid))).map(drop);
    return v;
  };
  const out = { ...local, course: local.course ? { ...local.course } : local.course };
  for (const f of CHILD_LISTS.course) if (out.course && f in out.course) { const v = drop(out.course[f]); out.course[f] = v === undefined ? null : f === "blockOidList" && kept.size && Array.isArray(remote?.course?.blockOidList) ? keep("course", null, f, v) : v; }
  for (const kind of ["block", "topic", "lesson"]) {
    out[kind] = Object.fromEntries(Object.entries(local[kind] ?? {}).map(([oid, e]) => {
      const n = { ...e };
      for (const f of CHILD_LISTS[kind]) if (f in n) { const v = drop(n[f]); n[f] = v === undefined ? null : keep(kind, oid, f, v); }
      return [oid, n];
    }));
  }
  // a question used in a lesson that stays unpublished: that use waits too
  out.question = Object.fromEntries(Object.entries(local.question ?? {}).map(([oid, q]) => [oid, Array.isArray(q.usageList) ? { ...q, usageList: drop(q.usageList) } : q]));
  out.knowledgeCard = Object.fromEntries(Object.entries(local.knowledgeCard ?? {}).map(([oid, c]) => [oid, Array.isArray(c.lessonOidList) ? { ...c, lessonOidList: drop(c.lessonOidList) } : c]));
  return out;
}

/** The new entities a partial publish leaves for later: their references wait too. */
export const pendingOf = (changes, keys) => new Set(changes.filter((c) => c.status === "create" && !keys.has(c.key)).map((c) => c.oid));
/** The entities deleted here whose deletion a partial publish leaves for later: they stay linked where they were. */
export const keptOf = (changes, keys) => new Set(changes.filter((c) => c.status === "delete" && !keys.has(c.key)).map((c) => c.oid));

/**
 * The changes as a tree of the course for picking: [{ key, kind, name, status?, children }] — blocks › topics › lessons › cards and
 * questions, then tests and the course settings; only nodes with a change in them. Deleted items hang under their parent in uuCourseKit.
 */
export function changeTree(changes, local, remote) {
  const byKey = new Map(changes.filter((c) => SENT.has(c.status)).map((c) => [c.key, c]));
  const L = entityMap(local), R = entityMap(remote ?? {});
  const get = (key) => L[key] ?? R[key];
  const placed = new Set();
  const node = (key, children = []) => {
    placed.add(key);
    const e = get(key), c = byKey.get(key);
    const kids = children.filter(Boolean);
    if (!c && !kids.length) return null;
    return { key, kind: key.split("/")[0], name: e?.name ?? c?.name ?? null, ...(c ? { status: c.status } : {}), ...(e?.type ? { type: e.type } : {}), children: kids };
  };
  const ids = (list) => (Array.isArray(list) ? list.map((x) => (typeof x === "string" ? x : x?.oid)).filter(Boolean) : []);
  // children here and in uuCourseKit (a deleted child is only there), each once
  const kids = (key, field) => [...new Set([...ids(L[key]?.[field]), ...ids(R[key]?.[field])])];
  const itemKey = (oid) => (L[`knowledgeCard/${oid}`] || R[`knowledgeCard/${oid}`] ? `knowledgeCard/${oid}` : `question/${oid}`);
  const lesson = (oid) => node(`lesson/${oid}`, kids(`lesson/${oid}`, "itemList").map((i) => node(itemKey(i))));
  const topic = (oid) => node(`topic/${oid}`, kids(`topic/${oid}`, "lessonOidList").map(lesson));
  const block = (oid) => node(`block/${oid}`, kids(`block/${oid}`, "topicOidList").map(topic));
  const blocks = [...new Set([...ids(local.course?.blockOidList), ...ids(remote?.course?.blockOidList)])].map(block).filter(Boolean);
  const tests = Object.keys({ ...local.test, ...(remote?.test ?? {}) }).map((oid) => node(`test/${oid}`)).filter(Boolean);
  const out = [...blocks, ...tests];
  if (byKey.has("course")) out.push(node("course"));
  // what the structure does not reach (an item in no lesson…)
  for (const key of byKey.keys()) if (!placed.has(key)) { const n = node(key); if (n) out.push(n); }
  return out;
}
