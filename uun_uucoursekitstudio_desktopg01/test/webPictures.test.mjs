import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createPictureFetcher } from "@uun/uustudio-core/webPictures";
import { createCourseTools } from "../src/main/courseMcp.mjs";
import { createProject } from "../src/main/projects.mjs";
import { pull } from "../src/main/sync/pull.mjs";
import { fakeClient, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";

const PNG = Buffer.concat([Buffer.from([0x89]), Buffer.from("PNG\r\n\x1a\n"), Buffer.alloc(32)]);
const response = (body, type, url = "") => ({ ok: true, status: 200, url, headers: new Map([["content-type", type]]), arrayBuffer: async () => Buffer.from(body) });

test("the agent finds the pictures of a web page and downloads one into assets/", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckpic-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  await pull({ dir: p.dir, client: fakeClient() });
  const fetch = async (url) => (/\.png$/.test(url) ? response(PNG, "image/png", url) : response(`<title>Push</title><img src="push.png" alt="CHESTER Push">`, "text/html", url));
  const { tools } = createCourseTools({ dir: p.dir, pictures: createPictureFetcher({ fetch }) });
  const call = async (name, args) => { const r = await tools.find((t) => t.name === name).handler(args, {}); return { error: r.isError, json: JSON.parse(r.content[0].text) }; };
  const found = (await call("pictures_find", { url: "https://www.hardwario.com/push" })).json;
  assert.deepEqual(found.pictures.map((x) => [x.src, x.alt]), [["https://www.hardwario.com/push.png", "CHESTER Push"]]);
  const d = await call("picture_download", { url: found.pictures[0].src, name: "chester-push" });
  assert.ok(!d.error);
  assert.match(d.json.file, /^assets\/[0-9a-f]+-chester-push\.png$/);
  assert.deepEqual(await readFile(path.join(p.dir, d.json.file)), PNG);
  // without the fetcher the tools are not offered
  assert.ok(!createCourseTools({ dir: p.dir }).tools.some((t) => t.name === "pictures_find"));
});
