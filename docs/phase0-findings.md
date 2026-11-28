# Fáze 0 — výsledky spiků (2026-11-28)

## 0.1 Dokumentace → model

- Kompletní datový model a uuCmd: [`coursekit-model.md`](coursekit-model.md).
- Zod schémata lokálního modelu: `uun_uucoursekitstudio_desktopg01/src/main/courseModel/schemas.mjs` (+ testy `test/schemas.test.mjs`): course (branchConfig), block, topic, lesson, knowledgeCard, question T01–T09 (discriminated union), test; kontrola limitů, `$n` mezer v T01/T09 per jazyk, indexů správných odpovědí, párů/trojic T06, jazyků kurzu, referencí `oid | local:<id>`. Neznámé atributy se zachovávají (loose objects).

## 0.2 Vykreslování uu5stringu a uuBml — `spikes/render/index.html`

**Výsledek: funguje bez vlastního rendereru.**

- Stránka s `uu5loaderg01` + konfigurací uu5g05 vykreslí uu5string přes `new Utils.Uu5String(str).toChildren()`.
- Obsah kartiček z uuCourseKit (`Uu5Bricks.Section` + `Uu5RichTextBricks.Block` s vnořeným uu5Stringem) se vykreslí po načtení `uu5bricksg01` 1.x a `uu5richtextg01-bricks` 3.x.
- **`UuBml.Draw.Diagram` si Uu5String dotáhne sám** z uuAppLibraryRegistry (knihovna `uu_bml_drawg04`, 1.16.13) — není potřeba nic registrovat. Totéž platí pro další neznámé komponenty v obsahu.
- **Editace uuBml mimo uuEcc funguje.** Komponenta je `withEditMode` (`editMode` static: `customEdit: true, lazy: true`). Vykreslení
  `<UuBml.Draw.Diagram value={json} editMode={{ edit: true, onChange() {}, onEditEnd(e) {} }} />`
  otevře plnohodnotný editor (paleta stencilů, Save / Save & Close). `onEditEnd` vrací `{ props: { value, zoom, simpleMode, fileOid, collectionOid, fileMts } }` → `value` se uloží zpět do uu5stringu (`<UuBml.Draw.Diagram value="<uu5json/>…"/>`). `onChange` je povinný (jinak chyba `onChange is not a function`).
- Varianta „vložit uu5string existujícího diagramu a zobrazit“ je tím pokrytá také.

**Dopady na architekturu**

- Renderer aplikace = uu5g05 stránka načítaná přes uu5loader (jako v MockStudiu). Náhled obsahu nepotřebuje vlastní parser — stačí `Utils.Uu5String`.
- `example-config.js` z CDN míří na **dev** prostředí (`uuapp-dev` registry, `cdng02-dev`). Aplikace musí mít vlastní konfiguraci uu5loaderu na **produkci** (`uuapp.plus4u.net` registry, `cdng02.plus4u.net`) — úkol do fáze 2.
- Vlastní skripty stránky přesměrovává konfigurace na `/public/0.0.0/…` → data do stránky předávat inline / přes IPC, ne jako `<script src>`.
- Pro věrný náhled „jak to uvidí student“ lze načíst `uu-coursekitg02` (1.38.4, knihovna UI uuCourseKit) — ověřit ve fázi 3.

## 0.3 Čtení reálného kurzu — `spikes/course-read/main.mjs`

**Výsledek: funguje.** Electron + přihlášení Plus4U (PKCE, okno aplikace) → token pro audience `baseUri` kurzu → GET uuCmd s Bearer tokenem. Kurz MongoDB Essentials (`bid=685d114817a7e80214fa12d1`): 1 blok, 4 témata, 13 lekcí, 15 testů; ze 3 lekcí 46 položek (10 kartiček, otázky T01 ×7, T02 ×14, T03 ×9, T06 ×2, T08 ×4).

**Validace proti schématům: 0 chyb** (bloky, témata, lekce, kartičky, otázky, testy i nastavení kurzu).

**Rozdíly čtení vs. zápis — řeší normalizace remote ↔ local (fáze 2):**

| Kde | Čtení (dtoOut) | Zápis (dtoIn) / lokální model |
|---|---|---|
| nastavení kurzu | `branch/load` → `data.branchConfig.data` | `branch/updateConfig` |
| pořadí bloků | `branchConfig.blockList` | `blockOidList` |
| zkušební testy | `branchConfig.trialTestsOrder` | `trialTestsOrder` (v knize schématu `trialTestOidList`) |
| kartička v obsahu lekce | `lessonContentList[]` s `type: "knowledgeCard"`, `lessonList` | `lessonOidList` |
| téma | `imageOid` | upload `image` |
| test v seznamu | navíc `testMenuOrder` | — |

Další poznatky: `taskLayout`/`solutionLayout` jsou v reálných datech `null`; texty mají běžně jen část jazyků; `test/listByBid` vrací `itemList` + `pageInfo` (stránkování); kategorie testů v datech `finalTest` a `null`.

Přihlášení je ve spiku převzaté z uu5MockStudia (importem, ne kopií) — používá klienta Plus4U MCP proxy. **Rozhodnutí o vlastním OIDC klientovi aplikace je stále otevřené.**

Předem ověřeno v prohlížeči (síťové požadavky UI uuCourseKit, kurz MongoDB Essentials):
čtení jako GET s query (`branch/load?id`, `branch/loadStructure?id`, `lesson/loadContentByBidAndOid?bid&oid`), obrázky přes `<entita>/ebc/file/getDataByBidAndOid`, struktura odpovídá schématům (oprava: téma má `imageOid`).
