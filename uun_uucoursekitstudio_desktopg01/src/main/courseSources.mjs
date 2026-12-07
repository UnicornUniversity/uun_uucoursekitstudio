// The sources of a course (uuCourseKit: Nastavení obsahu → Zdroje): an uuEcc document of the branch (branch/load gives
// uuEccData.sourcesDocumentOid), a flat document with one page whose main panel holds sections; a section holds a list of components
// ({ uu5Tag, props }), the editor of uuCourseKit writes a Uu5RichTextBricks.Block with the text in props.uu5String. The texts are not per
// language: one list for all languages.
// The app keeps them as one uu5string, course.sources: a download joins the sections, a publish writes the text into one section (a
// Uu5RichTextBricks.Block, as the editor of uuCourseKit does) and moves the other sections to the trash. Tried on a course 2026-12-07.
// Commands (the branch is the entity, its oid is the oid of the branch; the ids of the document go in uuEccData):
//   branch/ecc/document/loadByOid  { oid, uuEccData: { documentOid } }   → the document with requestedPage (the main page)
//   branch/ecc/panel/createSection { oid, uuEccData: { panelOid } }      → the new empty section
//   branch/ecc/section/lockByOid · updateByOid { content } · unlockByOid { oid, uuEccData: { sectionOid } }
//   branch/ecc/panel/trashSectionByOid { oid, uuEccData: { panelOid, sectionOid } }

export const SOURCES_BLOCK = "Uu5RichTextBricks.Block";
const UU5 = "<uu5string/>";
const PREFIX = /^\s*<uu5string\s*\/>\s*/;

const esc = (s) => String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
/** A component of a section as a uu5string tag. */
function tagOf({ uu5Tag, props = {} }) {
  const attrs = Object.entries(props ?? {}).filter(([k, v]) => k !== "children" && v != null)
    .map(([k, v]) => ` ${k}="${typeof v === "string" ? esc(v) : esc(`<uu5json/>${JSON.stringify(v)}`)}"`).join("");
  return `<${uu5Tag}${attrs}/>`;
}

/** The sections of the main panel of a loaded document that are not in the trash, in their order. */
export function sectionsOf(doc) {
  const d = doc?.data ?? doc;
  return (d?.requestedPage?.mainPanel?.sectionList ?? []).filter((s) => s && !s.trashed);
}

/**
 * The sources as one uu5string, or null when they are empty. One Block gives its text; anything else (more Blocks, other components)
 * gives the components as tags, which uuCourseKit shows the same inside the one Block a publish writes.
 */
export function sourcesText(doc) {
  const items = sectionsOf(doc).flatMap((s) => s.content ?? []).filter((c) => c?.uu5Tag);
  if (!items.length) return null;
  const body = items.length === 1 && items[0].uu5Tag === SOURCES_BLOCK ? String(items[0].props?.uu5String ?? "").replace(PREFIX, "") : items.map(tagOf).join("\n");
  return body.trim() ? UU5 + body : null;
}

/** The text without the uu5string prefix (what the Block takes), "" when empty. */
export const sourcesBody = (text) => String(text ?? "").replace(PREFIX, "").trim();

/** Where the sources of a branch are: { oid (of the branch), documentOid } or null when the branch has none (an older course). */
export function sourcesRef(branch, bid) {
  const d = branch?.data ?? branch ?? {};
  const documentOid = d.uuEccData?.sourcesDocumentOid ?? d.branchConfig?.data?.uuEccData?.sourcesDocumentOid ?? null;
  return documentOid ? { oid: d.oid ?? bid, documentOid } : null;
}

/** The sources of the course in uuCourseKit: the uu5string, null when empty or when the branch has no sources document. */
export async function loadSources(client, branch, bid) {
  const ref = sourcesRef(branch, bid);
  if (!ref) return null;
  return sourcesText(await client.loadSourcesDocument(ref.oid, ref.documentOid));
}

/**
 * Writes the sources into uuCourseKit: the text into the first section (created when there is none), the other sections to the trash;
 * empty text → every section to the trash. Returns { section, trashed }.
 */
export async function writeSources(client, bid, text) {
  const ref = sourcesRef(await client.loadBranch(bid), bid);
  if (!ref) throw new Error("uuCourseKit nemá u této větve dokument Zdrojů (sourcesDocumentOid). / The branch has no sources document in uuCourseKit.");
  const doc = await client.loadSourcesDocument(ref.oid, ref.documentOid);
  const panelOid = (doc?.data ?? doc)?.requestedPage?.mainPanel?.oid ?? (doc?.data ?? doc)?.requestedPage?.mainPanelOid;
  if (!panelOid) throw new Error("Dokument Zdrojů nemá hlavní panel. / The sources document has no main panel.");
  const body = sourcesBody(text), sections = sectionsOf(doc);
  const ecc = (cmd, uuEccData) => client.post(`branch/ecc/${cmd}`, { oid: ref.oid, uuEccData });
  let keep = null;
  if (body) {
    keep = sections[0]?.oid ?? null;
    if (!keep) {
      const r = await ecc("panel/createSection", { panelOid });
      keep = ((r?.data ?? r)?.sectionList ?? []).filter((x) => x && !x.trashed).at(-1)?.oid ?? null; // the panel with the new section last
      if (!keep) throw new Error("branch/ecc/panel/createSection nevrátil novou sekci. / did not return the new section.");
    }
    await ecc("section/lockByOid", { sectionOid: keep });
    try {
      // with the prefix: without it the Block shows the text as it is, tags and all (seen in uuCourseKit 2026-12-07)
      await ecc("section/updateByOid", { sectionOid: keep, content: [{ uu5Tag: SOURCES_BLOCK, props: { uu5String: UU5 + body } }] });
    } finally {
      await ecc("section/unlockByOid", { sectionOid: keep }).catch(() => {}); // the lock runs out on its own in a minute
    }
  }
  const trashed = [];
  for (const s of sections.filter((x) => x.oid !== keep)) { await ecc("panel/trashSectionByOid", { panelOid, sectionOid: s.oid }); trashed.push(s.oid); }
  return { section: keep, trashed };
}
