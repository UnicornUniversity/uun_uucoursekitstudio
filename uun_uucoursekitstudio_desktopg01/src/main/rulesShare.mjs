// Sharing rules with another author (a zip of the rules, or a .md / .txt): in @uun/uustudio-core (rulesShare.mjs). The kind of the
// zip and the words of uuCourseKit Studio are here.
import { configureRulesShare } from "@uun/uustudio-core/rulesShare";

export const KIND = "uucoursekit-rules";
configureRulesShare({ kind: KIND, appName: "uuCourseKit Studio", scopeName: { global: "pro všechny kurzy", course: "kurzu" } });

export * from "@uun/uustudio-core/rulesShare";
