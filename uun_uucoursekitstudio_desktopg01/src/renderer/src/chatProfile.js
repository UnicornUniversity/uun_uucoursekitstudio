// What the shared chat (ChatPanel.jsx of @uun/uustudio-ui) needs to know about a course: the MCP server of the app and the labels
// of its tools, the fences of the data blocks, the plan of a course (coursePlan.js), the comments on the structure
// (structureNotes.js) and parts of the course dragged into the chat (dragItem.js).
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import { extractPlan, isPlanAnswer, approvalMessage, answerMessage, revisionMessage, plansFromHistory, inheritStructure } from "./coursePlan.js";
import { planCounts } from "./CoursePlanStructure.jsx";
import { useNotes, notesList, notesMessage, clearNotes } from "./structureNotes.js";
import { isItemDrag, itemAttachment } from "./dragItem.js";
import { call, lsiText } from "./api.js";

const PART_KIND = () => ({ block: t("Blok", "Block"), topic: t("Téma", "Topic"), lesson: t("Lekce", "Lesson"), test: "Test" });

/**
 * What "@" in the chat offers: the parts of the course (blocks, topics, lessons, tests). A picked one is attached like a part dragged
 * from the course tree (dragItem.js) and linked in the text as [#n] (the shared chat numbers them, as uu5Mock Studio).
 */
export async function courseMentions(dir) {
  const parts = await call("course:parts", dir).catch(() => []), K = PART_KIND(), name = (v) => lsiText(v, "cs") || lsiText(v, "en") || "";
  return parts.map((p) => {
    const n = name(p.name) || p.key, kind = K[p.kind] ?? p.kind;
    const where = p.where ? [p.where.block && t(`blok ${name(p.where.block)}`, `block ${name(p.where.block)}`), p.where.topic && t(`téma ${name(p.where.topic)}`, `topic ${name(p.where.topic)}`)].filter(Boolean).join(" › ") : "";
    return {
      key: p.key, kind: p.kind, kindLabel: kind, label: n, hint: where || undefined,
      attachment: { item: true, label: `${kind} „${n}“${where ? ` · ${where}` : ""}`, text: t(`Část kurzu: ${kind} „${n}“ [${p.key}]${where ? `, ${where}` : ""} (klíč v hranatých závorkách najdeš nástroji course_outline / entity_get / lesson_get)`, `Part of the course: ${kind} “${n}” [${p.key}]${where ? `, ${where}` : ""} (find the key in square brackets with the tools course_outline / entity_get / lesson_get)`) },
    };
  });
}

const toolLabels = () => ({
  course_outline: t("Čtu strukturu kurzu", "Reading the course structure"), rules_get: t("Čtu pravidla kurzu", "Reading the course rules"), entity_get: t("Čtu položku kurzu", "Reading a course item"), lesson_get: t("Čtu lekci", "Reading a lesson"),
  structure_add: t("Přidávám do struktury", "Adding to the structure"), structure_move: t("Přesouvám ve struktuře", "Moving in the structure"), structure_remove: t("Mažu ze struktury", "Removing from the structure"), entity_update: t("Upravuji", "Updating"),
  card_add: t("Přidávám kartičku", "Adding a card"), question_add: t("Přidávám otázku", "Adding a question"), item_move: t("Přesouvám v lekci", "Moving in the lesson"), item_remove: t("Odebírám z lekce", "Removing from the lesson"),
  rules_add: t("Zapisuji pravidlo", "Writing a rule"), rules_update: t("Upravuji pravidlo", "Updating a rule"), persona_list: t("Čtu persony testu", "Reading the test personas"), persona_set: t("Upravuji personu", "Updating a persona"),
  source_add_link: t("Stahuji materiál z odkazu", "Downloading material from a link"), sources_list: t("Čtu seznam materiálů", "Reading the list of materials"), source_read: t("Čtu studijní materiál", "Reading study material"), source_pages: t("Hledám obrázky v materiálu", "Finding the pictures of a material"), source_page_view: t("Prohlížím si materiál", "Looking at a material"), source_figure_insert: t("Přebírám obrázek z materiálu", "Taking over a picture of a material"), sources_search: t("Hledám v materiálech", "Searching the materials"), coverage_set: t("Zapisuji pokrytí lekce", "Writing lesson coverage"), uu5string_check: t("Kontroluji uu5string", "Checking uu5string"),
  test_add: t("Přidávám test", "Adding a test"), test_update: t("Upravuji test", "Updating a test"), test_range_set: t("Nastavuji rozsah testu", "Setting a test range"), test_ranges_auto: t("Rozděluji test po tématech", "Splitting a test by topics"), test_remove: t("Mažu test", "Deleting a test"), test_check: t("Kontroluji test", "Checking a test"), question_set_hidden: t("Nastavuji skryté otázky", "Setting hidden questions"), findings_list: t("Čtu nálezy kontroly", "Reading the check findings"), finding_set_status: t("Uzavírám nálezy kontroly", "Closing check findings"),
});

export const courseChatProfile = {
  mcpServer: "course-studio",
  toolLabels,
  attachFormats: "md, docx, pptx, pdf, html, txt",
  fences: { plan: "course-plan", questions: "course-questions", rules: "course-rules" },
  plan: {
    extract: extractPlan, isAnswer: isPlanAnswer, inheritStructure, fromHistory: plansFromHistory,
    approvalMessage, answerMessage, revisionMessage, counts: planCounts,
    menuMeta: (p) => (p.lessons ? plural(p.lessons, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"]) : ""),
  },
  notes: { use: useNotes, list: notesList, message: notesMessage, clear: clearNotes },
  itemDrag: { is: isItemDrag, attachment: itemAttachment },
  mentions: courseMentions, // "@" in a message: a block, topic, lesson or test, linked in the text as [#n]
};
