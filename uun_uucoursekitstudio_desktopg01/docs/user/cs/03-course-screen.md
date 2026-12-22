# 3. Obrazovka kurzu

Obrazovka kurzu má tři části: vlevo **agenta** (chat, viz [Agent](06-agent.md)), uprostřed **strom kurzu** a vpravo **obsah** se záložkami. Nahoře je hlavička s přepínačem kurzu a hlavními akcemi.

## Hlavička

- **Menu kurzu** (název ▾): nahoře celý název kurzu a kdy byl stažen; pod ním **Nastavení kurzu**, **Pravidla kurzu** (s počtem), **Studijní materiály** (s počtem), **Verze**, **Exportovat zálohu…** a **Importovat zálohu…**; v části **uuCourseKit** **Stáhnout znovu** (⇧⌘R, u kurzu bez propojení **Propojit s uuCourseKit…**) a **Otevřít v uuCourseKit**; v části **Přepnout kurz** ostatní propojené kurzy; dole **Všechny kurzy** (⇧⌘D) a **Přidat kurz**.
- **Plán ke schválení**: objeví se, když agent navrhl plán a čeká na vás. Kliknutím ho otevřete ([Plány](06-agent.md#plány)).
- **Agent**: ukáže skrytý chat (⇧⌘L).
- **Náhled**: kurz očima studenta a revize (⌥⌘V, viz [Náhled a revize](08-check-and-review.md#náhled-a-revize)).
- **Stáhnout**: načte aktuální stav z uuCourseKit (⇧⌘R); s lokálními změnami se zeptá, jestli je zachovat, nebo přepsat ([Znovu stáhnout](02-linking-courses.md#znovu-stáhnout)). Číslo na tlačítku je počet změn v uuCourseKit od posledního stažení.
- **Publikovat**: otevře záložku Publikace; číslo na tlačítku je počet lokálních změn (⇧⌘P). Před prvním stažením je na jeho místě **Stáhnout kurz**.
- **Tlačítko účtu** Plus4U.

Pod hlavičkou je řádek s větví (`větev <bid> · otevřít v uuCourseKit ↗ · staženo <kdy> · v uuCourseKit N nových změn · lokální změny: N`); kliknutím na **staženo …** kurz stáhnete, odkaz otevře kurz s touto větví v prohlížeči a u vícejazyčného kurzu přepínač **Jazyk úprav**.

## Jazyk úprav

Kurz může mít víc jazyků (např. `cs` a `en`). Přepínač jazyků vpravo nad záložkami určuje, ve kterém jazyce upravujete texty: všechny editory, strom, náhled i agent pracují s vybraným jazykem. Ostatní jazyky se nemění. Přepínač je vidět jen tehdy, když má kurz víc jazyků (nastavují se v [nastavení kurzu](04-editing-content.md#nastavení-kurzu)).

Jazyk úprav není jazyk aplikace. Jazyk nabídek a dialogů (čeština nebo angličtina) se nastavuje v [Nastavení](12-settings-and-updates.md#nastavení).

## Strom kurzu

Strom ukazuje kurz v pořadí uuCourseKit:

- **Nastavení kurzu** a **Pravidla kurzu** nahoře,
- oddíl **Struktura**: bloky → témata → lekce. U bloku je štítek **CP ✓** (blok má checkpoint) nebo **CP –** (nemá). U lekce je počet položek; rozbalená lekce ukazuje kartičky (**KC**) a otázky (**T01**–**T09**), skryté otázky mají ikonu přeškrtnutého oka,
- **Přidat blok** pod strukturou,
- oddíl **Testy** se seznamem testů (druh, název, u checkpointu blok, **!** u testu s chybou v nastavení) a tlačítkem **Přidat test**.

Nadpisy **Struktura** a **Testy** sbalíte a rozbalíte kliknutím (aplikace si to pamatuje). Odkaz **Průchod** vedle nadpisu Struktura otevře průchod kurzem: bloky, mezi nimi jejich checkpointy a na konci závěrečný test; chybějící checkpoint nebo závěrečný test tam rovnou vytvoříte. **Seznam** u Testů otevře kartu Testy. Bloky, témata a lekce rozbalíte šipkou (nebo klávesami → a ←). Barevná tečka u položky ukazuje její [stav](09-states.md); **pravým tlačítkem** stav změníte. Ikona 💬 znamená, že k položce máte komentář pro agenta.

Kliknutím na položku otevřete její editor na záložce s detailem.

Přepínač pod nadpisem Struktura zúží strom: **Vše**, **Kartičky** (jen znalostní kartičky) nebo **Grafika** (kartičky a otázky s obrázkem nebo diagramem uuBml). Číslo ukazuje, kolik takových položek kurz má. Šipky v hlavičce editoru (⌥↑ / ⌥↓) pak procházejí jen to, co strom ukazuje.

### Připnutí a schování stromu

Tlačítko se špendlíkem v hlavičce stromu (**Odepnout strukturu** / **Připnout strukturu**) strom schová k levému okraji. Zůstane tam úzká lišta s ikonami **Nastavení kurzu**, **Pravidla kurzu**, **Struktura kurzu** a **Přidat blok**; po najetí myší nebo kliknutí na ikonu struktury strom vyjede přes obsah. V úzkém okně (pod zhruba 820 bodů) se strom chová takto vždy a po výběru položky se zase schová.

## Záložky

| Záložka | Co ukazuje |
| --- | --- |
| **Přehled** | Čísla kurzu, obsah po tématech, typy otázek, stavy, testy a mapa pokrytí lekcí testy. |
| **Struktura** | Nahoře průchod kurzem (bloky, jejich checkpointy a závěrečný test), pod ním přehled bloků, témat a karet lekcí, kde ke všemu napíšete komentář pro agenta. |
| *otevřená položka* | Položka vybraná ve stromu (**Nastavení kurzu**, **Pravidla kurzu**, blok, téma, lekce, kartička, otázka, test) se otevře jako samostatná stránka: záložky nahoře pak nejsou zvýrazněné, položka je zvýrazněná ve stromu a zpět se dostanete kliknutím na záložku. U bloku, tématu, lekce a jejich položek je nad stránkou cesta (blok › téma › lekce); její kroky otevřou nadřazenou položku. Stejně se otevírá **Publikace** (tlačítkem Publikovat, které pak zůstane zvýrazněné). V hlavičce editoru jsou vpravo nástroje položky (přidat, posunout ↑↓, smazat) a stav změn: **✓ Uloženo**, nebo **Zahodit** a **Uložit**. |
| **Materiály** | Studijní materiály a jejich pokrytí lekcí ([Pravidla a studijní materiály](07-rules-and-materials.md)). |
| **Testy** | Kde mají být testy kurzu, co testy zkoušejí, problémy testů ([Testy](05-tests.md)). |
| **Grafika** | Obrázky témat a obrázky v otázkách ([Grafika](10-graphics.md)). |
| **Kontrola** | Věcná revize, test personou, pokrytí testy ([Kontrola a revize](08-check-and-review.md)). |
| **Stavy** | Kolik obsahu je v jakém stavu, kroky postupu, hromadné změny ([Stavy](09-states.md)). |

Záložky jdou v pořadí práce na kurzu: přehled a struktura (z čeho se kurz skládá), vstupy (materiály), další obsah (testy, grafika), nakonec kontrola a stavy před publikací. Před stažením kurzu jsou vidět jen Přehled a Materiály, ostatní přibudou po stažení. Odznak u záložky ukazuje počet: u Materiálů a Testů počet položek, u Struktury 💬 počet komentářů pro agenta, u Kontroly oranžově počet otevřených nálezů.

## Přehled

Záložka **Přehled** je výchozí. Nahoře jsou čtyři dlaždice: **Obsah** (lekce, kartičky, otázky a z toho skryté, bloky; kliknutím otevřete prohlížeč otázek), **Testy** (kolik lekcí nezkouší žádný test; kliknutím otevřete záložku Testy), **Materiály** (kolik lekcí je bez materiálu) a **Revize** (podíl kartiček a otázek zrevidovaných autorem, kolik lekcí zkontroloval agent a kolik nálezů je otevřených; kliknutím otevřete Kontrolu).

Pod nimi:

- **Obsah po tématech**: pruh pro každé téma (kartičky, viditelné a skryté otázky); kliknutím otevřete téma. **Zobrazit skryté otázky** otevře prohlížeč jen se skrytými otázkami.
- **Typy otázek**: kolik otázek je kterého typu. Kliknutím na typ otevřete **prohlížeč otázek**: seznam otázek v pořadí kurzu a vybraná otázka tak, jak ji uvidí student, se správnou odpovědí. Šipkami ↑↓ procházíte, **Upravit** otevře editor.
- **Stavy kartiček a otázek**.
- **Testy kurzu**: každý test s limitem, hranicí splnění a odhadem, kolik otázek bere z kterého tématu. Varování ukáže, když část testu nemá z čeho brát otázky.
- odkaz na tabulku lekce × testy v záložce [Testy](05-tests.md#co-testy-zkoušejí).
- Souhrn kurzu: struktura, obsah, jazyky, typ struktury, autoři, větev a kontrola datového modelu.

## Struktura a komentáře pro agenta

Na záložce **Struktura** je kurz nakreslený jako bloky, témata a mřížka karet lekcí s jejich kartičkami a otázkami. Bublinou u bloku, tématu, lekce, kartičky nebo otázky napíšete, co se tam má změnit (Enter uloží). Komentáře:

- se pošlou agentovi s **příští zprávou** v chatu,
- nebo hned tlačítky **Upravit podle komentářů** (agent rovnou změní kurz) a **Naplánovat změny** (agent nejdřív navrhne plán).

Názvy na kartách jsou odkazy do editorů.
