# uuCourseKit g02 — datový model a uuCmd

Zdroj: kniha *uuCourseKit g02 - Application Model*
https://uuapp.plus4u.net/uu-bookkit-maing01/16dfe4bee7ab47278844623c16842cc1/ — čteno 2026-11-28.
Kód modelu: `uun_uucoursekitstudio_desktopg01/src/main/courseModel/` (zod schémata odpovídají dtoIn validacím níže).

## Společné

- Všechny entity jsou **uuBranchKit business bricky**: `oid` (logická identita, stejná napříč verzemi), `id` (verze), `bid` (větev), `commitTs`, `commitUuIdentity`, `predecessor`, `rts`, `rBid`, `bbOid`, `uuType` (`uu-coursekit-maing02/<entita>`), `sys` (`cts`, `mts`, **`rev`**), `artifactId` (uuObc), `uuEbcData` (kolekce v uuEbc: system/attachments/main), `uuEccData.documentOid`.
- Do lokálního modelu bereme jen **byznys atributy**; technická pole držíme stranou v `.studio/remote-meta/` (pro detekci konfliktů `sys.rev`/`commitTs`).
- **LSI** = mapa jazyk → text, klíč `^[a-z]{2}(-[a-z]{2})?$`, např. `{ cs: "…", en: "…" }`. Většina textů je **uu5string** (`"<uu5string/>…"`). Validační typy: `shortLsiUU5StringType`, `shortNonEmptyLsiUU5StringType`, `longLsiUU5StringType`, `extraLongLsiUU5StringType`, `lsiUriType`.
- Zápisy: `bid` povinné, volitelně `branchLockSecretKey` (zámek větve po dobu dávky), `dtoOutType: basic|full`, `commitId` (zatím neimplementováno). Stavy entit: `initial → underConstruction → onReview → published → passive → closed` (`closed` je konečný; delete jen v `closed`).
- dtoOut: `{ data, sysData, territoryData, uuAppErrorMap }`.

## branchConfig (nastavení kurzu)

Načtení: `branch/load {id: bid}` (branch uuObject, config přes `branchConfigOid`). Zápis: **`branch/updateConfig {bid, oid, …}`**, `branch/updateBasicInfo`, `branch/update`.

| Atribut | Typ / limit |
|---|---|
| `name`, `title` | shortLsiUU5String |
| `desc`, `intro` | longLsiUU5String |
| `structureType` | `shortcut` \| `open` \| `closed` |
| `blockList` (zápis i čtení; `blockOidList` server ignoruje jako nepodporovaný klíč) | id[1..10] — pořadí bloků |
| `activityQuestionNumber` | 0–100 |
| `activityMaxDuration` | 10–3600 s |
| `activityMinScoreToPass`, `activityMinScoreToFullStar` | 0–100 % |
| `activityMaxStars` | 3–5 |
| `lessonStartDescription`, `testLimitStartDescription`, `testQuestionLimitStartDescription` | longLsiUU5String |
| `certificate` | `{ background: code, star: code, certificationAuthority: uu5String(4000) }` |
| `copyright` | `{ owner: LSI\|string, touLink: uri\|LSI uri }` |
| `finalTestOid` | id |
| `background` | upload: `{ variant: full\|dimmed, size: m\|l\|xl\|default, data: binary }` (čtení: `full\|dimmedBackgroundImageMap`) |
| `fullBackgroundColorConfig`, `dimmedBackgroundColorConfig` | `{ mainColor, textTone: light\|dark, gradient?: { firstColor, secondColor, direction: bottomRight\|topRight } }` |
| `studyReportBackgroundImageData` | binary |
| `languages`, `publishedLanguages` | uu5LangCode[1..10] |
| `primaryLanguage` | uu5LangCode |
| `uuFlsBaseUri`, `uuFlsProductKey` | baseUri, string |
| `leadingAuthorList`, `otherAuthorList`, `technologyAuthorList` | `[{ name: string(4000), role: LSI, desc: LSI, uuIdentity }]` |
| `logoList` | id[..10] |
| `trialTestsOrder` (čtení `trialTestOidList`) | id[..100] |
| (jen čtení) `state`, `trialTestOidList` | |

## Zdroje (Nastavení obsahu → Zdroje)

Nejsou v branchConfig: jsou to **uuEcc dokument větve** (`branch/load` → `data.uuEccData.sourcesDocumentOid`; soubory v `data.uuEbcData.sourcesCollectionOid`). Plochý dokument s jednou stránkou; její `mainPanel.sectionList` drží sekce, sekce `content: [{ uu5Tag, props }]` (editor uuCourseKit píše `Uu5RichTextBricks.Block` s textem v `props.uu5String`; prostý text může být bez prefixu, ale text se značkami **musí začínat `<uu5string/>`**, jinak Block ukáže značky jako text). Texty nejsou podle jazyka. Ověřeno na kurzu 2026-12-07 (příkazy z provozu stránky a z uu_editablecomponentcontentg04, varianta „historizable“):

| Krok | Příkaz | dtoIn |
|---|---|---|
| načtení | `GET branch/ecc/document/loadByOid` | `oid` (větve), `uuEccData.documentOid` → `requestedPage.mainPanel { oid, sectionList }` |
| nová sekce | `POST branch/ecc/panel/createSection` | `{ oid, uuEccData: { panelOid } }` → panel se `sectionList` |
| zámek / odemčení | `POST branch/ecc/section/lockByOid` · `unlockByOid` | `{ oid, uuEccData: { sectionOid } }` (zámek vyprší za minutu) |
| obsah | `POST branch/ecc/section/updateByOid` | `{ oid, uuEccData: { sectionOid, content } }` |
| do koše | `POST branch/ecc/panel/trashSectionByOid` | `{ oid, uuEccData: { panelOid, sectionOid } }` |

Studio je drží jako `course.sources` (jeden uu5string): stažení sekce spojí, publikace zapíše text do první sekce a ostatní dá do koše (`courseSources.mjs`).

## Struktura

`branch/loadStructure {id: bid}` → `blockList[] { …block, topicList[] { …topic, lessonList[] { …lesson } } }` (+ testy). Bez `id` vrací master branch.

### block — `block/createToBid`, `block/updateByBidAndOid`
`name` (shortNonEmptyLsi, povinné), `desc` (longLsi), `testOid` (checkpoint test bloku), **`topicOidList` id[1..10]** (pořadí), `responsiblePerson`; create navíc `sendActivity`, `activitySolver`.

### topic — `topic/createToBid`, `topic/updateByBidAndOid`
`name` (povinné), `desc`, `blockOid`, `lessonOidList` id[1..] (pořadí), **`image` binary** (obrázek tématu), `responsiblePerson`.

### lesson — `lesson/createToBid`, `lesson/updateByBidAndOid`
`name` (shortNonEmptyLsi, povinné), `desc`, `topicOid`, **`itemList` [{ oid, type: question\|knowledgeCard }] (..500, pořadí)**, `minScoreToPass` (0–100, default 60), `minScoreToFullStar` (0–100, default 90), `startDesc` (longLsi), `studyMaterial` (LSI uri), `responsiblePerson`; update i `state`.
Obsah: **`lesson/loadContentByBidAndOid {bid, oid, full}`** → `{ data: lesson, uuBranch, lessonContentList: [...] }`.

## knowledgeCard — `knowledgeCard/createToBid`, `knowledgeCard/updateByBidAndOid`
`name` (shortLsi, povinné), `task`, `solution` (extraLongLsiUU5String), `taskLayout`, `solutionLayout` (any; hodnoty text / image left / image right), **`lessonOidList` id[1..128]** (karta může být ve více lekcích), `studyMaterial` (LSI uri), `responsiblePerson`; čtení i `desc`, `state`.

## question — `question/createToBid`, `question/updateByBidAndOid`, `question/addImageByBidAndOid`

Společné: `type` **T01–T09** (povinné při create), `name` (LSI, povinné), `instruction` (LSI), `task` (LSI uu5string ≤ 512 000), **`usageList` [{ oid, type: lesson\|test }] (1..128)**, `timeLimit` (1–2000 s), `successFeedback`, `errorFeedback`, `resultFeedback` (LSI), `hiddenQuestion`, `layout` (any), `studyMaterial` (LSI uri), `responsiblePerson`, `isForCompetition` (nelze s `hiddenQuestion`).

| Typ | Popis | Specifická pole |
|---|---|---|
| T01 | volba do mezery (`task` obsahuje `$1`) | `answerList` LSI[2..5] — **první = správná**; `answersInOneColumn` |
| T02 | radiobutton, text | `answerList` LSI[2..5] — první = správná; `answersInOneColumn` |
| T03 | checkbox, text | `answerList` LSI[2..5]; `correctAnswerIndexList` int[0..5]; `answersInOneColumn`; `answerIsMandatory` |
| T04 | radiobutton, obrázky | `answerList` [{ `imageOid`: LSI id, `desc`: LSI uu5String(16000) }][2..5] — první = správná; `fillImages` |
| T05 | checkbox, obrázky | jako T04 + `correctAnswerIndexList` int[1..5] |
| T06 | páry / trojice | `answerList` LSI[2\|3][2..5] (všechny řádky stejné délky); `groupAnswers` |
| T07 | pořadí | `answerList` LSI[2..10] ve správném pořadí, bez `horizontal` nejvýš 5 (`answerListOverflow`, `T07_MAX_VERTICAL`); `horizontal`; `labelAnswers` noLabels\|numbers\|letters |
| T08 | ano / ne | `correctAnswer` bool; `answerType` text\|icon\|emoticon |
| T09 | více mezer (`task` s `$1..$n`) | `answerList` LSI[2..5][2..5] — pro každou mezeru možnosti, **první = správná**; `answersInOneColumn` |

Obrázky odpovědí T04/T05: `question/addImageByBidAndOid { bid, oid, image: binary, language, index 0–4, desc }` — obrázek je **per jazyk**.
**uuBml diagram** nemá vlastní typ — je to `UuBml.Draw.Diagram` v uu5stringu (`task`, odpovědi, kartička).

## test — `test/createToBid`, `test/updateByBidAndOid`

`name` (shortLsi, povinné), `desc`, `responsiblePerson`, `blockOid`, `category` (create: `checkpoint`\|`finalTest`; čtení: prerequisiteTest \| scanTest \| checkpoint \| finalExam \| null), `limitType` `testLimit`\|`questionLimit`, `displayActivityLog`, `hideTest`, `maxDuration` 60–18000 s, `wrongAnswersShare` 0–100, `minScoreToPass`, `minScoreToFullStar` 1–100, `shuffleRanges`, `maxQuestionNumber` 1–100, `evaluateRanges`,
**`priorityRanges`** [1..10] `{ label: LSI, startPoint: lessonOid, endPoint: lessonOid, priority 0–100, minScoreToPass, minScoreToFullStar, mandatoryQuestionList id[..10], questionList id[..10], shuffleQuestions, hiddenQuestionsShare 1–100 }` (povinné).

## Ověřeno na reálném kurzu (MongoDB Essentials, 2026-11-28)

- uuCourseKit UI volá čtení jako **GET s query**: `branch/load?id=<bid>`, `branch/loadStructure?id=<bid>`, `lesson/loadContentByBidAndOid?bid&oid`, `test/loadByBidAndOid?bid&oid&addQuestionsData=true`.
- Obrázky: `topic/ebc/file/getDataByBidAndOid?bid&oid&uuEbcData.fileOid=<imageOid>`, soubory lekce `lesson/ebc/collection/listFilesByBidAndOid?bid&oid&uuEbcData.collectionOid=…` → binárky jsou v uuEbc kolekcích entity (pattern `<entita>/ebc/...ByBidAndOid`).
- Nahrání souboru do kolekce entity (branchable brick): `<entita>/ebc/collection/createFileToBid` (multipart) s dtoIn `{ oid, bid, branchLockSecret?, uuEbcData: { collectionOid, name, data } }`, binárka jako pole `uuEbcData.data`; vrací kolekci a `createdFile` (jeho `oid` jde do textu jako `fileOid`). Obecný `…/ebc/collection/createFile` je jen pro simple/historizable bricky a `…createFileByBidAndOid` neexistuje.
- Mazání: entitu nejde uzavřít, dokud ji něco používá (`question/setStateClosedByBidAndOid/questionIsInUse` s `paramMap.usageList` [{ oid, type: "lesson" }], u testu `testIsUsed`). Studio proto maže v kolech: odmítnutou entitu zkusí znovu, až budou smazané ty, které ji používají.
- Nastavení kurzu je v `branch/load` → `data.branchConfig.data`; pořadí bloků se čte jako `blockList`, zkušební testy `trialTestsOrder`. Kartička v `lessonContentList` má `type: "knowledgeCard"` a `lessonList`. Podrobně viz `phase0-findings.md`.
- `topic.imageOid` (ne `image`) při čtení; `lesson.uuEccData` obsahuje `mainPageOid` a `pageList` (uuEcc stránka lekce).
- Texty mohou mít jen některé jazyky (`name: {en}`), prázdné řetězce i `null` hodnoty (`startDesc: {en: null}`).
- UI používá uu5 knihovnu **`uu-coursekitg02` (1.38.4)** — komponenty kurzu, kandidát na věrný náhled kartiček/otázek v aplikaci.

## uuCmd (103) — přehled pro aplikaci

| Entita | Čtení | Zápis |
|---|---|---|
| branch | `list`, `load`, `get`, `loadStructure` | `updateConfig`, `updateBasicInfo`, `update` |
| block / topic / lesson / knowledgeCard / question / test | `loadByBidAndOid`, `getByBidAndOid`, `listByBid`, `countByBid`, `listHistoryByBidAndOid` | `createToBid`, `updateByBidAndOid`, `setStateByBidAndOid`, `setStateClosedByBidAndOid`, `deleteByBidAndOid` |
| lesson | `loadContentByBidAndOid` | |
| question | | `addImageByBidAndOid` |
| test | `loadContentByBidAndOid` | |

Nepoužíváme: `uuCourseKit/batchImportData` (migrace z g01), student/evaluate příkazy, `sys/*` inicializace.
URL: `https://{gateway}/uu-coursekit-maing02/{awid}/{cmd}`, POST pro zápis, GET pro čtení; Bearer token s audience `baseUri`.

## Pořadí zápisu při publikaci (z referencí)

1. bloky (`topicOidList` později) → 2. témata (`lessonOidList` později) → 3. lekce (bez `itemList`) → 4. kartičky (`lessonOidList`) a otázky (`usageList`) → 5. obrázky (`addImageByBidAndOid`, `topic.image`) → 6. `lesson.itemList`, `topic.lessonOidList`, `block.topicOidList`, `branchConfig.blockList` → 7. testy (`priorityRanges` odkazují lekce a otázky) → 8. `finalTestOid`, `trialTestsOrder`.

## Testy ve Studiu (druhy a skryté otázky)

Ověřeno na kurzu IoT Essentials (2026-11-30): checkpoint bloku má `category: checkpoint`, `questionLimit`, 20 otázek, 40 min, `wrongAnswersShare` 30, splnění 60 %, výborně 90 %. Certifikační zkouška BIOT: `category: null`, `hideTest: true`, `limitType: testLimit`, `maxDuration: 900`, `maxQuestionNumber: 30`, `minScoreToPass: 1`, `shuffleRanges: true`, jeden rozsah přes celý kurz s `hiddenQuestionsShare: 30`. Skrytá otázka (`question.hiddenQuestion: true`) zůstává v `itemList` své lekce (tím patří do rozsahu testu), ale student ji v lekci nevidí; nejde kombinovat s `isForCompetition`.

Publikace: test se vytváří po lekcích a otázkách; `block.testOid` nového checkpointu se pošle druhým `block/updateByBidAndOid` po `test/createToBid`, `finalTestOid` a `trialTestsOrder` v `branch/updateConfig` na konci, až po mazání (pořadí bloků pak jmenuje jen bloky, které zůstávají). Test vytvořený s `category: finalTest` už závěrečným testem je: znovu ho poslat jako `finalTestOid` uuCourseKit odmítne (`branch/updateConfig/testIsUsed`). Úspěšná odpověď `question/updateByBidAndOid` nese v `uuAppErrorMap` i záznamy `identity`, `clientIdentity` a `applicationIdentity` bez typu: nejsou to chyby.
