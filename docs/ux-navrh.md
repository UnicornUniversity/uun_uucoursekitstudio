# Návrh zjednodušení UI – uuCourseKit Studio (12/2026)

Hlavní problém: aplikace přidávala funkce tam, kde zrovna vznikl problém. Proto jsou údržbové akce na obrazovkách pro jiný úkol (Sjednotit vzhled v Publikaci). Proto má jeden pojem několik významů (Stáhnout, Publikovat, Pokrytí, Přehled). A proto existuje několik pohledů na totéž (Změny / Historie / Verze).

Postupuje se třemi principy:

1. **Každá obrazovka má jeden úkol.** Publikace odesílá změny do uuCourseKit. Nic dalšího.
2. **Jedno slovo znamená jednu věc.** „Stáhnout“ a „Publikovat“ se týkají jen výměny s uuCourseKit.
3. **Co se dá udělat automaticky, nemá tlačítko.** Uživatel vidí jen výjimku, třeba konflikt nebo chybu.

---

## 1. Panel Publikace (priorita 1)

### Současný stav (screenshot)
- Dvě zaškrtávací pole a tlačítko „Sjednotit vzhled“ jsou vidět, i když není co publikovat.
- Řádek „Cíl: větev 6b05…“ ukazuje technická ID.
- Karta „Sdílená data“ má vlastní „Stáhnout“ a „Nahrát do větve“. Je to druhý synchronizační mechanismus vedle hlavního.
- Modré tlačítko „Publikovat“ je neaktivní. Vypadá to jako chyba, ne jako stav „vše je hotovo“.

### Návrh
| Prvek | Změna |
|---|---|
| **Sjednotit vzhled kartiček a otázek** | Z Publikace pryč. Stane se z toho **automatický nález v Kontrole**, viz bod 4: „N kartiček a otázek nemá jednotný vzhled → Opravit vše“. Nové položky vzhled dostávají samy, takže jde jen o údržbu starších dat. |
| **Publikovat vše / jen vybrané** | Jeden přepínač nad seznamem změn: **Všechny změny (N) · Vybrat…** Volba „Publikovat vše, nejen změny“ je servisní, patří pod rozbalovací **Pokročilé**. Teď se obě pole dají zaškrtnout naráz a výsledek pak není jasný. |
| **Prázdný stav** | Když není co publikovat, zobrazí se jen jedna zelená karta: **✓ Vše je publikované · ověřeno 7:53** a vedle ní sekundární „Zkontrolovat znovu“. Bez voleb a bez zašedlého primárního tlačítka. |
| **Řádek „Cíl: větev …“** | Zobrazí se název větve. ID budou v tooltipu nebo pod „Pokročilé“. Věta o verzi „Před publikací“ se přesune do potvrzovacího dialogu. |
| **Sdílená data** | Z Publikace pryč, synchronizují se samy (bod 2). V potvrzovacím dialogu bude jen řádek „+ pravidla, materiály a výsledky kontroly“. |
| **Předat kolegovi** | Zůstává, ale jako sekundární odkaz pod hlavním tlačítkem: „Nemůžete publikovat? Předat kolegovi“. |

Výsledná podoba: hlavička (Publikovat N), souhrnné chipy, případně konflikty k rozhodnutí, seznam změn a sbalené Operace.

---

## 2. Stáhnout × Publikovat × Sdílená data (priorita 1)

### Proč to mate
- „Stáhnout“ má v hlavičce ikonu `sync` (kruhové šipky), tedy obousměrnou. Publikovat má ikonu cloud-upload. Směr výměny z ikon není poznat.
- „Stáhnout“ se v aplikaci používá pro pět různých věcí: kurz z uuCourseKit, sdílená data, offline kopii materiálu, aktualizaci aplikace a filtr „Stažené“.
- Sdílená data mají vlastní „Stáhnout / Nahrát“, a přitom se nahrávají i s každou publikací. Uživatel tak řeší dvě synchronizace a neví, která je ta pravá.

### Návrh
1. **Jeden synchronizační blok v hlavičce** se dvěma směry a se stavem:
   `↓ Aktualizovat (3)` `↑ Publikovat (12)`, pod nimi drobně „synchronizováno 7:53“.
   Ikony budou šipka dolů a šipka nahoru, obě s cloudem. Číslo u ↓ ukazuje změny čekající na serveru, číslo u ↑ lokální změny.
   Alternativa: ponechat slovo „Stáhnout“, ale jen pro tuto akci a s ikonou ↓.
2. **Sdílená data budou neviditelná:**
   - stáhnou se a sloučí automaticky při každém stažení kurzu (nálezy, komentáře a značky už se dnes slučují),
   - nahrají se automaticky s publikací (to už dnes platí),
   - UI se ukáže jen při **konfliktu** („Pravidla ve větvi změnil X – Použít jejich / Ponechat moje“), a to jako proužek v kurzu, podobně jako dnešní `ShareOffer`.
   - Karta ShareCard zmizí z Publikace i z Reportu. Ruční „Nahrát teď“ zůstane jen v menu kurzu, pro případ „chci kolegovi poslat pravidla bez publikace“.
3. **Přejmenovat ostatní významy „Stáhnout“:**
   - materiály: „Uložit offline“ / „Aktualizovat offline kopii“,
   - filtr na dashboardu: „Stažené“ → „Připravené offline“, nebo filtr zrušit,
   - aktualizace aplikace: „Aktualizovat a restartovat“.
4. **„Sdílená data“ přejmenovat**, pokud zůstanou vidět, na **„Podklady pro spoluautory“** (pravidla, materiály, kontrola). Současný název neříká, co v nich je.

---

## 3. Změny × Historie × Verze (priorita 2)

Teď existují čtyři pohledy na rozdíly: Změny v kurzu (ChangeReview), Historie, Verze → Porovnat a karta „Změny v kurzu“ v Reportu. Vracet změny jde z pěti míst. Navíc jsou prohozené ikony: Historie má `clock`, Verze má `history`.

**Návrh:**
- **Historie** bude jediná časová osa a verze v ní budou milníky (už to tak částečně je). Záložka **Verze** se změní na filtr „Jen verze“ v Historii. Export a import zálohy se přesunou do menu kurzu.
- **Změny v kurzu** (ChangeReview) zůstanou jako *režim procházení*, který se otevírá odkudkoli. Karta „Změny v kurzu“ zmizí z Reportu kontroly, zůstane jen odkaz v hlavičce.
- Ve Verzích se sloučí „Projít změny“ a „Porovnat s aktuálním“ do jednoho dialogu.

---

## 4. Údržba kurzu jako automatické nálezy v Kontrole (priorita 2)

Hromadné opravy, které dnes leží na nesouvisejících místech:
- Sjednotit vzhled kartiček a otázek (Publikace),
- Průhledné pozadí a tvar dlaždice (Grafika),
- případné budoucí migrace formátu.

**Návrh:** Kontrola při každém spuštění (a po stažení) projde tato pravidla a nesoulad nahlásí jako nálezy s kategorií **„Formát“**. Každý nález má akci **Opravit** a skupina má **Opravit vše (N)**. Uživatel tak nemusí vědět, že nějaká údržbová funkce existuje: nález se mu sám ukáže, když je potřeba. Funguje i Zpět a historie.

---

## 5. Terminologie (priorita 2, levné)

| Dnes | Problém | Návrh |
|---|---|---|
| Stavy → „Publikovat zrevidované (N)“, „Publikovat vše v revizi“ | koliduje s publikací do uuCourseKit | „Označit jako publikované“ |
| „Revize“ | stav položky i činnost | stav „Ke kontrole“, činnost „Revize“ |
| „Pokrytí“ | materiály → lekce i lekce → testy | „Pokrytí materiálů“ / „Pokrytí testy“ |
| Matice lekce × testy | 3× (Přehled, Testy, Kontrola) pod třemi názvy | jedno místo (Testy), jinde odkaz |
| „Přehled“ | záložka a dva odkazy ve stromu | odkazy ve stromu „Otevřít strukturu“ / „Všechny testy“ |
| „Materiály“ | záložka kurzu i záložka v chatu | v chatu „Přiložené“ |
| Moje / Převzaté vs. Vše moje / Vše z uuCourseKit; „Která verze platí?“ | „verze“ = snapshot i varianta | všude „Moje / Z uuCourseKit (Kolegy)“ a titulek „Co platí?“ |
| „Zrevidováno“ | položky i změny | „Zrevidováno N položek“ / „Prošli jste N změn“ |
| Obnovit ze zálohy / Načíst zálohu… | dvě slovesa | všude „Obnovit ze zálohy…“ |

---

## 6. Hustota informací (priorita 3)

- **Řádek nálezu v Kontrole:** nejvýš 3 chipy (závažnost, kategorie, 💬N). Ostatní se ukážou po najetí myší. Z 8 akcí zůstanou viditelné 2 (hlavní **Opravit** nebo **Přijmout návrh**, a **Není to chyba**), zbytek bude v menu „⋯“.
- **Report kontroly:** zmizí ShareCard a karta Změny. Zůstanou metriky a „Předat agentovi“.
- **Přehled:** 8 KPI dlaždic se sníží na 4 (Obsah, Revize, Nálezy, Testy) a zbytek bude v detailu. Metriky „Zrevidováno“ a „Kontrola agentem“ se zobrazí jako jeden ukazatel se dvěma segmenty.
- **Hlavička kurzu** („větev 6b05… · otevřít v uuCourseKit ↗ · staženo …“): místo ID se zobrazí název větve, ID budou v tooltipu.
- **Grafika:** z hlavní lišty se odebere „Průhledné pozadí…“ (bod 4). Zůstanou „Vygenerovat chybějící“ a „Požádat agenta“.
- **Komentáře:** tři systémy s různým publikem (pro agenta, pro kolegy, pro obojí). U pole komentáře by mělo být vidět, kdo ho uvidí: „👤 kolegové“ / „🤖 agent“.

---

## Pořadí realizace

| # | Krok | Náročnost | Dopad |
|---|---|---|---|
| 1 | Publikace: pryč Sjednotit vzhled a Sdílená data, jeden přepínač, prázdný stav, název větve | S | vysoký |
| 2 | Hlavička: ↓ / ↑ ikony, jednoznačné „Stáhnout“, přejmenovat ostatní „Stáhnout“ | S | vysoký |
| 3 | Sdílená data automaticky při stažení, UI jen při konfliktu | M | vysoký |
| 4 | Údržba jako nálezy Kontroly (vzhled, dlaždice) | M | střední |
| 5 | Terminologie (tabulka v bodě 5) + uživatelská dokumentace | S | střední |
| 6 | Sloučení Verze do Historie, odstranění duplicitních diffů | M–L | střední |
| 7 | Hustota: řádek nálezu, Report, Přehled | M | střední |
