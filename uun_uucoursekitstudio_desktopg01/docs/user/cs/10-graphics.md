# 10. Grafika

Kurz potřebuje obrázky témat (dlaždice v menu kurzu) a obrázky odpovědí u otázek T04 a T05. Přehled toho, co je a co chybí, je na záložce **Grafika**.

## Logo kurzu

Karta **Logo kurzu** je na záložce Grafika první. Upravuje vizuální nastavení kurzu v uuCourseKit. V záhlaví karty je přepínač **Logo · Ikona · Sdílení** a menu **⋯**; vlevo je náhled, vpravo nastavení ve skupinách:

- **Text** – **Název** a **Podnadpis** (zvlášť pro každý jazyk kurzu; odkaz **Použít název kurzu** doplní název) a **Barva textu**: **Světlé** (světlý text na tmavém pozadí) nebo **Tmavé**,
- **Pozadí** – dvě barvy a směr přechodu na jednom řádku, s malým vzorkem přechodu,
- **Obrázek** – náhled obrázku a tlačítka **Vygenerovat…**, **Vybrat…** (**výchozí uuCourseKit**, **vlastní odkaz**, **žádný**) a **Odebrat**; pod nimi **Umístění**: **V popředí** / **Vodoznak**,
- **Další** (rozbalí se) – **Patička**, odkaz na logo firmy.

Náhled kreslí logo stejnou komponentou jako uuCourseKit (`Plus4U5Elements.Logo.View`) a zmenší ho do rámečku, který má pro všechny tři pohledy stejnou velikost, takže se při přepínání nic neposouvá. **Ikona** se ukáže zvětšená a vedle ní ve skutečné velikosti 32 px; **Sdílení** ukazuje obrázek pro sdílení odkazu. Ikona i obrázek pro sdílení se z loga vytvoří při publikaci. Pod náhledem je napsáno, kde se který pohled používá. Bez připojení ukáže aplikace místo náhledu vlastní dlaždici. Na úzkém okně jsou náhled a nastavení pod sebou.

### Vygenerovat obrázek loga

**Vygenerovat…** otevře malý panel: napište, co má obrázek ukazovat (nepovinné, např. *anténa LoRa, IoT uzly*), a stiskněte **Vygenerovat**. Obrázek nakreslí obrázkový model podle pravidel v oddílu Grafika, názvu a obsahu kurzu a barev pozadí loga: jednoduchý symbol na průhledném pozadí, oříznutý a vycentrovaný, zmenšený na nejvýš 256 px. Nahradí obrázek loga (místo výchozího monitoru uuCourseKit) a z loga se pak vytvoří i ikona a obrázek pro sdílení. Je to úprava loga jako každá jiná: hned se ukáže, čeká na publikaci a **⋯ → Vrátit změny loga** ji vrátí. Generování se zapíná v **Nastavení… → Generování obrázků**; když je vypnuté, karta to oznámí.

Úpravy zůstávají jen u vás, dokud kurz nepublikujete. Dokud nějaká čeká, ukazuje karta štítek **čeká na publikaci**; která pole se změnila, prozradí jeho popisek. Menu **⋯** nabízí:

- **Vrátit změny loga** – vrátí pole podle uuCourseKit (jen když nějaká úprava čeká),
- **Obnovit obrázky loga** – znovu nakreslí a nahraje vygenerované obrázky (např. po neúspěšném nahrání),
- **Otevřít Vizuální nastavení v uuCourseKit** – otevře vizuální nastavení kurzu v prohlížeči,
- **Požádat agenta** – agent navrhne celé logo, včetně obrázku, a po vašem souhlasu ho nastaví (nástroje `course_logo_get`, `course_logo_set` a `course_logo_picture_generate`; v režimu Plán se logo měnit nedá).

Další nastavení (vlastní logo, obrázek pro sociální sítě, ikona, horní lišta) najdete v **⋯ → Otevřít Vizuální nastavení v uuCourseKit**.

Do uuCourseKit se logo nahraje při [publikaci](11-versions-and-publishing.md#logo-kurzu-při-publikaci): pošlou se jen změněná pole a pak dva vygenerované obrázky, pro sdílení (1200 × 630) a ikona (32 × 32). Obrázek, který má v uuCourseKit vlastní, se nepřepíše. Kdo nemá právo měnit vizuální nastavení, dostane při publikaci upozornění; obsah kurzu se přesto publikuje a úpravy loga zůstanou. Logo se ukazuje i na nástěnce, v náhledu kurzu a (jako ikona) v přepínači kurzů.

## Generování obrázků

Obrázky může vytvořit obrázkový model OpenAI nebo Google (Nano Banana). Nejdřív ho zapněte: **Nastavení… → Integrace → Generování obrázků → Nastavit…**

- **Povolit generování obrázků**,
- **Služba**: **OpenAI**, nebo **Google (Nano Banana)**. Obrázky dělá vždy jen ta zvolená; každá má svůj klíč a model, přepnutím o ně nepřijdete,
- **OpenAI API klíč**, nebo **Gemini API klíč** (uloží se zašifrovaně; bez uloženého klíče se použije proměnná prostředí `OPENAI_API_KEY`, nebo `GEMINI_API_KEY`). Google nemá pro obrázky bezplatný tarif, účet musí mít zapnuté placení,
- **Model**: výchozí, jiný ze seznamu, nebo **Jiný model** s vlastním názvem,
- **Kvalita**: u Google určuje rozlišení (nízká 1K, střední 2K, vysoká 4K).

Co opustí váš počítač: popis obrázku jde do zvolené služby. Každý obrázek platí účet daného klíče (centy za obrázek). Na jeden požadavek vzniknou nejvýš 4 obrázky a za stejný popis se neplatí dvakrát.

Vygenerovaný obrázek se uloží do složky `assets` kurzu a do uuCourseKit se nahraje při publikaci.

## Pozadí kurzu

uuStudyEngine ukazuje kolem bílého obsahu kurzu pozadí z nastavení kurzu v uuCourseKit. **Plné** pozadí je na stránkách kurzu (přehled, témata), **ztlumené** při studiu lekcí a testů. Obrázek se vybírá podle velikosti obrazovky (m, l, xl) a má přednost před přechodem a barvou. Bez nastavených barev se použijí barvy loga kurzu.

Karta **Pozadí kurzu** na záložce Grafika ukazuje obě varianty, jejich stav (*obrázek v uuCourseKit*, *nový · nahraje se při publikaci*, *odebere se při publikaci*) a barvy. Hlavní akce je jedna, **Vygenerovat…**, a ostatní jsou v menu **⋯**. **Kliknutím na náhled varianty** se otevře popover s jejími barvami (hlavní barva, tón textu, přechod) a nahráním vlastního obrázku. Nové pozadí vznikne vždy v obou variantách a všech velikostech:

- **Vygenerovat…** – obrázek od obrázkového modelu podle pravidel v oddílu **Pozadí kurzu** (a barev v oddílu Grafika), obsahu kurzu a vašeho přání; **Ukázat zadání** ukáže, co model dostane. Vygenerují se dva obrázky: na šířku pro velké obrazovky a na výšku pro telefony. Ztlumená varianta se odvodí z obrázku (rozmazaná a ztmavená).
- **⋯ → Nakreslit z barev** – klidný přechod barev kurzu s jemnými tvary, bez modelu.
- **⋯ → Vybrat obrázek…** – vlastní obrázek (PNG, JPEG, WebP), ořízne se od středu na tvar každé velikosti (m na výšku pro telefony, l a xl 16 : 9).
- **⋯ → Převzít z kurzu…** – vložte adresu jiného kurzu v uuCourseKit (s `?bid=`); aplikace stáhne jeho obrázky pozadí i barvy a nastaví je na otevřeném kurzu.
- **Nahrát** v popoveru plné nebo ztlumené varianty – vlastní obrázek jen pro tu variantu, použije se tak, jak je.
- **Ztlumené při studiu** (v panelu **Vygenerovat…**) – buď klidnější vlastní obrázek (rozmazaný a tmavší), nebo **stejný obrázek jako plné** (hodí se pro světlé klidné pozadí, např. šedé s kresbou v rohu). Platí pro nově vytvořené pozadí.
- **⋯ → Odebrat obrázky** – při publikaci se obrázky odeberou a uuStudyEngine ukáže přechod nebo barvu; **Vrátit změnu** vezme nepublikovanou změnu zpět.

**⋯ → Požádat agenta** předá totéž agentovi v chatu. Agent umí to samé (nástroje `course_background_*`), např. „navrhni pravidla pro pozadí a vygeneruj ho“. Náhled a revize kurzu ukazují pozadí tak, jak ho uvidí student: obsah leží přímo na pozadí, texty mimo karty mají barvu podle tónu textu. Do uuCourseKit se pozadí nahraje při **publikaci**.

## Pravidla grafiky

Nad kartami je jedna lišta **Pravidla grafiky**. Ukazuje počet pravidel o obrázcích (oddíl **Grafika** v pravidlech kurzu). Bez nich se použije výchozí styl: čistá plochá ilustrace, jemné barvy, světlé pozadí, bez textu. Pro jednotný vzhled:

- **Navrhnout s agentem**: když pravidla nejsou, agent navrhne několik krátkých pravidel podle cílové skupiny a obsahu a po vašem souhlasu je zapíše,
- **Upravit**: otevře pravidla kurzu.

## Obrázky témat

Karta **Obrázky témat** ukazuje, kolik témat má obrázek, a mřížku témat. Hlavní akce je jedna, ostatní jsou v menu **⋯**:

- **Vygenerovat chybějící (N)**: vytvoří obrázek každému tématu bez obrázku, jeden po druhém, ve stylu kurzu,
- **⋯ → Požádat agenta**: totéž udělá agent v chatu,
- **⋯ → Průhledné pozadí a tvar dlaždice (N)**: u nových obrázků udělá bílé pozadí průhledné a ořízne obrázek na kresbu ve tvaru dlaždice (176 × 96); nic se znovu negeneruje,
- u tématu **Vygenerovat** nebo **Přegenerovat**: napíšete, co má být na obrázku jinak (nepovinné), a zvolíte **Vygenerovat** nebo **Agentovi**,
- **Otevřít téma** a odkaz na úpravu zadání a obrázku v editoru tématu.

Nový obrázek má štítek **nový**, dokud ho nepublikujete.

### Obrázek v editoru tématu

V editoru tématu je pole **Obrázek tématu**: ukazuje obrázek z uuCourseKit nebo nový obrázek. **Vybrat soubor** vybere obrázek z disku, **Vygenerovat** otevře zadání obrázku ve stylu kurzu, které můžete před vytvořením upravit (**Vytvořit obrázek**). **Zrušit nový obrázek** ho zahodí. Pak téma uložte. K obrázku můžete napsat i **komentář pro agenta**, který se pošle s příští zprávou.

## Obrázky v otázkách

Karta **Obrázky v otázkách** vypíše otázky T04 a T05 a u každé, kolik odpovědí nemá obrázek (*chybí 2 z 4*). Kliknutím otevřete otázku. Obrázek odpovědi vyberete nebo vygenerujete přímo v editoru otázky (**Vybrat obrázek**, **Vygenerovat** s popisem obrázku). Obrázky se nahrávají zvlášť pro každý jazyk kurzu.
