import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createAgentSessions, readState, providerOfModel } from "../src/main/agentSession.mjs";
import { courseAgentPrompt, courseAgentBrief } from "../src/main/agentPrompt.mjs";
import { createProject } from "../src/main/projects.mjs";
import { pull } from "../src/main/sync/pull.mjs";
import { fakeClient, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";

async function project() {
  const root = await mkdtemp(path.join(os.tmpdir(), "cksess-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  await pull({ dir: p.dir, client: fakeClient() });
  return p.dir;
}

test("a Claude turn gets the course instructions, the course tools and no file writing", async () => {
  const dir = await project();
  const seen = [], events = [];
  const sessions = createAgentSessions({
    emit: (ch, p) => events.push([ch, p]),
    makeClaude: (o) => ({ async send(prompt, model, opts) { const t = await o.turn(opts); seen.push({ prompt, model, opts, t }); o.onEvent({ type: "init", model: "x", sessionId: "S1" }); o.onEvent({ type: "result", isError: false, text: "ok" }); }, stop() {} }),
  });
  const { chatId } = await sessions.send(dir, { prompt: "Navrhni lekci", plan: true, context: "lekce Zlomky", lang: "cs" });
  const t = seen[0].t;
  assert.match(t.instructions, /uuCourseKit Studio/);
  assert.match(t.instructions, /EDITING LANGUAGE \(write texts in it\): cs/);
  assert.match(t.instructions, /Pravidla kurzu/, "the rules of the course");
  assert.match(t.instructions, /PLANNING MODE/);
  assert.match(t.instructions, /lekce Zlomky/);
  assert.deepEqual(Object.keys(t.mcpServers), ["course-studio"]);
  assert.ok(t.planDenied.includes("mcp__course-studio__card_add"));
  assert.ok(t.disallowed.includes("Write") && t.disallowed.includes("Bash"));
  assert.equal(t.verdict("mcp__course-studio__card_add", {}).behavior, "allow");
  assert.equal(t.verdict("Read", { file_path: "/etc/passwd" }).behavior, "deny");
  await new Promise((r) => setTimeout(r, 50));
  assert.equal((await readState(dir)).chats.find((c) => c.id === chatId).sessionId, "S1");
  assert.ok(events.some(([ch, p]) => ch === "agent:event" && p.ev.type === "result"));
});

test("a Codex model runs Codex with the tools over HTTP; chats are kept per project", async () => {
  const dir = await project();
  const seen = [];
  const sessions = createAgentSessions({
    makeCodex: (o) => ({ async send(prompt, model, opts) { seen.push({ model, images: opts.images, t: await o.turn(opts) }); }, stop() {} }),
    startHttp: async () => ({ url: "http://127.0.0.1:1/mcp/t", close: async () => {} }),
  });
  await sessions.send(dir, { prompt: "x", model: "codex:gpt-5", pictures: [".studio/attachments/1-ab.png", "../../etc/passwd"] });
  assert.equal(seen[0].model, "gpt-5");
  assert.deepEqual(seen[0].images, [path.join(dir, ".studio/attachments/1-ab.png")]); // pasted pictures go to Codex attached; nothing outside
  assert.deepEqual(seen[0].t.httpServers, { "course-studio": "http://127.0.0.1:1/mcp/t" });
  // a resumed conversation gets the brief (uustudio-core codexRequest): much shorter, the same key while the stable part is the same
  assert.ok(seen[0].t.brief.length * 3 < seen[0].t.instructions.length);
  assert.match(seen[0].t.key, /^[0-9a-f]{40}$/);
  await sessions.send(dir, { prompt: "y", model: "codex:gpt-5", context: "lekce 3" });
  assert.equal(seen[1].t.key, seen[0].t.key);
  assert.match(seen[1].t.brief, /lekce 3/);
  assert.equal(providerOfModel("opus"), "claude");
  const first = (await sessions.chats(dir)).current;
  await sessions.saveEntries(dir, first.id, [{ kind: "user", text: "Navrhni strukturu kurzu" }]);
  const second = await sessions.newChat(dir);
  assert.notEqual(second.id, first.id);
  const { list } = await sessions.chats(dir);
  assert.deepEqual(list.map((c) => c.title).sort(), ["New chat", "Navrhni strukturu kurzu"].sort());
});

test("the prompt says what to do without rules and in economy mode", () => {
  const p = courseAgentPrompt({ courseName: "K", languages: ["cs", "en"], editingLanguage: "en", economy: true });
  assert.match(p, /no rules/);
  assert.match(p, /Economy mode is ON/);
  assert.match(p, /T09 several gaps/);
});

test("the brief for a resumed Codex conversation keeps the rules, the mode and what is open", () => {
  const a = { courseName: "K", rules: "## Obecné\n\n- R-001 Pravidlo kurzu.", globalRules: "- G-001 Pravidlo všech kurzů.", context: "lekce 3" };
  const full = courseAgentPrompt(a), brief = courseAgentBrief(a);
  for (const x of ["R-001 Pravidlo kurzu", "G-001 Pravidlo všech kurzů", "lekce 3", "MODE NOW: Agent", "RECORDING RULES"]) { assert.ok(full.includes(x), x); assert.ok(brief.includes(x), x); }
  assert.ok(brief.length * 3 < full.length);
  assert.match(courseAgentBrief({ ...a, plan: true }), /MODE NOW: Plan/);
});

test("events of the stream, each with the session id and not awaited (as ClaudeAgent sends them): all in order, one result, the session saved when send ends", async () => {
  const dir = await project();
  const events = [];
  const sessions = createAgentSessions({
    emit: (ch, p) => ch === "agent:event" && events.push(p.ev),
    makeClaude: (o) => ({ async send() { for (let i = 0; i < 200; i++) o.onEvent({ type: "text_delta", text: "x", sessionId: "S2" }); o.onEvent({ type: "result", isError: false, text: "", sessionId: "S2" }); }, stop() {} }),
  });
  const { chatId } = await sessions.send(dir, { prompt: "Odpověz", plan: true });
  assert.equal(events.filter((e) => e.type === "text_delta").length, 200);
  assert.deepEqual(events.filter((e) => e.type === "result").length, 1);
  assert.equal(events.at(-1).type, "result");
  assert.equal((await readState(dir)).chats.find((c) => c.id === chatId).sessionId, "S2"); // no waiting: on disk when send ends
});

test("saving the chat and recording the session at the same time lose nothing", async () => {
  const { updateState } = await import("../src/main/agentSession.mjs");
  const { chats } = await import("@uun/uustudio-core");
  const dir = await project();
  const id = (await readState(dir)).currentChatId;
  await Promise.all([
    updateState(dir, (st) => { chats.saveEntries(st, id, [{ kind: "user", text: "a" }]); }),
    updateState(dir, (st) => { chats.setSession(st, id, "S9"); }),
  ]);
  const c = (await readState(dir)).chats.find((x) => x.id === id);
  assert.equal(c.sessionId, "S9");
  assert.equal(c.entries.length, 1);
});

test("the prompt allows the logo tools", () => {
  const p = courseAgentPrompt({ courseName: "K", languages: ["cs"], editingLanguage: "cs" });
  assert.match(p, /course_logo_get, course_logo_set/);
});
