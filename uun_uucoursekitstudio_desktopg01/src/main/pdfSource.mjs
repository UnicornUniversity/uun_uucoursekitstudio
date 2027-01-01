// PDF materials: reading them is in the core (pdfSource.mjs), pdf.js is the one of `unpdf` among the dependencies of this app
// (as uuBookKit Studio).
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPdfSource } from "@uun/uustudio-core/pdfSource";

export { isPdf } from "@uun/uustudio-core/pdfSource";
export const { pdfjs, pdfToText, addPdfSource } = createPdfSource({ unpdf: () => import("unpdf") });
/** The folder the files of pdf.js are served from to the hidden window that draws the pages (materialRender of the core). */
export const PDFJS_DIR = path.dirname(fileURLToPath(import.meta.resolve("unpdf")));
