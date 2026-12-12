// A part of the course (block, topic, lesson, card, question, test) dragged from the course tree into the chat: it is attached to the
// next message like a finding of the check, with its key, so the agent knows which entity the author means.
import { t } from "@uun/uustudio-ui/i18n.js";

export const ITEM_MIME = "application/x-ckstudio-item";

/** Props that make a row draggable: { key, kind, name, where? }. */
export function dragProps(item) {
  return {
    draggable: true,
    onDragStart: (e) => {
      e.dataTransfer.setData(ITEM_MIME, JSON.stringify(item));
      e.dataTransfer.setData("text/plain", `${item.kind} „${item.name}“`);
      e.dataTransfer.effectAllowed = "copy";
    },
  };
}

export const isItemDrag = (e) => [...(e.dataTransfer?.types ?? [])].includes(ITEM_MIME);

/** The dropped item as an attachment of the next message ({ label, text, item }), or null when it is not one. */
export function itemAttachment(e) {
  try {
    const it = JSON.parse(e.dataTransfer.getData(ITEM_MIME));
    if (!it?.key) return null;
    const label = `${it.kind} „${it.name}“${it.where ? ` · ${it.where}` : ""}`;
    return { item: true, label, text: t(`Část kurzu: ${it.kind} „${it.name}“ [${it.key}]${it.where ? `, ${it.where}` : ""} (klíč v hranatých závorkách najdeš nástroji course_outline / entity_get / lesson_get)`, `Part of the course: ${it.kind} “${it.name}” [${it.key}]${it.where ? `, ${it.where}` : ""} (find the key in square brackets with the tools course_outline / entity_get / lesson_get)`) };
  } catch { return null; }
}
