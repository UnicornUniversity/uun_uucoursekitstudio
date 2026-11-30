import { test } from "node:test";
import assert from "node:assert/strict";
import { uu5ToText, pageOrder, downloadBook, bookBase } from "../src/main/bookDownload.mjs";

test("uu5ToText unpacks nested uu5strings and keeps headers", () => {
  const t = uu5ToText(`<uu5string/><UU5.Bricks.Section header="Úvod"><UU5.RichText.Block uu5string="&lt;uu5string/&gt;&lt;UU5.Bricks.Div&gt;Text &lt;strong&gt;tučně&lt;/strong&gt;&lt;/UU5.Bricks.Div&gt;"/></UU5.Bricks.Section>`);
  assert.match(t, /### Úvod/);
  assert.match(t, /Text tučně/);
  assert.doesNotMatch(t, /UU5|uu5string/);
});

test("pageOrder follows previous/next when there is no list", () => {
  assert.deepEqual(pageOrder({ itemMap: { b: { previous: "a", next: "c" }, a: { next: "b" }, c: { previous: "b" } } }), ["a", "b", "c"]);
  assert.deepEqual(pageOrder({ pageOrderList: ["x"], itemMap: {} }), ["x"]);
});

test("downloadBook joins the pages in order and reports failures", async () => {
  const get = async (cmd, p) => {
    if (cmd === "loadBook") return { name: { en: "Book" }, primaryLanguage: "en" };
    if (cmd === "getBookStructure") return { itemMap: { p1: { next: "p2", indent: 1, label: { en: "One" } }, p2: { previous: "p1", next: "p3", indent: 2 }, p3: { previous: "p2", visible: false } } };
    if (p.code === "p2") throw new Error("denied");
    return { name: { en: "One" }, body: [{ content: "<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language='en'>Hello</UU5.Bricks.Lsi.Item><UU5.Bricks.Lsi.Item language='cs'>Ahoj</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>" }] };
  };
  const r = await downloadBook(get);
  assert.equal(r.title, "Book");
  assert.equal(r.pages, 1);
  assert.deepEqual(r.failed.map((f) => f.code), ["p2"]);
  assert.match(r.text, /^# Book\n\n## One\n\nHello$/);
});

test("bookBase", () => {
  assert.equal(bookBase("https://uuapp.plus4u.net/uu-bookkit-maing01/16dfe4bee7ab47278844623c16842cc1/book/page?code=1"), "https://uuapp.plus4u.net/uu-bookkit-maing01/16dfe4bee7ab47278844623c16842cc1");
  assert.equal(bookBase("https://x/y"), null);
  // an awid with the territory before it, the book itself or one of its pages
  const base = "https://uuapp.plus4u.net/uu-bookkit-maing01/78462435-a9265f297b4c4b17a18db8a4bdb26034";
  assert.equal(bookBase(`${base}/`), base);
  assert.equal(bookBase(base), base);
  assert.equal(bookBase(`${base}/book/page?code=uvod_do_makroekonomie`), base);
  assert.equal(bookBase(`${base}?x=1`), base);
});

test("uu5ToText understands quotes escaped with a backslash and drops JSON attributes", () => {
  const t = uu5ToText(`<uu5string/><UU5.RichText.Block uu5string="A <UU5.Bricks.Span style=\\"{ \\\\\\"color\\\\\\": 1 }\\">B</UU5.Bricks.Span> C"/><UuBml.Draw.Diagram value="{ \\"id\\": 1 }"/>`);
  assert.equal(t, "A B C");
});

test("eccToText: headers, rich text and tables of a uuManagementKit section", async () => {
  const { eccToText, mkTarget } = await import("../src/main/bookDownload.mjs");
  const t = eccToText([{ uu5Tag: "Uu5Bricks.Section", props: { header: "Cíle" }, children: [{ uu5Tag: "Uu5RichTextBricks.Block", props: { uu5String: "<uu5string/><p>Text <i>a</i></p>" } }, "\n",
    { uu5Tag: "Uu5TilesBricks.Table", props: { columnList: '<uu5json/>[{"header":"A"},{"header":"B"}]', data: '<uu5json/>[["1","2"]]' } }] }]);
  assert.equal(t, "### Cíle\n\nText a\n\n| A | B |\n| --- | --- |\n| 1 | 2 |");
  assert.deepEqual(mkTarget("https://uuapp.plus4u.net/uu-managementkit-maing02/38744216cb324edca986789798259ba9/document?oid=6af&pageOid=6b0"), { base: "https://uuapp.plus4u.net/uu-managementkit-maing02/38744216cb324edca986789798259ba9", oid: "6af", pageOid: "6b0" });
});

test("uu5ToText keeps list items as bullets", () => {
  assert.equal(uu5ToText("<uu5string/><p>A</p><ul><li>x,</li><li>y</li></ul>"), "A\n\n- x,\n- y");
});
