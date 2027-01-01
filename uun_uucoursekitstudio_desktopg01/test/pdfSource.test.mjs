import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createMaterialPages } from "@uun/uustudio-core/materialPages";
import { isPdf, pdfjs, pdfToText, addPdfSource, PDFJS_DIR } from "../src/main/pdfSource.mjs";
import { createApi } from "../src/main/api.mjs";
import { createCourseTools } from "../src/main/courseMcp.mjs";
import { materialSections } from "../src/main/coverage.mjs";

// A minimal valid PDF with one line of text on each page, offsets computed so the xref table is right.
function makePdf(lines) {
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", null, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  const kids = [];
  for (const line of lines) {
    const stream = `BT /F1 12 Tf 72 720 Td (${line}) Tj ET`;
    objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objs.length} 0 R >>`);
    kids.push(`${objs.length} 0 R`);
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${kids.length} >>`;
  let out = "%PDF-1.4\n";
  const offsets = objs.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

const tmp = () => mkdtemp(path.join(tmpdir(), "ck-pdf-"));

test("the text of a PDF has a heading per page, which the coverage takes as sections", async () => {
  assert.deepEqual([isPdf("/a/B.PDF"), isPdf("/a/b.docx")], [true, false]);
  const text = await pdfToText(makePdf(["Brana sbira data", "Senzor meri teplotu"]));
  assert.match(text, /## Strana 1\s+Brana sbira data\s+## Strana 2\s+Senzor meri teplotu/);
  assert.deepEqual(materialSections(text).map((s) => s.title), ["Strana 1", "Strana 2"]);
});

test("a PDF without text (a scan, a scheme alone) is taken too: its pages are there to be looked at", async () => {
  assert.match(await pdfToText(makePdf(["", ""])), /## Strana 1\s+\(na stránce není text.*\)\s+## Strana 2/);
});

test("a PDF among the materials: kept with its text, the agent reads it, lists its pages and takes a page over", async () => {
  const dir = await tmp(), file = path.join(dir, "Skripta IoT.pdf");
  await writeFile(file, makePdf(["Brana sbira data", "Senzor meri teplotu"]));
  const src = await addPdfSource(dir, file);
  assert.deepEqual([src.kind, src.title, src.lessonOids], ["file", "Skripta IoT.pdf", []]);
  assert.match(await readFile(path.join(dir, "sources", src.text), "utf8"), /Senzor meri/);
  const drawn = [];
  const render = { pdf: async ({ page }) => { drawn.push(page); return { data: Buffer.from("89504e470d0a1a0a", "hex"), width: 100, height: 130 }; } };
  const { tools } = createCourseTools({ dir, materialPages: createMaterialPages({ render, pdfjs }) });
  const call = async (name, args) => { const r = await tools.find((t) => t.name === name).handler(args, {}); assert.ok(!r.isError, r.content[0].text); return r; };
  assert.match((await call("sources_list", {})).content[0].text, /its pages can be seen/);
  assert.match((await call("source_pages", { id: src.id })).content[0].text, /2 pages[\s\S]*p1 [\s\S]*p2 /);
  assert.deepEqual((await call("source_page_view", { id: src.id, figures: ["p2"] })).content.map((c) => c.type), ["text", "image"]);
  const taken = JSON.parse((await call("source_figure_insert", { id: src.id, figure: "p2", lang: "cs" })).content[0].text);
  assert.equal(taken.origin, "Skripta IoT.pdf, strana 2");
  assert.ok(existsSync(path.join(dir, taken.path)) && drawn.every((p) => p === 2));
});

test("pdf.js for the hidden window is where the app serves it from", () => {
  for (const f of ["pdfjs.mjs", "pdfjs-decoders.mjs"]) assert.ok(existsSync(path.join(PDFJS_DIR, f)), f);
});

test("the window adds a PDF by choosing and by dropping it; a broken one is reported and not added", async () => {
  const root = await tmp(), dir = path.join(root, "kurz");
  await mkdir(dir); await writeFile(path.join(dir, "project.json"), JSON.stringify({ name: "Kurz" }));
  const good = path.join(root, "a.pdf"), bad = path.join(root, "b.PDF");
  await writeFile(good, makePdf(["Text"])); await writeFile(bad, "no pdf");
  const api = createApi({ root, auth: {}, pickFiles: async () => [good] });
  assert.deepEqual((await api["sources:addFiles"](dir)).added.map((s) => s.title), ["a.pdf"]);
  const r = await api["sources:addPaths"](dir, [good, bad]);
  assert.deepEqual([r.added.map((s) => s.title), r.failed.map((f) => f.file)], [["a.pdf"], [bad]]);
  assert.equal((await api["sources:list"](dir)).length, 2);
});
