// The check of coverage by the study materials: the agent reads each lesson and says which materials it is based on and which
// sections of them it teaches. The app keeps that (sources.json for the lessons, .studio/audit.json for the sections) and shows what
// of the materials no lesson covers.
//
// A section of a material is a heading of its text (`## page`, `### section` of an offline copy of a book, `#`–`###` of a file);
// a heading with no text of its own (e.g. `### null` of a section without a header) belongs to the page above it.

/** The sections of a material text in order: [{ n, title, page, level, chars }] (n from 1; `page` is the heading of level 2 above). */
export function materialSections(text) {
  const out = [];
  let page = null, cur = null;
  const push = () => { if (cur && (cur.chars > 0 || cur.level <= 2)) out.push(cur); };
  for (const line of String(text ?? "").split("\n")) {
    const m = /^(#{1,4})\s+(.*\S)\s*$/.exec(line);
    if (m && m[1].length >= 2 && !/^(null|undefined)$/i.test(m[2])) {
      push();
      const level = m[1].length, title = m[2].trim();
      if (level === 2) page = title;
      cur = { title, page: level === 2 ? null : page, level, chars: 0 };
    } else if (!m && cur) cur.chars += line.trim().length;
  }
  push();
  // a page whose text is all in its sections stays as the head of the group; the numbers are what the agent picks from
  return out.map((s, i) => ({ n: i + 1, ...s }));
}

/**
 * The lessons whose coverage was checked before a material changed (downloaded again, added): their results are of an older text, the
 * new sections of the material have no lessons yet. `sources` as sources.json keeps them, `byLesson` as the runner keeps it.
 * Returns { lessons: [oid], materials: [{ id, title, at }] } (the materials that changed after the oldest such result).
 */
export function staleCoverage(sources, byLesson = {}, lessonOids = null) {
  const changed = (sources ?? []).filter((s) => s.text).map((s) => ({ id: s.id, title: s.title, at: s.fetchedAt ?? s.addedAt ?? "" }));
  const lessons = Object.entries(byLesson).filter(([oid, r]) => (!lessonOids || lessonOids.includes(oid)) && r?.at && changed.some((m) => m.at > r.at)).map(([oid]) => oid);
  const oldest = lessons.map((oid) => byLesson[oid].at).sort()[0];
  return { lessons, materials: oldest ? changed.filter((m) => m.at > oldest) : [] };
}

/** The key of a section that survives a new download of the material (the numbers may shift): page › title. */
export const sectionKey = (sourceId, s) => `${sourceId}::${s.page ? `${s.page} › ` : ""}${s.title}`;

/** The list of sections for the prompt: "[12] Page › Section" per line. */
export function sectionList(sections) {
  return sections.map((s) => `[${s.n}] ${s.page ? `${s.page} › ` : ""}${s.title}${s.chars ? "" : " (heading only)"}`).join("\n");
}

/**
 * The coverage of the sections of the materials: [{ sourceId, title, sections: [{ n, title, page, level, chars, lessons: [oid] }] }].
 * `byLesson` is { [lessonOid]: { sections: [key] } } as the runner keeps it; lessons no longer in the course do not count.
 */
export function sectionCoverage(materials, byLesson = {}, lessonOids = null) {
  const live = lessonOids ? new Set(lessonOids) : null;
  const who = new Map();
  for (const [lo, r] of Object.entries(byLesson)) {
    if (live && !live.has(lo)) continue;
    for (const k of r.sections ?? []) { if (!who.has(k)) who.set(k, []); who.get(k).push(lo); }
  }
  return materials.map(({ id, title, text }) => {
    const sections = materialSections(text).map((s) => ({ ...s, lessons: who.get(sectionKey(id, s)) ?? [] }));
    // a page counts as covered when a lesson covers it or any of its sections
    for (const s of sections) if (s.level === 2 && !s.lessons.length) {
      const subs = sections.filter((x) => x.page === s.title && x.level > 2);
      if (subs.some((x) => x.lessons.length)) s.viaSections = true;
    }
    return { sourceId: id, title, sections };
  });
}
