# 12. Nastavení a aktualizace

## Nastavení

**Nastavení…** (⌘, v nabídce aplikace na macOS; na Windows a Linuxu **Soubor → Nastavení…**) obsahuje vše, co se nastavuje jednou pro celou aplikaci.

### Vzhled

- **Jazyk aplikace**: čeština nebo angličtina pro nabídky, dialogy a texty aplikace. Obsah kurzu se nemění. Okno se po změně znovu načte. (Jazyk, ve kterém upravujete kurz, je [jazyk úprav](03-course-screen.md#jazyk-úprav).)
- **Motiv**: **Světlý**, **Tmavý** nebo **Podle systému**.
- **Efekt skla**: průsvitné rozmazané plochy jako v macOS. Vypne se, když je v systému zapnuté Omezit průhlednost. Jen v macOS.

### AI agenti

- **Claude Code a pluginy**: **Otevřít** ukáže, co je nainstalované a přihlášené, pluginy aplikace a jejich stav (✓ v pořádku, ⚠ vypnutý nebo potřebuje aktualizaci, ✕ chybí; povinný nebo doporučený). Odtud se přihlásíte, nainstalujete pluginy a zkontrolujete a nainstalujete jejich aktualizace.
- **Codex a pluginy**: totéž pro Codex; stejné pluginy se instalují do Codexu.
- **Přístup do uuCodebase**: když nějaký plugin chybí (a kdykoli tlačítkem **Přístup do uuCodebase** v dialogu), oba dialogy ukážou, jestli funguje přístup k uuCodebase, odkud se pluginy stahují. Postupně: git, klíč SSH (bez hesla nebo načtený v ssh-agentu – agent se na heslo zeptat neumí), ověřený server uuCodebase a přístup ke každému repozitáři. Kdo klíč SSH ještě nemá, vytvoří ho tlačítkem **Vytvořit SSH klíč** (ed25519, nikdy nepřepíše existující klíč): heslo je nepovinné, ale uuCodebase doporučuje aspoň 12 znaků. Klíč s heslem aplikace načte do ssh-agenta (na macOS i do Klíčenky). Veřejnou část zkopíruje do schránky a tlačítkem **Uložit do uuCodebase** ji uloží do uuCodebase s vaším přihlášením Plus4U (uuCodebase si pamatuje jeden klíč na uživatele, takže nahradí ten předchozí; aplikace se před tím zeptá). Stejné tlačítko je i u repozitáře, kam vás uuCodebase nepustí. Ruční postup (kopírování klíče, příkazy do terminálu, návody uuCodebase) je sbalený pod **Nastavit ručně**. Když je vše v pořádku, sekce ukáže jen jeden řádek. U každého kroku je, co udělat: příkaz ke zkopírování, **Kopírovat veřejný klíč**, **Otevřít uuCodebase** (stránka Home, kam se veřejný klíč ukládá) nebo **Ověřit a důvěřovat** (aplikace porovná klíč serveru s oficiálním otiskem z návodu uuCodebase a teprve pak ho uloží do `~/.ssh/known_hosts`). Dole jsou odkazy na návod ke klíči SSH a na příručku uuCodebase.
- **Výchozí model**: model, se kterým začíná chat, věcná revize a kontrola pokrytí testy, když otevřete okno. U jednotlivého požadavku ho můžete změnit. Volba **Naposledy použitý** nechá každé místo začít modelem, který jste v něm použili naposledy.

Viz také [Začínáme](01-getting-started.md#první-spuštění).

### Integrace

- **Generování obrázků**: **Nastavit** zapne generování, vybere službu (OpenAI nebo Google), uloží její klíč a vybere model (viz [Grafika](10-graphics.md#generování-obrázků)). Řádek ukazuje stav: zapnuto, bez klíče, vypnuto. **Odstranit uložený klíč** klíč smaže.

**Esc** zavře dialog.

## Aktualizace

Aplikace při startu a pak průběžně (novou verzi aplikace každou půlhodinu, pluginy každých 6 hodin) zjišťuje, zda je k dispozici:

- **novější verze aplikace**: pruh *Je k dispozici verze X* s tlačítky **Aktualizovat** (stáhne, nainstaluje a restartuje), **Novinky** (poznámky k vydání na GitHubu) a **Později**,
- **novější pluginy** Claude Code nebo Codexu: pruh *Aktualizace pluginů: …* s **Aktualizovat** a **Později**. Pluginy platí od příští zprávy agentovi.

Pruhy se ukazují v přehledu kurzů a v chatu. **Později** nabídku schová, dokud nepřijde novější.

Ručně zkontrolujete aktualizace přes **Nápověda → Zkontrolovat aktualizace…** (na macOS také v nabídce aplikace). Aplikace řekne, zda je aktuální, a zkontroluje i pluginy.

Aktualizace aplikace nahradí kopii ve složce Aplikace a nepotřebuje znovu příkaz `xattr`. Spustíte-li aplikaci přímo ze staženého obrazu nebo ze složky, kam nemůže zapisovat, řekne, že se tu sama aktualizovat neumí; přesuňte ji do složky Aplikace.
