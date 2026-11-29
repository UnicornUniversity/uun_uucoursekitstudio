import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { saveChatImages } from "../src/main/attachments.mjs";

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
test("chat pictures are saved under generated names; a wrong type is refused", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "ck-att-"));
  const [p] = await saveChatImages(dir, [{ mime: "image/png", data: PNG.toString("base64") }]);
  assert.match(p, /^\.studio\/attachments\/\d+-[0-9a-f]{8}\.png$/);
  assert.deepEqual(await readFile(path.join(dir, p)), PNG);
  await assert.rejects(saveChatImages(dir, [{ mime: "image/jpeg", data: PNG.toString("base64") }]), /does not match/);
});
