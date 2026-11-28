# uuCourseKit g02 — datový model a uuCmd (pracovní souhrn)

Zdroj: kniha *uuCourseKit g02 - Application Model*
https://uuapp.plus4u.net/uu-bookkit-maing01/16dfe4bee7ab47278844623c16842cc1/
(stránky: branchConfig 51109631, Primary store 77704572, knowledgeCard 75031426, question 01727425,
test 76542667, uuCommands 12631362, question/createToBid 85496476, lesson/createToBid 07060964,
branch/loadStructure 82200459). Čteno 2026-11-28.

## Souhrn

- **uuBranchKit základ:** každá entita má `bid`, `oid` (logická identita napříč verzemi), `id` (verze), `commitTs`, `predecessor`, `sys.rev`. Zápisy nesou `bid`, volitelně `branchLockSecretKey` (zámek větve během dávky) a `commitId` (zatím neimplementováno).
- **branchConfig** (nastavení kurzu): `name/desc/title/intro` (LSI), `state`, `leadingAuthorList/otherAuthorList/technologyAuthorList` (`{name, uuIdentity, role: LSI}`), `logoList`, `blockOidList` (pořadí), barvy/obrázky pozadí (`full|dimmedBackgroundColorConfig`, `…ImageMap`), `activityQuestionNumber/MaxDuration/MinScoreToPass/MinScoreToFullStar/MaxStars`, `languages`, `publishedLanguages`, `primaryLanguage`, `structureType`, `trialTestOidList`, `lessonStartDescription/testLimitStartDescription/testQuestionLimitStartDescription` (LSI uu5string), `certificate`, `copyright`, `uuFlsBaseUri`, `uuFlsProductKey`, `finalTestOid`. Zápis: `branch/updateBasicInfo`, `branch/updateConfig`, `branch/update`.
- **Struktura:** `branch/loadStructure {id: bid}` → `blockList[].topicList[].lessonList[]` (celé uuObjecty) — jeden call pro strom.
- **lesson** (`lesson/createToBid`): `name` (LSI, povinné), `desc`, `topicOid`, **`itemList: [{oid, type: question|knowledgeCard}]` (≤500, pořadí)**, `minScoreToPass`, `minScoreToFullStar`, `startDesc`, `studyMaterial` (LSI uri), `responsiblePerson`. Stavy: initial → underConstruction → onReview → published → passive → closed. Obsah: `lesson/loadContentByBidAndOid`.
- **knowledgeCard:** `name` (LSI), `desc`, `state`, `lessonOidList`, `taskLayout`/`solutionLayout` (text | image left | image right), `task`/`solution` (LSI uu5string), `studyMaterial` (LSI).
- **question** — společné: `name` (LSI, povinné), `type` T01–T09, `instruction`, `task` (LSI uu5string ≤512k), **`usageList: [{oid, type: lesson|test}]`**, `timeLimit`, `successFeedback/errorFeedback/resultFeedback` (LSI), `hiddenQuestion`, `layout`, `studyMaterial`, `responsiblePerson`, `isForCompetition`. Typy:
  T01 choice/doplňovačka (`task` s `$1`, `answerList` 2–5, první správná) · T02 radio (`answerList`, první správná, `answersInOneColumn`) · T03 checkbox (`correctAnswerIndexList`, `answerIsMandatory`) · T04 radio-obrázky / T05 obrázky-multi (`answerList[{imageOid, description}]`, `fillImages`, binárky přes `question/addImageByBidAndOid`) · T06 páry/trojice (`answerList[][]`, `groupAnswers`) · T07 pořadí (`horizontal`, `labelAnswers`) · T08 ano/ne (`correctAnswer`, `answerType` text|icon|emoticon) · T09 multi-cloze (`task` s `$1..$n`, `answerList[][]`, první správná). Odpovědi jsou LSI uu5string.
- **test:** `name/desc` LSI, `limitType`, `maxDuration`, `maxQuestionNumber`, `minScoreToPass/FullStar`, `wrongAnswersShare`, `shuffleRanges`, `evaluateRanges`, `hideTest`, `displayActivityLog`, `category` (prerequisiteTest | scanTest | checkpoint | finalExam | null), `priorityRanges[≤10]{startPoint, endPoint, priority, hiddenQuestionsShare, label, shuffleQuestions, mandatoryQuestionList, questionList, minScoreTo…}`.
- **Binárky/obsah:** každá entita má `uuEbcData` (system/attachments/main kolekce v uuEbc) a `uuEccData.documentOid` (editovatelný uuEcc obsah) → upload obrázků přes uuEbc jako `ebcClient.mjs` v MockStudiu.
- **uuBml** nemá vlastní typ otázky — je to komponenta v uu5stringu (`task`, odpovědi, kartička).
- uuCmd per entita (block/topic/lesson/knowledgeCard/question/test): `createToBid`, `loadByBidAndOid`, `getByBidAndOid`, `listByBid`, `countByBid`, `listHistoryByBidAndOid`, `updateByBidAndOid`, `setStateByBidAndOid`, `setStateClosedByBidAndOid`, `deleteByBidAndOid`; branch: `list`, `load`, `get`, `loadStructure`, `update`, `updateBasicInfo`, `updateConfig`. `uuCourseKit/batchImportData` je jen migrace z g01 — nepoužijeme.
- Dosud nečteno (doplnit v kroku 0.1): schémata block (19114957), topic (63324725), dtoIn `*/update*`, `question/addImageByBidAndOid`, `branch/updateConfig`, uuBinaryStore (21916888).

