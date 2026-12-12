// Study materials of a course (files, links to uuBookKit / uuManagementKit documents, web pages): in @uun/uustudio-core (sources.mjs).
// Which lessons each material covers (the coverage matrix) is here.
import { listSources, saveSources } from "@uun/uustudio-core/sources";

export * from "@uun/uustudio-core/sources";

/** Sets which sources cover a lesson (the coverage matrix). */
export async function setCoverage(dir, lessonOid, sourceIds) {
  const want = new Set(sourceIds);
  const list = (await listSources(dir)).map((s) => ({ ...s, lessonOids: want.has(s.id) ? [...new Set([...(s.lessonOids ?? []), lessonOid])] : (s.lessonOids ?? []).filter((o) => o !== lessonOid) }));
  await saveSources(dir, list);
  return list.filter((s) => s.lessonOids.includes(lessonOid)).map((s) => s.id);
}
