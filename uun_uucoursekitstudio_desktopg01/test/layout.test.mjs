import test from "node:test";
import assert from "node:assert/strict";
import { wrap, unwrap, applyLayout, CARD_TASK, CARD_SOLUTION, questionTaskLayout } from "../src/main/courseModel/layout.mjs";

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
