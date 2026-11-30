# 7. The check of a course

The Check tab (`AuditView.jsx`) reviews the content and how it works for a student. Nothing in the course changes during a check: the agents get no tools that write it, and a proposed fix is applied only when the author accepts it.

## Parts

| Part | Module | Model? |
| --- | --- | --- |
| Checks without a model | `auditHeuristics.mjs` | no — run every time the check is opened |
| Fact review | `auditRunner.mjs` (`factLesson`), `auditPrompt.mjs` (`factReviewPrompt`) | yes |
| Persona test | `auditRunner.mjs` (`personaLesson`), `personaPrompt`, `evaluatorPrompt` | yes |
| Storage, scoring, findings | `audit.mjs` | no |
| Overview numbers, coverage, simulation | `courseModel/stats.mjs`, `OverviewDashboard.jsx`, `CoverageMatrix.jsx` | no |

## Storage

`.studio/audit.json`: `{ version, runs, findings, answers, dismissed }`, changed only through `updateAudit` (read–change–write serialized per course, because the agent's tools record findings while the runner records progress). `.studio/personas.json`: the personas (name, background, goal, target Bloom levels, target success range); `DEFAULT_PERSONAS` when the file is missing.

A **finding** (`makeFinding`): `id`, `runId`, `key` (the card or question), `origin` (`fact`, `persona`, or `auto` for the checks without a model), `category` (`factual`, `outdated`, `wrongAnswer`, `ambiguous`, `weakDistractor`, `notCovered`, `language`, `duplicate`, `tooEasy`, `tooHard`, `bloom`, `time`, `other`), `severity` (`error`, `warning`, `info`), `claim`, `explanation`, `sources` (URLs), an optional `proposal` (new top-level attributes of the entity) and / or `newCard` (a card to insert before the item), and `fp`, the fingerprint of the entity when the finding was made.

Statuses: `open`; `stale` (computed by `withStatus`: the entity changed since, so the finding may no longer hold); `gone` (the entity was removed); `rejected`; `accepted` (with `result`); `replaced` (a newer proposal for the same item and category, `supersede`). Findings of the checks without a model are recomputed every time; dismissing one stores its stable id (`auto:<code>:<key>`) in `dismissed`.

## Checks without a model

`heuristicFindings(model, lang)` looks at questions and cards: duplicate tasks, identical answers, every answer correct, "all of the above" answers, the longest answer being the correct one, missing feedback, a too short time limit, an empty or too short back of a card, an item in no lesson. Answers are compared with every sign significant ("+" is not "#"), tasks by letters and digits only.

## Runs

`createAuditRunner({ emit })` runs one check per course at a time, in the background, lesson by lesson (`lessonsOfScope`: the course, a block, a topic, a lesson or one item). `audit:run(dir, { kind, scope, model, personaModel, personaId, web, lang, focus, fromFinding })` returns `{ runId, total }` at once; progress comes as `audit:progress` events (`{ lessonOid, index, total }`, a recorded `finding`, the current `tool`, `stopping`, and finally `{ end, status, error, created }`). The run is recorded in `runs` with its status (`running`, `done`, `stopped`, `failed`); a run the app no longer knows (it was closed meanwhile) is marked `interrupted` by `audit:get`. The agent is a `ClaudeAgent` or `CodexAgent` like the chat, with its own MCP server `course-audit`.

### Fact review

The reviewer gets the reading tools of `course-studio` (`course_outline`, `entity_get`, `lesson_get`, `sources_list`, `source_read`, `sources_search`) plus `audit_finding_add` and `audit_lesson_done`; Bash, file tools and subagents are disallowed, and the web tools too unless the run allows the web. A proposal may change only the content attributes of its own kind (`PROPOSAL_FIELDS`) and is validated against the schema before it is recorded. With `fromFinding` and `focus` the run fixes one item: its new proposals replace the source finding, or the finding gets a note that the agent found nothing to fix.

### Persona test

For each lesson the persona (`personaModel`, else `model`) answers the questions **blind** (`blindQuestion`: the question without its key) twice, before and after reading the cards, through `persona_answer` (answer, confidence, seconds, reasoning). The correctness is decided by `scoreAnswer` against the key, never by a model. Then an evaluator rates each question with `difficulty_rate` (Bloom level, difficulty 1–5). `personaFindings` turns the results into findings (for example too easy, too hard, a level off the persona's target); `personaSuccess` gives the success per lesson before and after studying, used by the overview and the coverage map. `simulateTest` (stats) draws the tests many times from the pools with the persona's answers.

## Accepting a proposal

`audit:accept(dir, id, edited, choice)` applies the proposal (or the author's edited version) with `course:mutate` `updateEntity`, and / or inserts the new card with `addCard` before the item (`choice`: `proposal`, `newCard`, `all`). Both are ordinary undoable changes. The finding becomes `accepted` with `result` (`updated`, `createdCard`, `lessonOid`). `audit:get` marks an open "not covered" finding as possibly solved (`cardFixed`) when a card of its lesson was fixed or created after it.
