# 2. Propojení a stažení kurzu

## Přehled kurzů

Po spuštění aplikace vidíte přehled **Kurzy**. Vlevo je značka aplikace, navigace **Všechny kurzy** a **Složka projektů** s tlačítkem **Zobrazit** (otevře ji ve Finderu). Vpravo jsou **Vaše kurzy**:

- **Hledat kurzy…** filtruje podle názvu projektu i kurzu,
- filtry **Všechny**, **Stažené** a **Nestažené**,
- přepínač **Mřížka** / **Seznam**.

Každý kurz má dlaždici (podle Visual settings kurzu v uuCourseKit, jinak první písmeno názvu), název projektu, název kurzu a štítek **staženo …** nebo **zatím nestaženo**. Kliknutím kurz otevřete.

Pod hlavičkou se mohou objevit pruhy s nabídkou aktualizace aplikace nebo pluginů (viz [Aktualizace](12-settings-and-updates.md#aktualizace)).

## Propojení kurzu

1. V uuCourseKit otevřete kurz a v prohlížeči zkopírujte jeho adresu. Musí obsahovat parametr **`?bid=`**: ten určuje **větev kurzu**, se kterou budete pracovat. Například `https://uuapp.plus4u.net/uu-coursekit-maing02/…/courseMenu?bid=…`.
2. V přehledu klikněte na **Propojit kurz** (nebo **Soubor → Propojit kurz…**, ⌘N).
3. Do pole **Adresa kurzu** vložte adresu. Jakmile je platná, aplikace načte z uuCourseKit název kurzu a větve (například *Kurz „IoT Essentials“, větev …*). Bez přihlášení do Plus4U se název nenačte; zadejte ho ručně.
4. **Název projektu** se vyplní názvem kurzu (u jiné větve než `master` i s názvem větve). Můžete ho přepsat.
5. Klikněte na **Propojit**. Kurz se objeví v přehledu a otevře se.

Adresa, která není kurz uuCourseKit g02 s `?bid=`, se nepřijme (*Adresa musí být kurz uuCourseKit g02 s parametrem ?bid= (větev).*).

## Stažení kurzu

Propojený kurz je zatím prázdný. Na obrazovce kurzu klikněte vpravo nahoře na **Stáhnout kurz** (musíte být přihlášení do Plus4U). Průběh ukazuje řádek pod hlavičkou: *Načítám větev*, *Načítám strukturu*, *Načítám lekce*, *Načítám testy*, *Ukládám*. Na konci aplikace oznámí, kolik lekcí, kartiček, otázek a testů stáhla.

Po stažení:

- se objeví **strom kurzu** a všechny záložky,
- vznikne verze **Stažení z uuCourseKit** (viz [Verze](11-versions-and-publishing.md#verze)),
- na záložce **Přehled** uvidíte, zda všechny položky odpovídají datovému modelu uuCourseKit. Položky, které mu neodpovídají, jsou vypsané.

Kurz je teď v počítači a můžete s ním pracovat i **offline**. Do uuCourseKit se nic nezapíše, dokud kurz nepublikujete.

## Znovu stáhnout

**Kurz → Stáhnout z uuCourseKit** (⇧⌘R) nebo v nabídce kurzu **Stáhnout znovu z uuCourseKit** načte aktuální stav větve. Pozor: stažení **přepíše** pracovní stav kurzu. Lokální změny se neztratí, uloží se do verze **Před stažením**, ze které je obnovíte. Pokud máte neodeslané změny, nejdřív je [publikujte](11-versions-and-publishing.md#publikace).

## Kde kurzy leží

Každý kurz je složka ve **složce projektů**, standardně `~/Documents/uuCourseKit Studio`. Ve složce kurzu je:

- `course.json` a složky `blocks`, `topics`, `lessons`, `cards`, `questions`, `tests` (jeden soubor JSON na položku),
- `rules.md` (pravidla kurzu), `sources/` (studijní materiály), `assets/` (nové obrázky),
- skrytá složka `.studio/` (propojení, stav posledního stažení, verze, chaty agenta, kontrola, revize).

Ve stejné složce projektů je i `GLOBAL_RULES.md`, pravidla pro všechny kurzy. Složku otevřete přes **Soubor → Zobrazit složku kurzů ve Finderu**, složku otevřeného kurzu přes **Soubor → Zobrazit kurz ve Finderu**.

## Přepínání kurzů

Na obrazovce kurzu je vlevo nahoře **přepínač kurzu** (název kurzu ▾). V jeho nabídce jsou akce otevřeného kurzu (viz [Obrazovka kurzu](03-course-screen.md#hlavička)) a pod nadpisem **Kurzy** seznam ostatních kurzů, **Všechny kurzy** a **Propojit kurz…**. Kurz otevřete také z **Soubor → Otevřít kurz**. Do přehledu se vrátíte přes **Soubor → Dashboard (všechny kurzy)** (⇧⌘D) nebo **Soubor → Zavřít kurz** (⇧⌘W).

## Pořadí kurzů

Kurzy na dashboardu seřadíte přetažením dlaždice (v seznamu řádku) před jinou nebo za ni; modrá čára ukazuje, kam kurz padne. Z klávesnice: na vybrané dlaždici ⌥ + šipka. Pořadí se uloží do složky projektů (soubor `.order.json`) a podle něj se řadí i menu Soubor › Otevřít kurz. Nově propojený kurz se objeví na začátku.
