# 5. The uuCourseKit model and client

The full description of uuCourseKit g02 entities and uuCmd (in Czech) is `docs/coursekit-model.md` in the repository root; `docs/phase0-findings.md` records where reading and writing differ. This chapter describes how the app represents them.

## Entities

| Kind | Folder | Key attributes kept locally |
| --- | --- | --- |
| `course` | `course.json` | the branchConfig: `name`, `desc`, `languages`, `primaryLanguage`, `publishedLanguages`, `structureType`, `blockOidList`, `finalTestOid`, `trialTestOidList`, authors, certificate, colours, activity settings; `sources` (Zdroje, one uu5string for all languages, from their own uuEcc document: `courseSources.mjs`) |
| `block` | `blocks/` | `name`, `desc`, `topicOidList`, `testOid` (its checkpoint), `state` |
| `topic` | `topics/` | `name`, `desc`, `blockOid`, `lessonOidList`, `imageOid` (picture in uuCourseKit) or `image` (a new one in `assets/`) |
| `lesson` | `lessons/` | `name`, `topicOid`, `itemList` (`[{ oid, type: knowledgeCard | question }]` in order), thresholds |
| `knowledgeCard` | `cards/` | `name`, `task` (front), `solution` (back), `lessonOidList` (cards may be shared) |
| `question` | `questions/` | `type` (T01–T09), `task`, `answerList` …, `usageList` (lessons and tests that use it), `hiddenQuestion` |
| `test` | `tests/` | `category`, `hideTest`, `limitType`, `maxQuestionNumber`, `maxDuration`, thresholds, `priorityRanges` |

Texts are **LSI** maps language → text (`{ cs: "…", en: "…" }`, keys `^[a-z]{2}(-[a-z]{2})?$`); rich texts are **uu5string** (starting with `<uu5string/>`). The key of an entity across the app is `"course"` or `"<kind>/<oid>"` (`entityMap`). Question types (`QUESTION_TYPES` in `schemas.mjs`): T01 choice into a gap, T02 one correct, T03 several correct, T04 / T05 the same with pictures, T06 pairs or triplets, T07 order, T08 true / false, T09 several gaps. States: `initial`, `underConstruction`, `onReview`, `published`, `passive`, `closed`; the author can set the first four through the app (`SETTABLE_STATES`).

## Validation

`courseModel/schemas.mjs` has a zod schema per kind (`courseSchema` … `testSchema`, questions as a discriminated union by `type`) with the limits of the uuCmd dtoIn validations: lengths of LSI texts, 24-hex oids or local ids (`ref`), uuIdentities, percentages. Schemas are `looseObject`: attributes the app does not know are kept, never dropped, so a pull–publish round trip does not lose data. `validateEntity(kind, value)` returns `{ ok, issues: [{ path, message }] }`; validation never blocks a write — the issues are shown to the author and returned to the agent to fix.

## Edits

`courseModel/edit.mjs` is the only code that changes the structure. Each function mutates the model in place and keeps the two-way references consistent: `course.blockOidList → block.topicOidList → topic.lessonOidList → lesson.itemList`, and back from items (`knowledgeCard.lessonOidList`, `question.usageList`). New entities get `newLocalId()`.

| Function | What it does |
| --- | --- |
| `addBlock`, `addTopic`, `addLesson`, `addCard`, `addQuestion` (with `questionTemplate(type)`), `linkItem` | create and link, at an index |
| `unlinkItem` | takes an item out of a lesson; deletes it when nothing else uses it |
| `move`, `reparent`, `removeStructure` | reorder by delta, move under another parent, delete a block / topic / lesson with what only it uses |
| `updateEntity(model, key, data)` | replaces the content but keeps the links the structure owns (oid, child lists, parent oids); for the course keeps `publishedLanguages` and `primaryLanguage` within `languages` |
| `setStates(model, keys, state, { withContent, kinds, from })`, `stateSummary` | states of many entities at once (a whole subtree, only some kinds, only from a given state) |
| `addTest`, `removeTest`, `setTestKind`, `setTrialTests`, `setTestRange`, `removeTestRange`, `autoRanges`, `setHidden` | tests, their ranges and hidden questions |

The window reaches them through `course:mutate` (allowed names in `MUTATIONS` of `api.mjs`), the agent through the `course-studio` tools. Both get the same validation.

## Tests

uuCourseKit knows a test by its category, its hiding and where the course points to it. `testKinds.mjs` names the usual combinations: `checkpoint` (the test of a block, `block.testOid`), `finalTest` (`course.finalTestOid`), `trialTest` (in `course.trialTestOidList`), `exam` (`hideTest`, reached by its link, usually time limited with hidden questions) and `other`. `TEST_PRESETS` gives a new test of a kind its settings, `HIDDEN_SHARE` its share of hidden questions (30 % for an exam).

A range of a test (`priorityRanges`, 1–10) covers the lessons from `startPoint` to `endPoint` in the order of the course (`lessonOrder`). A test of N questions takes `ceil(N × priority / 100)` from a range, `hiddenQuestionsShare` % of them hidden. `testCheck.mjs` (`checkTest`, `checkTests`, `testRanges`, `hiddenShortfall`) counts the visible and hidden pools of each range and reports what is missing, with no model calls. `stats.mjs` estimates the share of each lesson in each test (`testShares`), builds the overview numbers (`courseStats`) and simulates tests with the persona's answers (`simulateTest`). See [The check of a course](07-check.md).

## The client

`courseKitClient.mjs` — `createCourseKitClient({ baseUri, token, fetch, timeout })`:

- `baseUri` must match `https://<host>/uu-coursekit-maing02/<32 hex awid>`;
- `token()` gives the access token (in the app `auth.tokenFor(baseUri, { interactive: true })`, which may show the Plus4U sign-in);
- `get` sends the dtoIn as query parameters (as the uuCourseKit UI does), `post` as JSON, `postFile` as multipart (`ebcClient.multipart` of the core); an error of the `uuAppErrorMap` or a non-2xx status becomes `CourseKitError` with `cmd`, `status`, `code`, `errorMap`;
- `listAll` pages through a list command;
- `getBinary(url)` sends the token only to the same uuApp;
- named calls: `loadBranch`, `loadStructure`, `loadLessonContent`, `listTests`, `getLogo`, `setLogo`, `setProductLogo`, `getEntityFile` (pictures of answers and topics, cached in `.studio/images`), `addQuestionImage`.

`setLogo` is `sys/uuAppWorkspace/productInfo/setLogo` (the changed fields of the logo, a removed field as `null`). `setProductLogo(type, png)` is `sys/uuAppWorkspace/productLogo/set`: a multipart upload (`type` = `social` | `icon`, `language` = `en`, the PNG in the field `logo`). The two pictures are drawn by `logoRender.mjs` in a hidden window (`renderer/logo-render.html`, the same `Plus4U5Elements.Logo.View` as uuCourseKit; social 1200 × 630, icon 32 × 32) and uploaded by `sync/publishLogo.mjs` unless `typeMap[type].logoUri` says uuCourseKit has a picture of its own.

Write commands used by publish: `<kind>/createToBid`, `<kind>/updateByBidAndOid`, `<kind>/setStateByBidAndOid`, `<kind>/setStateClosedByBidAndOid`, `<kind>/deleteByBidAndOid`, `question/addImageByBidAndOid`, `test/createToBid`, `test/updateByBidAndOid`, `branch/updateConfig`, `productInfo/setLogo`, `productLogo/set`.

The app also calls other uuApps with the user's token through `uuAppGetter` in `api.mjs`: uuBookKit (`getBookStructure`, `loadPage`), uuManagementKit documents and Plus4U People (`people/findPerson`).
