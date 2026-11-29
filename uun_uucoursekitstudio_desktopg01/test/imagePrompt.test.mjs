import { test } from "node:test";
import assert from "node:assert/strict";
import { topicPrompt, DEFAULT_STYLE } from "../src/main/imagePrompt.mjs";

test("the prompt of a topic picture: the topic, its lessons, the style rules, no text", () => {
  const model = { course: { name: { cs: "LoRaWAN v praxi" }, primaryLanguage: "cs" }, topic: { t1: { name: { cs: "Rádiový spoj" }, desc: { cs: "<uu5string/>Rozprostírací faktor a <b>rozpočet</b> spoje." }, lessonOidList: ["l1"] } }, lesson: { l1: { name: { cs: "Jak daleko zpráva doletí" } } } };
  const p = topicPrompt(model, "t1", { style: ["Ilustrace jsou ploché, modrá a oranžová."], extra: "antenna on a hill" });
  assert.match(p, /topic "Rádiový spoj" of the online course "LoRaWAN v praxi"/);
  assert.match(p, /about: Rozprostírací faktor a rozpočet spoje\./);
  assert.match(p, /lessons: Jak daleko zpráva doletí/);
  assert.match(p, /antenna on a hill/); assert.match(p, /modrá a oranžová/); assert.match(p, /No text/);
  assert.ok(p.includes(DEFAULT_STYLE));
  assert.throws(() => topicPrompt(model, "nope"), /does not exist/);
});
