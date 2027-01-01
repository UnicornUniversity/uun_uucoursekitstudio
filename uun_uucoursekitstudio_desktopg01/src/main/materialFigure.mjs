// A slide, a part of it or a picture of a file of the materials (pdf, pptx, docx) as a picture of the course: kept in assets/ like every new
// picture (uploaded into the attachments of the entity on publish) and written into a text with its caption, which says its origin.
import { originOf } from "@uun/uustudio-core/materialTools";
import { saveAsset, MAX_IMAGE, EXT_OF } from "./assets.mjs";

const UU5 = "<uu5string/>";
const attr = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/\\/g, "/").replace(/\s+/g, " ").trim();

/** Takes a figure over into assets/: { path, name, origin, notShown }. */
export async function takeFigure(dir, materialPages, { id, figure, crop, lang }) {
  let p = await materialPages.take(dir, id, figure, { crop });
  // a file uuCourseKit does not take (its type, its size) is drawn anew instead
  if (!crop && (!EXT_OF[p.type] || p.data.length > MAX_IMAGE)) p = await materialPages.take(dir, id, figure, { crop: { x: 0, y: 0, width: 100, height: 100 } });
  if (p.data.length > MAX_IMAGE) throw new Error("The picture is larger than 10 MB: take a smaller part of it with crop.");
  return { path: await saveAsset(dir, { type: p.type, data: p.data }, p.name || p.title), name: p.name, origin: originOf(p, lang), notShown: p.missing.length ? p.missing : undefined };
}

/**
 * The picture with its caption as one element: the look of cards and questions (courseModel/layout.mjs) then keeps both together between
 * the texts. The caption is small in itself, a front of a card would make it 28 px bold.
 */
export function figureTag({ path, name = "", height = 240 }, caption = "") {
  const image = `<Uu5ImagingBricks.Image src="${path}" fileName="${path.split("/").pop().replace(/^[0-9a-f]{6}-/, "")}" alt="${attr(name)}" fit="contain" nestingLevel="box" margin="b" lightbox=true borderRadius="none" height="${height}px"/>`;
  const text = attr(caption) && `<Uu5RichTextBricks.Block style='<uu5json/>{"fontSize":"12px","lineHeight":"16px","fontWeight":"normal"}' uu5String="${UU5}<em>${attr(caption)}</em>"/>`;
  return `<Uu5Bricks.Section style='<uu5json/>{"textAlign":"center"}'>${image}${text}</Uu5Bricks.Section>`;
}

/** The text with the figure after it (or before it). An empty text gets a Section around it: alone, the figure would be taken for the look of the text. */
export function withFigure(text, tag, mode = "append") {
  const body = String(text ?? "").replace(/^[\s\u200b\ufeff]*<uu5string\s*\/>/, "");
  if (!body.trim()) return `${UU5}<Uu5Bricks.Section style='<uu5json/>{"textAlign":"center"}'>${tag}</Uu5Bricks.Section>`;
  return mode === "prepend" ? `${UU5}${tag}\n${body}` : `${UU5}${body}\n${tag}`;
}
