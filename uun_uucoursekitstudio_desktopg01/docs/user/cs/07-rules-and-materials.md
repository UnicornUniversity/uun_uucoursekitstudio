# 7. Pravidla a studijní materiály

## Pravidla

Pravidla říkají agentovi, jak má kurz tvořit: cílová skupina, jazyk a tón, struktura, kartičky, typy otázek, styl obrázků… Jsou to obyčejné Markdown soubory:

- **pravidla kurzu**: `rules.md` ve složce kurzu, pravidla `R-001`, `R-002`…,
- **pravidla pro všechny kurzy**: `GLOBAL_RULES.md` ve složce projektů, pravidla `G-001`…

Agent dostává obojí s každou zprávou. Pravidla, která vyplynou z vašich požadavků („otázky vždy se zpětnou vazbou“), zapisuje sám.

### Kde pravidla najdete

- **Pravidla kurzu** nahoře ve stromu kurzu nebo **Kurz → Pravidla…** (⌥⌘R),
- **Soubor → Pravidla pro všechny kurzy…** (otevře se i bez otevřeného kurzu).

Přepínač **Která pravidla** volí **Tento kurz** nebo **Všechny kurzy**.

### Úpravy pravidel

Pravidla jsou rozdělená do oddílů: **Obecné**, **Struktura kurzu**, **Kartičky**, **Otázky**, **Jazyk a styl**, oddíly jednotlivých lekcí (**Lekce: …**) a případně **Grafika** (styl obrázků).

- Text pravidla upravíte přímo na místě; uloží se hned. Pravidlo smažete ikonou koše.
- Nové pravidlo napíšete do pole **Nové pravidlo a Enter…** dole, s výběrem **Oddílu**.
- **Zobrazit Markdown** ukáže celý soubor k volným úpravám; uložíte ho tlačítkem **Uložit** nebo ⌘S. **Zobrazit pravidla** vás vrátí.

### Pravidla z příručky

**Z příručky** vytvoří pravidla z existujícího návodu nebo stylové příručky: vložte odkaz na knihu uuBookKit, dokument uuManagementKit nebo webovou stránku (**Načíst**), nebo vyberte soubor md, txt, docx, pptx, pdf či html (**Vybrat soubor** nebo přetažením). Příručka se stáhne mezi studijní materiály kurzu a agent v nové konverzaci navrhne pravidla. V chatu se objeví karta **Návrh pravidel**: odškrtněte, co nechcete, a klikněte na **Zapsat pravidla**. O změny návrhu požádáte v chatu; **Zahodit** návrh zahodí.

### Sdílení pravidel

- **Exportovat** uloží pravidla do zipu, který pošlete jinému autorovi.
- **Importovat** (nebo přetažení zipu či .md do dialogu) ukáže, co soubor obsahuje. Zvolíte **Kam** (Všechny kurzy, Tento kurz) a **Jak**: **Přidat chybějící** (stejná pravidla se přeskočí, nová dostanou vaše číslování) nebo **Nahradit moje** (předchozí verze se neuloží, raději nejdřív exportujte).

## Studijní materiály

Materiály jsou podklady, ze kterých agent kurz tvoří: soubory a odkazy. Najdete je na záložce **Materiály** nebo v nabídce kurzu **Studijní materiály**.

### Přidání materiálu

- **Soubory** (md, txt, html, docx, pptx, pdf): přetáhněte je na dlaždici **Přetáhněte soubory sem**, nebo na ni klikněte a vyberte z disku. Soubor se zkopíruje do projektu a aplikace z něj vytáhne text.
- **Odkazy**: do pole **Vložte odkaz** vložte adresu a stiskněte Enter (**Přidat odkaz**). Aplikace pozná, co odkaz je:
  - **kniha uuBookKit** nebo **dokument uuManagementKit**: nejdřív vyberete stránky a podstránky ke stažení (zaškrtnutí stránky zahrne i podstránky; **Hledat stránku…**), pak se s vaším přihlášením do Plus4U stáhne offline kopie textu,
  - **webová stránka**: stáhne se její text.
- Adresu můžete vložit i ⌘V kamkoli na záložce mimo textové pole.
- Soubory přetažené do chatu agenta se mezi materiály přidají také.

### Práce s materiály

Seznam má dvě části: **V projektu (offline)** a **Odkazy (online)**. U materiálu jsou akce:

- **Zobrazit**: text, který agent čte, s polem **Hledat v textu**, odkazem na originál (**Otevřít online**, **Otevřít soubor**, **Zobrazit ve složce**),
- **Uložit offline** / **Aktualizovat offline kopii**: uloží nebo obnoví text dokumentu v projektu (s průběhem *Ukládám 3/40…*),
- **Odebrat**: odebere materiál z projektu (u souboru i jeho kopii); obsah kurzu se nezmění.

Agent materiály čte po částech, hledá v nich a s knihami uuBookKit a dokumenty uuManagementKit umí pracovat i přímo.

### Obrázky v materiálech

**Soubory pdf, pptx a docx** si agent umí i prohlédnout, nejen přečíst. Platí to také pro soubory, které jste přidali dřív, než to aplikace uměla.

- Agent zjistí, na kterém snímku nebo straně obrázky jsou, a otevře jen ty, které potřebuje. Stačí napsat *„podívej se na schéma na snímku 20“* nebo *„v přiložené prezentaci je schéma ekosystému, dej ho na rub této kartičky“*.
- **pdf a pptx**: vidí celou stranu nebo snímek, tedy i schémata nakreslená z čar a tvarů. Do kurzu převezme celou stranu nebo snímek, jeden obrázek, nebo výřez.
- **docx**: vidí jednotlivé obrázky a kresby, ne celé stránky. Dokument Word nemá stránky pevně dané, agent se proto řídí nadpisem a popiskem u obrázku.
- Převzatý obrázek dostane pod sebe popisek se zdrojem (název souboru a strana nebo snímek), nebo popisek, jaký chtějí pravidla kurzu. Může být v kartičce, otázce, textové odpovědi i popisu lekce, tématu, bloku nebo testu. U otázek T04 a T05 se stane obrázkem odpovědi, tam popisek není.
- PDF bez textu (naskenované strany nebo samotné schéma) jde přidat také, agent ho čte z obrazu. Hledání v textu a ověření pokrytí v něm ale nic nenajdou.
- Do uuCourseKit se nahraje až při publikaci, jako každý nový obrázek.

Snímky a kresby z Wordu kreslí aplikace sama, drobnosti (písmo, zalomení textu, efekty) se proto mohou od PowerPointu a Wordu lišit. Grafy vložené z Excelu, obrázky TIFF a kresby ze starých verzí Wordu nakreslit neumí a agent to řekne. Pomůže uložit soubor jako PDF a přidat ho mezi materiály, nebo vložit do chatu snímek obrazovky.

### Pokrytí lekcí materiály

Tabulka **Pokrytí lekcí materiály** ukazuje, která lekce vychází ze kterého materiálu; zaškrtnutím pokrytí nastavíte. Lekce bez materiálu jsou zvýrazněné. Agent pokrytí zapisuje sám, když lekci tvoří z materiálů. Pokrytí využívá i [mapa pokrytí testy](05-tests.md#co-testy-zkoušejí) a dlaždice **Materiály** v Přehledu.

U materiálu s kapitolami (kniha uuBookKit, soubor s nadpisy `##`; u prezentace je kapitolou snímek, u vícestránkového PDF strana) má tabulka vedle sloupce materiálu i sloupce jeho **kapitol 1. úrovně**; šipka v záhlaví je skryje nebo ukáže. Číslo v buňce říká, kolik oddílů kapitoly lekce učí (najetím myší uvidíte které), šedá buňka znamená, že lekce ještě nebyla ověřená. Řádek **Pokrytí kapitoly** dole ukazuje, kolik procent oddílů kapitoly učí aspoň jedna lekce. Sloupce kapitol plní ověření pokrytí (tlačítko **Ověřit pokrytí** nad tabulkou) a nedají se zaškrtávat ručně.
