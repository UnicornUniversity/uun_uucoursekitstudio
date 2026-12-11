import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { cachedImage, sniffImageType } from "../src/main/assets.mjs";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

test("sniffImageType recognizes pictures by their first bytes", () => {
  assert.equal(sniffImageType(PNG), "image/png");
  assert.equal(sniffImageType(JPEG), "image/jpeg");
  assert.equal(sniffImageType(Buffer.from("GIF89a......")), "image/gif");
  assert.equal(sniffImageType(Buffer.from("RIFF\0\0\0\0WEBPVP8 ")), "image/webp");
  assert.equal(sniffImageType(Buffer.from('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>')), "image/svg+xml");
  assert.equal(sniffImageType(Buffer.from('{"uuAppErrorMap":{}}')), null);
});

test("cachedImage keeps a picture served as application/octet-stream (older uuCourseKit files)", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "assets-"));
  try {
    const fileOid = "66f86148404cde0034a50ca6";
    const img = await cachedImage(dir, fileOid, async () => ({ type: "application/octet-stream", data: PNG }));
    assert.equal(img.type, "image/png");
    assert.deepEqual(await readdir(path.join(dir, ".studio", "images")), [`${fileOid}.png`]);
    const again = await cachedImage(dir, fileOid, async () => { throw new Error("must come from the cache"); });
    assert.equal(again.type, "image/png");
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("cachedImage still refuses what is not a picture", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "assets-"));
  try {
    await assert.rejects(cachedImage(dir, "66f86148404cde0034a50ca7", async () => ({ type: "application/octet-stream", data: Buffer.from("<html>no</html>") })), /Unexpected type/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
