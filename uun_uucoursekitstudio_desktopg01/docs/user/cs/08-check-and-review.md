# 8. Kontrola a revize

Kvalitu kurzu prověříte na záložce **Kontrola** (agent a automatické kontroly) a v **náhledu** (vy sami, očima studenta). Kontrola sama nic nemění: změny navrhuje a vy je přijímáte nebo odmítáte.

## Záložka Kontrola

Záložka má čtyři části: **Report**, **Věcná revize**, **Test personou** a **Pokrytí testy** (stejná tabulka jako v [Testech](05-tests.md#co-testy-zkoušejí)).

## Report revize

**Report** ukazuje, jak daleko je revize kurzu a co zbývá udělat:

- **lekcí zkontrolováno agentem**: lekce, které prošly věcnou revizí; *Změněno po kontrole* znamená, že se od té doby změnila některá kartička nebo otázka lekce,
- **položek zrevidováno autorem**: kartičky a otázky, které jste označili jako zrevidované v náhledu,
- **nálezy**: otevřené, přijaté a zamítnuté, s komentáři,
- **komentáře ke struktuře** z náhledu a ze záložky Struktura: u lekce, ke které patří (filtr **S komentářem**); smazáním ikonou koše je uzavřete.

Pod souhrnem je seznam lekcí se stavem; rozkliknutím lekce uvidíte její nálezy. U nálezu můžete **Upravit návrh** (text opravy nebo nové kartičky před přijetím) a psát **komentáře** pro ostatní autory. Zaškrtnuté nálezy (nebo všechny otevřené) **Předáte agentovi** do chatu i s komentáři. **Vybrat zobrazené** zaškrtne otevřené nálezy v rozbalených lekcích; tlačítko **Není chyba** v liště výběru je uzavře najednou (ve filtru **Vyřešené** je lze znovu otevřít). Stejně je uzavře agent, když mu u předaných nálezů napíšete, že jsou v pořádku. **Sdílet › Exportovat do PDF** uloží report jako PDF pro autora, který tuto aplikaci nemá: přehled lekcí s výsledkem (Prošlo, K opravě, Změněno po kontrole, Nezkontrolováno) a po lekcích komentáře autorů a všechny nálezy (otevřené i vyřešené) s navrženou opravou a komentáři. **Kopírovat** a **Uložit jako soubor** report vyexportují jako Markdown.

Report se sdílí s ostatními autory přes **Sdílená data** větve. S každou publikací se nahrají samy a s každým stažením kurzu se samy načtou, pokud jste od posledního načtení neměnili pravidla ani materiály. Jinak se v kurzu ukáže proužek a rozhodnete sami. Lišta **Sdílená data** v reportu se ukáže, jen když je co dělat (ve větvi jsou novější, nebo máte něco nenahraného). Při načtení se nálezy, komentáře a značky revize **sloučí** s vašimi (nic se neztratí; u téhož nálezu platí novější změna), pravidla a materiály se převezmou z větve. Když mezitím nahrál někdo jiný, **Načíst, sloučit a nahrát** udělá obojí. Tlačítka v liště jsou **Načíst z větve** a **Nahrát do větve**.

Kontrola běží lekci po lekci na pozadí; můžete mezitím pracovat jinde. Karta běžící kontroly ukazuje rozsah, průběh (*lekce 3 z 12*) a co agent právě dělá (*čte lekci*, *ověřuje na webu*, *zapisuje nález*…). Kulaté tlačítko **Zastavit kontrolu** ji ukončí po rozpracovaném kroku.

## Věcná revize

Agent projde každou lekci (kartičky a otázky), ověří fakta proti studijním materiálům a u sporných tvrzení i na webu. Za každou lekci jde jeden požadavek agenta.

1. Zvolte **Rozsah** (Celý kurz, blok nebo téma) a **Model**.
2. Volitelně zapněte **Sporná tvrzení ověřit na webu (se zdroji)**.
3. Klikněte na **Spustit věcnou revizi**.

Nálezy mají kategorii (*Nepravdivé tvrzení*, *Zastaralé*, *Špatný klíč odpovědí*, *Nejednoznačné*, *Slabý distraktor*, *Lekce to neučí*, *Jazyk a terminologie*, *Duplicita*…) a závažnost (Chyba, Varování, Informace). Filtry nad seznamem: **Stav** (Otevřené, Vyřešené, Vše), **Závažnost** a **Původ** (Věcná revize, Automatické).

### Co s nálezem

Řádek nálezu ukazuje závažnost, kategorii (po najetí myší i původ nálezu), položku, počet komentářů a nejvýš jeden stav: *připravuji opravu*, *nový návrh*, vyřešení, *možná vyřešeno* nebo *návrh opravy*.

Nález s návrhem opravy ukáže, co se po přijetí změní: změněná pole (staré přeškrtnuté, nové zeleně) nebo novou kartičku. Někdy agent nabídne dvě možnosti: **Přidat kartičku, otázka zůstane** a **Upravit otázku takto**; vyberte jednu, nebo **Provést obojí**.

- **Přijmout opravu**: zapíše opravu do kurzu (vrátíte ⌘Z).
- **Navrhnout opravu**: u nálezu bez návrhu agent prověří jen tuto položku a připraví opravu. **Ověřit znovu** najdete přímo v upozornění „Nález už možná neplatí“, tedy u nálezu, který už možná neplatí (ve stejné lekci jste mezitím přijali opravu kartičky), i když už má návrh opravy: agent posoudí, jestli nález stále platí, a případně připraví aktuální opravu, která nahradí tu starou.
- V menu **⋯** (další akce): **Upravit návrh** (text opravy před přijetím), **Upravit ručně** (otevře položku v editoru), **Probrat s agentem** (přiloží nález ke zprávě v chatu; napíšete, co chcete, a odešlete sami) a **Komentovat**.
- **Není to chyba** / **Souhlasím, uzavřít** / **Už vyřešeno, uzavřít**: nález se uzavře. **Znovu otevřít** ho vrátí.
- U duplicitní otázky **Odebrat tuto otázku**.

Po přijetí opravy, uzavření nálezu nebo odebrání otázky se sám otevře další otevřený nález v seznamu, takže můžete nálezy procházet jeden po druhém.

Nálezy se samy uzavírají, když položku z kurzu odeberete. Nález, jehož položka se od revize změnila, má štítek **Položka změněna**. Štítek **možná vyřešeno** upozorní, že jste mezitím přijali opravu kartičky ve stejné lekci.

## Automatické kontroly

Kontroly bez modelu běží při každém otevření záložky a nic nestojí. Najdou například:

- otázku, která je kopií jiné, nebo má stejné zadání,
- odpovědi se stejným textem (u T01 a T02 tak otázka má dvě správné),
- odpověď typu „všechny / žádná z uvedených“,
- správnou odpověď výrazně delší než ostatní,
- otázku T03, kde jsou správné všechny odpovědi,
- krátký časový limit vůči délce textu, otázku bez zpětné vazby, otázku mimo lekce,
- kartičku bez rubu nebo s velmi krátkým rubem.

## Test personou

**Persona** je modelový student: **Název persony**, **Co student umí a neumí**, **Cíl v kurzu**, **Cílové úrovně (Bloom)** a cílová úspěšnost (**od** a **do** %). Persony přidáte tlačítkem **Přidat personu** a uložíte **Uložit persony**.

Nejdřív proběhne **kontrolní běh bez znalostí**: model nesmí použít nic z tématu, posuzuje každou otázku zvlášť a u každé odpovědi uvede, z čeho vyšla: z vodítka ve formulaci (možnost opakuje slova otázky, jedna možnost se zjevně liší, slova „vždy“ a „nikdy“, gramatika, překrývající se možnosti), z úvahy, nebo jde o tip. Za uhodnutelnou se počítá jen odpověď z vodítka ve formulaci; co si student odvodí úvahou, chyba otázky není. Pak persona odpovídá naslepo (bez klíče) **před studiem**, bez názvu lekce, aby ji nenapověděl, a **po studiu** kartiček lekce; správnost se počítá z klíče, ne modelem. Hodnotitel určí kognitivní úroveň (Bloom) a obtížnost pro personu (1–5). Na lekci jdou čtyři požadavky agenta.

Personu i kontrolní běh hraje jazykový model, který o tématu ve skutečnosti ví víc, než předstírá. Úspěšnost před studiem je proto spíš horní odhad, ne znalost skutečného studenta. Zvolte rozsah, **Model persony** a **Model hodnotitele** a spusťte **Spustit test personou**.

Před studiem persona u každé otázky přizná, zda to student zná; co nezná, počítá se jen jako šance slepého tipu (nebo celé, když odpověď prozradí formulace), ne podle znalostí modelu. Po studiu odhadne, s jakou pravděpodobností student za pár dní odpoví správně, a podle toho se počítá. Výsledky: úspěšnost po lekcích (jeden pruh na lekci: světlejší začátek je, co persona znala před studiem, plná část, co ji lekce naučila; zelená v cílovém pásmu, oranžová pod ním, modrá nad ním; číslo ukazuje posun, např. 41 → 72 %), úrovně a obtížnost a **Simulace testů** (400 losování otázek podle rozsahů: průměrné skóre, kolik splní, kolik výborně, čas). Nálezy persony (*Uhodnutelné z formulace* – informace: kontrolní běh odpověděl správně a s jistotou podle vodítka ve formulaci, které nález jmenuje; *Příliš snadné*, *Příliš těžké*, *Úroveň mimo cíl*…) se řeší stejně jako nálezy revize.

## Náhled a revize

**Náhled** v hlavičce (⌥⌘V, **Kurz → Náhled a revize**) ukáže kurz přes celé okno tak, jak ho student uvidí v uuCourseKit: menu kurzu s dlaždicemi témat, lekce tématu a lekci položku po položce (kartičku otočíte, otázku zodpovíte a zkontrolujete). Otevře se u toho, co máte vybrané. Vpravo nahoře je **Jazyk**, přepínač **Jen prohlížet** / **Revidovat** a **Ukončit náhled**. Esc jde o úroveň výš (z lekce na téma, z tématu na menu kurzu) a z menu kurzu náhled ukončí. V lekci listujete **Předchozí** a **Další** (← a →), kartičku otočíte i mezerníkem. **Jen prohlížet** skryté otázky vynechá, protože je student v lekci nepotká; **Revidovat** je ukáže také, označené jako **Skrytá** (čárkovaná položka a poznámka nad otázkou).

V režimu **Revidovat** je vedle panel revize položky:

- **✓ V pořádku** označí položku jako zrevidovanou a jde na další (**R**); **Zrušit značku** značku odebere,
- **Komentář pro agenta** k položce, lekci nebo tématu (rychlé volby jako *Chybná správná odpověď*, *Nejasné zadání*, *Překlep / gramatika*); komentáře se pošlou agentovi s příští zprávou,
- **Upravit** otevře editor a náhled si pamatuje, kde jste byli.

Když se zrevidovaná položka později změní, ukáže **⚠ Změněno po revizi: projděte znovu**.

Revize je vidět i ve stromu kurzu: zrevidovaná kartička nebo otázka má **✓**, změněná po revizi **⚠**, lekce a témata ukazují *zrevidováno/celkem* (hotové **✓**). Řádek **Pokračovat v revizi** nahoře ve struktuře otevře náhled v režimu **Revidovat** u první nezrevidované (nebo po revizi změněné) položky od místa, kde jste naposledy skončili; v novém kurzu se jmenuje **Začít revizi**. Podíl zrevidovaného obsahu je na dlaždici **Zrevidováno** v Přehledu a zrevidované položky můžete jedním krokem publikovat ve [Stavech](09-states.md).

## Testy v náhledu

Na úvodní stránce náhledu je za každým blokem jeho **checkpoint** a na konci kurzu **závěrečný test** – tam, kde na ně narazí student. Chybějící test je vyznačený čárkovaně. **Otevřít v editoru** zavře náhled a otevře test.

**Vyzkoušet test** sestaví test podle jeho pravidel, jako by ho skládal uuCourseKit: povinné otázky testu a rozsahů, z každého rozsahu jeho podíl z počtu otázek a v něm podíl skrytých otázek, náhodně a zamíchané. Běží časový limit testu (celkový, nebo na každou otázku – po vypršení se otázka počítá jako nezodpovězená). Otázky odpovídáte jako student, bez řešení a bez druhého pokusu. Na konci uvidíte skóre proti hranici splnění a u každé otázky, jestli byla správně. **Losovat znovu** sestaví nový průchod; když rozsahy nemají dost otázek, hlavička napíše, kolik jich chybí.
