// The rules the agent follows, as plain Markdown: rules.md of the course (`- R-001 …`) and GLOBAL_RULES.md in the folder of the courses
// for all courses (`- G-001 …`), in sections (`## Obecné`, `## Lekce: …`). In @uun/uustudio-core (rules.mjs); the texts a new rules
// file of a course starts with are here.
import { configureRules, GENERAL } from "@uun/uustudio-core/rules";

export const TEMPLATE = `# Pravidla kurzu

Pravidla, omezení a rozhodnutí pro tento kurz (cílová skupina, jazyk, tón, obtížnost, typy otázek…). Udržuje je autor i agent; agent je dodržuje při návrhu struktury a obsahu.

## ${GENERAL}

`;
export const GLOBAL_TEMPLATE = `# Pravidla pro všechny kurzy

Pravidla, která platí ve všech kurzech (styl, struktura kartiček a otázek, konvence uu5stringu…). Agent je čte v každém kurzu.

## ${GENERAL}

`;

configureRules({ template: TEMPLATE, globalTemplate: GLOBAL_TEMPLATE });

export * from "@uun/uustudio-core/rules";
