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
