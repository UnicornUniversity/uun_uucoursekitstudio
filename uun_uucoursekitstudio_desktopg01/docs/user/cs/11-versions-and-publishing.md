# 11. Verze a publikace

## Vracení změn

**⌘Z** mimo textové pole (nebo **Úpravy → Zpět**) vrátí poslední vaši změnu kurzu: uložení editoru, přesun, smazání, změnu stavu, přijatou opravu z kontroly. **⇧⌘Z** (**Úpravy → Znovu**) ji zopakuje. Aplikace vždy řekne, co vrátila (*Vráceno: …*).

- V textovém poli ⌘Z vrací psaní, ne změny kurzu.
- Historie platí pro otevřený kurz, dokud běží aplikace.
- Když agent nebo nové stažení mezitím změnili tytéž položky, vracení se zastaví, aby jejich změny nepřepsalo. Pak použijte [historii změn](#historie-změn) nebo [verze](#verze).

## Historie změn

Záložka **Historie** mezi pohledy kurzu (také **Kurz → Historie změn**, ⇧⌘H) ukazuje, **kdo, kdy a čím** kurz změnil. Přepínač nahoře přepíná mezi **Změny** (tento přehled) a **Verze** (uložené verze celého kurzu, viz níže). Číslo na záložce je počet nepublikovaných změn; odkaz **(historie)** u „lokální změny“ v hlavičce kurzu ji otevře rovnou s **Jen od poslední publikace**. V chatu je u kroků agenta, který kurz změnil, **Změny** (otevře záznam toho požadavku) a **Vrátit** (vrátí vše, co požadavek změnil). Historie se ukládá ke kurzu na disk, takže zůstane i po zavření aplikace. Zapisuje se do ní:

| Druh | Co |
| --- | --- |
| **Úprava** | vaše změny v editorech a ve stromu; opakovaná uložení téže položky během dvou minut jsou jeden záznam |
| **Agent** | všechny změny z jednoho požadavku na agenta jako jeden záznam, pojmenovaný podle požadavku |
| **Zpět / Znovu** | vrácení a zopakování přes ⌘Z a ⇧⌘Z |
| **Stažení** | co stažení z uuCourseKit v kurzu změnilo |
| **Publikace** | které položky odešly do uuCourseKit |
| **Převzetí** | změny převzaté od kolegy |
| **Obnova** | obnovení z verze nebo z historie |

Záznamy jsou po dnech, mezi nimi jsou jako milníky [verze](#verze) (u verze je odkaz **Změny od této verze**). Nahoře filtrujete podle druhu změny, autora, druhu položky a názvu. **Jen od poslední publikace** ukáže, co se stalo od poslední publikace nebo stažení.

Kliknutím záznam rozbalíte: položky jsou seskupené podle lekce. Po kliknutí na položku uvidíte, co se změnilo (původní hodnota přeškrtnutě, nová zeleně), a můžete:

- **Otevřít položku** v editoru,
- **Vrátit tuto změnu**: položka dostane podobu, jakou měla před touto změnou,
- **Obnovit tuto verzi**: položka dostane podobu, jakou měla po této změně.

U záznamu s více položkami je **Vrátit celou změnu**. Když položku od té doby někdo změnil, aplikace se zeptá, jestli pozdější změny přepsat. Před každým vrácením se aktuální stav uloží jako verze **Před obnovením** a vrácení se zapíše do historie, takže jde vrátit i ono.

### Historie jedné položky

V editoru bloku, tématu, lekce, kartičky, otázky a testu je tlačítko **Historie** s počtem změn. Ukáže změny jen této položky od nejnovější, s rozdíly a s **Obnovit tuto verzi**. U lekce můžete zapnout **Včetně kartiček a otázek lekce**.

Historie je jen na vašem počítači (kolegové ji nevidí; jejich změny se v ní objeví při stažení). Záznamy starší než 180 dní se mažou.

## Verze

Záložka **Historie** › **Verze** (nebo **Kurz → Verze**) ukazuje uložené verze celého kurzu. Verze vznikají:

| Druh | Kdy |
| --- | --- |
| **Stažení z uuCourseKit** | po každém stažení kurzu |
| **Před stažením** | před stažením z uuCourseKit, když máte lokální změny |
| **Před publikací** | před každou publikací |
| **Před obnovením** | před obnovením položek z verze |
| **Ruční verze** | když ji uložíte sami |
| **Ze zálohy** | když načtete zálohu kurzu (viz níže) |

Ruční verzi uložíte nahoře: napište **Popis verze** (např. *Před úpravou lekce 3*) a klikněte na **Uložit verzi**. Hodí se před větší prací agenta.

U verze je počet lekcí, kartiček a otázek a tlačítko **Porovnat s aktuálním**. Porovnání vypíše položky **změněno**, **jen ve verzi** a **jen v aktuálním stavu**, u změněných i pole. **Projít změny** pod porovnáním je ukáže položku po položce s obsahem před a po. Zaškrtněte položky, které chcete vrátit, a klikněte na **Obnovit vybrané z této verze**. Položky se nahradí stavem z verze; ty, které ve verzi nejsou, se odeberou. Aktuální stav se předtím uloží jako verze **Před obnovením**, takže i obnovení jde vrátit.

## Záloha kurzu

**Kurz → Exportovat zálohu…** (také v menu kurzu v hlavičce a v záložce **Verze**) uloží celý kurz do jednoho souboru `<kurz>-<datum>.ckbackup`, který otevřete i bez připojení:

- obsah kurzu (bloky, témata, lekce, kartičky, otázky, testy, nastavení), pravidla a studijní materiály,
- grafiku: nové obrázky, které čekají na publikaci, i obrázky, které už jsou v uuCourseKit (dlaždice témat, obrázky odpovědí, obrázky v textech, pozadí, logo). Obrázky, které jste v aplikaci ještě neotevřeli, se před exportem stáhnou. Když nejste přihlášení nebo jste offline, záloha vznikne i tak a dialog řekne, kolik obrázků v ní chybí,
- verze, historii změn, revizi, kontrolu kurzu a chaty s agentem včetně jeho konverzací, aby po obnovení šlo v chatu pokračovat.

Soubor obsahuje celý kurz: ukládejte ho na bezpečné místo. Přihlašovací údaje ani klíče do něj nepatří.

**Soubor → Importovat zálohu…** (nebo **Importovat zálohu** na dashboardu) zálohu načte, ukáže, co obsahuje, a nabídne:

- **Vytvořit nový kurz**: vznikne nová složka se vším, co záloha obsahuje. Nepublikované změny ze zálohy zůstanou nepublikované, takže je můžete zkontrolovat a publikovat. Dialog se zeptá, s čím kurz propojit:
  - **S kurzem, ke kterému záloha patří**: po importu bude kurz propojený se stejným kurzem (větví) v uuCourseKit jako záloha. Hodí se po ztrátě disku nebo na jiném počítači. Když kurz propojený s touto větví v aplikaci už máte, volba nejde vybrat: dva kurzy propojené se stejným kurzem by se při publikaci navzájem přepisovaly. Dialog pak rovnou nabídne **Do stávajícího kurzu**.
  - **S jiným kurzem v uuCourseKit**: vložíte adresu kurzu (název projektu se načte z uuCourseKit). Aplikace kurz stáhne (nastavení, logo, název) a obsah zálohy do něj přenese stejně jako volba **Nahradit obsah** u zálohy z jiného kurzu. Pak kurz publikujte. Verze, historie a výsledky kontroly ze zálohy se nepřenášejí.
  - **Zatím nepropojovat**: kurz bude v aplikaci bez propojení (viz **Kurz bez propojení** níže). Hodí se, když adresu kurzu v uuCourseKit ještě nemáte.
- **Do stávajícího kurzu**: záloha se načte do kurzu, který v aplikaci máte (propojeného i nepropojeného). Propojení kurzu zůstane a do uuCourseKit se nic neodešle, dokud kurz nepublikujete. Vyberete kurz (kurz, ke kterému záloha patří, je označený) a jak zálohu načíst:
  - **Přidat jako verzi**: aktuální stav se nezmění, záloha se objeví v záložce **Verze** jako **Ze zálohy**. Tam ji porovnáte, obnovíte celou nebo jen vybrané položky a pak kurz publikujete. Záloha z jiného kurzu se načte s novými položkami, takže se s položkami kurzu nespárují: obnovení celé verze nahradí obsah kurzu, vybrané položky se přidají jako nové. Stejně funguje tlačítko **Importovat zálohu…** v záložce **Verze**.
  - **Nahradit obsah**: bloky, témata, lekce, kartičky, otázky, testy, pravidla a studijní materiály ze zálohy nahradí obsah kurzu. Název, logo a pozadí kurzu zůstanou. Když je záloha z téhož kurzu (stejná větev), položky si ponechají své identifikátory a **Publikovat** pošle do uuCourseKit jen rozdíly. Záloha z jiného kurzu dostane nové položky, takže ji **Publikovat** v uuCourseKit vytvoří a dosavadní obsah větve smaže; obrázky z uuCourseKit, které záloha má, se převedou na obrázky kurzu a při publikaci se nahrají znovu. Aktuální stav se předtím uloží do `.backups` (`…-before-import.ckbackup`) a jako verze **Před obnovením**. Verze, historie a chaty ze zálohy se nepřenášejí. Tak založíte nový kurz v uuCourseKit jako kopii jiného: vytvořte prázdný kurz, propojte ho, nahraďte jeho obsah obsahem zálohy a publikujte.
    - **Převzít i verze, historii změn a chaty ze zálohy** (jen u zálohy z téhož kurzu): nahradí se celý kurz, tedy i grafika, verze, historie a chaty. Složka a název kurzu zůstanou. Aktuální stav se předtím uloží jako záloha do skryté složky `.backups` ve složce kurzů a dialog po nahrazení ukáže, jak se jmenuje. Nahrazení vrátíte tak, že tuto zálohu importujete stejnou volbou. Když v kurzu pracuje agent, běží kontrola nebo publikace, nahrazení počká, až skončí.

Verze v aplikaci jsou jen lokální: uuCourseKit má u kurzu jednu větev a **Publikovat** do ní pošle stav, který máte v aplikaci. Kterou verzi do kurzu nahrát, tedy vyberete tak, že ji v záložce **Verze** obnovíte a kurz publikujete.

Zálohu do otevřeného kurzu načtete také přes **Kurz → Importovat zálohu…** (nebo **Importovat zálohu…** v menu kurzu v hlavičce).

Aplikace kontroluje, že soubor je záloha kurzu a není poškozený (kontrolní součet každého souboru). Poškozenou zálohu neimportuje.

### Kurz bez propojení

Kurz vytvořený ze zálohy volbou **Zatím nepropojovat** má na dashboardu štítek **nepropojeno**. Můžete ho upravovat, kontrolovat, prohlížet v náhledu, pracovat v něm s agentem i z něj exportovat zálohu. Stahovat a publikovat ho ale nejde: místo **Publikovat** je v hlavičce **Propojit s uuCourseKit**.

**Propojit s uuCourseKit** (v hlavičce, v menu kurzu nebo **Kurz → Propojit s uuCourseKit…**) se zeptá na adresu kurzu a podle ní nabídne název projektu:

- **Kurz, ze kterého obsah pochází** (stejná větev, ze které je záloha): propojení se obnoví a vše zůstane, jak je. Pak stáhněte aktuální stav, vaše nepublikované změny zůstanou zachované.
- **Jiný kurz**: kurz se stáhne z uuCourseKit, takže kurz dostane jeho nastavení, logo a název. Obsah, pravidla a studijní materiály se do něj přenesou jako nové položky a **Publikovat** je v uuCourseKit vytvoří. Když kurz v uuCourseKit už nějaký obsah má, dialog upozorní, že ho publikace nahradí. Verze, historie změn a výsledky kontroly patří k původnímu kurzu, a proto se nepřenášejí.

Před propojením aplikace uloží celý kurz jako zálohu do `.backups` (`…-before-link.ckbackup`). Když propojení selže (například nejste přihlášení nebo adresa nevede na kurz), kurz zůstane, jak byl.

## Nové stažení

Tlačítko **Stáhnout** v hlavičce (⇧⌘R) načte aktuální stav větve. Když máte lokální změny, zvolíte, jestli je **zachovat** (převezmou se jen změny z uuCourseKit, konflikty rozhodnete) nebo **přepsat**. Stav před stažením je vždy ve verzi **Před stažením**. Podrobnosti: [Znovu stáhnout](02-linking-courses.md#znovu-stáhnout).

## Publikace

Publikace odešle lokální změny do větve kurzu v uuCourseKit. Otevřete ji tlačítkem **Publikovat** v hlavičce (číslo na něm je počet lokálních změn), **Kurz → Publikovat do uuCourseKit…** (⇧⌘P) nebo záložkou **Publikace**. Musíte být přihlášení do Plus4U.

### Co se odešle

Aplikace porovná tři stavy: poslední stažení, váš pracovní stav a větev v uuCourseKit teď (*Porovnávám s uuCourseKit…*). Pak ukáže skupiny:

- **Nové – vytvoří se v uuCourseKit**,
- **Změněné – uloží se do uuCourseKit**,
- **Smazané – smažou se v uuCourseKit**,
- **Konflikty – změněno tady i v uuCourseKit**,
- **Změny v uuCourseKit – stáhnou se po publikaci** a **Smazané v uuCourseKit**,
- **Upozornění** a seznam **Operace v uuCourseKit** (volání v pořadí, v jakém proběhnou). Upozornění jmenuje i položky, které uuCourseKit nepřijme (třeba řazení pod sebou s více než 5 položkami): publikace by se u nich zastavila, proto je opravte předem. Když se publikace zastaví, logo se nepošle a počká na další publikaci, aby jeho hláška nepřekryla chybu.

**Zkontrolovat znovu** porovnání zopakuje. Když se kurz od uuCourseKit neliší, uvidíte jen *Vše je publikované* s časem posledního porovnání a tlačítko Publikovat se skryje.

Pod hlavičkou je napsané, do které větve se publikuje (ID větve a kurzu ukáže tooltip). Přepínač **Všechny změny (N)** / **Vybrat…** určuje, co se odešle. Vedle něj je volba **I nezměněné (poslat znovu)**. Přepínač i volba jsou vždy nahoře na stejném místě, i když je vše publikované.

### Vybrat, co publikovat

Přepnutím na **Vybrat…** se ukáže strom změn: bloky › témata › lekce › kartičky a otázky, pak testy a nastavení kurzu. Zaškrtnutí bloku, tématu nebo lekce vybere i vše pod ním. Co vybrané změny potřebují, se přidá samo a vypíše se pod stromem (*Kvůli návaznosti se publikuje i: …*): například nová lekce nové otázky nebo lekce, do které se nová otázka přidává. Odkazy na nové položky, které nevyberete, se zatím do uuCourseKit nepošlou. Po publikaci se kurz znovu stáhne a nevybrané změny zůstanou jako nepublikované. Konflikty je potřeba rozhodnout všechny, i ty mimo výběr.

### Publikovat vše

Zapnutím **I nezměněné (poslat znovu)** se do uuCourseKit znovu pošlou všechny bloky, lekce, kartičky, otázky a testy, i ty beze změny. Změny provedené jen v uuCourseKit se nepřepíšou. Témata se posílají jen se změnou: uuCourseKit by u každé úpravy tématu bez obrázku obrázek odpojil, proto Studio posílá obrázek s každou úpravou tématu. Každé takové nahrání ale v přílohách tématu přidá další soubor. Spolu s **Vybrat…** pošlete znovu jen vybrané položky, i když se nezměnily: zapněte **I nezměněné**, přepněte na **Vybrat…** a ve stromu zaškrtněte, co chcete přepublikovat.

### Sjednocený vzhled

Když některé kartičky nebo otázky jednotný vzhled nemají (vznikly dřív nebo přišly z uuCourseKit), ukáže se nahoře v **Kontrole › Report** karta **Údržba kurzu** s jejich počtem. Tlačítko **Sjednotit vzhled** obalí texty celého kurzu do `Uu5Bricks.Section` s `Uu5RichTextBricks.Block`: zadání kartičky 28 px tučně na střed, řešení 15 px; zadání otázky 18–24 px podle délky na střed, odpovědi 15 px. Otázky s mezerami (T01, T09) a texty s vlastní sekcí zůstanou beze změny. Nové a upravené kartičky a otázky dostávají tento vzhled automaticky. Změnu vrátí **Zpět**.

### Logo kurzu při publikaci

Nepublikované úpravy [loga kurzu](10-graphics.md#logo-kurzu) se v náhledu publikace ukážou jako řádek **Logo kurzu**. Při výběru **Vybrat…** ho zaškrtnete jako ostatní položky. Publikace pošle jen změněná pole a pak vygeneruje a nahraje obrázek pro sdílení a ikonu (obrázek, který má v uuCourseKit vlastní, nechá být). Nakonec logo znovu stáhne. Když nemáte právo měnit vizuální nastavení, aplikace to ohlásí zvlášť, obsah kurzu se přesto publikuje a úpravy loga zůstanou k dalšímu pokusu.

Při **Stažení** se nastavení loga stáhne znovu a vaše lokální úpravy zůstanou. Pole, které jste změnili tady i v uuCourseKit, aplikace oznámí hláškou o konfliktu; platí vaše úprava, dokud ji nezahodíte.

### Konflikty

Konflikt je položka změněná u vás i v uuCourseKit od posledního stažení. U každé zvolte **Co platí**: **Moje**, nebo **Z uuCourseKit** (u položky smazané v uuCourseKit také **Obnovit moji** nebo **Smazat**). Tlačítka v hlavičce skupiny rozhodnou všechny najednou: **Vše moje** / **Vše z uuCourseKit**, **Obnovit všechny moje** / **Smazat všechny**. Bez rozhodnutí konfliktů publikovat nejde. Vaše verze zůstane i ve verzi **Před publikací**.

### Publikování

1. Klikněte na **Publikovat**.
2. Potvrzovací dialog řekne, kolik operací se zapíše do větve (nových, změněných, smazaných). **Smazání v uuCourseKit nejde vrátit.** S publikací se do příloh větve nahrají i [sdílená data](08-check-and-review.md) (pravidla, materiály, výsledky kontroly).
3. Po potvrzení aplikace uloží verzi **Před publikací**, provede operace jednu po druhé (*Publikuji…*) a nakonec kurz znovu stáhne (*Stahuji výsledek z uuCourseKit…*).

Operace jdou ve správném pořadí: nadřazené položky před podřízenými, testy po lekcích a otázkách, nový checkpoint se s blokem propojí, jakmile vznikne. Nové obrázky témat a odpovědí se nahrají spolu s položkami. Položky, které uuCourseKit maže, se nejdřív uzavřou a pak smažou.

### Když se publikace zastaví

Selže-li operace, publikace se zastaví (*Publikace se zastavila*) a ukáže, kolik operací proběhlo a kde nastala chyba. Vytvořené položky už mají id z uuCourseKit, takže další publikace naváže tam, kde skončila: položky, které stihla vytvořit, jen upraví a zařadí (nevytvoří je znovu); zrevidované položky, nálezy kontroly a komentáře se přenesou na nová id. Publikace běží dál, i když přejdete na jinou záložku; po návratu uvidíte její průběh a druhou publikaci téhož kurzu nelze mezitím spustit. Stav před publikací najdete ve **Verzích**.

## Změny v kurzu

**Změny v kurzu** ukážou jen to, co se změnilo, položku po položce v pořadí kurzu. U každé změny uvidíte, jak ji uvidí student, **co se změnilo** (původní hodnota přeškrtnutě, nová zeleně) a otevřené nálezy kontroly k položce. Otevřete je:

- odkazem **lokální změny: N** v hlavičce kurzu nebo kartou **Změny k revizi** v Reportu (záložka Kontrola),
- po stažení z uuCourseKit odkazem **Projít změny** v hlášce, odkazem **ze serveru N změn** v řádku s větví nebo řádkem **Co přišlo ze serveru** v Reportu,
- ve **Verzích** v porovnání verze tlačítkem **Projít změny**.

Nahoře zvolíte, které změny: **Nepublikované změny**, **Co přišlo ze serveru**, **Převzaté od kolegy** nebo **Od zvolené verze**. Šipkami (nebo **Další**) přecházíte mezi změnami. Ke změně můžete napsat komentář, otevřít ji v editoru nebo ji **vrátit** (předchozí stav zůstane ve Verzích). Revizi obsahu děláte na záložce Kontrola a v náhledu.

Změny ze serveru už v kurzu máte, nic se s nimi nepublikuje ani nepotvrzuje. Když je projdete, klikněte na **Beru na vědomí** (v okně změn nebo v Reportu). Odkaz v řádku s větví a řádek v Reportu zmizí, seznam zůstane v okně změn pod **Co přišlo ze serveru**. Další stažení, které přinese změny, je nabídne znovu.

## Předání změn kolegovi k publikaci

Když změny nemůžete publikovat sami, na kartě **Publikovat** zvolte **Předat kolegovi**, napište poznámku a **Nahrajte změny do větve**. Změny (karty, otázky, struktura, nové obrázky) se uloží do příloh větve v uuCourseKit spolu s komentáři a značkami revize; do kurzu se nic nezapíše.

Kolegovi se po otevření kurzu nabídne **Převzít**. Uvidí, co se převezme, co už má stejné a kde jsou **konflikty** (položku změnil i on) – u nich zvolí **Moje** nebo **Převzaté**. Před převzetím se uloží verze „Před převzetím změn“. Pak změny projde (**Převzaté od kolegy**) a publikuje. Vám se potom ukáže, že změny publikoval, a kurz si stáhnete.

## Otevřít kurz v uuCourseKit

**Kurz → Otevřít v uuCourseKit** (nebo v nabídce přepínače kurzu) otevře propojenou větev kurzu v prohlížeči.
