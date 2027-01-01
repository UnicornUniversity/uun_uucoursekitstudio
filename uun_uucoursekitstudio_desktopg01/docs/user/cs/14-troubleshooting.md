# 14. Řešení potíží

## Aplikace se nespustí

macOS hlásí, že je aplikace poškozená nebo od neznámého vývojáře. Sestavení nejsou notarizovaná; jednou spusťte v Terminálu:

```bash
xattr -dr com.apple.quarantine "/Applications/uuCourseKit Studio.app"
```

## Agent neodpovídá nebo hlásí chybu

- Otevřete **Nastavení… → Claude Code a pluginy → Otevřít…** a zkontrolujte, že je Claude Code nainstalovaný a přihlášený. **Zkontrolovat znovu** stav obnoví.
- Chybějící pluginy nainstalujte tlačítkem **Nainstalovat pluginy**. Instalace z uuCodebase potřebuje přístup přes SSH; když selže, projděte v témže dialogu část **Přístup do uuCodebase** – ukáže, který krok chybí (git, klíč SSH, ověření serveru, přístup k repozitáři) a co s ním.
- Vyčerpané předplatné ukáže kroužek **Limity předplatného** v chatu; zkuste jiný model nebo počkejte, až se limit obnoví.
- U Codexu se přihlaste v Terminálu příkazem `codex login`.
- Agent se zasekl: **Zastavit** a zkuste to znovu, případně v **nové konverzaci** (⇧⌘N). Dlouhé konverzace jsou dražší; **Eco** šetří tokeny.

## Plus4U

- Tlačítko účtu hlásí, že přihlášení vypršelo: klikněte na něj a přihlaste se znovu.
- **Stáhnout kurz** a **Publikovat** jsou neaktivní: nejste přihlášení do Plus4U.
- Název kurzu se při propojení nenačte: přihlaste se, nebo ho zadejte ručně.
- Adresa kurzu se nepřijme: musí to být kurz uuCourseKit g02 s parametrem `?bid=` (zkopírujte ji z prohlížeče s otevřeným kurzem).

## Změny zmizely po stažení

Stažení z uuCourseKit přepisuje pracovní stav. Lokální změny jsou ve verzi **Před stažením**: na záložce **Verze** ji porovnejte s aktuálním stavem a obnovte vybrané položky.

## Nejde vrátit změnu

⌘Z vrací jen vaše změny v otevřeném kurzu, dokud běží aplikace, a zastaví se, když agent nebo stažení mezitím změnili tytéž položky. Použijte [verze](11-versions-and-publishing.md#verze).

## Položka neodpovídá datovému modelu

Přehled nebo editor hlásí *Neodpovídá datovému modelu uuCourseKit*. Položka je uložená jako rozpracovaná; opravte pole, u kterého editor ukazuje chybu (nebo požádejte agenta). Do té doby ji publikovat nejde.

## Publikace

- **Nejdřív rozhodněte konflikty**: u každého konfliktu zvolte **Moje** nebo **Z uuCourseKit**.
- **Publikace se zastavila**: přečtěte chybu u operace, opravte příčinu a publikujte znovu; publikace naváže, kde skončila.
- Kontrola se nepodařila: ověřte připojení a přihlášení a klikněte na **Zkontrolovat znovu**.

## Testy hlásí chyby

**!** u testu ve stromu nebo štítek s chybami na záložce Testy: otevřete test a podívejte se na seznam problémů. Nejčastěji nesedí **Součet podílů** (musí být 100 %) nebo rozsah nemá dost otázek; přidejte otázky (i skryté) nebo upravte rozsahy ([Testy](05-tests.md#kontroly-testů)).

## Studijní materiály

- Kniha nebo dokument má stránky, které se nenačetly: **Aktualizovat offline kopii**.
- Stahuje se nejvýš prvních 500 stránek dokumentu; vyberte jen stránky, které potřebujete.
- Agent v prezentaci nebo dokumentu nevidí graf či obrázek (*not shown*): uložte soubor v PowerPointu nebo Wordu jako PDF a přidejte ho mezi materiály, nebo vložte do chatu snímek obrazovky s ním. Viz [Obrázky v materiálech](07-rules-and-materials.md#obrázky-v-materiálech).

## Generování obrázků

- *Zapnuto, ale zatím chybí klíč*: zadejte API klíč zvolené služby (OpenAI nebo Google) v **Nastavení… → Generování obrázků**.
- OpenAI nebo Google hlásí, že model neexistuje: váš klíč k modelu nemá přístup. Vyberte jiný, nebo **Jiný model** a napište jeho název.
- *Tento počítač neumí klíč zašifrovat*: nastavte proměnnou prostředí `OPENAI_API_KEY` (OpenAI) nebo `GEMINI_API_KEY` (Google) a aplikaci spusťte znovu.
- *Google limit or credit reached*: obrázky nemají u Google bezplatný tarif. Zapněte placení účtu v Google AI Studiu.
- *cannot draw a transparent background* nebo *cannot change only a part of a picture*: zvolený model Google to neumí. Vyberte `gemini-nano-banana-3`.

## Aktualizace

*Aplikace se tu nemůže aktualizovat sama*: běží mimo složku Aplikace nebo do ní nemá právo zapisovat. Přesuňte ji do Aplikace. Novou verzi najdete i na [stránce vydání](https://github.com/UnicornUniversity/uun_uucoursekitstudio/releases/latest).

## Kde jsou data

- Kurzy: `~/Documents/uuCourseKit Studio/<kurz>` (**Soubor → Zobrazit kurz ve Finderu**).
- Pravidla pro všechny kurzy: `GLOBAL_RULES.md` ve složce projektů.
- Konverzace, verze, kontrola a revize kurzu: skrytá složka `.studio` ve složce kurzu.
