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
  assert.match(r.text, /^# Book\n\n## One\n\nHello\n\n### p2\n\n> \(The page could not be downloaded: denied\)$/);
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

test("downloadBook keeps every Lsi block of a section, not only the first one (Makroekonomie, page Peníze)", async () => {
  const lsi = (cs, en) => `<UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs">${cs}</UU5.Bricks.Lsi.Item><UU5.Bricks.Lsi.Item language="en">${en}</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
  const nested = `<UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs">${lsi("<UU5.Bricks.P>Vnořený</UU5.Bricks.P>", "Nested")}<UU5.Bricks.P>Za vnořeným</UU5.Bricks.P></UU5.Bricks.Lsi.Item><UU5.Bricks.Lsi.Item language="en">After</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
  const get = async (cmd) => {
    if (cmd === "loadBook") return { name: { cs: "Kniha" }, primaryLanguage: "cs" };
    if (cmd === "getBookStructure") return { itemMap: { p: { indent: 0, label: { cs: "Peníze" } } } };
    return { name: { cs: "Peníze" }, body: [{ content: `<uu5string/>${lsi("<UU5.Bricks.P>První</UU5.Bricks.P>", "First")} ${lsi("<UU5.Bricks.P>Druhý</UU5.Bricks.P>", "Second")} <UU5.Bricks.P>Mimo</UU5.Bricks.P> ${nested}` }] };
  };
  const r = await downloadBook(get);
  for (const w of ["První", "Druhý", "Mimo", "Vnořený", "Za vnořeným"]) assert.match(r.text, new RegExp(w));
  assert.doesNotMatch(r.text, /First|Second|Nested|After/);
});

test("uu5ToText reads uu5String (Uu5RichTextBricks), formulas and uu5json tables", async () => {
  const { pickLsi } = await import("../src/main/bookDownload.mjs");
  const t = uu5ToText(`<uu5string/><Uu5RichTextBricks.Block uu5String="<uu5string/><p>Bohatý text</p>"/><UU5.Math.Expression expression="\\triangle D=100"></UU5.Math.Expression><UuApp.DesignKit.Table rowHeader data='<uu5json/>[["AKTIVA","PASIVA"],["Úvěry","Vklady"]]'/><UU5.Bricks.Section header="null">x</UU5.Bricks.Section>`);
  assert.match(t, /Bohatý text/);
  assert.match(t, /\$\\triangle D=100\$/);
  assert.match(t, /\| AKTIVA \| PASIVA \|\n\| --- \| --- \|\n\| Úvěry \| Vklady \|/);
  assert.doesNotMatch(t, /null/);
  // an item missing in the language: English, else the first one
  assert.equal(pickLsi(`<Uu5Bricks.Lsi><Uu5Bricks.Lsi.Item language="de">D</Uu5Bricks.Lsi.Item><Uu5Bricks.Lsi.Item language="en">E</Uu5Bricks.Lsi.Item></Uu5Bricks.Lsi>`, "cs"), "E");
});

test("downloadBook tells how many pages the book has and keeps the failed ones visible in the text", async () => {
  let tries = 0;
  const get = async (cmd, p) => {
    if (cmd === "loadBook") return { name: { en: "Book" }, primaryLanguage: "en" };
    if (cmd === "getBookStructure") return { itemMap: { a: { next: "b", label: { en: "A" } }, b: { previous: "a", next: "c", label: { en: "B" } }, c: { previous: "b", next: "d", label: { en: "C" } }, d: { previous: "c", visible: false } } };
    if (p.code === "b") throw new Error("denied");
    if (p.code === "c" && tries++ === 0) throw new Error("timeout"); // a passing error: tried once more
    return { name: { en: p.code.toUpperCase() }, body: [{ content: `Text ${p.code}` }] };
  };
  const r = await downloadBook(get);
  assert.equal(r.pages, 2);
  assert.equal(r.total, 3);
  assert.deepEqual(r.failed, [{ code: "b", title: "B", error: "denied" }]);
  assert.match(r.text, /## B\n\n> \(The page could not be downloaded: denied\)/);
  assert.match(r.text, /## C\n\nText c/);
  // the pages the author picked: the rest of the book is not "missing"
  const picked = await downloadBook(get, { only: ["a"] });
  assert.deepEqual([picked.pages, picked.picked, picked.total], [1, 1, 3]);
  // an older copy kept a number in `pages`: not a pick
  assert.equal((await downloadBook(get, { only: 16 })).picked, 3);
});
