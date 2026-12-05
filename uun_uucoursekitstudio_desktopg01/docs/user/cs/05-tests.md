# 5. Testy

## Druhy testů

uuCourseKit pozná test podle kategorie, skrytí a místa, kde na něj kurz odkazuje. Aplikace obvyklé kombinace pojmenovává, abyste vybrali druh a dostali rozumné nastavení:

| Druh | Kde je | Poznámka |
| --- | --- | --- |
| **Checkpoint** | test na konci bloku, student ho vidí v menu kurzu | nejvýš jeden na blok |
| **Závěrečný test** | závěrečný test celého kurzu | nejvýš jeden v kurzu |
| **Zkušební test** | procvičovací test mezi zkušebními testy | může jich být víc |
| **Zkouška** | test s **limitem na test** (jeden časový limit pro celý test, např. certifikační zkouška) mimo menu kurzu a zkušební testy | nová zkouška je skrytá (student se k ní dostane odkazem) a má podíl skrytých otázek |
| **Jiný test** | test s limitem na otázku, jiná kategorie (vstupní, rozřazovací…) | ponechá se, jak je |

## Přidání testu

Test přidáte několika způsoby:

- ve stromu kurzu tlačítkem **Přidat test** ▾ pod oddílem Testy,
- na záložce **Testy** tlačítkem **Přidat test** ▾ nebo tlačítkem u prázdného místa (**Vytvořit checkpoint**, **Vytvořit závěrečný test**, **Vytvořit zkoušku**),
- v editoru bloku (**Checkpoint bloku**),
- požádáte agenta.

Nabídka **Přidat test** ukazuje jen to, co jde vytvořit: **Checkpoint bloku** pro bloky, které ho ještě nemají, **Závěrečný test**, jen když ho kurz nemá, a vždy **Zkouška** a **Zkušební test**.

Nový test začíná s výchozím nastavením podle druhu:

| Druh | Časový limit | Otázek | Doba | Splnění | Výborně | Skryté otázky |
| --- | --- | --- | --- | --- | --- | --- |
| Checkpoint | limit na test | 20 | 40 min | 60 % | 90 % | 0 % |
| Závěrečný test | limit na test | 30 | 60 min | 60 % | 90 % | 0 % |
| Zkušební test | limit na test | 20 | 40 min | 60 % | 90 % | 0 % |
| Zkouška | limit na test | až 30 | 15 min | 1 % | 90 % | 30 % |

Všechny začínají s 30 % otázek vybíraných z dříve chybně zodpovězených; zkouška je skrytá a míchá otázky mezi rozsahy.

## Editor testu

Test otevřete ve stromu nebo na záložce Testy. Editor obsahuje:

- **Druh testu** (u checkpointu i **Blok**), **Název**, **Popis**, **Kategorie**,
- **Časový limit testu**: **Limit na test** (výchozí; jeden časový limit pro celý test, počet otázek je maximum) nebo **Limit na otázku** (každá otázka má svůj časový limit, maximální doba testu je horní mez); **Počet otázek** a **Max. doba testu (min)**,
- **Podíl dříve chybně zodpovězených (%)**, **Minimum ke splnění (%)**, **Minimum na výbornou (%)**,
- **Zobrazit test mezi zkušebními testy** (vypnuté: test není v menu kurzu ani mezi zkušebními testy, student se k němu dostane jen odkazem; u checkpointu a závěrečného testu se nenabízí, ty jsou v menu kurzu vždy), **Po testu zobrazit odpovědi**, **Míchat otázky mezi rozsahy**, **Hodnotit rozsahy zvlášť** (každý rozsah má vlastní minimum ke splnění),
- **Otázky testu – rozsahy lekcí (1–10)**,
- **Smazat test** (test se odpojí od bloku nebo kurzu a smaže; vrátíte ho ⌘Z).

## Rozsahy lekcí

**Rozsah** je souvislý úsek lekcí kurzu (**Od lekce**, **Do lekce**). **Podíl testu (%)** říká, kolik procent otázek testu z rozsahu pochází; součet všech rozsahů musí být 100 % (ukazuje ho **Součet podílů**). **Skryté otázky (%)** určuje, kolik procent otázek rozsahu bude skrytých.

U každého rozsahu vidíte, kolik lekcí obsahuje a kolik otázek z něj test bere, a ukazatele **viditelné** a **skryté** ve tvaru *potřeba / k dispozici*. Červeně svítí, když otázek není dost; žlutě, když jich je méně než dvojnásobek (student, který test opakuje, uvidí stejné otázky).

Dále můžete nastavit:

- **Míchat otázky** v rozsahu,
- **Povinné otázky** (nejvýš 10), které test dá vždy,
- **Vybrané otázky (jen z nich)** (nejvýš 10), když má rozsah brát jen určité otázky,
- při **Hodnotit rozsahy zvlášť** také **Minimum ke splnění** a **Minimum na výbornou** rozsahu.

**Přidat rozsah** přidá další (nejvýš 10), **Rozdělit po tématech** rozdělí lekce testu na rozsahy po tématech s podíly podle počtu otázek.

## Kontroly testů

Aplikace testy průběžně kontroluje. Chyby a varování jsou u testu (ve stromu **!**, na záložce Testy štítek s počtem chyb a varování) a v editoru. Kontroluje se například:

- test nemá žádný rozsah nebo součet podílů není 100 %,
- hranice pro výbornou je nižší než hranice splnění, chybí doba nebo počet otázek,
- rozsah nemá začátek nebo konec, začíná za svým koncem, checkpoint sahá mimo lekce svého bloku,
- rozsah nemá dost viditelných nebo skrytých otázek,
- vybraná otázka v kurzu není nebo leží mimo lekce rozsahu,
- zkouška nepoužívá skryté otázky,
- otázky mají dohromady delší časový limit, než trvá test.

Pro celý kurz se hlásí blok bez checkpointu, kurz bez závěrečného testu a skryté otázky, které nezobrazí žádný test.

## Záložka Testy

Záložka **Testy** ukazuje, kde mají testy kurzu být: každý blok s checkpointem (nebo **bez checkpointu**), **Závěrečný test kurzu**, **Zkouška** (nepovinná), zkušební a jiné testy. U testu je shrnutí (např. *20 otázek · 40 min · splnění 60 %*) a stav kontroly (**OK**, počet chyb nebo varování). Kliknutím otevřete editor.

## Co testy zkoušejí

Tabulka **Co testy zkoušejí: lekce × testy** (na záložce Testy i v Přehledu jako mapa pokrytí) má v řádcích lekce po tématech a ve sloupcích testy. Buňka je odhad, jaký podíl otázek testu pochází z lekce (rozsah se rozdělí mezi lekce podle počtu jejich otázek). Další sloupce ukazují materiály lekce, počet viditelných a skrytých otázek a kolik testů lekci zkouší. Lekce, kterou nezkouší žádný test, je zvýrazněná; řádek **Bez poolu (ztraceno)** ukazuje část testu, která nemá z čeho brát otázky.

**Barvy buněk** přepnete na **Podíl v testu**, **Nálezy revize** nebo **Úspěšnost persony** (po [kontrole](08-check-and-review.md)). Kliknutím na záhlaví testu uvidíte, ze kterých studijních materiálů test zkouší a jaká část otázek je z lekcí bez materiálu.

Testy se do uuCourseKit dostanou publikací; nový checkpoint se s blokem propojí, jakmile v uuCourseKit vznikne.
