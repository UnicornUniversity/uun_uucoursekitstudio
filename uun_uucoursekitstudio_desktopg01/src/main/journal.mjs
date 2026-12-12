// The journal of a course: who changed what and when (.studio/journal/), in @uun/uustudio-core (journal.mjs). The course part: which
// fields of a course entity are not content (a block downloaded by an older version kept the whole response of its test).
import { configureJournal } from "@uun/uustudio-core/journal";
import { NOT_CONTENT } from "./snapshots.mjs";

configureJournal({ notContent: NOT_CONTENT });

export * from "@uun/uustudio-core/journal";
