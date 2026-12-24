# 1. Začínáme

## Co potřebujete

- **Mac** (podporované sestavení je pro macOS; verze pro Windows a Linux vznikají také, ale nejsou ověřené).
- **Claude Code** a účet Claude, případně **Codex** a účet ChatGPT. Aplikace nemá vlastního agenta: řídí *váš* Claude Code nebo Codex a spotřebovává vaše předplatné.
- **Pluginy** pro agenta: `uu5bricks` (povinný; obsah kurzu je uu5string s uu5 Bricks), `uu5-development` a z marketplace `uu-business-products-mp` pluginy `uu-uubml-diagram`, `uubookkit` a `uumanagementkit` (doporučené; diagramy uuBml a čtení knih uuBookKit a dokumentů uuManagementKit). Instalace pluginů potřebuje přístup k uuCodebase přes SSH.
- **Účet Plus4U** s přístupem ke kurzu v uuCourseKit (stažení a publikace kurzu, studijní materiály z Plus4U).
- Volitelně **API klíč OpenAI nebo Google (Gemini)** pro generování obrázků (viz [Grafika](10-graphics.md)).

## Instalace

1. Stáhněte `uuCourseKit-Studio-<verze>-arm64.dmg` z [posledního vydání](https://github.com/UnicornUniversity/uun_uucoursekitstudio/releases/latest) a přetáhněte **uuCourseKit Studio** do složky **Aplikace**.
2. Sestavení **nejsou notarizovaná Applem**, proto macOS staženou kopii zablokuje. Jednou otevřete **Terminál** a spusťte:

   ```bash
   xattr -dr com.apple.quarantine "/Applications/uuCourseKit Studio.app"
   ```

3. Spusťte aplikaci ze složky Aplikace.

Další aktualizace se instalují z aplikace samy (viz [Aktualizace](12-settings-and-updates.md#aktualizace)) a tento krok už nepotřebují.

## První spuštění

Po spuštění uvidíte **přehled kurzů** (zatím prázdný). Než začnete, zkontrolujte agenta:

1. Otevřete **Nastavení…** (⌘,) a v části **AI agenti** u **Claude Code a pluginy** klikněte na **Otevřít**.
2. Dialog ukáže, zda je Claude Code nainstalovaný a přihlášený a které pluginy chybějí:
   - není nainstalovaný: dialog ukáže příkaz pro instalaci (`curl -fsSL https://claude.ai/install.sh | bash`); po instalaci aplikaci spusťte znovu,
   - není přihlášený: **Přihlásit** otevře přihlášení v prohlížeči,
   - chybějí pluginy: **Nainstalovat pluginy**.
3. **Zkontrolovat aktualizace** zjistí novější verze pluginů a **Aktualizovat** je nainstaluje. Pluginy se nikdy neaktualizují potichu.

Používáte-li i Codex, stejný dialog najdete u **Codex a pluginy**; **Nainstalovat / aktualizovat pluginy** nainstaluje stejné pluginy do Codexu. Codex se přihlašuje příkazem `codex login` v Terminálu.

## Přihlášení do Plus4U

Vpravo nahoře je **tlačítko účtu**. Bez přihlášení ukazuje ikonu osoby; kliknutím (**Přihlásit do Plus4U**) se přihlásíte. Přihlášený účet ukazuje fotografii nebo iniciály a v nabídce jméno, uuIdentity a **Odhlásit se z Plus4U**. Když přihlášení vyprší (např. po spánku počítače), tlačítko to ukáže a jedním kliknutím se přihlásíte znovu.

Přihlášení se otevře ve vašem **webovém prohlížeči** (stejně jako u uuDevKit a pluginů Plus4U v Claude). Pokud jste v něm do Plus4U už přihlášení, projde bez psaní a prohlížeč jen ukáže *Přihlášeno do Plus4U*; záložku můžete zavřít. Jinak se přihlaste v prohlížeči (máte-li zapnuté MFA, potvrďte ho), aplikace pak pokračuje sama. Mezitím nahoře v aplikaci svítí lišta, že přihlášení čeká v prohlížeči: **Otevřít znovu** otevře stránku znovu (když jste záložku zavřeli), **Zrušit** přihlášení ukončí. Po přihlášení si aplikace přihlášení obnovuje sama, takže se prohlížeč dlouho znovu neotevře. Odhlášení v aplikaci vás neodhlásí z Plus4U v prohlížeči.

Bez přihlášení můžete s už staženým kurzem pracovat offline; pro stažení a publikaci se přihlásit musíte.

## Další kroky

1. [Přidejte kurz](02-linking-courses.md) z uuCourseKit, rovnou se stáhne.
2. Rozhlédněte se po [obrazovce kurzu](03-course-screen.md).
3. Napište agentovi, co má udělat ([Agent](06-agent.md)), nebo upravujte sami ([Úpravy obsahu](04-editing-content.md)).

Při prvním spuštění se sama otevře **úvodní prohlídka**: několik karet o tom, co aplikace umí (šipkami → a ← listujete, Esc ji zavře). Kdykoli ji znovu spustíte v menu **Nápověda → Úvodní prohlídka…**.

## Příručka v aplikaci

Tuto příručku otevřete z **Nápověda → Uživatelská příručka…** (⇧⌘/). Vlevo jsou kapitoly (otevřená ukazuje své oddíly) a pole **Hledat v nápovědě**: napište několik slov a zobrazí se oddíly, které je obsahují; Enter otevře první z nich a hledaná slova jsou zvýrazněná. Odkazy mezi kapitolami se otevírají ve stejném okně a **←** vrací zpět. **Esc** v poli hledání ho vymaže, jinak příručku zavře.
