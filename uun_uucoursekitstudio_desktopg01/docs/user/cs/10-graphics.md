# 10. Grafika

Kurz potřebuje obrázky témat (dlaždice v menu kurzu) a obrázky odpovědí u otázek T04 a T05. Přehled toho, co je a co chybí, je na záložce **Grafika**.

## Generování obrázků

Obrázky může vytvořit obrázkový model OpenAI. Nejdřív ho zapněte: **Nastavení… → Integrace → Generování obrázků (OpenAI) → Nastavit…**

- **Povolit generování obrázků**,
- **OpenAI API klíč** (uloží se zašifrovaně; klíč z proměnné prostředí `OPENAI_API_KEY` má přednost),
- **Model**: výchozí, jiný ze seznamu, nebo **Jiný model…** s vlastním názvem.

Co opustí váš počítač: popis obrázku jde do OpenAI. Každý obrázek platí účet OpenAI daného klíče (centy za obrázek). Na jeden požadavek vzniknou nejvýš 4 obrázky a za stejný popis se neplatí dvakrát.

Vygenerovaný obrázek se uloží do složky `assets` kurzu a do uuCourseKit se nahraje při publikaci.

## Styl obrázků kurzu

Karta **Styl obrázků kurzu** ukazuje pravidla o obrázcích (oddíl **Grafika** v pravidlech kurzu). Bez nich se použije výchozí styl: čistá plochá ilustrace, jemné barvy, světlé pozadí, bez textu. Pro jednotný vzhled:

- **Navrhnout styl s agentem**: agent navrhne několik krátkých pravidel podle cílové skupiny a obsahu a po vašem souhlasu je zapíše,
- **Upravit v pravidlech**: otevře pravidla kurzu.

## Obrázky témat

Karta **Obrázky témat** ukazuje, kolik témat má obrázek, a mřížku témat:

- **Vygenerovat chybějící (N)**: vytvoří obrázek každému tématu bez obrázku, jeden po druhém, ve stylu kurzu,
- **Požádat agenta**: totéž udělá agent v chatu,
- **Průhledné pozadí a tvar dlaždice (N)**: u nových obrázků udělá bílé pozadí průhledné a ořízne obrázek na kresbu ve tvaru dlaždice (176 × 96); nic se znovu negeneruje,
- u tématu **Vygenerovat…** nebo **Přegenerovat…**: napíšete, co má být na obrázku jinak (nepovinné), a zvolíte **Vygenerovat** nebo **Agentovi**,
- **Otevřít téma** a odkaz na úpravu zadání a obrázku v editoru tématu.

Nový obrázek má štítek **nový**, dokud ho nepublikujete.

### Obrázek v editoru tématu

V editoru tématu je pole **Obrázek tématu**: ukazuje obrázek z uuCourseKit nebo nový obrázek. **Vybrat soubor…** vybere obrázek z disku, **Vygenerovat…** otevře zadání obrázku ve stylu kurzu, které můžete před vytvořením upravit (**Vytvořit obrázek**). **Zrušit nový obrázek** ho zahodí. Pak téma uložte. K obrázku můžete napsat i **komentář pro agenta**, který se pošle s příští zprávou.

## Obrázky v otázkách

Karta **Obrázky v otázkách** vypíše otázky T04 a T05 a u každé, kolik odpovědí nemá obrázek (*chybí 2 z 4*). Kliknutím otevřete otázku. Obrázek odpovědi vyberete nebo vygenerujete přímo v editoru otázky (**Vybrat obrázek**, **Vygenerovat…** s popisem obrázku). Obrázky se nahrávají zvlášť pro každý jazyk kurzu.
