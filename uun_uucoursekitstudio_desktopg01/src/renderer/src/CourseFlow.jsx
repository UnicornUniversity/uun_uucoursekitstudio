// The course from start to end, as a student goes through it: block 1 → its checkpoint → block 2 → … → the final test. A block shows
// its topics and how much is in it; a checkpoint or the final test that is missing offers to create it. Exams and trial tests stand
// apart (below). Shown at the top of the Structure tab ("Overview" next to Structure in the tree).
import React from "react";
import { lsiText } from "./api.js";
import { TestSlot } from "./TestSlots.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";

const name = (x, lang) => lsiText(x?.name, lang) || t("(bez názvu)", "(untitled)");

export default function CourseFlow({ tree, tests = [], issues = {}, lang, onOpen, onAddTest }) {
  const blocks = tree.blocks ?? [];
  const final = tests.find((x) => x.kind === "finalTest");
  const extra = tests.filter((x) => x.kind === "exam" || x.kind === "trialTest" || x.kind === "other");
  const count = (b) => { const ls = b.topics.flatMap((tp) => tp.lessons); return { lessons: ls.length, items: ls.reduce((a, l) => a + (l.items?.length ?? 0), 0) }; };
  return (
    <section className="cv-card cf">
      <h3 className="od-h">{t("Průchod kurzem", "The course from start to end")}</h3>
      <ol className="cf-rail">
        {blocks.map((b, i) => {
          const cp = tests.find((x) => x.kind === "checkpoint" && x.blockOid === b.oid), c = count(b);
          return (
            <React.Fragment key={b.oid}>
              <li className="cf-step block">
                <span className="cf-dot" aria-hidden="true">{i + 1}</span>
                <div className="cf-block">
                  <button type="button" className="cf-bname" onClick={() => onOpen(`block/${b.oid}`)}>
                    <span className="pv-bk">{t(`Blok ${i + 1}`, `Block ${i + 1}`)}</span><b>{name(b, lang)}</b>
                    <span className="grow" />
                    <span className="mute">{plural(b.topics.length, ["téma", "témata", "témat"], ["topic", "topics"])} · {plural(c.lessons, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])} · {plural(c.items, ["položka", "položky", "položek"], ["item", "items"])}</span>
                  </button>
                  {b.topics.length > 0 && <div className="cf-topics">{b.topics.map((tp) => <button key={tp.oid} type="button" className="cf-topic" onClick={() => onOpen(`topic/${tp.oid}`)} title={tp.lessons.map((l) => name(l, lang)).join("\n")}>{name(tp, lang)}<small>{tp.lessons.length}</small></button>)}</div>}
                </div>
              </li>
              <li className={`cf-step test${cp ? "" : " miss"}`}>
                <span className="cf-dot" aria-hidden="true">✓</span>
                <TestSlot label={t("Checkpoint bloku", "Checkpoint of the block")} test={cp} issues={issues[cp?.oid]} lang={lang} onOpen={onOpen} missing={t("blok nemá checkpoint", "the block has no checkpoint")} createLabel={t("Vytvořit checkpoint", "Create checkpoint")} onCreate={onAddTest ? () => onAddTest("checkpoint", b.oid) : null} />
              </li>
            </React.Fragment>
          );
        })}
        <li className={`cf-step final${final ? "" : " miss"}`}>
          <span className="cf-dot" aria-hidden="true">★</span>
          <TestSlot label={<b>{t("Závěrečný test", "Final test")}</b>} test={final} issues={issues[final?.oid]} lang={lang} onOpen={onOpen} missing={t("kurz nemá závěrečný test", "the course has no final test")} createLabel={t("Vytvořit závěrečný test", "Create final test")} onCreate={onAddTest ? () => onAddTest("finalTest") : null} />
        </li>
      </ol>
      {extra.length > 0 && (
        <div className="cf-extra">
          <span className="mute">{t("Mimo průchod (zkoušky a zkušební testy):", "Outside the path (exams and trial tests):")}</span>
          {extra.map((x) => <TestSlot key={x.oid} label="" test={x} issues={issues[x.oid]} lang={lang} onOpen={onOpen} />)}
        </div>
      )}
    </section>
  );
}
