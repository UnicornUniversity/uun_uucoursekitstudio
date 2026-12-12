# 2. Přidání a stažení kurzu

## Přehled kurzů

Po spuštění aplikace vidíte přehled **Kurzy**. Vlevo je značka aplikace, navigace **Všechny kurzy** a **Složka projektů** s tlačítkem **Zobrazit** (otevře ji ve Finderu). Vpravo jsou **Vaše kurzy**:

- **Hledat kurzy…** filtruje podle názvu projektu i kurzu,
- filtry **Všechny**, **Stažené** a **Nestažené**,
- přepínač **Mřížka** / **Seznam**.

Každý kurz má dlaždici (podle Visual settings kurzu v uuCourseKit, jinak první písmeno názvu), název projektu, název kurzu a štítek **staženo …** nebo **zatím nestaženo**. Kliknutím kurz otevřete.

Pod hlavičkou se mohou objevit pruhy s nabídkou aktualizace aplikace nebo pluginů (viz [Aktualizace](12-settings-and-updates.md#aktualizace)).

## Přidání kurzu

1. V uuCourseKit otevřete kurz a v prohlížeči zkopírujte jeho adresu. Musí obsahovat parametr **`?bid=`**: ten určuje **větev kurzu**, se kterou budete pracovat. Například `https://uuapp.plus4u.net/uu-coursekit-maing02/…/courseMenu?bid=…`. Přijme se i adresa stránky větve `https://uuapp.plus4u.net/uu-coursekit-maing02/…/branch?id=…`.
2. V přehledu klikněte na **Přidat kurz** (nebo **Soubor → Přidat kurz z uuCourseKit…**, ⌘N).
3. Do pole **Adresa kurzu** vložte adresu. Jakmile je platná, aplikace načte z uuCourseKit název kurzu a větve (například *Kurz „IoT Essentials“, větev …*). Bez přihlášení do Plus4U se název nenačte; zadejte ho ručně.
4. **Název projektu** se vyplní názvem kurzu (u jiné větve než `master` i s názvem větve). Můžete ho přepsat.
5. Klikněte na **Přidat a stáhnout**. Kurz se objeví v přehledu, otevře se a rovnou se stáhne (viz [Stažení kurzu](#stažení-kurzu)). Kurz zůstane propojený se svou větví v uuCourseKit: odtud se stahuje a tam se publikuje.

Adresa, která není kurz uuCourseKit g02 s `?bid=`, se nepřijme (*Adresa musí být kurz uuCourseKit g02 s parametrem ?bid= nebo stránka větve (branch?id=).*).

Každý kurz (větev) v uuCourseKit může být v aplikaci propojený jen jednou: dva kurzy propojené se stejným kurzem by se při publikaci navzájem přepisovaly. Když adresa vede na kurz, který v aplikaci už máte, dialog to řekne a kurz znovu nepřidá. Totéž platí pro import zálohy a pro **Propojit s uuCourseKit** u kurzu bez propojení.

## Stažení kurzu

Přidaný kurz se stáhne hned po přidání (musíte být přihlášení do Plus4U). Když přihlášení nejste nebo stažení selže, kurz zůstane prázdný: přihlaste se a na obrazovce kurzu klikněte vpravo nahoře na **Stáhnout kurz**. Průběh ukazuje řádek pod hlavičkou: *Načítám větev*, *Načítám strukturu*, *Načítám lekce*, *Načítám testy*, *Ukládám*. Na konci aplikace oznámí, kolik lekcí, kartiček, otázek a testů stáhla.

Po stažení:

- se objeví **strom kurzu** a všechny záložky,
- vznikne verze **Stažení z uuCourseKit** (viz [Verze](11-versions-and-publishing.md#verze)),
- na záložce **Přehled** uvidíte, zda všechny položky odpovídají datovému modelu uuCourseKit. Položky, které mu neodpovídají, jsou vypsané.

Kurz je teď v počítači a můžete s ním pracovat i **offline**. Do uuCourseKit se nic nezapíše, dokud kurz nepublikujete.

## Znovu stáhnout

Stažení spustíte tlačítkem **Stáhnout** v hlavičce (vedle **Publikovat**), kliknutím na **staženo …** v řádku s větví, zkratkou ⇧⌘R (**Kurz → Stáhnout z uuCourseKit**) nebo v nabídce kurzu položkou **Stáhnout znovu**. Načte aktuální stav větve.

- **Bez lokálních změn** se kurz stáhne hned.
- **S lokálními změnami** se aplikace nejdřív zeptá:
  - **Stáhnout a zachovat moje změny** převezme změny z uuCourseKit a vaše změny nechá připravené k publikaci. Pokud se položka od posledního stažení změnila u vás i v uuCourseKit, u každé zvolíte **Moje**, nebo **Z uuCourseKit** (případně **Vše moje** / **Vše z uuCourseKit**). Do uuCourseKit se nic nezapíše.
  - **Stáhnout a přepsat moje změny** udělá z kurzu přesnou kopii větve.

V obou případech se stav před stažením uloží do verze **Před stažením**, ze které ho obnovíte.

### Změny v uuCourseKit

Aplikace při otevření kurzu a pak každých 15 minut zjistí, jestli se kurz v uuCourseKit od posledního stažení změnil. Když ano, ukáže počet změn na tlačítku **Stáhnout** a v řádku s větví (**v uuCourseKit N nových změn**). Nic se přitom nestahuje: změny převezmete až stažením.

## Odebrání kurzu

Najeďte na dlaždici kurzu v přehledu a klikněte na ikonu koše. Kurz zmizí ze Studia a jeho složka se přesune do Koše, odkud ji můžete vrátit (pak se kurz v přehledu objeví znovu). Kurz v uuCourseKit zůstane, jak je, a můžete ho kdykoli propojit znovu. Má-li kurz nepublikované změny, dialog to řekne: po odebrání zůstanou jen ve složce v Koši. Kurz nejde odebrat, dokud na něm běží publikace, agent nebo kontrola.

## Kde kurzy leží

Každý kurz je složka ve **složce projektů**, standardně `~/Documents/uuCourseKit Studio`. Ve složce kurzu je:

- `course.json` a složky `blocks`, `topics`, `lessons`, `cards`, `questions`, `tests` (jeden soubor JSON na položku),
- `rules.md` (pravidla kurzu), `sources/` (studijní materiály), `assets/` (nové obrázky),
- skrytá složka `.studio/` (propojení, stav posledního stažení, verze, chaty agenta, kontrola, revize).

Ve stejné složce projektů je i `GLOBAL_RULES.md`, pravidla pro všechny kurzy. Složku otevřete přes **Soubor → Zobrazit složku kurzů ve Finderu**, složku otevřeného kurzu přes **Soubor → Zobrazit kurz ve Finderu**.

## Přepínání kurzů

Na obrazovce kurzu je vlevo nahoře **přepínač kurzu** (název kurzu ▾). V jeho nabídce jsou akce otevřeného kurzu (viz [Obrazovka kurzu](03-course-screen.md#hlavička)) a pod nadpisem **Kurzy** seznam ostatních kurzů, **Všechny kurzy** a **Přidat kurz**. Kurz otevřete také z **Soubor → Otevřít kurz**. Do přehledu se vrátíte přes **Soubor → Dashboard (všechny kurzy)** (⇧⌘D) nebo **Soubor → Zavřít kurz** (⇧⌘W).

## Pořadí kurzů

Kurzy na dashboardu seřadíte přetažením dlaždice (v seznamu řádku) před jinou nebo za ni; modrá čára ukazuje, kam kurz padne. Z klávesnice: na vybrané dlaždici ⌥ + šipka. Pořadí se uloží do složky projektů (soubor `.order.json`) a podle něj se řadí i menu Soubor › Otevřít kurz. Nově propojený kurz se objeví na začátku.
