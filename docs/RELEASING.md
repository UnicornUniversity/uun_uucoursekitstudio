# Sestavení a vydání

Požadavky: Node 22, vedle tohoto repa naklonované jádro `../uun_uustudio` (lokální závislost `@uun/uustudio-core`). Na cílovém počítači nainstalovaný a přihlášený Claude Code (případně Codex): aplikace používá jejich přihlášení k předplatnému.

## Sestavení (ve složce `uun_uucoursekitstudio_desktopg01`)

| Cíl | Příkaz | Výstup v `dist/` |
| --- | --- | --- |
| macOS (Apple Silicon) | `npm run dist:mac` | `uuCourseKit-Studio-<ver>-arm64.dmg` + `.zip` |
| macOS (Intel) | `npm run dist:mac:x64` | `…-x64.dmg` + `.zip` |
| Windows x64 | `npm run dist:win` | `…-x64.exe` (NSIS) |
| Linux x64 | `npm run dist:linux` | `…-x86_64.AppImage` |
| Jen rozbalená app | `npm run pack` | `dist/<platforma>-unpacked` |

Každý příkaz nejdřív sestaví okno aplikace (`vite build`). Bez podpisového certifikátu přidejte `CSC_IDENTITY_AUTO_DISCOVERY=false`; aplikace dostane ad-hoc podpis (`build/adhocSign.cjs`), jako uu5Mock Studio.
Ikona: `build/icon.svg` → `npm run icon` (vygeneruje `build/icon.png`).

Z balíčku se vynechávají nativní binárky `@anthropic-ai/claude-agent-sdk-*` (~240 MB): aplikace spouští Claude Code uživatele.

## Nepodepsaná aplikace na macOS

Gatekeeper nenotarizovanou aplikaci po stažení zablokuje. Jednorázově po přetažení do Aplikací:

    xattr -dr com.apple.quarantine "/Applications/uuCourseKit Studio.app"

Podpis a notarizace: `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` (zapíná notarizaci).

## Kontrola aktualizací

Zabalená aplikace se po startu zeptá na nejnovější release na GitHubu (`UnicornUniversity/uun_uucoursekitstudio`). Je-li novější, na úvodní obrazovce se ukáže pruh *Je k dispozici verze X* (Stáhnout · Poznámky · Později). Otevírají se jen stránky a soubory tohoto repozitáře.

## Vydání

1. Zvyšte verzi: `npm version <verze> --no-git-tag-version` (ve složce aplikace), poznámky do `docs/release-notes/<verze>.md`, commit a push (`origin` i `github`).
2. Sestavte instalátory (`npm run dist:mac` …).
3. Vytvořte release na GitHubu s instalátory:

       gh release create v<verze> --repo UnicornUniversity/uun_uucoursekitstudio \
         --title "uuCourseKit Studio <verze>" --notes-file docs/release-notes/<verze>.md \
         uun_uucoursekitstudio_desktopg01/dist/uuCourseKit-Studio-<verze>-*.dmg \
         uun_uucoursekitstudio_desktopg01/dist/uuCourseKit-Studio-<verze>-*.zip

## Stav ověření

macOS arm64: sestavení, spuštění zabalené aplikace, nalezení Claude Code a Codexu, kurz, editor, chat, kontrola aktualizací. Windows a Linux se sestavují, ale nebyly spuštěny.
