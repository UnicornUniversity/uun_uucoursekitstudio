# 4. Úpravy obsahu

Všechno, co agent umí vytvořit, můžete upravit i sami. Editor otevřete kliknutím na položku ve stromu kurzu.

## Jak editory fungují

- Editor upravuje **koncept** a ukládá ho celý najednou: **Uložit (⌘S)**. **Zahodit změny** vrátí uložený stav.
- Texty upravujete v [jazyce úprav](03-course-screen.md#jazyk-úprav). **Jiné jazyky** u pole ukáže, co je v ostatních jazycích.
- Když položka neodpovídá datovému modelu uuCourseKit, editor ukáže u pole chybu (*Neodpovídá datovému modelu uuCourseKit*). Položka se přesto uloží jako rozpracovaná; publikovat půjde po opravě.
- Každou uloženou změnu, přesun i smazání vrátíte **⌘Z** mimo textové pole ([Vracení změn](11-versions-and-publishing.md#vracení-změn)).
- Uložená změna je jen v počítači; do uuCourseKit se dostane [publikací](11-versions-and-publishing.md#publikace).

### Formátované texty

Delší texty (zadání, řešení, popisy) jsou uu5string, formát obsahu uuCourseKit. Pole má tři pohledy:

- **Vizuálně**: editor sekce stejný jako v uuCourseKit. Ukáže celý text i s komponentami (sekce, diagram uuBml, ukázka kódu, obrázek). Kliknutím na blok textu ho upravujete na místě s lištou formátování (velikost písma, tučné písmo, seznamy, odkazy, kód),
- **Zdroj**: zdrojový uu5string vedle živého náhledu,
- **Náhled**: text tak, jak ho ukáže uuCourseKit.

Editor sekce předá úpravu bloku, až z něj kliknete jinam. Uložení (⌘S), přepnutí pohledu i přechod na jinou položku nebo záložku úpravy nejdřív dokončí, takže se nic neztratí. Výběr nové komponenty (**Vyberte komponentu**) potřebuje přihlášení k uuCourseKit a ve Studiu zatím nefunguje: obrázek a diagram vložíte tlačítky na liště pole, ostatní komponenty v pohledu **Zdroj**. Zadání otázek s mezerami (T01, T09) a zdroje kurzu mají jednodušší editor textu; uu5string v náhledu zobrazíte tlačítkem **</>** v rohu (objeví se po najetí myší). Agent kreslí diagramy uuBml sám: napíše je jako Mermaid a Studio je rozvrhne a vloží do textu. Tlačítkem na liště vložíte **prázdný diagram uuBml** a **Upravit diagram** otevře editor diagramu přes celé okno. Diagram uložený v jeho editoru (**Save & Close** nebo **Upravit diagram**) uloží celou kartičku nebo otázku hned, tlačítko **Uložit** nad ní už mačkat nemusíte. Úpravy textu dál ukládáte sami. Krátké texty (odpovědi) mají vložený editor s přepínačem **Upravit zdroj** / **Upravit vizuálně**.

**Obrázek** na liště vloží obrázek ze souboru (PNG, JPEG, GIF, WebP, SVG do 10 MB) jako `Uu5ImagingBricks.Image`, stejně jako ho vkládá uuCourseKit. Do publikace leží v kurzu (`assets/…`); při publikaci se nahraje do úložiště příloh kartičky, otázky nebo lekce v uuCourseKit a adresa v textu se přepíše. Obrázky, které už v uuCourseKit jsou, Studio v náhledu zobrazí (stáhne je s vaším přihlášením). Odpovědi mají vedle editoru tlačítka pro obrázek a diagram uuBml. Obrázky v textech nastavení kurzu se nenahrají – kurz nemá vlastní úložiště příloh.

## Nastavení kurzu

**Nastavení kurzu** (nahoře ve stromu) obsahuje: **Název kurzu**, **Titulek**, **Popis**, **Úvod**, **Jazyky kurzu** (1–10 jazyků, do kterých lze obsah překládat), **Publikované jazyky** (které uvidí studenti), **Primární jazyk**, **Typ struktury** (Uzavřená, Otevřená, Se zkratkami), nastavení procvičování (**Otázek v procvičování**, **Délka procvičování (s)**), hranice **Minimum ke splnění (%)**, **Minimum na plný počet hvězd (%)**, **Počet hvězd**, texty před lekcí a před testy a autory (**Hlavní autoři**, **Další autoři**, **Technologičtí autoři**). Autora přidáte tlačítkem **Přidat autora** a vyhledáte v Plus4U People (jméno a uuIdentity se vyplní samy). V nastavení je také přehled **Testy kurzu** (viz [Testy](05-tests.md)).

**Zdroje** jsou literatura a odkazy, ze kterých kurz vychází; v uuCourseKit je najdete v *Nastavení obsahu → Zdroje*. Jsou jeden text pro všechny jazyky kurzu. Stáhnou se s kurzem a publikují se s ostatními změnami (do jedné sekce Zdrojů; další sekce, které tam byly, jdou do koše). Vyplnit je můžete ručně, nebo požádejte agenta, ať je sestaví ze studijních materiálů kurzu.

## Bloky a témata

Editor bloku i tématu má **Název**, **Popis** a **Stav** a tlačítka **Přidat téma** (u bloku), **Přidat lekci** (u tématu), **Posunout nahoru**, **Posunout dolů** a **Smazat**. U bloku je místo pro **Checkpoint bloku** (test na konci bloku): buď otevře existující, nebo nabídne **Vytvořit checkpoint**. U tématu je **Obrázek tématu** (viz [Grafika](10-graphics.md)).

Nový blok přidáte ve stromu tlačítkem **Přidat blok**. Smazání bloku nebo tématu smaže i vše pod ním, včetně kartiček a otázek, které nepoužívá žádná jiná lekce. Vrátíte ho ⌘Z nebo z verze.

## Lekce

Editor lekce má nahoře **Obsah lekce**: seznam kartiček a otázek v pořadí, v jakém je student projde.

- **Přidat** ▾ nabídne **Kartička** (znalostní kartička: zadání a řešení k zapamatování) nebo **Otázka** jednoho z typů T01–T09.
- U položky jsou **Nahoru**, **Dolů**, **Upravit** a odebrání. Položka se štítkem **sdílená** je i v jiné lekci nebo testu: **Odebrat z lekce (zůstane v ostatních)**. Jinak volíte **Odebrat z lekce** nebo **Odebrat z lekce a smazat**. Štítek **k opravě** označuje položku, která neodpovídá datovému modelu.

Pod obsahem jsou pole lekce: **Název**, **Popis**, **Text na začátku lekce**, **Studijní materiál (odkaz)**, **Minimum ke splnění (%)**, **Minimum na plný počet hvězd (%)** a **Stav**.

## Znalostní kartičky

Kartička má **Název**, **Zadání (líc)**, **Řešení (rub)**, **Studijní materiál (odkaz)** a **Stav**. Student vidí líc, kartu otočí a přečte rub.

Hlavička editoru je pro každou položku stejná: nahoře cesta k položce, pod ní druh a název se stavem uložení vpravo a pod nimi nástroje položky. U kartičky a otázky je vpravo od cesty navigace: **Předchozí položka** (⌥↑), pozice (např. 3 / 10), která po kliknutí otevře seznam položek, a **Další položka** (⌥↓). Když je zapnutý filtr, je před šipkami jeho štítek. Šipky procházejí to, co ukazuje strom kurzu: bez filtru položky lekce. Filtr nad strukturou ve stromu (**Vše**, **Kartičky**, **Grafika**) nechá ve stromu jen kartičky, nebo kartičky a otázky s obrázkem či diagramem uuBml (i obrázkové odpovědi T04 a T05), a šipky pak jdou po nich přes celý kurz – tak projdete jen kartičky nebo zkontrolujete grafiku jednu po druhé. Počet u filtru říká, kolik takových položek kurz má. Filtr se pamatuje. Zpět na lekci vede předposlední krok cesty v hlavičce. Neuložené změny se při přechodu i při odchodu uloží. **Náhled** ukáže, jak položku uvidí student (i s neuloženými změnami); otázku si můžete **vyzkoušet jako student** a **Zkontrolovat** odpověď.

**Komentovat** otevře pod hlavičkou komentář pro agenta (jako v náhledu kurzu, i s rychlými volbami jako *Chybná správná odpověď* nebo *Nejasné zadání*). Stejné tlačítko má i editor lekce, tématu a bloku. Enter ho uloží; pošle se agentovi s příští zprávou v chatu a ve stromu kurzu je u položky 💬.

## Otázky

| Typ | Název | Co student dělá |
| --- | --- | --- |
| T01 | Výběr do mezery | doplní mezeru výběrem z možností |
| T02 | Jedna správná odpověď | vybere jednu odpověď |
| T03 | Více správných odpovědí | zaškrtne všechny správné |
| T04 | Jeden správný obrázek | vybere jeden obrázek |
| T05 | Více správných obrázků | vybere více obrázků |
| T06 | Páry / trojice | spojí dvojice nebo trojice |
| T07 | Seřazení | seřadí položky |
| T08 | Pravda / nepravda | rozhodne, zda tvrzení platí |
| T09 | Více mezer | doplní více mezer v textu |

Každá otázka má **Název**, **Instrukci**, **Zadání**, **Odpovědi**, **Zpětnou vazbu – správně**, **Zpětnou vazbu – špatně**, **Zpětnou vazbu ve výsledku**, **Studijní materiál (odkaz)**, **Časový limit (s)** a **Stav**. Odpovědi se liší podle typu:

- T01: v zadání napíšete `$1` na místo mezery; první možnost je správná. T09: mezery označíte `$1`, `$2`…; první možnost každé mezery je správná.
- T02, T03: seznam odpovědí se značkou **Správná**; u T03 také **Odpovědi v jednom sloupci**, **Odpověď je povinná**.
- T04, T05: obrázky odpovědí, každý zvlášť pro každý jazyk. **Vybrat obrázek** z disku nebo **Vygenerovat** podle popisu (OpenAI, viz [Grafika](10-graphics.md)). Nové obrázky se nahrají do uuCourseKit při publikaci.
- T06: **Páry** nebo **Trojice**; každý řádek je správná skupina, míchají se jen v rámci sloupců.
- T07: pořadí v seznamu je správné pořadí; **Vodorovně** (např. skládání věty) a **Označení položek**. Pod sebou uuCourseKit přijme nejvýš 5 položek, vodorovně až 10. Víc položek pod sebou editor ukáže jako chybu.
- T08: **Pravda** / **Nepravda** a **Vzhled odpovědí** (Text, Ikony, Emotikony).

Do zadání můžete vložit i diagram uuBml.

### Skryté otázky

Zaškrtnutím **Skrytá otázka (jen v testech)** otázku schováte před studenty v lekci; uvidí ji jen v testu, který má [podíl skrytých otázek](05-tests.md#rozsahy-lekcí). Ve stromu má ikonu přeškrtnutého oka. Skryté otázky se hodí pro zkoušky, aby student nedostal otázky, které zná z lekcí. **Soutěžní otázka** je další příznak uuCourseKit.

## Stavy položek

Každý blok, téma, lekce, kartička, otázka a test má stav (pole **Stav** v editoru, pravé tlačítko ve stromu). Více v kapitole [Stavy](09-states.md).
