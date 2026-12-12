// The settings of @uun/uustudio-ui for uuCourseKit Studio: imported first (main.jsx), before any shared component reads them.
// The prefix "ckstudio." keeps the keys in localStorage and the window events of earlier versions (theme.js gets it from its tag in
// index.html); the texts are the course's own words where a shared component speaks of the content.
import React from "react";
import { configureUi } from "@uun/uustudio-ui/config.js";
import { t } from "@uun/uustudio-ui/i18n.js";

configureUi({
  storagePrefix: "ckstudio.",
  appName: "uuCourseKit Studio",
  entityChannels: { get: "course:entity", mutate: "course:mutate" },
  texts: {
    "chat.agentMode": ["Rovnou vytváří a upravuje obsah kurzu", "Creates and edits the course content directly"],
    "chat.attached": ["{shown}\n\nPřiložené studijní materiály (už jsou mezi materiály kurzu; přečti je nástrojem source_read): {list}.", "{shown}\n\nAttached study materials (already among the course materials; read them with the source_read tool): {list}."],
    "chat.deleteDetail": ["Konverzace se odstraní. Obsah kurzu zůstane beze změny.", "The conversation will be removed. The course content stays unchanged."],
    "chat.dropItem": ["Pusťte: položka kurzu se připojí ke zprávě pro agenta", "Drop: the course item is attached to the message for the agent"],
    "chat.hello": ["Popište, co má agent udělat. Například:\n„Navrhni strukturu kurzu podle studijních materiálů.“\n„Vytvoř obsah lekce: 3 kartičky a 6 otázek různých typů.“\n„Přelož vybranou lekci do angličtiny.“", "Describe what the agent should do. For example:\n“Propose a course structure based on the study materials.”\n“Create lesson content: 3 cards and 6 questions of different types.”\n“Translate the selected lesson into Czech.”"],
    "chat.itemChip": ["Část kurzu", "Part of the course"],
    "chat.itemsAsk": ["Podívej se na tyto části kurzu.", "Look at these parts of the course."],
    "chat.noMaterials": ["Zatím žádné materiály. Přetáhněte soubory do chatu nebo je přidejte v záložce Materiály kurzu.", "No materials yet. Drag files into the chat or add them in the course Materials tab."],
    "chat.notesDo": ["Uprav kurz podle mých komentářů ke struktuře.", "Update the course based on my comments on the structure."],
    "chat.notesPlan": ["Naplánuj změny podle mých komentářů ke struktuře.", "Plan changes based on my comments on the structure."],
    "chat.placeholder": ["Co má agent udělat s kurzem…", "What should the agent do with the course…"],
    "chat.rulesGlobal": ["všechny kurzy", "all courses"],
    "chat.rulesProject": ["tento kurz", "this course"],
    "chat.stepsChanges": ["Co tento požadavek v kurzu změnil (Historie změn)", "What this request changed in the course (Change history)"],
    "chat.stepsUndo": ["Vrátit vše, co tento požadavek v kurzu změnil", "Undo everything this request changed in the course"],
    "chat.undoDetail": ["Kurz se vrátí do stavu před tímto požadavkem na agenta. Aktuální stav se předtím uloží jako verze a zůstane v historii.", "The course goes back to how it was before this request to the agent. The current state is saved as a version first and stays in the history."],
    "langNote": ["Jazyk nabídek, dialogů a textů aplikace. Obsah kurzu se nemění. Okno se načte znovu.", "The language of the menus, dialogs and texts of the app. The content of the course does not change. The window reloads."],
    "plan.commentsHint": ["Komentáře přidáte bublinou u bloku, tématu, lekce nebo položky. Nebo napište obecnou poznámku.", "Add comments with the bubble next to a block, topic, lesson or item. Or write a general note."],
    "plan.editHint": ["Upravujete plán: názvy, cíle lekcí, typy otázek, pořadí, přidávání a mazání. Změny se pošlou agentovi se schválením.", "You are editing the plan: names, lesson goals, question types, order, adding and removing. The changes go to the agent with the approval."],
    imageGenIntro: () => t(
      <>Agent může obrázkovým modelem OpenAI vytvořit obrázek do kurzu (obrázky témat, odpovědi otázek T04 a T05) a uložit ho do složky <b>assets</b> kurzu. Do uuCourseKit se nahraje při publikaci. Obrázek jde vygenerovat i v editoru tématu, v záložce Grafika nebo tlačítkem u odpovědi.</>,
      <>The agent can create an image for the course with an OpenAI image model (topic pictures, answers of T04 and T05 questions) and save it to the <b>assets</b> folder of the course. It is uploaded to uuCourseKit when you publish. You can also generate one in the topic editor, the Graphics tab or with the button next to an answer.</>,
    ),
  },
});
