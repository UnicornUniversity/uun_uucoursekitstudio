# Logo kurzu (Visual settings) a pročištění záložky Grafika — návrh

Datum: 12. 12. 2026 · Stav: k revizi

## Cíl

1. V aplikaci jde upravit logo kurzu. Je to totéž, co nastavuje modal „Vizuální nastavení“ v uuCourseKit (`/visualSettings`).
2. Logo se všude zobrazuje tak, jak je nastavené.
3. Při stažení se nastavení přečte ze serveru. Při publikaci se nahraje zpět, včetně obrázků, které uuCourseKit z loga generuje.
4. Záložka Grafika má výrazně méně tlačítek.

## Jak to dělá uuCourseKit (zjištěno z veřejného kódu, verze uuCourseKit 3.9.6, uu_plus4u5g02 1.48.0)

Route `visualSettings` jen otevře `Plus4U5Elements.VisualSettingsModal` s `baseUri` kurzu. Nastavení patří celé instanci uuCourseKit (awid, `sys/uuAppWorkspace`), ne jedné větvi.

| Krok | Příkaz | Poznámka |
|---|---|---|
| Načtení | `GET sys/uuAppWorkspace/productInfo/getLogo` | aplikace už volá (`courseKitClient.getLogo`) |
| Uložení nastavení | `POST sys/uuAppWorkspace/productInfo/setLogo` | posílá **jen změněná pole**; pole, které se smazalo, se pošle jako `null` |
| Vygenerované obrázky | `POST sys/uuAppWorkspace/productLogo/set` s `{ type, language: "en", logo: <PNG> }` | multipart, jeden volání na typ |

**Pole nastavení** (dtoOut `getLogo` a dtoIn `setLogo`):
- `title` a `subtitle`: LSI, tedy `{ cs, en, … }`
- `titleLogoUri`: „Nahradit grafikou“, obrázek místo textu názvu
- `textBackground`: `light` nebo `dark`, v UI jako „Barva textu: Světlé / Tmavé“
- `spec`: typ produktu, `"course"` nebo `{ name, icon }`
- `primaryColor`
- `background`: `{ from, to, direction, color }`
- `imageUri`: primární obrázek, a to URL; v modalu se volí z předvoleb nebo jako odkaz, soubor se nahrát nedá
- `imagePlacement`: `upFront` („V popředí“) nebo `watermark` („Vodoznak“)
- `companyLogoUri`: grafika patičky
- `backgroundUri`, `backgroundSize`, `backgroundAlignment`
- `typeMap.{logo,hero,social,icon,top}`: vlastní nastavení pro jednotlivé typy včetně `logoUri`, tedy vlastního nahraného obrázku

**Generované obrázky:** modal vykreslí dva skryté náhledy a převede je do PNG s `pixelRatio: 1`:
- `social`: `Plus4U5Elements.Logo` s `type: "_center"`, šířka 1200 px, výška podle obsahu (náhled 1200 × 630). Použije se jen tehdy, když `typeMap.social.logoUri` není nastavené.
- `icon`: `Uu5Elements.TouchButton` s `size: "s"`. Pozadí přebírá z loga (`background`, `imageUri`), barva textu je `#fff` pro `dark` a `#000` jinak. Použije se jen tehdy, když `typeMap.icon.logoUri` není nastavené.

`Plus4U5Elements.Logo` i `Uu5Elements.TouchButton` jsou veřejné komponenty. Aplikace už načítá uu5 knihovny z CDN přes uu5loader (`src/renderer/index.html`), takže je může použít přímo.

## Rozsah

**Uvnitř rozsahu:** záložka „Základní“, tedy název, podnadpis, barva textu, pozadí loga, primární obrázek s umístěním a grafika patičky. Dále náhled, místní úpravy, publikace nastavení, generování a nahrání obrázků `social` a `icon`, nástroje agenta a nový vzhled záložky Grafika.

**Mimo rozsah:** záložky Logo, Sociální, Ikona a Horní lišta, tedy úpravy `typeMap`. Jejich hodnoty zůstanou beze změny, protože se posílají jen rozdíly. Když má kurz vlastní `typeMap.*.logoUri`, příslušný obrázek se negeneruje, stejně jako v uuCourseKit.

## Data na disku

- `.studio/logo.json`: stav ze serveru, tedy výchozí stav pro rozdíly. Ukládá se **celé** dtoOut `getLogo` (dnes jen podmnožina) a k tomu `image`, což je stažený obrázek pro práci offline.
- `.studio/logo.local.json`: rozpracované místní úpravy, jen změněná pole. Když soubor neexistuje, změna loga nečeká.
- Nový modul `src/main/courseLogo.mjs` rozšíří stávající:
  - `readLogo(dir)`: výsledné logo, tedy server s místními úpravami, a příznak `pending`
  - `setLogoLocal(dir, patch)`: uloží úpravu. Když se výsledek shoduje se serverem, soubor `.local` smaže.
  - `logoChanges(dir)`: seznam změněných polí pro publikaci
  - `discardLogoLocal(dir)`: zahodí rozpracované místní úpravy
- Zálohy a import zálohy (`backup.mjs`): `logo.local.json` patří ke kurzu stejně jako ostatní místní úpravy. Při importu do jiného kurzu se nepřenáší (logo je vázané na kurz, stejně jako dnes pozadí).

## Stažení (`sync/pull.mjs`)

`saveLogo` přepíše jen `logo.json`, místní úpravy zůstanou. Když se pole, které uživatel upravil místně, změnilo i na serveru (proti předchozímu `logo.json`), vrátí pull `logoConflict` se seznamem polí. Po stažení se zobrazí upozornění: „Logo se mezitím změnilo i v uuCourseKit. Platí vaše úprava, při publikaci přepíše: Název.“

## Publikace (`sync/publish.mjs`)

- V náhledu publikace přibude položka **„Logo kurzu“** se změněnými poli (stejně jako „Nastavení kurzu · pole…“).
- Postup:
  1. `setLogo` s rozdíly: smazané pole se pošle jako `null`, LSI pole celé.
  2. Vygenerují se PNG `social` a `icon` z výsledného loga.
  3. Každé PNG se nahraje přes `productLogo/set`.
  4. `saveLogo` logo znovu stáhne.
  5. Smaže se `logo.local.json`.
- **Chyby:**
  - Logo je samostatná operace. Když selže (typicky chybí oprávnění k `sys/uuAppWorkspace`), zbytek publikace proběhne. Položka zůstane čekající a zobrazí se hláška: „Logo se nepodařilo uložit: nemáte v uuCourseKit právo měnit vizuální nastavení.“
  - Když se nastavení uloží, ale obrázek ne, nastavení zůstane uložené a zobrazí se upozornění. Obrázky se dají vygenerovat znovu („Obnovit obrázky loga“ v menu „⋯“ karty Logo).
- Klient (`courseKitClient.mjs`) dostane `setLogo(dtoIn)` přes POST a `setProductLogo(type, png)` přes `postFile` s polem `logo`, `language: "en"`.

## Vykreslení loga (náhled i PNG)

- Nový `src/renderer/src/CourseLogo.jsx` načte `uu_plus4u5g02-elements` přes `Uu5Loader` (jako uuCourseKit) a vykreslí `Plus4U5Elements.Logo`. Vlastnosti dostane převedené z nastavení stejně, jako to dělá `getLogoProps` v knihovně: `title` a `subtitle` v jazyce, `spec`, `background`, `textBackground`, `imageUri`, `imagePlacement`, `titleLogoUri`, `companyLogoUri`.
- **Offline nebo chyba načtení knihovny:** zobrazí se dnešní `CourseTile`, rozšířený o barvu textu, vodoznak a grafiku místo názvu. Ukládá se poslední stažený obrázek, takže nástěnka funguje offline.
- **PNG:** hlavní proces otevře skryté okno (`BrowserWindow`, `show: false`, `offscreen: true`, stejná session jako aplikace) se stránkou rendereru v režimu `#logo-render`. Ta vykreslí `social` (šířka 1200) a `icon` (TouchButton `s`). PNG vrátí `webContents.capturePage(rect)`. Výsledné rozměry se otestují proti PNG, které vygeneruje uuCourseKit pro stejný kurz. Kontroluje se jen rozměr; vzhled se kontroluje okem. Ověřeno spikem (Electron 44):
  - **Načtení knihovny:** library registry ji nezná (aplikace na `app://` nemá `uu5g05_libraryRegistryBaseUri`), import hlásí `Unable to resolve bare specifier`. Nutné ruční mapování přes `Uu5Loader.config({ imports })` na CDN, které používá uuCourseKit: `uu_plus4u5g02` a `uu_plus4u5g02-elements` z `https://cdn.plus4u.net/uu-plus4u5g02/1.0.0/` (verze 1.37.4), k tomu `uu_appg01` (`uu-appg01/6.0.0/`), `uu_appg01_core` (`uu-appg01-core/6.0.0/`) a `uu_appg01_oidc` (`uu-appg01-oidc/4.0.0/`). Verze 1.48.0 z cdng02 navíc potřebuje `uu_artifactg01`, `uu_identityg01` a další, proto ne. Knihovna při startu zkusí `oidc/getClientId` vůči originu stránky a zaloguje chybu; vykreslení to nevadí.
  - **Komponenta:** `Plus4U5Elements.Logo` čte jen `uri` a data si stahuje sama (bez přihlášení ukáže chybový stav). Vlastnosti přímo bere `Plus4U5Elements.Logo.View` (`Plus4U5Elements.LogoView`); používá se ta.
  - **`background`:** jen CSS řetězec. Objekt `{ from, to, direction }` se nevykreslí (pozadí zůstane prázdné). Převod jako `getBackground` v knihovně: `linear-gradient(135deg, from 0%, to 100%)` pro `bottomRight`, jinak `45deg`; pak `color`, vše spojené čárkou.
  - **`social`:** `type: "_center"` má pevnou výšku 630 (výchozí `height`), při šířce 1200 tedy 1200 × 630.
  - **`icon`:** `Uu5Elements.TouchButton` `size: "s"` = 32 × 32 px.
  - **Zachycení:** skryté okno (`show: false`) i `offscreen: true` vrátí neprázdný obrázek z `capturePage(rect)`. Skryté okno snímá v měřítku displeje (na Retině 2400 × 1260) a do PNG vloží barevný profil displeje, je potřeba `resize`. Offscreen okno snímá v 1× (přesně 1200 × 630 a 32 × 32) bez profilu, událost `paint` není potřeba. Použije se `offscreen: true` + `capturePage(rect)`. Obdélník musí ležet ve viewportu okna (mimo něj `UnknownVizError` nebo oříznutí). Rohy s radiusem mají barvu pozadí stránky.
- Vykresluje se v jazyce `en`, stejně jako uuCourseKit. Když název v `en` chybí, použije se první dostupný jazyk.
- Kde se logo ukazuje:
  - nástěnka (`Dashboard`), dnes `CourseTile` s obrázkem loga
  - náhled kurzu (`CoursePreview`)
  - přepínač kurzů v hlavičce: malá ikona vlevo od názvu místo ikony složky
  - karta Logo kurzu v Grafice

## UI: karta „Logo kurzu“ (první karta záložky Grafika)

```
┌ Logo kurzu ───────────────────────────── [čeká na publikaci] [⋯] ┐
│ ┌──────────────────────────┐  Název      [Bezdrátové IoT sítě…  ] │
│ │  🎓 Course               │  Podnadpis  [                      ] │
│ │  Bezdrátové IoT sítě     │  Text       (Světlé|Tmavé)           │
│ │  v praxi: LoRaWAN    [▣] │  Pozadí     [■][■] ↘                 │
│ └──────────────────────────┘  Obrázek    výchozí ▾  (V popředí|Vodoznak) │
│   Logo · Ikona · Sdílení       Patička    žádná ▾                  │
└───────────────────────────────────────────────────────────────────┘
```

- Pod náhledem je přepínač náhledu: Logo (hero), Ikona a Sdílení. Ukazuje, co se nahraje.
- Název a podnadpis se upravují v aktuálním jazyce úprav (stejný přepínač jazyka jako u obsahu). Pod polem je drobný odkaz „Použít název kurzu“, když se liší od názvu kurzu.
- Obrázek nabízí tři možnosti:
  - výchozí obrázek uuCourseKit (`…/public/assets/default-logo.svg`)
  - odkaz (URL)
  - žádný
- Patička nabízí dvě možnosti: žádná, nebo odkaz.
- Změny se ukládají průběžně (debounce jako u barev pozadí) do `logo.local.json`.
- Menu „⋯“ obsahuje:
  - Vrátit změny loga (jen když nějaké čekají)
  - Obnovit obrázky loga (vygeneruje a nahraje PNG z aktuálního serverového stavu)
  - Otevřít Vizuální nastavení v uuCourseKit (odkaz na `/visualSettings?bid=…`)
  - Požádat agenta (návrh loga podle pravidel)
- Okno se zavírá jen křížkem, bez tlačítka Zavřít v patičce.

## UI: pročištění záložky Grafika

Dnes je v záložce kolem 15 tlačítek, některá dvakrát. Nové uspořádání:

1. **Lišta pravidel nahoře (jedna pro celou záložku):** „Pravidla grafiky: 5 · Upravit“. Nahradí dvě tlačítka „Upravit v pravidlech“. Seznam pravidel se rozbalí kliknutím; když pravidla chybí, nabídne „Navrhnout s agentem“.
2. **Karta Logo kurzu**, viz výše.
3. **Karta Pozadí kurzu:**
   - Dva náhledy, Plné a Ztlumené, se stavem obrázku. Kliknutím na náhled se otevře popover varianty: barva, text, přechod se dvěma barvami a směrem, „Nahrát obrázek“. Pod náhledy už nejsou řádky ovládacích prvků.
   - Hlavní tlačítko **„Vygenerovat…“** otevře panel s přáním, volbou „Ztlumené při studiu“ (přesunutá sem, protože platí jen pro nové pozadí) a odkazem „Ukázat zadání“.
   - Menu „⋯“: Nakreslit z barev, Vybrat obrázek, Převzít z kurzu…, Požádat agenta, oddělovač, Odebrat obrázky.
   - „Vrátit změnu“ je vidět jen tehdy, když změna čeká.
4. **Obrázky témat:**
   - V liště bude počet „11 z 13 má obrázek“ a jediné hlavní tlačítko „Vygenerovat chybějící (2)“. „Průhledné pozadí a tvar dlaždice“ a „Požádat agenta“ přejdou do menu „⋯“.
   - Na dlaždici zůstane jedno tlačítko, „Vygenerovat“ nebo „Přegenerovat“. Klik na obrázek otevře téma, takže ikona „Otevřít téma“ zmizí.
5. **Obrázky v otázkách:** beze změny.

Výsledek: na první obrazovce zůstanou 3 hlavní tlačítka (jedno za kartu) a 3 menu „⋯“.

## Agent (`courseMcp.mjs`)

- `course_logo_get`: výsledné logo, příznak čekající změny a pravidla z oddílu „Grafika“.
- `course_logo_set`: úprava polí ze základního rozsahu. Uloží se jako místní úprava a nahraje se až při publikaci.

## Testy

- Jednotkové (`node --test`):
  - rozdíl server × místní: smazané pole jako `null`, LSI pole celé, shodná hodnota úpravu zruší
  - pull s místní úpravou a se změnou na serveru vrátí konflikt
  - `planOps` přidá operaci „Logo kurzu“ jen tehdy, když úprava čeká
  - publikace: chyba `setLogo` nezastaví ostatní operace
- Klient: `setLogo` a `setProductLogo` s mock `fetch` (tvar multipart).
- Ručně proti testovacímu kurzu:
  - úprava, publikace a kontrola ve Vizuálních nastaveních uuCourseKit
  - kontrola PNG `social` a `icon` (rozměr, vzhled) proti PNG vygenerovaným uuCourseKit
  - stažení po změně v uuCourseKit

## Rizika

- **Oprávnění:** autor kurzu nemusí mít právo na `sys/uuAppWorkspace/productInfo/setLogo`. Řeší se srozumitelnou chybou a pokračováním publikace.
- **Věrnost PNG:** je dána použitím stejných komponent Plus4U. Rozdíl může vzniknout fonty nebo pozadím okna. Ověří se porovnáním s PNG z uuCourseKit.
- **Načítání knihovny z CDN** (`uu_plus4u5g02-elements`, kolem 330 kB a chunky) zpomalí první otevření karty. Načítá se líně, až při zobrazení loga, a offline je k dispozici náhradní `CourseTile`.
