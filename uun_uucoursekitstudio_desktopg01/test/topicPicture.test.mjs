import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fitTopicPicture, TOPIC_PICTURE } from "../src/main/setup.mjs";

/** nativeImage enough for the test: records the crop and the size. */
const fake = (w, h, log) => ({
  createFromBuffer: () => { const img = (W, H) => ({ getSize: () => ({ width: W, height: H }), crop: (r) => { log.crop = r; return img(r.width, r.height); }, resize: (o) => { log.resize = o; return { toPNG: () => Buffer.from("png") }; } }); return img(w, h); },
});

test("a generated topic picture is cropped to the tile shape and scaled; a chosen one only scaled", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "ck-tp-"));
  await mkdir(path.join(dir, "assets")); await writeFile(path.join(dir, "assets/a.jpg"), "x"); await writeFile(path.join(dir, "assets/b.png"), "x");
  const log = {};
  const out = await fitTopicPicture(fake(1536, 1024, log), dir, "assets/a.jpg");
  assert.equal(out, "assets/a.png"); assert.equal(String(await readFile(path.join(dir, out))), "png");
  assert.deepEqual(log.crop, { x: 0, y: 93, width: 1536, height: 838 });
  assert.deepEqual(log.resize, { ...TOPIC_PICTURE, quality: "best" });
  const log2 = {};
  await fitTopicPicture(fake(1000, 1000, log2), dir, "assets/b.png", { cover: false });
  assert.equal(log2.crop, undefined); assert.deepEqual(log2.resize, { width: 192, height: 192, quality: "best" });
  assert.equal(await fitTopicPicture(null, dir, "assets/b.png"), "assets/b.png");
});
