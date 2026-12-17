# uuCourseKit Studio

@../uun_uustudio/docs/STUDIO_RULES.md

Pravidla výše platí pro celou rodinu studií. Níže jsou pravidla specifická pro tuto aplikaci.

- Toto je **referenční aplikace** obsahových studií. uuBookKit Studio (`../../uun_uubookkitstudio`) ji kopíruje. Změnu chování nebo obrazovky proto domysli i pro BookKit: přenes ji, nebo ji na konci navrhni k přenosu.
- **Aplikace:** `uun_uucoursekitstudio_desktopg01`.
- **Remotes:** `origin` = uuCodebase (vývoj), `github` = `UnicornUniversity/uun_uucoursekitstudio` (releasy, self-update). Push jde na oba.
- **Vývojářská příručka:** `uun_uucoursekitstudio_desktopg01/docs/dev/` (01 architektura, 02 main, 03 renderer + systém tlačítek, 04 kurz na disku, 06 agent, 07 kontrola, 08 IPC reference, 09 self-update, 10 build, 11 testy). Přečti relevantní kapitolu, než začneš měnit danou oblast, a když měníš chování, uprav ji.
- **Uživatelská nápověda:** `docs/user/cs` + `docs/user/en`. Je v aplikaci včetně vyhledávání, při viditelné změně ji uprav v obou jazycích.
- **Návrhy:** `docs/plan.md`, `docs/ux-navrh.md` (principy UX), `docs/coursekit-model.md`, `docs/superpowers/{specs,plans}/RRRR-MM-DD-<slug>.md`, `docs/RELEASING.md`, `docs/release-notes/`.

## Příkazy (ve složce aplikace)

```bash
npm test                 # node --test, bez Electronu
npm run build:renderer   # vite build okna
npm run dev              # build + spuštění se STUDIO_DEBUG=1
npm run dist:mac         # build-native --strict + arm64 dmg + zip
```

## Kde co je

- **Main:**
  - `api.mjs` (kanály, `MUTATIONS`, `inRoot`), `preload.cjs` (hlídá ho `test/preloadChannels.test.mjs`), `appConfig.mjs` (hlídá ho `test/core.test.mjs`).
  - Agent: `agentSession.mjs`, `agentPrompt.mjs`, `courseMcp.mjs` (server `course-studio`, `writeToolNames`), `turnCheck.mjs` (heuristiky z `auditHeuristics.mjs` + revize podle pravidel).
  - Kontrola (záložka Kontrola, samostatně od turnCheck): `audit.mjs`, `auditHeuristics.mjs`, `auditPrompt.mjs`, `auditRunner.mjs` (věcná revize, test personou).
  - Model a synchronizace: `courseModel/`, `sync/{pull,publish,publishLogo,selection}.mjs`, `courseKitClient.mjs`, `branchShare.mjs` (`ckstudio-data-<bid>`), `changePack.mjs`, `changes.mjs`, `backup.mjs` (`.ckbackup`).
- **Okno:** `src/renderer/src/`. `studioUi.jsx` (prefix `ckstudio.`), `chatProfile.js`, `CoursePlanStructure.jsx`, `tourCards.jsx`, `CourseScreen.jsx` (záložky).
- **Kurz na disku:** `course.json`, `blocks/ topics/ lessons/ cards/ questions/ tests/<oid>.json` (lokální id ukládá jako `local-<hex>.json`), `rules.md`, `assets/`, `sources/`, `.studio/`.

## Pravidla domény

- Klíč entity je `<kind>/<oid>`. Druhy jsou `course | block | topic | lesson | knowledgeCard | question | test`.
- Kontrola nikdy sama nemění kurz. Autor přijme návrh a ten se provede jako vratná `course:mutate`.
- Kartičky a otázky dostávají jednotné obalení uu5stringu (`Uu5Bricks.Section` …) už při vzniku, ne dodatečnou údržbou.
- Kontrolní body a závěrečná zkouška nejsou skryté. Používej existující zkratky (KC…), nevymýšlej nové.
- Nový nástroj agenta, mutace nebo nález má test (`agentTools`, `edit`, `turnCheck`, `audit`).
