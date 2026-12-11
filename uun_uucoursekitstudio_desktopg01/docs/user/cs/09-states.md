# 9. Stavy

Každý blok, téma, lekce, kartička, otázka i test má v uuCourseKit stav. Stav určuje, kde je obsah v postupu od přípravy po zveřejnění.

## Stavy a jejich barvy

| Stav | Význam |
| --- | --- |
| **Nový** | položka zatím bez stavu (počáteční) |
| **V přípravě** | autor na ní pracuje |
| **Prochází revizí** | čeká na kontrolu |
| **Publikováno** | hotovo, studenti ji vidí |
| **Pasivní** | vyřazená, ale zachovaná |
| **Uzavřeno** | uzavřená položka (uuCourseKit maže jen uzavřené položky) |

Barevná tečka u položky ve stromu ukazuje její stav. Změna stavu je jen v počítači, vrátíte ji ⌘Z a do uuCourseKit se dostane publikací.

## Změna stavu jedné položky

- V editoru položky pole **Stav**.
- Ve stromu **pravým tlačítkem** na položce: vyberte stav a pak **Jen tato položka**, nebo **Včetně obsahu (N)**, kdy dostane stav i vše pod ní (u bloku témata, lekce, kartičky a otázky).

## Záložka Stavy

Záložka **Stavy** ukazuje, jak daleko je kurz: kolik **lekcí**, **kartiček**, **otázek** a **testů** je v kterém stavu. Nabízí tři kroky postupu jedním kliknutím:

- **Vše v přípravě k revizi (N)**: bloky, témata, lekce, kartičky, otázky a testy v přípravě (a nové) půjdou do revize,
- **Označit zrevidované jako publikované (N)**: kartičky, otázky a lekce, které jste v [náhledu](08-check-and-review.md#náhled-a-revize) označili jako v pořádku,
- **Označit vše v revizi jako publikované (N)**.

„Publikovat“ tu znamená nastavit stav *Publikováno*; do uuCourseKit se změna odešle až při [publikaci](11-versions-and-publishing.md#publikace).

### Hromadná změna

Pod kroky je struktura kurzu s barevným pruhem stavů každé lekce, tématu a bloku a seznam testů.

1. Volbou **Zobrazit** omezíte seznam na jeden stav (**Vše** ukazuje všechno); **Položky lekce** rozbalí kartičky a otázky lekcí.
2. Zaškrtněte řádky, které chcete změnit. Zaškrtnutí tématu zaškrtne i jeho lekce.
3. V liště **Hromadná změna stavu** (*Vybráno N*) zvolte stav. Volba **včetně obsahu** změní i vše pod vybranými bloky, tématy a lekcemi.
4. **Zrušit výběr** výběr zruší.

Zrevidované položky mají v seznamu štítek **zrevidováno**; **Otevřít** u řádku otevře editor.

## Stavy v Přehledu

Na záložce **Přehled** je graf **Stavy kartiček a otázek** s počty v každém stavu.
