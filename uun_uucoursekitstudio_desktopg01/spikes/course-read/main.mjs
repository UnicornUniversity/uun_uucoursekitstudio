// Spike 0.3 — sign in to Plus4U and read a real course branch with our own client, then check the data
// against the local model schemas. Read-only: only GET commands are called.
//
// Run with the Electron of uu5Mock Studio (the sign-in module is used from there, not copied — it carries the
// client of the Plus4U MCP proxy, which the app will replace with its own client):
//   ../uun_uu5mockstudio/uun_uu5mockstudio_desktopg01/node_modules/.bin/electron spikes/course-read/main.mjs "<course url with bid>" <outDir>
import { app, BrowserWindow, safeStorage, session } from "electron";
import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { parseCourseUri } from "../../src/main/courseUri.mjs";
import { validateEntity } from "../../src/main/courseModel/schemas.mjs";

const MOCKSTUDIO = path.resolve(import.meta.dirname, "../../../../uun_uu5mockstudio/uun_uu5mockstudio_desktopg01/src/main");
const { createPlus4uAuth } = await import(path.join(MOCKSTUDIO, "plus4uAuth.mjs"));

const [courseUrl, outDir] = process.argv.slice(-2);
const { baseUri, bid } = parseCourseUri(courseUrl);

async function main() {
  const auth = createPlus4uAuth({
    file: path.join(app.getPath("userData"), "spike-tokens.enc"),
    safeStorage, BrowserWindow, session, partition: "persist:uucoursekitstudio-spike",
  });
  const token = await auth.tokenFor(baseUri, { interactive: true });
  const access = typeof token === "string" ? token : token.access;

  const get = async (cmd, params) => {
    const url = `${baseUri}/${cmd}?${new URLSearchParams(params)}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${access}`, Accept: "application/json" } });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${cmd} → HTTP ${res.status}: ${JSON.stringify(body.uuAppErrorMap || body).slice(0, 300)}`);
    return body;
  };

  const branch = await get("branch/load", { id: bid });
  const structure = await get("branch/loadStructure", { id: bid });
  const lessons = structure.blockList.flatMap((b) => b.topicList.flatMap((t) => t.lessonList));
  const contents = [];
  for (const l of lessons.slice(0, 3)) contents.push(await get("lesson/loadContentByBidAndOid", { bid, oid: l.oid, full: true }));
  const tests = await get("test/listByBid", { bid }).catch((e) => ({ error: e.message }));

  const issues = [];
  const check = (kind, v) => { const r = validateEntity(kind, v); if (!r.ok) issues.push({ kind, oid: v.oid, type: v.type, issues: r.issues.slice(0, 5) }); };
  for (const b of structure.blockList) { check("block", b); for (const t of b.topicList) { check("topic", t); for (const l of t.lessonList) check("lesson", l); } }
  const items = contents.flatMap((c) => c.lessonContentList || []);
  const kindOf = (it) => (it.type && /^T\d\d$/.test(it.type) ? "question" : it.uuType?.endsWith("/knowledgeCard") || "solution" in it ? "knowledgeCard" : "question");
  for (const it of items) check(kindOf(it), it);

  const summary = {
    baseUri, bid,
    branchKeys: Object.keys(branch.data || branch),
    configKeys: Object.keys(branch.data?.branchConfig || branch.branchConfig || {}),
    blocks: structure.blockList.length,
    topics: structure.blockList.reduce((n, b) => n + b.topicList.length, 0),
    lessons: lessons.length,
    sampledLessons: contents.length,
    lessonContentKeys: Object.keys(contents[0] || {}),
    items: items.length,
    itemKinds: items.reduce((m, it) => ((m[kindOf(it) + (it.type ? ":" + it.type : "")] = (m[kindOf(it) + (it.type ? ":" + it.type : "")] || 0) + 1), m), {}),
    sampleCardKeys: Object.keys(items.find((it) => kindOf(it) === "knowledgeCard") || {}),
    sampleQuestionKeys: Object.keys(items.find((it) => kindOf(it) === "question") || {}),
    cardLayouts: [...new Set(items.filter((it) => kindOf(it) === "knowledgeCard").flatMap((c) => [c.taskLayout, c.solutionLayout]).map(String))],
    tests: tests.itemList ? tests.itemList.length : tests,
    validationIssues: issues,
  };
  await mkdir(outDir, { recursive: true });
  await writeFile(path.join(outDir, "summary.json"), JSON.stringify(summary, null, 2));
  await writeFile(path.join(outDir, "raw.json"), JSON.stringify({ branch, structure, contents, tests }, null, 2)); // private course data — kept outside the repo
  console.log(JSON.stringify(summary, null, 2));
}

app.whenReady().then(main).then(() => app.quit(), (e) => { console.error("SPIKE FAILED:", e.message); app.exit(1); });
app.on("window-all-closed", () => {}); // keep running while the sign-in window closes
