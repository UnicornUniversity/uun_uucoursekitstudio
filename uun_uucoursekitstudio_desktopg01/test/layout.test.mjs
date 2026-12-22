import test from "node:test";
import assert from "node:assert/strict";
import { wrap, unwrap, unlayout, applyLayout, CARD_TASK, CARD_SOLUTION, questionTaskLayout } from "../src/main/courseModel/layout.mjs";

test("a card task goes into a Section (28 px, bold, centred) with a RichText Block, and back", () => {
  const w = wrap("<uu5string/>What is <strong>IoT</strong>?", CARD_TASK);
  assert.equal(w, '<uu5string/><Uu5Bricks.Section style="<uu5json/>{\\"textAlign\\":\\"center\\",\\"fontSize\\":\\"28px\\",\\"lineHeight\\":\\"38px\\",\\"fontWeight\\":\\"bold\\"}"><Uu5RichTextBricks.Block style="<uu5json/>{}" uu5String="<uu5string/>What is <strong>IoT</strong>?"/></Uu5Bricks.Section>');
  assert.equal(unwrap(w), "<uu5string/>What is <strong>IoT</strong>?");
  assert.equal(wrap(w, CARD_TASK), w, "idempotent");
});

test("quotes inside the text are escaped for the uu5String attribute and come back", () => {
  const inner = '<uu5string/><p className="font-size-m">A <span style="<uu5json/>{\\"color\\":\\"red\\"}">b</span></p>';
  const w = wrap(inner, CARD_SOLUTION);
  assert.ok(w.includes('className=\\"font-size-m\\"') && w.includes('{\\\\\\"color\\\\\\"'));
  assert.equal(unwrap(w), inner);
});

test("empty texts stay empty, a text with its own Section is kept, pictures stay outside the blocks", () => {
  assert.equal(wrap("<uu5string/>", CARD_TASK), "<uu5string/>");
  const own = '<uu5string/><Uu5Bricks.Section><Uu5RichTextBricks.Block uu5String="<uu5string/>a"/><Uu5Bricks.InfoBlock>b</Uu5Bricks.InfoBlock></Uu5Bricks.Section>';
  assert.equal(wrap(own, CARD_SOLUTION), own);
  const w = wrap('<uu5string/>Text<Uu5ImagingBricks.Image src="assets/a.png" fileName="a.png"/>More', CARD_SOLUTION);
  assert.match(w, /uu5String="<uu5string\/>Text"\/><Uu5ImagingBricks\.Image src="assets\/a\.png" fileName="a\.png"\/><Uu5RichTextBricks\.Block.*uu5String="<uu5string\/>More"\/><\/Uu5Bricks\.Section>$/);
});

test("the task of a question: 24 px when short down to 18 px when long, centred; cloze questions are left as they are", () => {
  assert.equal(questionTaskLayout("<uu5string/>Short?").section.fontSize, "24px");
  assert.equal(questionTaskLayout("<uu5string/>" + "x".repeat(300)).section.fontSize, "18px");
  const q = applyLayout("question", { type: "T02", task: { cs: "<uu5string/>Kolik?" }, answerList: [{ cs: "<uu5string/>1" }] });
  assert.match(q.task.cs, /"fontSize\\":\\"24px\\"/);
  assert.match(q.answerList[0].cs, /"fontSize\\":\\"15px\\"/);
  const c = { type: "T01", task: { cs: "Text $1" }, answerList: [{ cs: "a" }] };
  assert.deepEqual(applyLayout("question", c), c);
});

test("a picture inside the author's own Section in the text: the whole Section goes out of the blocks, the uu5string stays valid", async () => {
  const { unlayout } = await import("../src/main/courseModel/layout.mjs");
  const inner = `<uu5string/>Text.<br/><Uu5Bricks.Section style='<uu5json/>{"textAlign":"center"}'><Uu5ImagingBricks.Image src="assets/a.png" fileName="a.png"/></Uu5Bricks.Section><em>Popis.</em>`;
  const w = wrap(inner, CARD_SOLUTION);
  assert.ok(w.includes(`<Uu5Bricks.Section style='<uu5json/>{"textAlign":"center"}'><Uu5ImagingBricks.Image src="assets/a.png" fileName="a.png"/></Uu5Bricks.Section>`), w);
  assert.ok(!/uu5String="[^"]*<\/Uu5Bricks\.Section>/.test(w), "no closing tag left inside a Block");
  assert.equal(unlayout(w), inner);
  assert.equal(wrap(unlayout(w), CARD_SOLUTION), w);
});

test("the plain text of a uu5string with bricks: styles and attributes go, the texts of nested blocks stay", async () => {
  const { plainText } = await import("../src/main/courseModel/layout.mjs");
  const a = wrap("<uu5string/>broker, integrace a filtr", { section: { fontSize: "15px" }, block: {} });
  assert.equal(plainText(a), "broker, integrace a filtr");
  assert.equal(plainText("<uu5string/>A <strong>b</strong> &amp; c"), "A b & c");
});

test("a wrapped text with a picture between its blocks: the editor gets the plain text with the picture, the layout is re-applied", async () => {
  const { unlayout } = await import("../src/main/courseModel/layout.mjs");
  const plain = `<uu5string/>Zobrazení <strong>volíme</strong> podle účelu.<br/><Uu5Bricks.Section style='<uu5json/>{"textAlign": "center"}'><Uu5ImagingBricks.Image src="https://x/y?bid=1&oid=2" fileName="a.png" height="350px"/></Uu5Bricks.Section><em>Ilustrační náhled.</em>`;
  const w = wrap(plain, CARD_SOLUTION);
  assert.equal(unwrap(w), null, "several blocks are not one wrapped block");
  assert.equal(unlayout(w), plain);
  assert.equal(wrap(unlayout(w), CARD_SOLUTION), w, "edit round trip");
  const bigger = { section: { ...CARD_SOLUTION.section, fontSize: "16px" }, block: CARD_SOLUTION.block };
  assert.equal(wrap(w, bigger), wrap(plain, bigger), "an already wrapped text gets the current layout");
});

test("a gap written by the visual editor as &#36;1 is saved as $1 (T01, T09); other texts keep their entities", () => {
  const q = applyLayout("question", { type: "T01", task: { cs: "<uu5string />Období příprav na Vánoce se nazývá &#36;1." } });
  assert.equal(q.task.cs, "<uu5string />Období příprav na Vánoce se nazývá $1.");
  const q9 = applyLayout("question", { type: "T09", task: { en: "<uu5string/>&#36;1 and &#x24;2, price &#36;x" } });
  assert.equal(q9.task.en, "<uu5string/>$1 and $2, price &#36;x");
});

test("uuCourseKit's own wrapper (zero-width space, style in single quotes) is seen; a text wrapped twice comes back to one wrapper", () => {
  const own = `<uu5string/>\u200b<Uu5Bricks.Section style='<uu5json/>{\n  "textAlign": "center",\n  "fontSize": "24px"\n}'>\n  <Uu5RichTextBricks.Block style="<uu5json/>{}" uu5String="<uu5string/>What is UEP?"/>\n</Uu5Bricks.Section>`;
  assert.equal(unlayout(own), "<uu5string/>What is UEP?");
  const once = wrap(own, CARD_TASK);
  assert.equal(once.match(/Uu5Bricks\.Section /g).length, 1);
  assert.equal(unlayout(once), "<uu5string/>What is UEP?");
  // what an earlier version made of it: the whole wrapper of uuCourseKit inside a Block of a new one
  const twice = `<uu5string/><Uu5Bricks.Section style="<uu5json/>{}"><Uu5RichTextBricks.Block style="<uu5json/>{}" uu5String="${own.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"/></Uu5Bricks.Section>`;
  assert.equal(unlayout(twice), "<uu5string/>What is UEP?");
  assert.equal(wrap(twice, CARD_TASK), once);
});

test("singleWrap shows a text wrapped twice as its inner wrapper and leaves the rest alone", async () => {
  const { singleWrap } = await import("../src/main/courseModel/layout.mjs");
  const own = `<uu5string/>\u200b<Uu5Bricks.Section style='<uu5json/>{"textAlign":"center"}'>\n  <Uu5RichTextBricks.Block style="<uu5json/>{}" uu5String="<uu5string/>Back"/>\n</Uu5Bricks.Section>`;
  const twice = `<uu5string/><Uu5Bricks.Section style="<uu5json/>{}"><Uu5RichTextBricks.Block style="<uu5json/>{}" uu5String="${own.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"/></Uu5Bricks.Section>`;
  const shown = singleWrap(twice);
  assert.equal(shown.match(/Uu5Bricks\.Section /g).length, 1);
  assert.equal(unlayout(shown), "<uu5string/>Back");
  assert.equal(singleWrap(own), own);
  // the visual editor lost the end of the inner wrapper: still the text
  const cut = `<uu5string/><Uu5Bricks.Section style="<uu5json/>{}"><Uu5RichTextBricks.Block style="<uu5json/>{}" uu5String="<uu5string/>\u200b<Uu5Bricks.Section style='<uu5json/>{}'>\n <Uu5RichTextBricks.Block style=\\"<uu5json/>{}\\" uu5String=\\"<uu5string/><p>Back</p>"/></Uu5Bricks.Section>`;
  assert.equal(unlayout(cut), "<uu5string/><p>Back</p>");
  assert.equal(unlayout(singleWrap(cut)), "<uu5string/><p>Back</p>");
  assert.equal(wrap(cut, CARD_TASK), wrap("<uu5string/><p>Back</p>", CARD_TASK));
  const once = wrap("<uu5string/>Back", CARD_TASK);
  assert.equal(singleWrap(once), once);
  assert.equal(singleWrap("plain"), "plain");
});

test("Blocks the section editor (uuEcc) writes into an empty text get the wrapper; with other bricks they stay the author's own", async () => {
  const { wrap, unlayout, CARD_TASK, CARD_SOLUTION } = await import("../src/main/courseModel/layout.mjs");
  // an empty card task written in the section editor: a Block with no Section, its uu5String without the mark, no style
  const bare = `<uu5string/><Uu5RichTextBricks.Block uu5String="Co je <strong>PC</strong>?"/>`;
  assert.equal(unlayout(bare), "<uu5string/>Co je <strong>PC</strong>?");
  assert.equal(wrap(bare, CARD_TASK), wrap("<uu5string/>Co je <strong>PC</strong>?", CARD_TASK));
  // a Block and a code brick: kept as written, inside the Section of the layout
  const own = `<uu5string/><Uu5RichTextBricks.Block uu5String="Kód:"/><Uu5CodeKitBricks.Code value="x = 1"/>`;
  const w = wrap(own, CARD_SOLUTION);
  assert.ok(w.startsWith('<uu5string/><Uu5Bricks.Section style="<uu5json/>'), w);
  assert.ok(w.includes(`<Uu5RichTextBricks.Block uu5String="Kód:"/><Uu5CodeKitBricks.Code value="x = 1"/></Uu5Bricks.Section>`), w);
  assert.equal(wrap(w, CARD_SOLUTION), w);
});

test("a wrapped text the section editor (uuEcc) gave back in its own way is wrapped as Studio writes it", async () => {
  const { wrap, CARD_TASK } = await import("../src/main/courseModel/layout.mjs");
  const stored = wrap("<uu5string/>Co tvoří stav stroje MINI8?", CARD_TASK);
  const ecc = `<uu5string/><Uu5Bricks.Section style="<uu5json/>{\n  \\"textAlign\\": \\"center\\",\n  \\"fontSize\\": \\"28px\\"\n}"><Uu5RichTextBricks.Block style="<uu5json/>{}" uu5String="Co tvoří stav stroje MINI8?"/></Uu5Bricks.Section>`;
  assert.equal(wrap(ecc, CARD_TASK), stored);
});
