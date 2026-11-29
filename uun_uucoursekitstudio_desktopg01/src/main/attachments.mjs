// Pictures pasted or dropped into the chat (screenshots): saved into <course>/.studio/attachments under names made here, so the
// agent opens them with its Read tool (as in uu5Mock Studio, src/main/attachments.mjs). The bytes must match the declared type.
import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

export const MAX_FILES = 8, MAX_BYTES = 10 * 1024 * 1024;
const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

export function sniff(buf) {
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 6 && buf.toString("latin1", 0, 4) === "GIF8") return "image/gif";
  if (buf.length > 12 && buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

/** items: [{ mime, data (base64) }] → the paths relative to the course folder (".studio/attachments/…"). */
export async function saveChatImages(dir, items) {
  if (!Array.isArray(items) || !items.length) return [];
  if (items.length > MAX_FILES) throw new Error(`At most ${MAX_FILES} pictures at a time.`);
  const bufs = items.map((it) => {
    const ext = EXT[it?.mime];
    if (!ext) throw new Error(`Unsupported picture type: ${it?.mime}`);
    const buf = Buffer.from(String(it.data ?? ""), "base64");
    if (!buf.length) throw new Error("The picture is empty.");
    if (buf.length > MAX_BYTES) throw new Error("The picture is larger than 10 MB.");
    if (sniff(buf) !== it.mime) throw new Error("The file content does not match the picture type.");
    return { buf, ext };
  });
  const folder = path.join(dir, ".studio", "attachments");
  await mkdir(folder, { recursive: true });
  const out = [];
  for (const { buf, ext } of bufs) {
    const name = `${Date.now()}-${randomUUID().slice(0, 8)}.${ext}`;
    await writeFile(path.join(folder, name), buf);
    out.push(`.studio/attachments/${name}`);
  }
  return out;
}

/** A picture sent in the chat, as a data URL for its thumbnail: only files of .studio/attachments. */
export async function readChatImage(dir, rel) {
  const name = String(rel ?? "").replace(/^\.studio\/attachments\//, "");
  if (!/^[\w-]+\.(png|jpg|webp|gif)$/.test(name)) throw new Error("Not a chat picture.");
  const buf = await readFile(path.join(dir, ".studio", "attachments", name));
  return `data:${sniff(buf) ?? "image/png"};base64,${buf.toString("base64")}`;
}
