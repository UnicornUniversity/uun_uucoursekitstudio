// The Tests tab: where the tests of the course are (a checkpoint per block, the final test, exams, trial tests) with "Add test ▾",
// and what the tests examine (lessons × tests). A test opens its editor.
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call } from "./api.js";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import CoverageMatrix from "./CoverageMatrix.jsx";
import { TestMap, AddTestMenu } from "./TestSlots.jsx";

const SHOWN_IN_MAP = new Set(["blockWithoutCheckpoint", "noFinalTest"]);

export default function TestsView({ dir, course, lang, revision, onOpen, onAddTest }) {
  const [stats, setStats] = useState(null);
  useEffect(() => { call("course:stats", dir).then(setStats, () => {}); }, [dir, revision]);
  const tests = course.tests ?? [];
  const other = (course.testIssues?.course ?? []).filter((x) => !SHOWN_IN_MAP.has(x.code));
  return (
    <div className="ts">
      <div className="cv-card">
        <div className="ts-head">
          <h3 className="od-h">{t(`Testy kurzu (${tests.length})`, `Tests of the course (${tests.length})`)}</h3>
          <span className="grow" />
          <AddTestMenu course={course} lang={lang} onAddTest={onAddTest} />
        </div>
        <TestMap course={course} lang={lang} onOpen={onOpen} onAddTest={onAddTest} />
        <p className="mute ts-hint">{t("Každý blok má nejvýš jeden checkpoint a kurz jeden závěrečný test; zkoušek a zkušebních testů může být víc. Do uuCourseKit se testy dostanou publikací.", "Each block has at most one checkpoint and the course one final test; there can be more exams and trial tests. Tests reach uuCourseKit when you publish.")}</p>
      </div>
      {other.length > 0 && <div className="cv-card cv-warn tc-issues">{other.map((x, i) => <div key={i} className={`tc-i ${x.severity}`}><Ico name="alert" /><span>{t(x.message.cs, x.message.en)}</span></div>)}</div>}
      {tests.length > 0 && <section className="cv-card"><h3 className="od-h">{t("Co testy zkoušejí: lekce × testy", "What the tests examine: lessons × tests")}</h3><CoverageMatrix stats={stats} lang={lang} onOpen={onOpen} /></section>}
    </div>
  );
}
