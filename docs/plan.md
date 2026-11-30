# uuCourseKit Studio — návrh desktopové aplikace pro tvorbu kurzů v uuCourseKitg02

## Context

Autoři kurzů v uuCourseKitg02 tvoří obsah ručně v prohlížeči: strukturu blok → téma → lekce, znalostní kartičky, otázky (T01–T09, některé s `UuBml.Draw.Diagram` v uu5stringu), testy, vícejazyčné texty, nastavení kurzu a grafiku. Cílem je desktopová multiplatformní aplikace po vzoru **uu5MockStudio**, kde autor s LLM agentem (Claude / Codex přes vlastní subscription) navrhuje strukturu i obsah nad zdrojovými materiály, drží kurz offline ve verzích a změny publikuje zpět.

Vstup: `https://uuapp.plus4u.net/uu-coursekit-maing02/<awid>/<route>?bid=<branchId>` → `baseUri = …/uu-coursekit-maing02/<awid>`, `bid` = větev.

**Rozhodnutí uživatele:** sdílený balíček s uu5MockStudio · renderer jako uu5g05 (React) aplikace · verze = snapshoty (bez git) · MVP = čtení + editace + publikace.

## Před začátkem

### Repozitáře (stav k 2026-11-28)
Dvě samostatná git repa vedle MockStudia (konvence vendora `uun`, generace `g01`):
```
/Users/marekberanek/Documents/Development/Misc/
  uun_uustudio/                          ← repo 1: sdílený základ
    uun_uustudio_coreg01/                ← npm balíček @uun/uustudio-core
  uun_uucoursekitstudio/                 ← repo 2: uuCourseKit Studio
    uun_uucoursekitstudio_desktopg01/    ← Electron aplikace
    docs/                                ← plan.md, coursekit-model.md
  uun_uu5mockstudio/                     ← beze změny; na core přejde po MVP
```
Remoty `uun_uucoursekitstudio`: `origin` = uucodebase (`ssh://…/uun_uucoursekitstudio.git`, vývoj), `github` = https://github.com/UnicornUniversity/uun_uucoursekitstudio (**vydané verze** — GitHub Releases s instalátory mac/win/linux a zdroj pro self-update, stejně jako MockStudio `githubUpdates.mjs` / `selfUpdate.mjs`). Core `uun_uustudio` je jen na uucodebase.

Aplikace závisí na core přes `"@uun/uustudio-core": "file:../../uun_uustudio/uun_uustudio_coreg01"` (lokální vývoj); po založení vzdálených rep se přepne na git závislost (`git+<URL>#<tag>`) nebo privátní npm registry. MockStudio se nemění — moduly do core se kopírují s odkazem na zdroj.

### Co musíte udělat vy
1. **Git repa:** založit dvě prázdná repa (bez README/licence) — `uun_uustudio` a `uun_uucoursekitstudio` — a poslat URL (nebo nechat založit přes `gh repo create`). Pro každé pak:
   ```bash
   git remote add origin <URL>
   ```
   ```bash
   git push -u origin main
   ```
**Rozhodnuto 2026-11-28:** OIDC klient zatím stejný jako uu5MockStudio (klient Plus4U MCP proxy, konfigurace jen v core `uun_uustudio`, ne v repu aplikace); vlastní klient později. Testovací kurz pro zápis: `https://uuapp.plus4u.net/uu-coursekit-maing02/b8f667b40a6134f85ba3b9d4bddc916f/courseMenu?bid=6b0551d16f27388da5d2053c` (větev `6b0551d16f27388da5d2053c`).

2. **Testovací kurz:** určit kurz + `bid`, kam smím zapisovat (publish) — ideálně kopie/vedlejší větev, ne produkční `685d114817a7e80214fa12d1`. Pro čtení stačí ten produkční.
3. **OIDC client:** rozhodnout, zda zaregistrovat vlastní Plus4U OIDC client pro studia (doporučeno; dodáte client id), nebo zatím dočasně převzít řešení z MockStudia.
4. **Prostředí:** mít nainstalované a přihlášené `claude` (a volitelně `codex`) — už máte z MockStudia; Node ≥ 22.
5. **uubookkit MCP:** opravit HTTP 400 proxy (`/mcp` → uuBookKitMain → Reconnect, příp. skill `uubookkit-mcp-setup`) — aplikace i agent přes něj čtou zdrojové knihy. Dokumentaci zatím dočtu přes prohlížeč.

## Zjištění z aplikačního modelu (kniha 16dfe4bee7ab47278844623c16842cc1)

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

## Co převezmeme z uu5MockStudio

Repo `/Users/marekberanek/Documents/Development/Misc/uun_uu5mockstudio/uun_uu5mockstudio_desktopg01` (Electron 44, vanilla ESM, `node --test`, electron-builder mac/win/linux):

| Oblast | Moduly (`src/main`, `src/renderer`) |
|---|---|
| Agent core | `providers/events.mjs`, `claudeService.mjs` (Agent SDK, uživatelův `claude`, bez `ANTHROPIC_API_KEY`), `codexService.mjs` (`codex exec --json`), `claudeEnv.mjs`, `codexEnv.mjs`, `agents.mjs`, `chats.mjs`, `repo.mjs` (accessPolicy) |
| Plan mode | vyřazení Write/Edit + fenced JSON blok → editovatelná karta (`planTree.js`, `planCards.js`, `plans.mjs`) |
| Spotřeba / limity | `limits.mjs`, `renderer/limits.js`, `renderer/usage.js` |
| Plus4U | `plus4uOidc.mjs` + `plus4uAuth.mjs` (PKCE, `tokenFor(uri)`, safeStorage), `signInRelay.mjs`, `ebcClient.mjs` (uuCmd + multipart, uuEbc) |
| Zdroje | `docSources.mjs`, `docFetcher.mjs` (proxy `uu_aichat_mcputilityg01`), `pdfjs-dist` |
| Shell | `prerequisites.mjs`, `pluginUpdates.mjs`, `codexPlugins.mjs`, `cdnCache.mjs`, `mockServer.mjs`, `selfUpdate.mjs`, `studioBrowserMcp.mjs` + `studioBrowserHttp.mjs`, `generate_image` |
| uu5 znalosti | `uu5Docs.mjs`, `componentSnippets.mjs`, `uuBml.mjs`, `uuGdsIcons.mjs` |

Dluhy opravit při extrakci: hardcoded OIDC client secret (vlastní client), monolity `main.mjs`/`renderer.js`, neověřený Windows/Linux.

## Architektura

### Repozitáře
Viz Před začátkem. Níže `studio-core` = `uun_uustudio/uun_uustudio_coreg01`, `uucoursekitstudio` = `uun_uucoursekitstudio/uun_uucoursekitstudio_desktopg01`.
- `studio-core` — čisté ESM `.mjs` pro main process, bez UI: agent providers a služby (prompty a nástroje injektované), limity/usage, chats, Plus4U auth, generický `uuAppClient` + `uuEbcClient` (z `ebcClient`), docSources/docFetcher, prerequisites, cdnCache, selfUpdate, `createStudioMcp({tools})` (in-process + HTTP pro Codex).
- `uucoursekitstudio` — Electron aplikace.
- MockStudio přejde na `studio-core` ve 2. vlně (git/file dependency). GPL-3 + NOTICE převzít.

### `uucoursekitstudio`
- **main/**: IPC `guard()` + `preload.cjs`; moduly:
  - `courseUri.mjs` — parse/format uri + bid.
  - `courseKitClient.mjs` — typované obaly uuCmd výše (vše s `bid`), `branchLockSecretKey` pro dávky.
  - `courseModel/` — zod schémata dle zjištění výše (branchConfig, block, topic, lesson, knowledgeCard, question T01–T09 jako discriminated union, test, LSI `{[lang]: string}`), normalizace remote ↔ local (odstranění `sys`, `uuEbcData`… do `.studio/remote-meta`).
  - `courseStore.mjs` — disk I/O, watcher (změny od agenta → UI).
  - `snapshots.mjs` — snapshoty, entitní diff, selektivní obnova.
  - `sync/pull.mjs`, `sync/publish.mjs`.
  - `sources/` — import md/txt/html/docx (`mammoth`)/pdf, BookKit/MK přes docFetcher → md + index; pokrytí.
  - `courseMcp.mjs` — nástroje agenta.
  - `uu5String.mjs` — parse/validace uu5stringu (povolené komponenty, `$n` gapy u T01/T09 vs. počet `answerList`, platný uuBml JSON).
- **renderer/** — uu5g05 aplikace (Uu5Elements, Uu5Forms, Uu5Tiles, render Uu5String, `UuBml.Draw.Diagram`, `Uu5RichTextBricks`, `Uu5Bricks`). Knihovny přes **uu5loader + cdnCache** (offline), vlastní kód Vite (uu5 jako externals). Ověří spike 0.2.

### Lokální projekt
```
~/Documents/uuCourseKit Studio/<kurz>/
  course.json              # branchConfig (bez sys polí)
  rules.md / rules.json    # pravidla: cílovka (např. 10–11 let), jazyky, tón, obtížnost, preferované typy otázek
  blocks/<oid>.json, topics/<oid>.json  # pořadí ve stromu nesou reference: course.blockOidList → block.topicOidList → topic.lessonOidList (samostatný structure.json by data zdvojoval)
  lessons/<oid>.json       # lekce vč. itemList (pořadí kartiček a otázek)
  cards/<oid>.json         # knowledgeCard (sdílené mezi lekcemi přes lessonOidList)
  questions/<oid>.json     # question (sdílené přes usageList)
  tests/<oid>.json
  assets/ + assets.json    # obrázky ↔ uuEbc binárky (imageOid) a vlastník
  sources/ + sources.json  # materiály (orig + md), index, pokrytí lekcí
  .studio/
    remote.json            # baseUri, awid, bid, per-entita {oid, rev, commitTs} z posledního pull = base
    remote-meta/           # sys/uuEbcData/uuEccData pro publish
    state.json             # chaty
    snapshots/<ts>-<label>/  # kopie modelu + manifest (auto po pull / před publish; ručně)
```
Jedna entita = jeden soubor; nové entity mají `localId` do publikace, pak se přejmenují na `oid` a reference (`itemList`, `usageList`, `lessonOidList`, `blockOidList`, `priorityRanges`) se přepíší.

**Verze:** seznam snapshotů s popiskem, diff (snapshot↔snapshot / ↔ pracovní stav) po entitách a polích (LSI per jazyk), **selektivní obnova** entit. Bonus: pull z jiné `bid` do snapshotu → přenést vybrané entity do pracovního stavu = ruční „merge“ mezi větvemi uuCourseKit, který aplikace sama nenabízí.

### Sync
- **Pull:** `branch/load` (+ config) → `branch/loadStructure` → pro každou lekci `lesson/loadContentByBidAndOid` (kartičky + otázky), `test/listByBid` + `test/loadByBidAndOid`, binárky na vyžádání (cache). Normalizace, uložení, snapshot `pull-<ts>`, `remote.json`.
- **Publish:** 3-cestné porovnání (base = `remote.json`, local, aktuální remote dle `sys.rev`/`commitTs`): jen local → push · jen remote → nabídnout stažení · obojí → konflikt v UI (po polích). Plán operací (create/update/state/delete/upload/reorder) ukázaný jako diff k potvrzení; pořadí: bloky → témata → lekce (bez itemList) → kartičky/otázky (`usageList`) → obrázky (`addImageByBidAndOid`/uuEbc) → `itemList`/pořadí/`blockOidList` → testy (priorityRanges). Celé pod `branchLockSecretKey`, auto-snapshot předem, log a idempotentní pokračování po chybě. **Zapisuje jen aplikace, nikdy agent.**

### Agent
- `studio-core` providers, plan + agent mode, chaty per kurz, spotřeba tokenů a limity (5h / týden) v hlavičce chatu.
- System prompt: role spoluautora kurzu + `rules.md` + kontext výběru (lekce/otázka) + jazyky kurzu.
- In-process MCP `course-studio` (zápis jen lokálně, validace zod + `uu5String.mjs`, chyby vrací agentovi k opravě): `course_get`, `structure_get`, `structure_propose` (→ plan karta), `lesson_get`, `lesson_set_items`, `card_upsert`, `question_upsert` (union T01–T09), `test_get`/`test_upsert`, `sources_list`/`sources_search`/`sources_read`, `coverage_set`, `uu5_validate`, `uu5_components`, `uubml_validate`, `asset_generate` (fáze 2), `translate_entity` (fáze 2).
- Plan mode: fenced bloky `course-structure` a `lesson-content` → editovatelné karty (strom; seznam kartiček/otázek s typy) s **Použít**.
- Pluginy: nový **`uucoursekit`** (skills `course-authoring` — didaktika, přiměřenost věku, distraktory; `coursekit-model` — typy T01–T09, kartičky, testy, uu5string konvence `Uu5Bricks.Section` + `Uu5RichTextBricks.Block`) + stávající `uu5bricks`, `uu5-development`, `uu-uubml-diagram`, `uubookkit`, `uumanagementkit` (instalace přes `prerequisites.mjs`); katalog komponent přes `uuComponentCatalogue` MCP s fallbackem `uu5Docs.mjs`.

### UI
- Horní lišta: kurz (název, bid, stav větve), sync (pull / publish / konflikty), účet.
- Vlevo: strom blok → téma → lekce s odznaky (kartičky/otázky, chybějící překlady, pokrytí zdroji), drag & drop pořadí.
- Střed (záložky): Nastavení kurzu (branchConfig: texty, autoři, jazyky, typ struktury, aktivity, uuFls, pozadí) · Pravidla · Lekce (itemList, editor kartičky task/solution, editor otázky dle typu, uu5string editor + živý náhled, uuBml vložení uu5stringu + náhled) · Testy · Zdroje · Pokrytí (lekce × zdroj) · Verze · Publikace.
- Vpravo: chat dock (plan/agent, model, tokeny, limity).

## Fáze

**0 – Spiky:** 0.1 dočíst zbylé stránky (block, topic, update dtoIn, addImage, updateConfig, binary store) → `docs/coursekit-model.md` + zod. 0.2 Electron + uu5loader + Uu5String + `UuBml.Draw.Diagram` (zjistit, zda jde editační režim mimo uuEcc) + Vite. 0.3 Login → `tokenFor(baseUri)` → `branch/loadStructure` + `lesson/loadContentByBidAndOid` na kurzu `3400c0227592a9bf2365ba36907f22e3`, `bid=685d114817a7e80214fa12d1`.
**1 – `studio-core`:** extrakce, převzaté testy. ✅ 2026-11-28 — core 0.1.0: agenti (`ClaudeAgent`, `CodexAgent` s `turn()` od aplikace), limity/tokeny, chaty, Plus4U přihlášení, uuApp klient, setup pluginů (`setPrerequisiteDefaults`), CDN cache, aktualizace (`setGithubRepo`), MCP přes HTTP; 126 testů. OIDC klient zatím jako MockStudio. **Zdroje (`docSources`/`docFetcher`) přesunuty do fáze 4** — v MockStudiu jsou provázané se sitemapou a stahováním webů.
**2 – Shell + data:** app, login, propojení kurzu, pull, lokální model, snapshoty + diff. ✅ 2026-11-28 — Electron okno (app://, uu5loader produkce), vzhled převzatý z uu5MockStudia (vendor/mockstudio-*.css: dashboard, účet s fotkou, dialogy, toast, sklo, světlý/tmavý/auto), přihlášení Plus4U, propojení kurzu, pull ověřen na MongoDB Essentials (13 lekcí, 48 kartiček, 142 otázek, 15 testů) a na prázdném testovacím kurzu, verze s porovnáním a obnovou. Ladění: STUDIO_SCRIPT (skript po načtení okna), STUDIO_PROJECTS_DIR.
**3 – Editory:** strom, nastavení kurzu, pravidla, lekce, kartičky, otázky T01–T09 (formuláře ze schématu + uu5string editor s náhledem), uuBml náhled, testy. ✅ 2026-11-28 — operace nad modelem s hlídáním odkazů (courseModel/edit.mjs, `course:mutate`), editory všech entit s konceptem a ⌘S, uu5string zdroj + živý náhled, vícejazyčné úpravy (přepínač jazyka), vkládání a úprava uuBml diagramu (editor UuBml.Draw.Diagram v aplikaci), obsah lekce (pořadí, přidání kartiček a otázek všech typů, sdílené položky), testy s rozsahy. Navíc: ikona aplikace v rodině uu5MockStudia (build/icon.svg), dlaždice kurzů podle Visual settings (logo z `sys/uuAppWorkspace/productInfo/getLogo`, ukládáno při stažení). Obrázky odpovědí T04/T05 se nahrávají až při publikaci (fáze 5).
**4 – Agent:** chat, plan/agent, MCP `course-studio`, plugin `uucoursekit`, zdroje (soubory + BookKit/MK), pokrytí a `studyMaterial` odkazy. ✅ 2026-11-28 — chat ve vzhledu uu5MockStudia (Agent/Plán, Eco, model Claude/Codex, limity, tokeny, historie konverzací, nabídka dalšího kroku), MCP `course-studio` (18 nástrojů nad stejnými operacemi a validací jako editory; v Plánu jen čtení), instrukce s modelem uuCourseKit, pravidly kurzu a kontextem otevřené položky, zdroje (md/txt/html/docx, odkazy uuBookKit/uuManagementKit/web) a matice pokrytí. Ověřeno skutečným během Claude (přidání otázky T08). Znalosti modelu jsou zatím v instrukcích; samostatný plugin `uucoursekit` a PDF zdroje později.
**5 – Publish:** 3-cestné porovnání, konflikty, plán operací, obrázky. → **konec MVP** ✅ 2026-11-28 — porovnání base/lokálně/uuCourseKit (vytvořit, upravit, smazat, příchozí, konflikt), řešení konfliktů (moje / z uuCourseKit), plán uuCmd ve správném pořadí s přemapováním local:* → oid, nastavení stavů, mazání = uzavřít + smazat, verze „Před publikací“, po úspěchu nové stažení, po chybě navázání. Ověřeno na testovacím kurzu (16 operací: blok, téma, lekce, kartička, T02, T08, pořadí, nastavení kurzu). Obrázky odpovědí T04/T05: výběr v editoru (assets/), nahrání `question/addImageByBidAndOid` (multipart, pole `image`) po vytvoření/úpravě otázky, náhled obrázků z uuCourseKit (`question/ebc/file/getDataByBidAndOid`, cache .studio/images) — ověřeno na testovacím kurzu. Zatím bez obrázku tématu a bez `branchLockSecretKey`.
**Po MVP:** vícejazyčnost a překlad (side-by-side, chybějící jazyky z `languages`), generování grafiky (obrázek tématu, obrázky do T04/T05 a kartiček), interaktivní uuBml editor, přenos entit mezi větvemi, MockStudio na `studio-core`.

## Ověření
- `node --test`: `courseUri`, zod pro T01–T09 (gapy vs. odpovědi), normalizace, snapshot diff, 3-cestné porovnání, sestavení a pořadí plánu publikace, přepis `localId` → `oid` v referencích.
- Round-trip: pull reálného kurzu → beze změn → publish musí dát **prázdný plán**.
- Zápisy jen na vyhrazeném testovacím kurzu/větvi; ověřit v uuCourseKit UI (lekce, pořadí itemList, obrázky T04).
- E2E ručně: nový projekt → docx + BookKit kniha → agent (plan) navrhne strukturu → Použít → agent vygeneruje lekci (kartičky + T02, T03, T09 a otázka s uuBml) → náhled → snapshot → publish.
- macOS arm64 + aspoň jeden běh na Windows.

## Fáze: Testy, kontrola kurzu a přehled (2026-11-30)

- **Testy v kurzu** (`courseModel/testKinds.mjs`, `testCheck.mjs`, `edit.mjs`): druhy checkpoint (`block.testOid`), závěrečný test (`course.finalTestOid`), zkušební test (`trialTestsOrder`) a zkouška (`hideTest`, `limitType: testLimit`, `hiddenQuestionsShare`) s předvolbami podle kurzu IoT Essentials a zkoušky BIOT; rozsahy po tématech (`autoRanges`), skryté otázky (`setHidden`). Validace: součet podílů 100 %, dostatek viditelných i skrytých otázek v rozsahu (`ceil(N × p/100)`, z toho `ceil(… × h/100)` skrytých), skryté otázky, které žádný test nepoužije, blok bez checkpointu. Editor testu (`TestEditor`, `TestRangesEditor.jsx`), testy ve stromu, agentní nástroje `test_*` a `question_set_hidden`, testy a skryté otázky v plánu kurzu. Publikace napojí `block.testOid` až po vytvoření checkpointu.
- **Přehled** (`courseModel/stats.mjs`, `OverviewDashboard.jsx`, `CoverageMatrix.jsx`): dlaždice, obsah po tématech (kartičky / viditelné / skryté), typy otázek, stavy, testy s očekávaným počtem otázek na téma a mapa pokrytí lekce × testy (odhad podílu lekce v testu; materiály lekcí a z čeho test zkouší; barvení podle nálezů revize nebo úspěšnosti persony).
- **Kontrola** (záložka, `audit.mjs`, `auditRunner.mjs`, `auditHeuristics.mjs`, `auditPrompt.mjs`, `AuditView.jsx`, `.studio/audit.json`, `.studio/personas.json`): věcná revize po lekcích (agent bez zapisovacích nástrojů, ověření proti materiálům a u sporných tvrzení na webu se zdroji; návrh opravy validovaný proti modelu, autor ho přijme – vratně přes ⌘Z – nebo zamítne; nález zastará, když se položka změní), automatické kontroly bez modelu (duplicity, nejdelší správná odpověď, „všechny uvedené“, prázdný rub kartičky…), test personou (odpovědi naslepo před a po studiu kartiček, správnost podle klíče v kódu, hodnotitel Bloom + obtížnost 1–5, nálezy příliš snadné / těžké / nejednoznačné, simulace testů 400 losováními).
