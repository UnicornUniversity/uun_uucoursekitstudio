// The main process, as the window sees it (preload.cjs → window.studio): the shared bridge of @uun/uustudio-ui and the names of the
// kinds of a course's entities.
import { t } from "@uun/uustudio-ui/i18n.js";

export * from "@uun/uustudio-ui/api.js";

export const KIND_LABEL = { course: t("Kurz", "Course"), block: t("Blok", "Block"), topic: t("Téma", "Topic"), lesson: t("Lekce", "Lesson"), knowledgeCard: t("Kartička", "Card"), question: t("Otázka", "Question"), test: t("Test", "Test") };
