// Every channel the window calls is allowed by the preload: a new API call that is not listed fails only in the app ("Unknown channel").
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

test("every call(\"…\") of the window is a channel of the preload", async () => {
  const preload = await readFile(new URL("../src/main/preload.cjs", import.meta.url), "utf8");
  const dir = new URL("../src/renderer/src/", import.meta.url).pathname;
  const used = new Set();
  for (const f of await readdir(dir)) {
    if (!/\.(jsx?|mjs)$/.test(f)) continue;
    for (const m of (await readFile(path.join(dir, f), "utf8")).matchAll(/\bcall\("([a-zA-Z]+:[a-zA-Z:]+)"/g)) used.add(m[1]);
  }
  const missing = [...used].filter((c) => !preload.includes(`"${c}"`));
  assert.deepEqual(missing, []);
});
