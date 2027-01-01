# 6. Agent

Agent je váš Claude Code (nebo Codex) s nástroji pro práci s kurzem. Čte strukturu, lekce, pravidla a studijní materiály a vytváří či upravuje obsah přes stejné nástroje a stejnou kontrolu datového modelu jako editory.

Aplikace funguje i bez agenta: když na počítači není nainstalovaný a přihlášený Claude Code ani Codex, chat a tlačítka, která agenta potřebují, se skryjí (místo nich je odkaz do **Nastavení**). Editory, náhled, testy, automatické kontroly, report revize, publikování i sdílení fungují dál.

## Chat

Chat je ukotvený vlevo od obsahu a je k dispozici po stažení kurzu. **Agent → Zobrazit / skrýt agenta** (⇧⌘L) ho schová a ukáže. Tlačítka v hlavičce chatu:

- **Nová konverzace** (⇧⌘N): předchozí zůstane v historii,
- **Historie konverzací**: přepnutí na starší konverzaci, **Smazat konverzaci** (obsah kurzu se nezmění),
- **Plány agenta** (⌥⌘P), viz [Plány](#plány),
- **Plovoucí okno / ukotvený panel**: chat jako samostatné okno, které posunete za hlavičku a zvětšíte za okraje,
- **Minimalizovat chat**: plovoucí chat se změní v kulatou bublinu.

Napište, co má agent udělat, a stiskněte Enter (Shift+Enter je nový řádek). Například:

- *„Navrhni strukturu kurzu podle studijních materiálů.“*
- *„Vytvoř obsah lekce: 3 kartičky a 6 otázek různých typů.“*
- *„Přelož vybranou lekci do angličtiny.“*

Na konci odpovědi agent navrhne **další krok**: ukáže se šedě v prázdném poli zprávy (např. „Přidej k lekci 6 otázek   ⇥ Tab“). **Tab** nebo **→** ho vloží do pole, kde ho upravíte nebo rovnou odešlete; když napíšete něco jiného, návrh se nepoužije. Návrh si konverzace pamatuje i po znovuotevření. Agent ví, co máte otevřené (lekci, kartičku, otázku, test), takže stačí psát „tato lekce“ nebo „vybraná otázka“.

Během práce chat ukazuje, co agent dělá (*Čtu lekci*, *Přidávám otázku*, *Nastavuji rozsah testu*…). **Zastavit** práci přeruší. Strom i otevřený editor se po změnách agenta samy načtou znovu.

**Další zprávu můžete poslat i během práce.** Napište ji a stiskněte **Enter**: zařadí se do fronty nad polem zprávy a agent ji vezme, jakmile dokončí, na čem pracuje. Zprávy jdou po jedné v pořadí, v jakém jste je poslali; čekající zprávu můžete tužkou vrátit do pole a upravit, nebo křížkem odebrat. Do běžící práce zpráva nezasáhne; když má agent přestat hned, použijte **Zastavit**. Po zastavení, po chybě, nebo když na vás čeká návrh plánu či pravidel, fronta počká a pustíte ji tlačítkem **Pokračovat**.

## Režimy, Eco a model

Pod polem zprávy jsou volby pro tento požadavek:

- **Režim**: **Agent** rovnou vytváří a upravuje obsah kurzu; **Plán** nejdřív navrhne strukturu a obsah a nic nemění, dokud plán neschválíte.
- **Eco**: agent méně přemýšlí, mění jen to, oč žádáte, a odpovídá stručně (šetří tokeny).
- **Model**: modely Claude (Výchozí, Opus, Sonnet, Haiku) a, je-li nainstalovaný Codex, jeho modely.
- **Effort**: sloupečky vedle modelu určují, jak důkladně model přemýšlí: **Low**, **Medium**, **High**, **Extra high**, **Max** (jen úrovně, které model má). Vyšší úroveň bývá pečlivější, ale pomalejší a spotřebuje víc tokenů. **Default** nechá úroveň podle nastavení Claude Code nebo Codexu. Volba se pamatuje pro každý model zvlášť; se zapnutým **Eco** platí vždy **Low**. U modelu bez úrovní se sloupečky nezobrazí.
- **Limity předplatného**: kroužek ukazuje čerpání předplatného (jako `/usage` v Claude Code); kliknutím uvidíte okna limitů a kdy se obnoví. Pod odpovědí je řádek se spotřebou tokenů.

## Přílohy

Ke zprávě přiložíte:

- **soubory** (md, docx, pptx, pdf, html, txt): tlačítkem **Přiložit soubory** nebo přetažením do chatu. Soubory se přidají do studijních materiálů kurzu a ke zprávě,
- **studijní materiály**: tlačítko **Materiály** v chatu ukáže materiály kurzu, **Přiložit** jeden přidá ke zprávě; **Spravovat materiály** otevře záložku Materiály,
- **obrázek** (snímek obrazovky): vložte ho ⌘V nebo přetáhněte (nejvýš 10 MB); agent si ho prohlédne,
- **odkaz** na knihu uuBookKit nebo dokument uuManagementKit ve zprávě: aplikace nabídne stránky ke stažení, stáhne je s vaším přihlášením a přiloží jako materiál.

Ke zprávě se přidávají i komentáře ke struktuře ([Obrazovka kurzu](03-course-screen.md#struktura-a-komentáře-pro-agenta)), komentáře z náhledu a nálezy kontroly poslané tlačítkem **Probrat s agentem**. Blok, téma, lekci, kartičku, otázku nebo test můžete také **přetáhnout do chatu** ze stromu kurzu, z výsledků hledání nad stromem nebo ze záložky **Struktura**: připojí se ke zprávě jako *Část kurzu* a vy jen napíšete, co s ní udělat. Přílohy jsou vidět nad polem zprávy a křížkem je odeberete.

## Plány

V režimu **Plán** agent odpoví plánem: navrženou strukturou (bloky → témata → lekce → kartičky a otázky), shrnutím a případně otázkami. Plán se otevře přes celé okno:

- **Číst**: struktura jako mřížka karet lekcí. Lekce, kartičky, otázky, témata i bloky přetahujete myší; bublinou napíšete komentář pro agenta.
- **Upravit**: osnova s poli: názvy, cíle lekcí, typy položek, co plán s částí kurzu udělá (ponechat, nové, upravit, smazat), přidávání a odebírání.
- **Shrnutí a otázky** jsou na začátku plánu, nad jeho strukturou: nejdřív shrnutí agenta (**Upravit text**), pod ním jeho otázky s možnostmi (**Jiné…** pro vlastní odpověď). **Upravit plán podle odpovědí** pošle odpovědi a agent plán přepracuje. Na obě části skočíte z obsahu vlevo; nezodpovězené otázky ukazuje i tlačítko **Otázky** v záhlaví.

Dole jsou akce **Revize** (pošle plán zpět s komentáři a obecnou poznámkou: **Poslat k přepracování**), **Zahodit plán**, **Návrh agenta** (zahodí vaše úpravy) a **Provést plán**, po úpravách **Provést upravený plán**. Agent pak plán provede v režimu Agent. Esc nebo křížek plán zavře.

Čeká-li plán na schválení, v hlavičce je **Plán ke schválení**. Všechny plány kurzu ze všech konverzací (návrhy, schválené, nahrazené, zahozené) jsou v **Agent → Plány agenta…** (⌥⌘P).

## Co agent smí a jak ho vrátit

- Agent mění soubory kurzu jen přes své nástroje, se stejnou kontrolou datového modelu jako editory. Do uuCourseKit nezapisuje: změny odešlete až [publikací](11-versions-and-publishing.md#publikace).
- Pravidla, která vyplynou z vašich požadavků, agent zapisuje do pravidel kurzu ([Pravidla](07-rules-and-materials.md#pravidla)).
- Persony testu personou agent čte a upravuje zvlášť od pravidel ([Test personou](08-check-and-review.md#test-personou)). Cílová skupina v pravidlech určuje, jak agent píše obsah; test personou čte jen persony. Když změníte cílovou skupinu, agent se zeptá, zda má upravit i personu.
- Před větší prací agenta si uložte [ruční verzi](11-versions-and-publishing.md#verze). Změny agenta vrátíte obnovením položek z verze; ⌘Z vrací jen vaše vlastní změny a zastaví se, když agent mezitím změnil tytéž položky.
