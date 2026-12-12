import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMenuTemplate } from "../src/main/menu.mjs";

const labels = (t) => t.map((m) => m.label);
const find = (t, label) => t.flatMap((m) => m.submenu ?? []).find((i) => i.label === label);

test("macOS: Settings in the app menu with ⌘,; course items need an open course", () => {
  const sent = [];
  const t = buildMenuTemplate({ platform: "darwin", projects: [{ dir: "/p/a", name: "A" }], current: null, send: (id) => sent.push(id) });
  assert.deepEqual(labels(t), ["uuCourseKit Studio", "Soubor", "Úpravy", "Kurz", "Agent", "Zobrazení", "Okno", "Nápověda"]);
  const settings = t[0].submenu.find((i) => i.label === "Nastavení…");
  assert.equal(settings.accelerator, "CmdOrCtrl+,");
  settings.click();
  assert.equal(find(t, "Publikovat do uuCourseKit…").enabled, false);
  find(t, "Otevřít kurz").submenu[0].click();
  assert.deepEqual(sent, ["settings:open", "project:open:/p/a"]);
});

test("Windows / Linux: no app menu, Settings in File", () => {
  const t = buildMenuTemplate({ platform: "win32", current: "/p/a" });
  assert.equal(labels(t)[0], "Soubor");
  assert.ok(t[0].submenu.some((i) => i.label === "Nastavení…"));
  assert.equal(find(t, "Publikovat do uuCourseKit…").enabled, true);
});

test("File has the dashboard and Close Course; Help has the guide and the tour", () => {
  const sent = [];
  const t = buildMenuTemplate({ platform: "darwin", lang: "en", current: "/x", send: (id) => sent.push(id) });
  const dash = find(t, "Dashboard");
  assert.equal(dash.accelerator, "Shift+CmdOrCtrl+D"); assert.equal(dash.enabled, true);
  assert.equal(find(t, "Close Course").accelerator, "Shift+CmdOrCtrl+W");
  for (const label of ["User Guide…", "Welcome Tour…"]) find(t, label).click();
  assert.deepEqual(sent, ["app:help", "app:tour"]);
  assert.equal(find(t, "Technical Documentation…"), undefined); // docs/dev lives in the repository only
});

test("without an agent the Agent items that need one are greyed", () => {
  const items = (agents) => buildMenuTemplate({ platform: "darwin", current: "/x", agents, send: () => {} }).find((m) => m.label === "Agent").submenu;
  assert.deepEqual(items(true).map((i) => i.enabled), [true, true, true]);
  assert.deepEqual(items(false).map((i) => i.enabled), [false, false, true], "the plans stay readable");
});

test("the backup: export needs an open course, restore is always there", () => {
  const t0 = buildMenuTemplate({ platform: "darwin", appName: "uuCourseKit Studio", projects: [], current: null, send: () => {} });
  assert.equal(find(t0, "Exportovat zálohu…").enabled, false);
  assert.notEqual(find(t0, "Importovat zálohu…").enabled, false);
});
