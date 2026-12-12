// Pictures inside uu5string texts (a card, a question, an answer, a description): in @uun/uustudio-core (inlineImages.mjs). Which
// entities of a course can hold them is here.

/** The kinds whose texts can hold pictures: business bricks with their own uuEbc (the course settings have none of their own). */
export const IMAGE_KINDS = ["knowledgeCard", "question", "lesson", "topic", "block", "test"];

export * from "@uun/uustudio-core/inlineImages";
