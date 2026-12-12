# Logo kurzu a pročištění Grafiky — implementační plán

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplikace umí upravit logo kurzu (Visual settings uuCourseKit, záložka „Základní“). Úpravy drží lokálně a při publikaci je pošle do uuCourseKit spolu s vygenerovanými obrázky `social` a `icon`. Záložka Grafika má výrazně méně tlačítek.

**Architecture:**
- Stav ze serveru je v `.studio/logo.json`, lokální úpravy (jen změněná pole) v `.studio/logo.local.json`. Modul `courseLogo.mjs` počítá výsledné logo a rozdíl.
- Publikace pošle rozdíl samostatným krokem `publishLogo` (`setLogo`). Pak vykreslí PNG ve skrytém okně Electronu komponentou `Plus4U5Elements.Logo` / `Uu5Elements.TouchButton` (stejně jako uuCourseKit) a nahraje je přes `productLogo/set`.
- UI je nová karta v `GraphicsView`. Ostatní karty se zjednoduší sdíleným menu „⋯“.

**Tech Stack:** Electron 44, Node ≥ 22 (`node --test`), React přes uu5g05 (SystemJS bundle z Vite), uu5 knihovny z CDN přes `Uu5Loader`.

**Spec:** `docs/superpowers/specs/2026-12-12-logo-kurzu-a-grafika-design.md`

## Global Constraints

- **Pracovní adresář:** všechny cesty a příkazy níže jsou relativní k `uun_uucoursekitstudio_desktopg01/` (i `docs/user`, `docs/dev`). Jedinou výjimkou jsou spec a plán v kořeni repozitáře: z pracovního adresáře se na ně odkazuje přes `../docs/superpowers/…`.
- **Testy:** `npm test` (= `node --test "test/*.test.mjs"`). Spouštět z `uun_uucoursekitstudio_desktopg01/`.
- **Texty v UI:** vždy `t("česky", "English")` z `./i18n.js`. V main procesu `tr`/`L` podle souboru (už importované).
- **Dialogy:** zavírají se jen křížkem, žádné tlačítko „Zavřít“ v patičce.
- **uuCourseKit příkazy (přesně):**
  - `GET sys/uuAppWorkspace/productInfo/getLogo`
  - `POST sys/uuAppWorkspace/productInfo/setLogo` (dtoIn = jen změněná pole; smazané pole = `null`)
  - `POST sys/uuAppWorkspace/productLogo/set` (multipart: `type`, `language: "en"`, soubor v poli `logo`)
- **Generované typy:** jen `social` (šířka 1200 px, `Plus4U5Elements.Logo` s `type: "_center"`) a `icon` (`Uu5Elements.TouchButton`, `size: "s"`). Typ se negeneruje, pokud má `typeMap.<typ>.logoUri`.
- **Upravitelná pole:** `title`, `subtitle`, `textBackground`, `background`, `imageUri`, `imagePlacement`, `companyLogoUri`. Ostatní pole (`typeMap`, `spec`, `titleLogoUri`, `primaryColor`, `backgroundUri`…) se jen čtou a nikdy neposílají.
- **Výchozí obrázek:** `${baseUri}/public/assets/default-logo.svg`.
- **Commity:** malé, po každém úkolu. Zprávy česky ve stylu repozitáře. Končí řádkem `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

---

## Mapa souborů

| Soubor | Odpovědnost |
|---|---|
| `src/main/courseLogo.mjs` (úprava) | stav ze serveru a lokální úpravy, výsledné logo, rozdíl, konflikt |
| `src/main/sync/pull.mjs` (úprava) | stažení drží lokální úpravy, hlásí konflikt |
| `src/main/courseKitClient.mjs` (úprava) | `setLogo`, `setProductLogo` |
| `src/main/sync/publishLogo.mjs` (nový) | publikace loga a nahrání PNG |
| `src/main/sync/publish.mjs` (úprava) | logo v náhledu a v běhu publikace |
| `src/main/logoRender.mjs` (nový) | skryté okno → PNG `social` / `icon` (jen Electron) |
| `src/main/main.mjs`, `src/main/api.mjs`, `src/main/preload.cjs` (úprava) | kanály `course:logo*`, předání `renderLogo` |
| `src/renderer/src/logoProps.js` (nový) | převod nastavení na props `Plus4U5Elements.Logo` a `TouchButton` (čistá funkce, testovatelná) |
| `src/renderer/src/CourseLogo.jsx` (nový) | líné načtení knihovny Plus4U, vykreslení, fallback `CourseTile` |
| `src/renderer/src/LogoRender.jsx` (nový) | stránka `#logo-render` pro skryté okno |
| `src/renderer/src/CourseTile.jsx` (úprava) | fallback respektuje barvu textu, vodoznak, grafiku názvu |
| `src/renderer/src/LogoCard.jsx` (nový) | karta „Logo kurzu“ |
| `src/renderer/src/ui.jsx` (úprava) | sdílené `MoreMenu` (přesun z `AuditView.jsx`) |
| `src/renderer/src/CourseBackground.jsx`, `GraphicsView.jsx` (úprava) | pročištění |
| `src/renderer/src/PublishPanel.jsx`, `CourseScreen.jsx` (úprava) | řádek loga, výsledky, konflikt po stažení, ikona v přepínači |
| `src/main/courseMcp.mjs` (úprava) | `course_logo_get`, `course_logo_set` |
| `test/courseLogo.test.mjs`, `test/publishLogo.test.mjs`, `test/logoProps.test.mjs` (nové) | testy |

---

### Task 1: Spike — Plus4U knihovna v rendereru a zachycení PNG

Cíl je ověřit dvě rizika dřív, než na nich něco postavíme:
1. Lze přes `Uu5Loader` načíst `uu_plus4u5g02-elements` a vykreslit `Plus4U5Elements.Logo`?
2. Dá `webContents.capturePage` ze skrytého okna neprázdný obrázek?

Kód spiku se zahodí. Výsledek se zapíše do specu (sekce Rizika).

**Files:**
- Dočasně: `src/renderer/src/LogoSpike.jsx` (smazat na konci úkolu)

- [ ] **Step 1: Ověřit načtení knihovny v běžícím okně aplikace**

Spustit `npm run dev`. V DevTools okna (View → Toggle Developer Tools) spustit:

```js
const m = await window.Uu5Loader.import("uu_plus4u5g02-elements");
const P = m.default ?? m;
console.log(typeof P.Logo, Object.keys(P).length);
```

Očekáváno: `function` (nebo `object` pro komponentu) a nenulový počet klíčů.

Když import selže, protože knihovnu nezná library registry, doplnit mapování ve stylu `RichEditor.jsx`:

```js
const CDN = "https://cdng02.plus4u.net/b686718ad49d3ec4d88936576cd830c2/uu-plus4u5g02/1.48.0/";
window.Uu5Loader.config({ imports: { "uu_plus4u5g02/": CDN, "uu_plus4u5g02": `${CDN}uu_plus4u5g02.min.js`, "uu_plus4u5g02-elements": `${CDN}uu_plus4u5g02-elements.min.js` } });
```

Pokus zopakovat. Výsledek (registr vs. ruční mapování) si zapsat pro Task 6.

- [ ] **Step 2: Ověřit vykreslení `Logo` s typem `_center` a `TouchButton`**

V DevTools:

```js
const React = await window.Uu5Loader.import("react"), { Utils } = await window.Uu5Loader.import("uu5g05");
const E = await window.Uu5Loader.import("uu5g05-elements");
const el = document.createElement("div"); el.style.cssText = "position:fixed;left:0;top:0;z-index:99999;background:#fff"; document.body.append(el);
Utils.Dom.render(React.createElement("div", null,
  React.createElement("div", { style: { width: 1200 } }, React.createElement(P.Logo, { type: "_center", title: "Bezdrátové IoT sítě", spec: "course", background: "linear-gradient(to bottom right, #083da8, #0094dd)", textBackground: "dark", imageUri: "https://uuapp.plus4u.net/uu-coursekit-maing02/b8f667b40a6134f85ba3b9d4bddc916f/public/assets/default-logo.svg" })),
  React.createElement(E.TouchButton, { size: "s", cssBackground: "linear-gradient(to bottom right, #083da8, #0094dd)", cssColor: "#ffffff" })), el);
```

Sledovat:
- Které props `Logo` čte. Zkusit i `background: { from, to, direction }` místo CSS řetězce. Platnou podobu zapsat.
- Výška logo prvku při šířce 1200 (`el.firstChild.firstChild.getBoundingClientRect()`).
- Velikost `TouchButton` `s` v px.

Hodnoty zapsat do specu jako ověřené.

- [ ] **Step 3: Ověřit zachycení ze skrytého okna**

V `src/main/main.mjs` dočasně za `createWindow()` přidat:

```js
setTimeout(async () => {
  const w = new BrowserWindow({ show: false, width: 1300, height: 900, webPreferences: { preload: path.join(import.meta.dirname, "preload.cjs"), contextIsolation: true, sandbox: true } });
  await w.loadURL(`${ORIGIN}/index.html`);
  await new Promise((r) => setTimeout(r, 4000));
  const img = await w.webContents.capturePage({ x: 0, y: 0, width: 600, height: 300 });
  console.log("capture empty?", img.isEmpty(), img.getSize());
  (await import("node:fs/promises")).writeFile("/tmp/logo-spike.png", img.toPNG());
  w.destroy();
}, 3000);
```

Spustit `npm run dev`. Výstup `capture empty? false` a obsah `/tmp/logo-spike.png` = funguje skryté okno.

Když je obrázek prázdný, zkusit `webPreferences.offscreen: true` a `w.webContents.on("paint", (e, dirty, image) => …)`. Zapsat, která cesta funguje.

- [ ] **Step 4: Uklidit a zapsat výsledky**

Smazat dočasný kód (`git checkout src/main/main.mjs`, smazat `LogoSpike.jsx`, pokud vznikl).

Ve specu v sekci „Vykreslení loga“ nahradit větu o ověření těmito zjištěnými hodnotami:
- způsob načtení knihovny
- podoba `background`
- výška `social`
- velikost `icon`
- cesta zachycení

```bash
git add ../docs/superpowers/specs/2026-12-12-logo-kurzu-a-grafika-design.md
git commit -m "Spec loga: ověřené načtení Plus4U5Elements.Logo a zachycení PNG"
```

---

### Task 2: Datová vrstva loga (`courseLogo.mjs`)

**Files:**
- Modify: `src/main/courseLogo.mjs` (celý soubor)
- Test: `test/courseLogo.test.mjs` (nový)

**Interfaces:**
- Produces:
  - `FIELDS: string[]`, `EDITABLE: string[]`
  - `sameValue(a, b): boolean`
  - `mergeLogo(server, local): object`
  - `diffFields(server, local): string[]`
  - `saveLogo(dir, client): Promise<object>` (uloží celé dtoOut + `image`)
  - `readServerLogo(dir): Promise<object|null>`, `readLocalLogo(dir): Promise<object|null>`
  - `readLogo(dir): Promise<{ ...pole, imageUrl, pending: string[] } | null>`
  - `setLogoLocal(dir, patch): Promise<readLogo>`
  - `pruneLogoLocal(dir): Promise<void>`
  - `discardLogoLocal(dir): Promise<void>`
  - `logoChanges(dir): Promise<{ fields: string[], dtoIn: object } | null>`
  - `logoConflict(prevServer, server, local): string[]`
  - `removeLogo(dir)` beze změny

- [ ] **Step 1: Napsat padající testy**

`test/courseLogo.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, access } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { saveLogo, readLogo, setLogoLocal, logoChanges, discardLogoLocal, logoConflict, sameValue, mergeLogo, readServerLogo } from "../src/main/courseLogo.mjs";

const SERVER = { title: { cs: "Kurz", en: "Course" }, subtitle: { cs: "" }, spec: "course", background: { from: "#083da8", to: "#0094dd", direction: "bottomRight" },
  imageUri: "https://x/public/assets/default-logo.svg", textBackground: "dark", typeMap: { social: { logoUri: "https://x/s.png" } } };
const client = (logo = SERVER) => ({ getLogo: async () => structuredClone(logo), getBinary: async () => ({ type: "image/svg+xml", data: Buffer.from("<svg/>") }) });
async function course() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "cklogo-"));
  await mkdir(path.join(dir, ".studio"), { recursive: true });
  await saveLogo(dir, client());
  return dir;
}
const exists = (f) => access(f).then(() => true, () => false);

test("sameValue: empty strings and empty LSI equal null, LSI keys order does not matter", () => {
  assert.ok(sameValue({ cs: "" }, null));
  assert.ok(sameValue({ cs: "A", en: "" }, { cs: "A" }));
  assert.ok(sameValue({ en: "B", cs: "A" }, { cs: "A", en: "B" }));
  assert.ok(!sameValue({ cs: "A" }, { cs: "B" }));
  assert.ok(sameValue(undefined, ""));
});

test("saveLogo keeps the whole dtoOut, typeMap included", async () => {
  const dir = await course();
  const s = await readServerLogo(dir);
  assert.deepEqual(s.typeMap, SERVER.typeMap);
  assert.equal(s.textBackground, "dark");
  assert.equal(s.image, "logo.svg");
});

test("setLogoLocal keeps only changed editable fields; the same value as the server removes the edit", async () => {
  const dir = await course();
  let l = await setLogoLocal(dir, { title: { cs: "Nový", en: "Course" }, typeMap: { icon: {} } });
  assert.deepEqual(l.pending, ["title"], "typeMap is not editable");
  assert.equal(l.title.cs, "Nový");
  l = await setLogoLocal(dir, { title: SERVER.title });
  assert.deepEqual(l.pending, []);
  assert.equal(await exists(path.join(dir, ".studio", "logo.local.json")), false, "no edit, no file");
});

test("logoChanges: changed fields, a removed one as null", async () => {
  const dir = await course();
  await setLogoLocal(dir, { textBackground: "light", imageUri: null });
  const ch = await logoChanges(dir);
  assert.deepEqual(ch.fields.sort(), ["imageUri", "textBackground"]);
  assert.deepEqual(ch.dtoIn, { textBackground: "light", imageUri: null });
  await discardLogoLocal(dir);
  assert.equal(await logoChanges(dir), null);
});

test("readLogo: a changed picture is shown from its address, an unchanged one from the copy", async () => {
  const dir = await course();
  assert.match((await readLogo(dir)).imageUrl, /^data:image\/svg\+xml;base64,/);
  await setLogoLocal(dir, { imageUri: "https://y/own.png" });
  assert.equal((await readLogo(dir)).imageUrl, "https://y/own.png");
  await setLogoLocal(dir, { imageUri: null });
  assert.equal((await readLogo(dir)).imageUrl, null);
});

test("logoConflict: a field edited here that changed on the server since", () => {
  const prev = SERVER, now = { ...SERVER, title: { cs: "Jinak" } };
  assert.deepEqual(logoConflict(prev, now, { title: { cs: "Moje" }, textBackground: "light" }), ["title"]);
  assert.deepEqual(logoConflict(prev, now, null), []);
  assert.deepEqual(logoConflict(null, now, { title: { cs: "Moje" } }), []);
});

test("mergeLogo: null in the edit removes the field", () => {
  const m = mergeLogo(SERVER, { imageUri: null, textBackground: "light" });
  assert.equal("imageUri" in m, false);
  assert.equal(m.textBackground, "light");
});
```

- [ ] **Step 2: Spustit, ověřit selhání**

Run: `node --test test/courseLogo.test.mjs`

Expected: FAIL s `SyntaxError: The requested module … does not provide an export named 'setLogoLocal'`.

- [ ] **Step 3: Přepsat `src/main/courseLogo.mjs`**

```js
// The logo of a course (Visual settings in uuCourseKit, sys/uuAppWorkspace/productInfo): the state of uuCourseKit in .studio/logo.json
// (the whole dtoOut of getLogo and the picture, for the tile offline) and the edits of the author in .studio/logo.local.json (only the
// changed editable fields; null = removed). The logo shown is the two merged; publishing sends the difference (publishLogo.mjs).
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { writeJson, STUDIO_DIR } from "./courseStore.mjs";

const EXT = { "image/svg+xml": "svg", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const MAX_IMAGE = 2 * 1024 * 1024;
/** What getLogo returns and the app keeps. */
export const FIELDS = ["title", "subtitle", "titleLogoUri", "textBackground", "spec", "primaryColor", "background", "imageUri", "imagePlacement", "companyLogoUri", "backgroundUri", "backgroundSize", "backgroundAlignment", "typeMap"];
/** What the app edits (the tab Basic of Visual settings); the rest is only read and never sent. */
export const EDITABLE = ["title", "subtitle", "textBackground", "background", "imageUri", "imagePlacement", "companyLogoUri"];

const serverFile = (dir) => path.join(dir, STUDIO_DIR, "logo.json");
const localFile = (dir) => path.join(dir, STUDIO_DIR, "logo.local.json");
const readJsonOr = async (f) => { try { return JSON.parse(await readFile(f, "utf8")); } catch { return null; } };

/** A value for comparing: "" and empty objects are null, the keys of an object sorted, empty texts of an LSI left out. */
function norm(v) {
  if (v == null || v === "") return null;
  if (Array.isArray(v)) return v.map(norm);
  if (typeof v === "object") {
    const e = Object.keys(v).sort().map((k) => [k, norm(v[k])]).filter(([, x]) => x != null);
    return e.length ? Object.fromEntries(e) : null;
  }
  return v;
}
export const sameValue = (a, b) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));

/** The logo shown: uuCourseKit with the edits on top (null removes the field). */
export function mergeLogo(server, local) {
  const out = { ...(server ?? {}) };
  for (const [k, v] of Object.entries(local ?? {})) { if (v == null) delete out[k]; else out[k] = v; }
  return out;
}
/** The editable fields the edits change. */
export const diffFields = (server, local) => Object.keys(local ?? {}).filter((k) => EDITABLE.includes(k) && !sameValue(local[k], server?.[k]));

export async function saveLogo(dir, client) {
  const info = await client.getLogo();
  const logo = Object.fromEntries(FIELDS.filter((k) => info?.[k] !== undefined).map((k) => [k, info[k]]));
  logo.image = null;
  if (info?.imageUri) {
    try {
      const img = await client.getBinary(info.imageUri);
      const ext = EXT[img.type];
      if (ext && img.data.length <= MAX_IMAGE) {
        await writeFile(path.join(dir, STUDIO_DIR, `logo.${ext}`), img.data);
        logo.image = `logo.${ext}`;
      }
    } catch { /* the tile is drawn without the picture */ }
  }
  await writeJson(serverFile(dir), logo);
  return logo;
}

export const readServerLogo = (dir) => readJsonOr(serverFile(dir));
export const readLocalLogo = (dir) => readJsonOr(localFile(dir));

async function writeLocal(dir, server, local) {
  const keep = Object.fromEntries(diffFields(server, local).map((k) => [k, local[k] ?? null]));
  if (Object.keys(keep).length) await writeJson(localFile(dir), keep);
  else await rm(localFile(dir), { force: true });
}

/** Saves an edit of the author (only the editable fields); a field set back to the value of uuCourseKit stops being an edit. */
export async function setLogoLocal(dir, patch) {
  const server = await readServerLogo(dir), local = { ...((await readLocalLogo(dir)) ?? {}) };
  for (const k of EDITABLE) if (patch && k in patch) local[k] = patch[k] ?? null;
  await writeLocal(dir, server, local);
  return readLogo(dir);
}
/** After a download: the edits that uuCourseKit has now too stop being edits. */
export async function pruneLogoLocal(dir) {
  const local = await readLocalLogo(dir);
  if (local) await writeLocal(dir, await readServerLogo(dir), local);
}
export const discardLogoLocal = (dir) => rm(localFile(dir), { force: true });

/** What publishing sends: { fields, dtoIn } (a removed field as null), or null when nothing waits. */
export async function logoChanges(dir) {
  const server = await readServerLogo(dir), local = await readLocalLogo(dir);
  const fields = diffFields(server, local);
  return fields.length ? { fields, dtoIn: Object.fromEntries(fields.map((k) => [k, local[k] ?? null])) } : null;
}

/** The fields edited here that changed in uuCourseKit between two downloads (the edit wins, the author is told). */
export function logoConflict(prevServer, server, local) {
  if (!prevServer || !local) return [];
  return diffFields(server, local).filter((k) => !sameValue(prevServer[k], server?.[k]));
}

/** The logo for the window: merged, the picture as a data URL when it is the downloaded one, else its address. */
export async function readLogo(dir) {
  const server = await readServerLogo(dir);
  if (!server) return null;
  const local = await readLocalLogo(dir), logo = mergeLogo(server, local);
  let imageUrl = null;
  if (logo.imageUri && logo.imageUri === server.imageUri && server.image && /^logo\.(svg|png|jpg|webp|gif)$/.test(server.image)) {
    const data = await readFile(path.join(dir, STUDIO_DIR, server.image)).catch(() => null);
    const type = Object.entries(EXT).find(([, e]) => server.image.endsWith(`.${e}`))?.[0];
    if (data && type) imageUrl = `data:${type};base64,${data.toString("base64")}`;
  }
  if (!imageUrl && logo.imageUri && /^https:\/\//.test(logo.imageUri)) imageUrl = logo.imageUri;
  const { image, ...fields } = logo; // eslint-disable-line no-unused-vars
  return { ...fields, imageUrl, pending: diffFields(server, local) };
}

export const removeLogo = (dir) => Promise.all([rm(serverFile(dir), { force: true }), discardLogoLocal(dir)]);
```

- [ ] **Step 4: Spustit testy**

Run: `node --test test/courseLogo.test.mjs`

Expected: PASS (7 testů).

Pak celá sada (`readLogo` se používá v `projects`, `backup`, `courseBackground`): `npm test`. Expected: PASS.

Když `test/backup.test.mjs` nebo `test/projects.test.mjs` porovnává `logo` přes `deepEqual` celé, doplnit do očekávání `pending: []` a pole, která fake klient vrací. Nová pole jsou správně.

Zálohy nepotřebují změnu, ověřeno v `backup.mjs`:
- Záloha bere celou `.studio/`, takže `logo.local.json` jde s kurzem.
- Import do jiného kurzu přenáší jen obrázky (`assets/`, `.studio/images`), takže logo i jeho úpravy cílového kurzu zůstanou, jak spec chce.

- [ ] **Step 5: Commit**

```bash
git add src/main/courseLogo.mjs test/courseLogo.test.mjs test/backup.test.mjs test/projects.test.mjs
git commit -m "Logo kurzu: celé nastavení z uuCourseKit, lokální úpravy (logo.local.json), rozdíl a konflikt"
```

---

### Task 3: Stažení drží lokální úpravy loga a hlásí konflikt

**Files:**
- Modify: `src/main/sync/pull.mjs:10` (import) a `:102-103` (krok `logo`), návratová hodnota `pull` (řádek `return { ok: true, … }`)
- Test: `test/courseLogo.test.mjs` (přidat)

**Interfaces:**
- Consumes: `saveLogo`, `readServerLogo`, `readLocalLogo`, `pruneLogoLocal`, `logoConflict`, `setLogoLocal` (Task 2)
- Produces: výsledek `pull(...)` má navíc `logoConflict: string[]` (prázdné pole = bez konfliktu)

- [ ] **Step 1: Napsat padající test**

Přidat do `test/courseLogo.test.mjs`:

```js
import { createProject } from "../src/main/projects.mjs";
import { pull } from "../src/main/sync/pull.mjs";
import { remoteCourse, fakeClient, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";

test("pull keeps the edits of the logo and reports a field changed on both sides", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "cklogopull-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const c = fakeClient(remoteCourse());
  await pull({ dir: p.dir, client: c });
  await setLogoLocal(p.dir, { title: { cs: "Moje" }, textBackground: "light" });
  const base = await c.getLogo();
  c.getLogo = async () => ({ ...base, title: { cs: "Jejich" } });
  const r = await pull({ dir: p.dir, client: c });
  assert.deepEqual(r.logoConflict, ["title"]);
  const l = await readLogo(p.dir);
  assert.equal(l.title.cs, "Moje", "the edit wins");
  assert.deepEqual(l.pending.sort(), ["textBackground", "title"]);
  c.getLogo = async () => ({ ...base, title: { cs: "Moje" } });
  const r2 = await pull({ dir: p.dir, client: c });
  assert.deepEqual(r2.logoConflict, []);
  assert.deepEqual((await readLogo(p.dir)).pending, ["textBackground"], "uuCourseKit has the title now: no longer an edit");
});
```

- [ ] **Step 2: Spustit, ověřit selhání**

Run: `node --test test/courseLogo.test.mjs`

Expected: FAIL. `r.logoConflict` je `undefined`.

- [ ] **Step 3: Implementovat v `pull.mjs`**

Import na řádku 10:

```js
import { saveLogo, readServerLogo, readLocalLogo, pruneLogoLocal, logoConflict } from "../courseLogo.mjs";
```

Krok `logo` (místo řádku `const logo = client.getLogo ? await saveLogo(dir, client).catch(() => null) : null;`):

```js
  // the look of the course tile; the edits of the author stay (a field changed in uuCourseKit meanwhile is reported, the edit wins)
  const logoBefore = await readServerLogo(dir);
  const logo = client.getLogo ? await saveLogo(dir, client).catch(() => null) : null;
  const logoConflicts = logo ? logoConflict(logoBefore, logo, await readLocalLogo(dir)) : [];
  if (logo) await pruneLogoLocal(dir).catch(() => {});
```

Do `return { ok: true, … }` přidat `logoConflict: logoConflicts`.

- [ ] **Step 4: Spustit testy**

Run: `node --test test/courseLogo.test.mjs test/sync.test.mjs`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/main/sync/pull.mjs test/courseLogo.test.mjs
git commit -m "Stažení: lokální úpravy loga zůstávají, pole změněné i v uuCourseKit se hlásí"
```

---

### Task 4: Klient — `setLogo` a `setProductLogo`

**Files:**
- Modify: `src/main/courseKitClient.mjs` (vrácený objekt, za `getLogo`)
- Test: `test/courseLogo.test.mjs` (přidat)

**Interfaces:**
- Produces:
  - `client.setLogo(dtoIn: object): Promise<object>`
  - `client.setProductLogo(type: "social"|"icon", png: Buffer): Promise<object>`

- [ ] **Step 1: Napsat padající test**

```js
import { createCourseKitClient } from "../src/main/courseKitClient.mjs";

test("client: setLogo posts the fields, setProductLogo sends a PNG as multipart", async () => {
  const sent = [];
  const fetch = async (url, init) => { sent.push({ url, init }); return new Response(JSON.stringify({ uuAppErrorMap: {} }), { status: 200 }); };
  const base = "https://uuapp.plus4u.net/uu-coursekit-maing02/b8f667b40a6134f85ba3b9d4bddc916f";
  const c = createCourseKitClient({ baseUri: base, token: async () => "T", fetch });
  await c.setLogo({ textBackground: "light", imageUri: null });
  assert.equal(sent[0].url, `${base}/sys/uuAppWorkspace/productInfo/setLogo`);
  assert.equal(sent[0].init.method, "POST");
  assert.deepEqual(JSON.parse(sent[0].init.body), { textBackground: "light", imageUri: null });
  await c.setProductLogo("icon", Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  assert.equal(sent[1].url, `${base}/sys/uuAppWorkspace/productLogo/set`);
  assert.match(sent[1].init.headers["Content-Type"], /^multipart\/form-data; boundary=/);
  const body = Buffer.from(sent[1].init.body).toString("latin1");
  assert.match(body, /name="type"\r\n\r\nicon/);
  assert.match(body, /name="language"\r\n\r\nen/);
  assert.match(body, /name="logo"; filename="icon\.png"/);
});
```

- [ ] **Step 2: Spustit, ověřit selhání**

Run: `node --test test/courseLogo.test.mjs`

Expected: FAIL. `c.setLogo is not a function`.

- [ ] **Step 3: Implementovat**

Do vráceného objektu v `courseKitClient.mjs` za `getLogo`:

```js
    /** Saves the Visual settings of the course (only the changed fields; a removed one as null), as VisualSettingsModal of Plus4U does. */
    setLogo: (dtoIn) => post("sys/uuAppWorkspace/productInfo/setLogo", dtoIn),
    /** A picture generated from the logo (type "social" | "icon"), as PNG; uuCourseKit keeps it for the language "en". */
    setProductLogo: (type, png) => postFile("sys/uuAppWorkspace/productLogo/set", { type, language: "en" }, { name: `${type}.png`, type: "image/png", data: png, field: "logo" }),
```

Když se tvar `body` z `ebcClient.multipart` liší (například `Uint8Array` nebo string), upravit v testu jen převod `Buffer.from(...)`. Ne implementaci.

- [ ] **Step 4: Spustit testy**

Run: `node --test test/courseLogo.test.mjs`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/main/courseKitClient.mjs test/courseLogo.test.mjs
git commit -m "Klient uuCourseKit: uložení vizuálního nastavení a obrázků loga"
```

---

### Task 5: Publikace loga (`publishLogo.mjs` + napojení do `publish.mjs`)

**Files:**
- Create: `src/main/sync/publishLogo.mjs`
- Modify: `src/main/sync/publish.mjs`:
  - import
  - `previewPublish` (návrat)
  - `publishCourse` (signatura, prázdný plán, konec obou větví)
- Test: `test/publishLogo.test.mjs`

**Interfaces:**
- Consumes: `logoChanges`, `readServerLogo`, `readLocalLogo`, `mergeLogo`, `discardLogoLocal`, `saveLogo` (Task 2); `client.setLogo`, `client.setProductLogo` (Task 4)
- Produces:
  - `LOGO_TYPES = ["social", "icon"]`
  - `typesToRender(logo): string[]`
  - `uploadLogoImages({ client, renderLogo, logo }): Promise<{ ok: boolean, types?: string[], skipped?: boolean, error?: string }>`
  - `publishLogo({ dir, client, renderLogo }): Promise<null | { ok: boolean, fields: string[], error?: string, denied?: boolean, images?: object }>`
  - `renderLogo(logo, types): Promise<{ [type]: Buffer }>` (dodá Task 6)
  - `previewPublish(...)` vrací navíc `logo: { fields } | null` a v `ops` řádek `{ id: "logo", label, cmd, key: "logo" }`
  - `publishCourse({ …, renderLogo })` vrací navíc `logo` (výsledek `publishLogo` nebo `null`)

- [ ] **Step 1: Napsat padající testy**

`test/publishLogo.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createProject } from "../src/main/projects.mjs";
import { pull } from "../src/main/sync/pull.mjs";
import { publishCourse, previewPublish } from "../src/main/sync/publish.mjs";
import { publishLogo, typesToRender } from "../src/main/sync/publishLogo.mjs";
import { setLogoLocal, readLogo } from "../src/main/courseLogo.mjs";
import { remoteCourse, fakeClient, URL_WITH_BID } from "./fixtures/remoteCourse.mjs";

async function downloaded() {
  const root = await mkdtemp(path.join(os.tmpdir(), "ckpublogo-"));
  const p = await createProject({ root, name: "Kurz", courseUrl: URL_WITH_BID });
  const c = fakeClient(remoteCourse());
  let server = await c.getLogo();
  c.getLogo = async () => structuredClone(server);
  c.sent = [];
  c.setLogo = async (dto) => { c.sent.push(["setLogo", dto]); server = { ...server, ...dto }; for (const [k, v] of Object.entries(dto)) if (v == null) delete server[k]; return {}; };
  c.setProductLogo = async (type, png) => { c.sent.push(["setProductLogo", type, png.length]); return {}; };
  await pull({ dir: p.dir, client: c });
  return { dir: p.dir, c };
}
const render = async (logo, types) => Object.fromEntries(types.map((t) => [t, Buffer.from([1, 2, 3])]));

test("typesToRender: a type with its own picture is not generated", () => {
  assert.deepEqual(typesToRender({}), ["social", "icon"]);
  assert.deepEqual(typesToRender({ typeMap: { social: { logoUri: "https://x/s.png" } } }), ["icon"]);
});

test("publishLogo: sends the difference, uploads the pictures, the edits are gone and the logo is downloaded again", async () => {
  const { dir, c } = await downloaded();
  assert.equal(await publishLogo({ dir, client: c, renderLogo: render }), null, "nothing waits");
  await setLogoLocal(dir, { textBackground: "light" });
  const r = await publishLogo({ dir, client: c, renderLogo: render });
  assert.equal(r.ok, true);
  assert.deepEqual(c.sent, [["setLogo", { textBackground: "light" }], ["setProductLogo", "social", 3], ["setProductLogo", "icon", 3]]);
  const l = await readLogo(dir);
  assert.deepEqual(l.pending, []);
  assert.equal(l.textBackground, "light");
});

test("publishLogo: refused by uuCourseKit → the edit stays, the reason is told", async () => {
  const { dir, c } = await downloaded();
  c.setLogo = async () => { throw Object.assign(new Error("sys/uuAppWorkspace/productInfo/setLogo: denied"), { status: 403, code: "uu-appg01/authorization/accessDenied" }); };
  await setLogoLocal(dir, { textBackground: "light" });
  const r = await publishLogo({ dir, client: c, renderLogo: render });
  assert.equal(r.ok, false);
  assert.equal(r.denied, true);
  assert.deepEqual((await readLogo(dir)).pending, ["textBackground"]);
});

test("publishLogo: the settings saved but a picture not → ok with images.ok false; the edit is published", async () => {
  const { dir, c } = await downloaded();
  await setLogoLocal(dir, { textBackground: "light" });
  const r = await publishLogo({ dir, client: c, renderLogo: async () => { throw new Error("no window"); } });
  assert.equal(r.ok, true);
  assert.equal(r.images.ok, false);
  assert.match(r.images.error, /no window/);
  assert.deepEqual((await readLogo(dir)).pending, []);
});

test("previewPublish lists the logo; publishCourse with only the logo publishes it", async () => {
  const { dir, c } = await downloaded();
  await setLogoLocal(dir, { title: { cs: "Jiný název" } });
  const pre = await previewPublish({ dir, client: c });
  assert.deepEqual(pre.logo, { fields: ["title"] });
  assert.ok(pre.ops.some((o) => o.id === "logo" && o.key === "logo"));
  assert.equal(pre.plan.some((o) => o.id === "logo"), false, "not an operation of the content");
  const r = await publishCourse({ dir, client: c, renderLogo: render });
  assert.equal(r.ok, true);
  assert.equal(r.logo.ok, true);
  assert.equal(r.nothing, undefined);
  assert.deepEqual((await readLogo(dir)).pending, []);
});
```

- [ ] **Step 2: Spustit, ověřit selhání**

Run: `node --test test/publishLogo.test.mjs`

Expected: FAIL. `Cannot find module '../src/main/sync/publishLogo.mjs'`.

- [ ] **Step 3: Vytvořit `src/main/sync/publishLogo.mjs`**

```js
// Publishing the logo of the course: its own step next to the content (a refusal — the author may not change Visual settings — never
// stops the rest). The changed fields go by setLogo, then the pictures uuCourseKit generates from the logo (social, icon) are drawn by
// the same Plus4U components in a hidden window (logoRender.mjs) and uploaded, unless the course has its own picture of that type.
import { logoChanges, readServerLogo, readLocalLogo, mergeLogo, discardLogoLocal, saveLogo } from "../courseLogo.mjs";

export const LOGO_TYPES = ["social", "icon"];
export const typesToRender = (logo) => LOGO_TYPES.filter((t) => !logo?.typeMap?.[t]?.logoUri);
const isDenied = (e) => e?.status === 403 || /(accessDenied|Unauthorized|Forbidden|NotAuthorized)/i.test(String(e?.code ?? ""));

/** Draws and uploads the generated pictures of `logo`: { ok, types } | { ok: false, error } | { skipped: true } (no drawing here). */
export async function uploadLogoImages({ client, renderLogo, logo }) {
  if (!renderLogo) return { ok: true, skipped: true, types: [] };
  const types = typesToRender(logo);
  if (!types.length) return { ok: true, types };
  try {
    const png = await renderLogo(logo, types);
    for (const t of types) { if (!png?.[t]?.length) throw new Error(`The picture ${t} was not drawn.`); await client.setProductLogo(t, png[t]); }
    return { ok: true, types };
  } catch (e) { return { ok: false, error: String(e?.message ?? e) }; }
}

/** null when nothing waits; else { ok, fields, error?, denied?, images? }. */
export async function publishLogo({ dir, client, renderLogo = null }) {
  const ch = await logoChanges(dir);
  if (!ch) return null;
  const logo = mergeLogo(await readServerLogo(dir), await readLocalLogo(dir));
  try { await client.setLogo(ch.dtoIn); }
  catch (e) { return { ok: false, fields: ch.fields, error: String(e?.message ?? e), denied: isDenied(e) }; }
  await discardLogoLocal(dir);
  const images = await uploadLogoImages({ client, renderLogo, logo });
  await saveLogo(dir, client).catch(() => null);
  return { ok: true, fields: ch.fields, images };
}
```

- [ ] **Step 4: Napojit do `publish.mjs`**

Import nahoře:

```js
import { publishLogo } from "./publishLogo.mjs";
import { logoChanges } from "../courseLogo.mjs";
```

V `previewPublish` před `return` přidat:

```js
  const logoCh = await logoChanges(dir);
  const logoOp = logoCh ? [{ id: "logo", label: tr("Logo kurzu", "Course logo"), cmd: "sys/uuAppWorkspace/productInfo/setLogo", key: "logo" }] : [];
```

V `return` změnit `ops: ops.map(...)` na `ops: [...ops.map(({ id, label, cmd, key }) => ({ id, label, cmd, key })), ...logoOp]` a přidat `logo: logoCh ? { fields: logoCh.fields } : null`.

V `publishCourse`:
- signatura: přidat `renderLogo = null`
- řádek `if (!pre.plan.length) return { ok: true, nothing: true, changes: pre.changes };` nahradit:

```js
  if (!pre.plan.length && !pre.logo) return { ok: true, nothing: true, changes: pre.changes };
  if (!pre.plan.length) {
    const logo = await publishLogo({ dir, client, renderLogo });
    return { ok: true, done: logo?.ok ? 1 : 0, total: 1, keys: [], logo };
  }
```

- ve větvi `if (result.failed) { … return { ok: false, … } }` před `return` přidat `const logo = await publishLogo({ dir, client, renderLogo });` a do vráceného objektu `logo`
- v závěrečném `return { ok: true, … }` totéž: před ním `const logo = await publishLogo({ dir, client, renderLogo });` (po `pull`, takže se porovnává s čerstvým logem) a do objektu `logo` a `total: pre.plan.length + (pre.logo ? 1 : 0)`

- [ ] **Step 5: Spustit testy**

Run: `node --test test/publishLogo.test.mjs test/publish.test.mjs test/sync.test.mjs`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/main/sync/publishLogo.mjs src/main/sync/publish.mjs test/publishLogo.test.mjs
git commit -m "Publikace: logo kurzu samostatným krokem (setLogo, obrázky social a icon); odmítnutí nezastaví zbytek"
```

---

### Task 6: Vykreslení loga — `logoProps.js`, `CourseLogo.jsx`, fallback `CourseTile`

**Files:**
- Create: `src/renderer/src/logoProps.js`
- Create: `src/renderer/src/CourseLogo.jsx`
- Modify: `src/renderer/src/CourseTile.jsx`, `src/renderer/styles.css` (u `.ctile`)
- Test: `test/logoProps.test.mjs`

**Interfaces:**
- Consumes: logo z `course:logo` (Task 2: pole + `imageUrl`, `pending`). Podoba `background` ověřená v Task 1, step 2.
- Produces:
  - `logoProps(logo, lang): object` (props `Plus4U5Elements.Logo`)
  - `iconProps(logo): { cssBackground: string, cssColor: string }`
  - `backgroundCss(bg): string|undefined`
  - `<CourseLogo logo lang type="hero"|"_center" fallbackTitle />`
  - `<CourseIcon logo size />`
  - `loadPlus4U(): Promise<lib>`

- [ ] **Step 1: Napsat padající test**

`test/logoProps.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { logoProps, iconProps, backgroundCss } from "../src/renderer/src/logoProps.js";

const LOGO = { title: { cs: "Kurz", en: "Course" }, subtitle: { cs: "" }, spec: "course", textBackground: "dark", imagePlacement: "watermark",
  background: { from: "#083da8", to: "#0094dd", direction: "bottomRight" }, imageUri: "https://x/a.svg", imageUrl: "data:image/svg+xml;base64,AA==", companyLogoUri: null };

test("backgroundCss: gradient by the direction, one colour without `to`", () => {
  assert.equal(backgroundCss(LOGO.background), "linear-gradient(135deg, #083da8 0%, #0094dd 100%)");
  assert.equal(backgroundCss({ from: "#111111", to: "#222222", direction: "topRight" }), "linear-gradient(45deg, #111111 0%, #222222 100%)");
  assert.equal(backgroundCss({ from: "#111111", to: "#222222", direction: "bottomRight", color: "#333333" }), "linear-gradient(135deg, #111111 0%, #222222 100%),#333333");
  assert.equal(backgroundCss({ from: "#111111" }), undefined, "one colour without `to` is no gradient (as the library)");
  assert.equal(backgroundCss("red"), "red");
  assert.equal(backgroundCss(null), undefined);
});

test("logoProps: the text in the language, the copy of the picture, empty subtitle left out", () => {
  const p = logoProps(LOGO, "en");
  assert.equal(p.title, "Course");
  assert.equal("subtitle" in p, false);
  assert.equal(p.imageUri, LOGO.imageUrl);
  assert.equal(p.imagePlacement, "watermark");
  assert.equal(p.textBackground, "dark");
  assert.equal(logoProps({ ...LOGO, title: { cs: "Jen česky" } }, "en").title, "Jen česky", "another language when this one is missing");
});

test("iconProps: the colour of the text as uuCourseKit draws the icon", () => {
  assert.deepEqual(iconProps(LOGO), { cssBackground: "linear-gradient(135deg, #083da8 0%, #0094dd 100%)", cssColor: "#ffffff" });
  assert.equal(iconProps({ ...LOGO, textBackground: "light" }).cssColor, "#000000");
});
```

- [ ] **Step 2: Spustit, ověřit selhání**

Run: `node --test test/logoProps.test.mjs`

Expected: FAIL. Modul neexistuje.

- [ ] **Step 3: Vytvořit `src/renderer/src/logoProps.js`**

Task 1 ověřil: `Plus4U5Elements.Logo.View` chce `background` jako CSS řetězec. Převod je převzatý z knihovny (`getBackground`): `135deg` pro `bottomRight`, jinak `45deg`; `color` se připojí za čárku.

```js
// The props of Plus4U5Elements.Logo and of the icon (Uu5Elements.TouchButton) from the Visual settings of a course, as VisualSettingsModal
// of Plus4U draws them (its getLogoProps): texts in one language, the picture (the downloaded copy when it is the same), the colours.

const pick = (lsi, lang) => {
  if (lsi == null || typeof lsi !== "object") return lsi || undefined;
  return lsi[lang] || Object.values(lsi).find(Boolean) || undefined;
};
/** The background as Plus4U5Elements.Logo converts it (its getBackground): a gradient 135deg (bottomRight) or 45deg, then the colour. */
export function backgroundCss(bg) {
  if (typeof bg === "string") return bg || undefined;
  const parts = [];
  if (bg?.from && bg?.to) parts.push(`linear-gradient(${bg.direction === "bottomRight" ? 135 : 45}deg, ${bg.from} 0%, ${bg.to} 100%)`);
  if (bg?.color) parts.push(bg.color);
  return parts.join(",") || undefined;
}
export function logoProps(logo, lang = "cs") {
  const out = {
    title: pick(logo?.title, lang), subtitle: pick(logo?.subtitle, lang), spec: logo?.spec ?? "course",
    background: backgroundCss(logo?.background), textBackground: logo?.textBackground ?? undefined,
    imageUri: logo?.imageUrl ?? logo?.imageUri ?? undefined, imagePlacement: logo?.imagePlacement ?? undefined,
    titleLogoUri: logo?.titleLogoUri ?? undefined, companyLogoUri: logo?.companyLogoUri ?? undefined,
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}
export const iconProps = (logo) => ({ cssBackground: backgroundCss(logo?.background), cssColor: logo?.textBackground === "dark" ? "#ffffff" : "#000000" });
```

- [ ] **Step 4: Spustit test**

Run: `node --test test/logoProps.test.mjs`

Expected: PASS.

- [ ] **Step 5: Vytvořit `src/renderer/src/CourseLogo.jsx`**

Task 1 ověřil: registr knihovnu nezná a build 1.48.0 z cdng02 potřebuje další knihovny. Funguje build, který načítá sám uuCourseKit (`cdn.plus4u.net/uu-plus4u5g02/1.0.0/`) s mapováním níže. Komponenta s přímými props je `Plus4U5Elements.Logo.View` (samotné `Logo` si data načítá samo podle `uri`). Při načtení knihovna zaloguje neškodnou chybu `oidc/getClientId`.

```jsx
// The logo of a course drawn by Plus4U5Elements.Logo (as uuCourseKit and Plus4U show it), loaded from the CDN on demand; offline or
// before the library loads, the tile of CourseTile.jsx. CourseIcon: the icon as uuCourseKit generates it (Uu5Elements.TouchButton "s").
import React from "react";
import { useState, useEffect } from "uu5g05";
import CourseTile from "./CourseTile.jsx";
import { logoProps, iconProps } from "./logoProps.js";

let lib = null, loading = null;
export function loadPlus4U() {
  if (lib) return Promise.resolve(lib);
  loading ??= (async () => {
    // the build uuCourseKit itself loads (the library registry is not on in the app; the newer cdng02 build needs more libraries)
    const C = "https://cdn.plus4u.net/";
    if (!window.Uu5Loader.config().imports?.["uu_plus4u5g02-elements"]) window.Uu5Loader.config({ imports: {
      "uu_plus4u5g02": `${C}uu-plus4u5g02/1.0.0/uu_plus4u5g02.min.js`, "uu_plus4u5g02/": `${C}uu-plus4u5g02/1.0.0/`,
      "uu_plus4u5g02-elements": `${C}uu-plus4u5g02/1.0.0/uu_plus4u5g02-elements.min.js`,
      "uu_appg01": `${C}uu-appg01/6.0.0/uu_appg01.min.js`, "uu_appg01_core": `${C}uu-appg01-core/6.0.0/uu_appg01_core.min.js`, "uu_appg01_oidc": `${C}uu-appg01-oidc/4.0.0/uu_appg01_oidc.min.js`,
    } });
    const m = await window.Uu5Loader.import("uu_plus4u5g02-elements");
    const L = m.default ?? m;
    if (!L.Logo?.View) throw new Error("Plus4U5Elements.Logo.View is not in the library.");
    return (lib = L);
  })();
  loading.catch(() => { loading = null; });
  return loading;
}

export function usePlus4U() {
  const [L, setL] = useState(lib);
  useEffect(() => { if (!L) loadPlus4U().then(setL, () => {}); }, []);
  return L;
}

export default function CourseLogo({ logo, lang = "cs", type = "hero", fallbackTitle, className }) {
  const L = usePlus4U();
  if (!logo) return null;
  if (!L) return <CourseTile logo={logo} fallbackTitle={fallbackTitle} lang={lang} />;
  return <div className={className}><L.Logo.View type={type} {...logoProps(logo, lang)} /></div>;
}

export function CourseIcon({ logo, size = "s", className }) {
  const [E, setE] = useState(null);
  useEffect(() => { window.Uu5Loader.import("uu5g05-elements").then((m) => setE(m.default ?? m), () => {}); }, []);
  if (!logo) return null;
  if (!E) return <span className={`ctile-icon ${className ?? ""}`} style={{ background: iconProps(logo).cssBackground }} />;
  return <span className={className}><E.TouchButton size={size} {...iconProps(logo)} /></span>;
}
```

- [ ] **Step 6: Rozšířit fallback `CourseTile.jsx`**

Uvnitř komponenty:
- barva textu: `const dark = logo?.textBackground !== "light";` a na kořenový `div` přidat `className={`ctile${dark ? "" : " tone-light"}`}`
- vodoznak: na `<img className="ctile-img" …>` přidat `${logo?.imagePlacement === "watermark" ? " watermark" : ""}`
- grafika místo názvu: když `logo?.titleLogoUri`, místo `ctile-title` textu vykreslit `<img className="ctile-titleimg" src={logo.titleLogoUri} alt={title} />`
- pozadí: přidat `logo?.background?.to` jako fallback barvu (stávající kód ho už bere)

Do `styles.css` za `.ctile-img` přidat:

```css
.ctile.tone-light{color:#111827}
.ctile.tone-light .ctile-top{background:rgba(255,255,255,.35)}
.ctile-img.watermark{right:-6%;bottom:-10%;width:60%;max-height:90%;opacity:.18}
.ctile-titleimg{display:block;margin:12px 14px 0;max-width:70%;max-height:48%;object-fit:contain;object-position:left top}
.ctile-icon{display:inline-block;width:20px;height:20px;border-radius:6px;background:linear-gradient(135deg,#083da8,#0094dd)}
```

- [ ] **Step 7: Ověřit v aplikaci a commitnout**

`npm run dev`. Na nástěnce (Dashboard) se dlaždice vykreslí jako dřív (fallback).

```bash
git add src/renderer/src/logoProps.js src/renderer/src/CourseLogo.jsx src/renderer/src/CourseTile.jsx src/renderer/styles.css test/logoProps.test.mjs
git commit -m "Logo kurzu vykreslené komponentou Plus4U5Elements.Logo; dlaždice offline respektuje barvu textu, vodoznak a grafiku názvu"
```

---

### Task 7: PNG ve skrytém okně (`LogoRender.jsx`, `logoRender.mjs`)

**Files:**
- Create: `src/renderer/src/LogoRender.jsx`
- Modify: `src/renderer/src/main.jsx` (výběr stránky podle `location.hash`)
- Create: `src/main/logoRender.mjs`
- Modify: `src/main/main.mjs` (předání `renderLogo` do `createApi`)

**Interfaces:**
- Consumes: `logoProps`, `iconProps`, `loadPlus4U` (Task 6). Cesta zachycení z Task 1, step 3.
- Produces:
  - `createLogoRenderer({ BrowserWindow, origin, preload }): (logo, types) => Promise<{ [type]: Buffer }>`
  - stránka `index.html#logo-render=<base64url JSON { logo, types }>` nastaví `window.__logoRects = { social: {x,y,width,height}, icon: {...} }`, nebo `window.__logoError`

- [ ] **Step 1: Stránka `LogoRender.jsx`**

```jsx
// A page for the hidden window that draws the pictures uuCourseKit generates from the logo (logoRender.mjs): social (Plus4U5Elements.Logo
// "_center", 1200 px wide) and icon (Uu5Elements.TouchButton "s"); when drawn, their rectangles are in window.__logoRects.
import React from "react";
import { useEffect, useRef, useState } from "uu5g05";
import { loadPlus4U } from "./CourseLogo.jsx";
import { logoProps, iconProps } from "./logoProps.js";

export default function LogoRender({ logo, types }) {
  const [libs, setLibs] = useState(null);
  const refs = { social: useRef(null), icon: useRef(null) };
  useEffect(() => {
    Promise.all([loadPlus4U(), window.Uu5Loader.import("uu5g05-elements").then((m) => m.default ?? m)])
      .then(([P, E]) => setLibs({ P, E }), (e) => { window.__logoError = String(e?.message ?? e); });
  }, []);
  useEffect(() => {
    if (!libs) return;
    // the pictures inside (the logo image) load first: wait for every <img> of the page
    const imgs = [...document.images].filter((i) => !i.complete);
    Promise.all(imgs.map((i) => new Promise((r) => { i.onload = i.onerror = r; }))).then(() => requestAnimationFrame(() => {
      const rect = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }; };
      window.__logoRects = Object.fromEntries(types.filter((t) => refs[t].current).map((t) => [t, rect(refs[t].current.firstElementChild ?? refs[t].current)]));
    }));
  }, [libs]);
  if (!libs) return null;
  return (
    <div style={{ background: "transparent", padding: 0 }}>
      {types.includes("social") && <div ref={refs.social} data-logo="social" style={{ width: 1200 }}><libs.P.Logo.View type="_center" {...logoProps(logo, "en")} /></div>}
      {types.includes("icon") && <div ref={refs.icon} data-logo="icon" style={{ display: "inline-block", marginTop: 20 }}><libs.E.TouchButton size="s" {...iconProps(logo)} /></div>}
    </div>
  );
}
```

V `main.jsx` nahradit render:

```jsx
import React from "react";
import { Utils } from "uu5g05";
import App from "./App.jsx";
import LogoRender from "./LogoRender.jsx";

const m = /^#logo-render=(.+)$/.exec(location.hash);
if (m) {
  const { logo, types } = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, "+").replace(/_/g, "/")))));
  Utils.Dom.render(<LogoRender logo={logo} types={types} />, document.getElementById("uu5"));
} else Utils.Dom.render(<App />, document.getElementById("uu5"));
```

- [ ] **Step 2: Main proces `src/main/logoRender.mjs`**

Task 1 ověřil: `offscreen: true` + `capturePage(rect)` dá přesně 1200 × 630 a 32 × 32 (skryté okno bez offscreen zachytí v měřítku displeje). Obdélník musí být ve viewportu, proto se prvek před měřením posune `scrollIntoView`. Zaoblené rohy berou barvu pozadí stránky, proto průhledné okno a stránka.

```js
// The pictures uuCourseKit generates from the logo (social, icon), drawn in a hidden window by the renderer page #logo-render with the same
// Plus4U components and captured as PNG at pixel ratio 1.
export function createLogoRenderer({ BrowserWindow, origin, preload, timeout = 30000 }) {
  return async function renderLogo(logo, types) {
    const { imageUri, ...rest } = logo; // the picture by its address (the window loads it from uuCourseKit)
    const payload = Buffer.from(JSON.stringify({ logo: { ...rest, imageUri, imageUrl: imageUri }, types }), "utf8").toString("base64url");
    const w = new BrowserWindow({ show: false, width: 1300, height: 900, useContentSize: true, transparent: true, backgroundColor: "#00000000", webPreferences: { preload, contextIsolation: true, sandbox: true, nodeIntegration: false, offscreen: true, zoomFactor: 1 } });
    try {
      await w.loadURL(`${origin}/index.html#logo-render=${payload}`);
      const started = Date.now();
      let rects = null;
      while (!rects) {
        if (Date.now() - started > timeout) throw new Error("Drawing the logo took too long.");
        const r = await w.webContents.executeJavaScript("({ rects: window.__logoRects ?? null, error: window.__logoError ?? null })");
        if (r.error) throw new Error(`The logo could not be drawn: ${r.error}`);
        rects = r.rects;
        if (!rects) await new Promise((res) => setTimeout(res, 200));
      }
      const out = {};
      for (const t of types) {
        if (!rects[t]?.width) continue;
        // the rectangle must be inside the viewport: scroll the element to the top left, measure again
        const r = await w.webContents.executeJavaScript(`(() => { const box = document.querySelector('[data-logo="${t}"]'), el = box.firstElementChild ?? box; el.scrollIntoView({ block: "start", inline: "start" }); const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), width: Math.ceil(b.width), height: Math.ceil(b.height) }; })()`);
        let img = await w.webContents.capturePage(r);
        if (img.getSize().width !== r.width) img = img.resize({ width: r.width, height: r.height, quality: "best" });
        out[t] = img.toPNG();
      }
      return out;
    } finally { w.destroy(); }
  };
}
```

- [ ] **Step 3: Předat do API**

V `main.mjs`:

```js
import { createLogoRenderer } from "./logoRender.mjs";
```

V objektu `createApi({ … })` přidat:

```js
    renderLogo: createLogoRenderer({ BrowserWindow, origin: ORIGIN, preload: path.join(import.meta.dirname, "preload.cjs") }),
```

V `api.mjs`:
- do destrukturovaných parametrů `createApi` přidat `renderLogo = null`
- v `publishRun` přidat do volání `publishCourse({ … })` `renderLogo`

- [ ] **Step 4: Ruční ověření**

`npm run dev`, otevřít kurz. V DevTools hlavního okna:

```js
await window.studio?.call?.("course:logoRefreshImages", "<dir>")
```

Tento kanál vznikne v Task 8, takže teď stačí dočasný kód v `main.mjs` jako v Task 1, step 3, který zavolá `renderLogo(<obsah .studio/logo.json>, ["social", "icon"])` a uloží PNG do `/tmp`.

Ověřit:
- `social` má šířku 1200 a výšku podle Task 1
- `icon` má velikost `TouchButton s`
- vzhled odpovídá náhledu v uuCourseKit

Dočasný kód smazat.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/LogoRender.jsx src/renderer/src/main.jsx src/main/logoRender.mjs src/main/main.mjs src/main/api.mjs
git commit -m "Obrázky loga social a icon vykreslené ve skrytém okně komponentami Plus4U"
```

---

### Task 8: Kanály API a preload

**Files:**
- Modify: `src/main/api.mjs`:
  - import z `courseLogo.mjs` a `publishLogo.mjs`
  - kanál `course:logo` (řádek s `"course:logo":`)
  - nové kanály
- Modify: `src/main/preload.cjs` (seznam kanálů)
- Test: `test/api.test.mjs` (přidat)

**Interfaces:**
- Consumes: `readLogo`, `setLogoLocal`, `discardLogoLocal`, `readServerLogo` (Task 2), `uploadLogoImages` (Task 5), `renderLogo` (Task 7)
- Produces kanály:
  - `course:logo(dir) → readLogo | null`
  - `course:logoSet(dir, patch) → readLogo`
  - `course:logoDiscard(dir) → readLogo`
  - `course:logoRefreshImages(dir) → { ok, types?, error?, skipped? }`
  - událost `course:logoChanged` `{ dir }`

- [ ] **Step 1: Napsat padající test**

V `test/api.test.mjs`:

```js
test("logo: an edit waits, Discard takes it back", async () => {
  const { api, dir } = await setup();
  let l = await api["course:logoSet"](dir, { textBackground: "light" });
  assert.deepEqual(l.pending, ["textBackground"]);
  assert.equal((await api["course:logo"](dir)).textBackground, "light");
  l = await api["course:logoDiscard"](dir);
  assert.deepEqual(l.pending, []);
});
```

- [ ] **Step 2: Spustit, ověřit selhání**

Run: `node --test test/api.test.mjs`

Expected: FAIL. `api["course:logoSet"] is not a function`.

- [ ] **Step 3: Implementovat**

V `api.mjs`:
- import rozšířit na `import { readLogo, setLogoLocal, discardLogoLocal, readServerLogo } from "./courseLogo.mjs";`
- přidat `import { uploadLogoImages } from "./sync/publishLogo.mjs";`

Za `"course:logo"`:

```js
    /** An edit of the logo (the editable fields of Visual settings), uploaded on publish. */
    "course:logoSet": async (dir, patch) => { dir = await inRoot(dir); const l = await setLogoLocal(dir, patch ?? {}); emit("course:logoChanged", { dir }); return l; },
    "course:logoDiscard": async (dir) => { dir = await inRoot(dir); await discardLogoLocal(dir); emit("course:logoChanged", { dir }); return readLogo(dir); },
    /** Draws and uploads the generated pictures of the logo as uuCourseKit has it (e.g. after a failed upload). */
    "course:logoRefreshImages": async (dir) => {
      dir = await inRoot(dir);
      const project = await readProject(dir), logo = await readServerLogo(dir);
      if (!logo) throw new Error(L("Logo kurzu ještě není stažené.", "The course logo is not downloaded yet."));
      return uploadLogoImages({ client: clientFor(linkOf(project).baseUri), renderLogo, logo });
    },
```

V `preload.cjs` za `"course:logo",` přidat `"course:logoSet", "course:logoDiscard", "course:logoRefreshImages",`.

Událost `course:logoChanged` přidat do seznamu událostí v preloadu, pokud ho preload má (vyhledat `"course:changed"` v `preload.cjs` a přidat vedle).

- [ ] **Step 4: Spustit testy**

Run: `node --test test/api.test.mjs test/preloadChannels.test.mjs`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/main/api.mjs src/main/preload.cjs test/api.test.mjs
git commit -m "API: úprava loga, zahození úprav a obnovení obrázků loga"
```

---

### Task 9: Karta „Logo kurzu“ a sdílené menu „⋯“

**Files:**
- Modify: `src/renderer/src/ui.jsx` (přidat `MoreMenu`)
- Modify: `src/renderer/src/AuditView.jsx` (smazat lokální `MoreMenu`, importovat z `ui.jsx`)
- Create: `src/renderer/src/LogoCard.jsx`
- Modify: `src/renderer/src/GraphicsView.jsx` (vložit kartu, předat `kit`)
- Modify: `src/renderer/src/CourseScreen.jsx` (předat `kit={course.project?.course}` do `GraphicsView`)
- Modify: `src/renderer/styles.css`

**Interfaces:**
- Consumes:
  - kanály z Task 8
  - `CourseLogo`, `CourseIcon` (Task 6)
  - `course.project.course` = `{ baseUri, bid }`
- Produces:
  - `MoreMenu({ items: [{ label, hint?, onClick } | falsy], disabled })` z `ui.jsx`
  - `<LogoCard dir lang kit onAsk />`

- [ ] **Step 1: Přesunout `MoreMenu` do `ui.jsx`**

Zkopírovat funkci `MoreMenu` z `AuditView.jsx:380-404` do `ui.jsx` jako `export function MoreMenu`. Doplnit chybějící importy `useState`, `useRef`, `useEffect` z `uu5g05` a `t` z `./i18n.js`, pokud tam nejsou.

V `AuditView.jsx`:
- smazat lokální definici
- do importu z `./ui.jsx` přidat `MoreMenu`

`npm run build:renderer`. Expected: build bez chyby.

- [ ] **Step 2: Vytvořit `LogoCard.jsx`**

```jsx
// The card Course logo on the Graphics tab: the logo as uuCourseKit draws it (logo, icon, sharing) and the fields of the tab Basic of
// its Visual settings. Edits are saved a moment after typing (course:logoSet) and uploaded with the next publish.
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call, on, lsiText } from "./api.js";
import { MoreMenu, useToast } from "./ui.jsx";
import { t } from "./i18n.js";
import CourseLogo, { CourseIcon } from "./CourseLogo.jsx";

const FIELD_LABEL = { title: () => t("název", "title"), subtitle: () => t("podnadpis", "subtitle"), textBackground: () => t("barva textu", "text colour"), background: () => t("pozadí", "background"), imageUri: () => t("obrázek", "picture"), imagePlacement: () => t("umístění obrázku", "picture placement"), companyLogoUri: () => t("patička", "footer") };
export const logoFieldLabels = (fields) => (fields ?? []).map((f) => FIELD_LABEL[f]?.() ?? f).join(", ");

export default function LogoCard({ dir, lang, kit, courseName, onAsk }) {
  const toast = useToast();
  const [logo, setLogo] = useState(null);
  const [draft, setDraft] = useState(null); // the fields being typed, saved after a pause
  const [view, setView] = useState("hero");
  const load = () => call("course:logo", dir).then(setLogo, () => setLogo(null));
  useEffect(() => { load(); return on("course:logoChanged", (e) => { if (!e?.dir || e.dir === dir) load(); }); }, [dir]);
  useEffect(() => {
    if (!draft) return undefined;
    const h = setTimeout(() => { call("course:logoSet", dir, draft).then(setLogo, (e) => toast(e.message, { err: true })); setDraft(null); }, 450);
    return () => clearTimeout(h);
  }, [draft]);
  if (!logo) return <div className="cv-card lg-card"><b>{t("Logo kurzu", "Course logo")}</b><p className="mute">{t("Logo se stáhne s kurzem.", "The logo comes with the course download.")}</p></div>;

  const shown = { ...logo, ...(draft ?? {}) };
  if (draft && "imageUri" in draft) shown.imageUrl = draft.imageUri;
  const set = (patch) => setDraft({ ...(draft ?? {}), ...patch });
  const setLsi = (key, text) => set({ [key]: { ...(shown[key] ?? {}), [lang]: text } });
  const bg = shown.background ?? { from: "#083da8", to: "#0094dd", direction: "bottomRight" };
  const defaultImage = kit?.baseUri ? `${kit.baseUri}/public/assets/default-logo.svg` : null;
  const imageMode = !shown.imageUri ? "none" : shown.imageUri === defaultImage ? "default" : "link";
  const pending = logo.pending ?? [];
  const settingsUrl = kit?.baseUri && kit?.bid ? `${kit.baseUri}/visualSettings?bid=${kit.bid}` : null;

  return (
    <div className="cv-card lg-card">
      <div className="gv-head">
        <b>{t("Logo kurzu", "Course logo")}</b>
        <span className="grow" />
        {pending.length > 0 && <span className="bg-state new" title={logoFieldLabels(pending)}>{t("čeká na publikaci", "waits for publish")}</span>}
        <MoreMenu items={[
          pending.length > 0 && { label: t("Vrátit změny loga", "Take back the logo changes"), hint: logoFieldLabels(pending), onClick: () => call("course:logoDiscard", dir).then(setLogo) },
          { label: t("Obnovit obrázky loga", "Refresh the logo pictures"), hint: t("Znovu vykreslí a nahraje obrázek pro sdílení a ikonu", "Draws and uploads the sharing picture and the icon again"), onClick: () => call("course:logoRefreshImages", dir).then((r) => toast(r.ok ? t("Obrázky loga nahrány.", "Logo pictures uploaded.") : r.error, { err: !r.ok }), (e) => toast(e.message, { err: true })) },
          settingsUrl && { label: t("Otevřít Vizuální nastavení v uuCourseKit", "Open Visual settings in uuCourseKit"), hint: t("Další nastavení: logo, sociální sítě, ikona, horní lišta", "More settings: logo, social, icon, top bar"), onClick: () => window.open(settingsUrl, "_blank") },
          onAsk && { label: t("Požádat agenta", "Ask the agent"), onClick: () => onAsk(t("Navrhni logo kurzu (course_logo_get) podle pravidel v oddílu Grafika: název, podnadpis, barvy pozadí a textu. Po mém souhlasu ho nastav (course_logo_set).", "Propose the course logo (course_logo_get) by the rules in the section Grafika: title, subtitle, background and text colours. Once I agree, set it (course_logo_set).")) },
        ]} />
      </div>
      <div className="lg-body">
        <div className="lg-preview">
          {view === "icon" ? <CourseIcon logo={shown} size="xl" /> : <CourseLogo logo={shown} lang={view === "social" ? "en" : lang} type={view === "social" ? "_center" : "hero"} fallbackTitle={courseName} />}
          <div className="seg" role="tablist">
            {[["hero", t("Logo", "Logo")], ["icon", t("Ikona", "Icon")], ["social", t("Sdílení", "Sharing")]].map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={view === k} className={view === k ? "on" : ""} onClick={() => setView(k)}>{l}</button>)}
          </div>
        </div>
        <div className="lg-form">
          <label>{t("Název", "Title")}<input className="field" value={lsiText(shown.title, lang) ?? ""} onChange={(e) => setLsi("title", e.target.value)} /></label>
          {courseName && lsiText(shown.title, lang) !== courseName && <button type="button" className="link lg-use" onClick={() => setLsi("title", courseName)}>{t("Použít název kurzu", "Use the course name")}</button>}
          <label>{t("Podnadpis", "Subtitle")}<input className="field" value={lsiText(shown.subtitle, lang) ?? ""} placeholder={t("nepovinné", "optional")} onChange={(e) => setLsi("subtitle", e.target.value)} /></label>
          <div className="lg-row"><span>{t("Text", "Text")}</span>
            <div className="seg">{[["dark", t("Světlé", "Light")], ["light", t("Tmavé", "Dark")]].map(([k, l]) => <button key={k} type="button" className={(shown.textBackground ?? "dark") === k ? "on" : ""} title={k === "dark" ? t("Světlý text na tmavém pozadí", "Light text on a dark background") : t("Tmavý text na světlém pozadí", "Dark text on a light background")} onClick={() => set({ textBackground: k })}>{l}</button>)}</div>
          </div>
          <div className="lg-row"><span>{t("Pozadí", "Background")}</span>
            <input type="color" aria-label={t("První barva", "First colour")} value={bg.from} onChange={(e) => set({ background: { ...bg, from: e.target.value } })} />
            <input type="color" aria-label={t("Druhá barva", "Second colour")} value={bg.to ?? bg.from} onChange={(e) => set({ background: { ...bg, to: e.target.value } })} />
            <select className="field" aria-label={t("Směr přechodu", "Gradient direction")} value={bg.direction ?? "bottomRight"} onChange={(e) => set({ background: { ...bg, direction: e.target.value } })}><option value="bottomRight">↘</option><option value="topRight">↗</option></select>
          </div>
          <div className="lg-row"><span>{t("Obrázek", "Picture")}</span>
            <select className="field" value={imageMode} onChange={(e) => set({ imageUri: e.target.value === "none" ? null : e.target.value === "default" ? defaultImage : (imageMode === "link" ? shown.imageUri : "https://") })}>
              {defaultImage && <option value="default">{t("výchozí uuCourseKit", "uuCourseKit default")}</option>}
              <option value="link">{t("odkaz…", "link…")}</option>
              <option value="none">{t("žádný", "none")}</option>
            </select>
            {imageMode !== "none" && <div className="seg">{[["upFront", t("V popředí", "Up front")], ["watermark", t("Vodoznak", "Watermark")]].map(([k, l]) => <button key={k} type="button" className={(shown.imagePlacement ?? "upFront") === k ? "on" : ""} onClick={() => set({ imagePlacement: k })}>{l}</button>)}</div>}
          </div>
          {imageMode === "link" && <input className="field" value={shown.imageUri ?? ""} placeholder="https://…" onChange={(e) => set({ imageUri: e.target.value.trim() || null })} />}
          <label>{t("Patička", "Footer")}<input className="field" value={shown.companyLogoUri ?? ""} placeholder={t("odkaz na obrázek (nepovinné)", "picture address (optional)")} onChange={(e) => set({ companyLogoUri: e.target.value.trim() || null })} /></label>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Vložit do `GraphicsView` a předat `kit`**

V `GraphicsView.jsx`:
- `import LogoCard from "./LogoCard.jsx";`
- do props přidat `kit, courseName`
- jako první potomek `graphics-view` vložit `<LogoCard dir={dir} lang={lang} kit={kit} courseName={courseName} onAsk={onAsk} />`

V `CourseScreen.jsx` v elementu `<GraphicsView …>` přidat `kit={course.project?.course} courseName={lsiText(course.course?.name, editLang)}`.

- [ ] **Step 4: CSS**

Do `styles.css` za `.gv-head`:

```css
.lg-body{display:grid;grid-template-columns:minmax(260px,420px) 1fr;gap:20px;margin-top:12px}
.lg-preview{display:flex;flex-direction:column;gap:8px}
.lg-preview .ctile{aspect-ratio:3/2;border-radius:12px}
.lg-form{display:flex;flex-direction:column;gap:10px;min-width:0}
.lg-form label{display:flex;flex-direction:column;gap:4px;font-size:13px}
.lg-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px}
.lg-row > span:first-child{width:64px;color:var(--mute)}
.lg-use{align-self:flex-start;font-size:12px;margin-top:-6px}
.seg{display:inline-flex;border:1px solid var(--line);border-radius:8px;overflow:hidden}
.seg button{border:0;border-radius:0;height:28px;padding:0 10px;background:none}
.seg button.on{background:color-mix(in srgb,var(--acc) 18%,transparent);font-weight:600}
@media (max-width:1100px){.lg-body{grid-template-columns:1fr}}
```

Když `.seg` už ve `styles.css` existuje (`grep -n "^\.seg" src/renderer/styles.css`), přidat jen chybějící pravidla.

- [ ] **Step 5: Ověřit v aplikaci**

`npm run dev`. Otevřít kurz, záložka Grafika. Ověřit:
- karta Logo kurzu je nahoře
- náhled se mění při psaní názvu
- po chvíli se objeví „čeká na publikaci“
- „⋯ → Vrátit změny loga“ změnu vrátí
- přepínač Logo / Ikona / Sdílení mění náhled

Screenshot si uložit pro PR.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/src/ui.jsx src/renderer/src/AuditView.jsx src/renderer/src/LogoCard.jsx src/renderer/src/GraphicsView.jsx src/renderer/src/CourseScreen.jsx src/renderer/styles.css
git commit -m "Grafika: karta Logo kurzu (název, podnadpis, barvy, obrázek, patička) s náhledem jako v uuCourseKit"
```

---

### Task 10: Pročištění karty Pozadí a lišty obrázků témat

**Files:**
- Modify: `src/renderer/src/CourseBackground.jsx`
- Modify: `src/renderer/src/GraphicsView.jsx`
- Modify: `src/renderer/styles.css`

**Interfaces:**
- Consumes: `MoreMenu` (Task 9). Kanály pozadí beze změny.
- Produces:
  - `BackgroundCard` bez propu `onRules`
  - nová komponenta `RulesBar({ dir, revision, onRules, onAsk })` v `GraphicsView.jsx`

- [ ] **Step 1: Lišta pravidel v `GraphicsView`**

Nad `LogoCard` vložit `RulesBar`. Ta načte obě sady pravidel a sloučí je:

```jsx
function RulesBar({ dir, revision, onRules, onAsk, bgRules }) {
  const [style, setStyle] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { call("assets:styleRules", dir).then(setStyle, () => setStyle([])); }, [dir, revision]);
  const all = [...(style ?? []), ...(bgRules ?? [])];
  return (
    <div className="gv-rules">
      <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)} disabled={!all.length}>
        {t("Pravidla grafiky", "Graphics rules")}: <b>{style == null ? "…" : all.length}</b>
      </button>
      <span className="grow" />
      {!all.length && style != null && onAsk && <button type="button" onClick={() => onAsk(t("Navrhni jednotný styl obrázků témat a pozadí pro tento kurz (cílová skupina, obsah) v několika krátkých pravidlech. Po mém souhlasu je zapiš do pravidel kurzu do oddílů Grafika a Pozadí kurzu.", "Propose a consistent picture style for the topics and the background of this course (audience, content) as a few short rules. Once I agree, record them in the course rules in the sections Grafika and Pozadí kurzu."))}>{t("Navrhnout s agentem", "Propose with the agent")}</button>}
      <button type="button" onClick={onRules}>{t("Upravit", "Edit")}</button>
      {open && <ul className="gv-rules-list">{all.map((s, i) => <li key={i}>{s}</li>)}</ul>}
    </div>
  );
}
```

Pravidla pozadí (`bg.rules`) přicházejí z `course:background`. `GraphicsView` je proto získá přes `useCourseBackground(dir, revision)` (export z `CourseBackground.jsx`) a předá je do `RulesBar` (`bgRules={bg?.rules}`) i do `BackgroundCard` (`bg={bg}`). Tím se `course:background` nevolá dvakrát.

V `BackgroundCard` nahradit `const bg = useCourseBackground(dir, revision);` za příjem propu `bg`.

Smazat z `GraphicsView` kartu „Styl obrázků kurzu“ (celý `<div className="cv-card gv-style">…</div>`) a stav `style`.

- [ ] **Step 2: `BackgroundCard` — jedna hlavní akce a „⋯“**

V `CourseBackground.jsx`:
1. Smazat blok `<div className="bg-rules">…</div>`.
2. Smazat `<label className="bg-dimmed">…</label>` a přesunout ho dovnitř `gv-wish` panelu (nad `<textarea>`).
3. Blok `<div className="bg-acts">…</div>` nahradit:

```jsx
        <div className="bg-acts">
          <button type="button" className="primary" disabled={Boolean(busy)} onClick={() => setWish("")} title={t("Dva obrázky přes OpenAI podle pravidel a obsahu kurzu (na šířku a na výšku pro telefony; zapíná se v Nastavení)", "Two pictures with OpenAI by the rules and the content of the course (wide, and tall for phones; turned on in Settings)")}><Ico name="sparkle" />{t("Vygenerovat…", "Generate…")}</button>
          {bg?.pending && <button type="button" disabled={Boolean(busy)} onClick={() => run("undo", () => call("course:backgroundRemove", dir, "both", true), t("Změna pozadí vrácena.", "Background change taken back."))}><Ico name="undo" />{t("Vrátit změnu", "Take back")}</button>}
          <span className="grow" />
          <MoreMenu disabled={Boolean(busy)} items={[
            { label: t("Nakreslit z barev", "Draw from the colours"), hint: t("Klidný přechod barev kurzu, bez modelu, zdarma", "A calm gradient of the course colours; no model, free"), onClick: () => run("pattern", () => call("course:backgroundGenerate", dir, { mode: "pattern", dimmed }), t("Pozadí nakresleno z barev kurzu.", "Background drawn from the course colours.")) },
            { label: t("Vybrat obrázek…", "Choose a picture…"), hint: t("Jeden obrázek pro obě varianty", "One picture for both variants"), onClick: () => run("pick", () => call("course:backgroundPick", dir, { dimmed }), t("Pozadí nastaveno z obrázku.", "Background set from the picture.")) },
            { label: t("Převzít z kurzu…", "Take over from a course…"), hint: t("Obrázky i barvy z jiného kurzu v uuCourseKit", "Pictures and colours from another course in uuCourseKit"), onClick: () => setCopy("") },
            onAsk && { label: t("Požádat agenta", "Ask the agent"), onClick: () => onAsk(t("Navrhni pozadí kurzu podle pravidel (course_background_get). Když pravidla pro pozadí chybí, navrhni je a po mém souhlasu je zapiš do oddílu Pozadí kurzu; pak pozadí vygeneruj (course_background_generate).", "Propose the course background by the rules (course_background_get). If there are no rules for the background, propose them and record them in the section Pozadí kurzu once I agree; then generate the background (course_background_generate).")) },
            hasPicture && { label: t("Odebrat obrázky", "Remove pictures"), hint: t("Zůstane přechod nebo barva", "The gradient or colour stays"), onClick: () => run("remove", () => call("course:backgroundRemove", dir, "both"), t("Obrázky pozadí se odeberou při publikaci; zůstane přechod nebo barva.", "The background pictures are removed on publish; the gradient or colour stays.")) },
          ]} />
        </div>
```

4. Import: `import { Ico, useToast, MoreMenu } from "./ui.jsx";`

- [ ] **Step 3: Varianty pozadí — úprava v popoveru**

V komponentě `Variant`:
- přidat `const [edit, setEdit] = useState(false);`
- `bg-shot` udělat tlačítkem: `<button type="button" className="bg-shot" … onClick={() => setEdit(!edit)} aria-expanded={edit} title={t("Upravit barvy a obrázek varianty", "Edit the colours and picture of the variant")}>`
- celý `<div className="bg-colors">…</div>` a tlačítko `bg-pick` zabalit do `{edit && <div className="bg-pop" role="dialog" aria-label={name}>…</div>}`
- v `bg-meta` nechat jen název, nápovědu a stav

CSS:

```css
.bg-var{position:relative}
button.bg-shot{border:0;padding:0;cursor:pointer;width:100%;display:block}
button.bg-shot:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.bg-pop{position:absolute;z-index:20;left:0;right:0;top:calc(100% + 6px);padding:12px;background:var(--panel);border:1px solid var(--line);border-radius:12px;box-shadow:0 14px 40px rgba(0,0,0,.3);display:flex;flex-direction:column;gap:10px}
.gv-rules{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 12px;border:1px solid var(--line);border-radius:10px}
.gv-rules-list{flex-basis:100%;margin:4px 0 0;padding-left:18px;font-size:13px}
```

Popover se zavírá klikem mimo, stejně jako `MoreMenu`. Do `Variant` přidat efekt s `mousedown` a `Escape` (zkopírovat z `MoreMenu`) nad `ref` obalového `div.bg-var`.

- [ ] **Step 4: Lišta obrázků témat**

V `GraphicsView.jsx` v první `gv-bar`:
- nechat `<b>`, počet, průběh a hlavní tlačítko „Vygenerovat chybějící (N)“
- „Průhledné pozadí a tvar dlaždice“ a „Požádat agenta“ přesunout do `<MoreMenu items={[untidy.length > 0 && { label: …, hint: …, onClick: tidy }, onAsk && missing.length > 0 && { label: t("Požádat agenta", "Ask the agent"), onClick: () => onAsk(…stávající text…) }]} />`

Na dlaždici smazat tlačítko s ikonou `open` (klik na obrázek téma už otevírá).

- [ ] **Step 5: Ověřit v aplikaci**

`npm run dev`, záložka Grafika. Ověřit:
- nahoře lišta pravidel s počtem, rozbalí seznam
- karta pozadí má „Vygenerovat…“, případně „Vrátit změnu“ a „⋯“ se 4–5 položkami
- klik na náhled varianty otevře popover s barvami a „Nahrát“; Escape ho zavře
- volba „Ztlumené při studiu“ je v panelu Vygenerovat
- lišta témat má jedno hlavní tlačítko a „⋯“

Spočítat viditelná tlačítka na první obrazovce: hlavní akce 3 (karta loga žádnou nemá, pozadí 1, témata 1) a 3 menu „⋯“.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/src/CourseBackground.jsx src/renderer/src/GraphicsView.jsx src/renderer/styles.css
git commit -m "Grafika: jedna lišta pravidel, v každé kartě jedna hlavní akce a menu ⋯, barvy varianty pozadí v popoveru"
```

---

### Task 11: Publikace a stažení v UI, logo v přepínači kurzů

**Files:**
- Modify: `src/renderer/src/PublishPanel.jsx`
- Modify: `src/renderer/src/CourseScreen.jsx`

**Interfaces:**
- Consumes:
  - `preview.logo = { fields }`, výsledek `r.logo` (Task 5), `pull` → `r.logoConflict` (Task 3)
  - `logoFieldLabels` (Task 9)
  - `CourseIcon` (Task 6), `course:logo`, `course:logoChanged` (Task 8)

- [ ] **Step 1: Řádek loga v náhledu publikace**

V `PublishPanel.jsx`:
- `import { logoFieldLabels } from "./LogoCard.jsx";`
- `nothing` se nemění: `toSend` počítá z `preview.ops`, kde už je i řádek loga (Task 5)
- nad strom změn (`preview.tree`) vložit:

```jsx
      {preview?.logo && <div className="cv-card pub-logo"><Ico name="image" /><span className="grow"><b>{t("Logo kurzu", "Course logo")}</b><span className="mute"> · {logoFieldLabels(preview.logo.fields)}</span><div className="mute">{t("Uloží se do Vizuálního nastavení kurzu a vygenerují se z něj obrázky pro sdílení a ikona.", "Saved to the Visual settings of the course; the sharing picture and the icon are generated from it.")}</div></span></div>}
```

Když ikona `image` v `ui.jsx` neexistuje (`grep -n "  image:" src/renderer/src/ui.jsx`), použít `sparkle`.

- [ ] **Step 2: Výsledek loga po publikaci**

Ve funkci `finish(r)` za blok `lostPictures` přidat:

```jsx
    if (r.logo && !r.logo.ok) toast(r.logo.denied ? t("Logo se nepodařilo uložit: nemáte v uuCourseKit právo měnit vizuální nastavení. Změna zůstává a čeká.", "The logo could not be saved: you may not change Visual settings in uuCourseKit. The change stays and waits.") : t(`Logo se nepodařilo uložit: ${r.logo.error}`, `The logo could not be saved: ${r.logo.error}`), { err: true, ms: 10000 });
    else if (r.logo?.images && !r.logo.images.ok) toast(t(`Logo je uložené, ale jeho obrázky se nenahrály: ${r.logo.images.error}. V Grafice → Logo kurzu → ⋯ je zkuste obnovit.`, `The logo is saved but its pictures were not uploaded: ${r.logo.images.error}. Try again in Graphics → Course logo → ⋯.`), { err: true, ms: 10000 });
```

- [ ] **Step 3: Konflikt loga po stažení**

V `CourseScreen.jsx` za řádek s `if (r.images?.failed)`:

```jsx
      if (r.logoConflict?.length) setTimeout(() => toast(t(`Logo se mezitím změnilo i v uuCourseKit. Platí vaše úprava, při publikaci přepíše: ${logoFieldLabels(r.logoConflict)}.`, `The logo changed in uuCourseKit meanwhile too. Your edit stays and overwrites it on publish: ${logoFieldLabels(r.logoConflict)}.`), { ms: 10000 }), 6400);
```

Plus `import { logoFieldLabels } from "./LogoCard.jsx";`.

- [ ] **Step 4: Ikona loga v přepínači kurzů**

V `CourseScreen.jsx`:
- stav `const [logo, setLogo] = useState(null);`
- efekt: `useEffect(() => { const l = () => call("course:logo", dir).then(setLogo, () => setLogo(null)); l(); return on("course:logoChanged", (e) => { if (!e?.dir || e.dir === dir) l(); }); }, [dir, lastPull]);`
- v `#projbtn` nahradit `<Ico name="folder" />` za `{logo ? <CourseIcon logo={logo} size="xxs" className="proj-logo" /> : <Ico name="folder" />}`
- import `{ CourseIcon }` z `./CourseLogo.jsx` a `on` z `./api.js`, pokud chybí

CSS: `.proj-logo{display:inline-flex;width:20px;height:20px;overflow:hidden;border-radius:6px}`

Když `TouchButton` nemá velikost `xxs`, použít fallback `ctile-icon` (CourseIcon bez `E`): vykreslit vždy `<span className="ctile-icon proj-logo" style={{ background: iconProps(logo).cssBackground }} />`. To je spolehlivé a lehké. Rozhodnout podle vzhledu.

- [ ] **Step 5: Ověřit v aplikaci proti testovacímu kurzu**

`npm run dev`, kurz s právem na Visual settings:
1. Grafika → změnit podnadpis.
2. Publikace: řádek „Logo kurzu · podnadpis“, Publikovat.
3. V uuCourseKit otevřít `/visualSettings?bid=…` → podnadpis je tam.
4. Na stránce kurzu (nepřihlášený pohled / sdílení) je nový obrázek.
5. Změnit v uuCourseKit název, v aplikaci mít upravený název, Stáhnout → upozornění na konflikt.

Pro kurz bez práva: publikace dopadne, toast „nemáte v uuCourseKit právo…“, změna loga dál čeká.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/src/PublishPanel.jsx src/renderer/src/CourseScreen.jsx src/renderer/styles.css
git commit -m "Publikace a stažení ukazují logo kurzu (změna, odmítnutí, konflikt); ikona loga v přepínači kurzů"
```

---

### Task 12: Nástroje agenta `course_logo_get` / `course_logo_set`

**Files:**
- Modify: `src/main/courseMcp.mjs` (za `course_background_copy`, import z `courseLogo.mjs`)
- Test: `test/agentTools.test.mjs` (přidat, podle stávajícího vzoru v souboru)

**Interfaces:**
- Consumes: `readLogo`, `setLogoLocal` (Task 2), `rules`/`backgroundRules` (stávající)

- [ ] **Step 1: Najít vzor testu nástroje**

Run: `grep -n "course_background_get" test/agentTools.test.mjs`

Vzít ten test jako šablonu: stejné založení kurzu, volání nástroje podle jména, čtení `content[0].text`.

- [ ] **Step 2: Napsat padající test**

Podle šablony (helper pro volání nástroje se v souboru jmenuje stejně jako v testu `course_background_get`):

```js
test("course_logo_set saves an edit of the logo; course_logo_get shows it as pending", async () => {
  // založení kurzu a nástrojů stejně jako v testu course_background_get
  const set = JSON.parse((await callTool("course_logo_set", { subtitle: { cs: "Praktický kurz" }, textBackground: "light" })).content[0].text);
  assert.deepEqual(set.pending.sort(), ["subtitle", "textBackground"]);
  const got = JSON.parse((await callTool("course_logo_get", {})).content[0].text);
  assert.equal(got.logo.subtitle.cs, "Praktický kurz");
  assert.deepEqual(got.editable, ["title", "subtitle", "textBackground", "background", "imageUri", "imagePlacement", "companyLogoUri"]);
});
```

- [ ] **Step 3: Spustit, ověřit selhání**

Run: `node --test test/agentTools.test.mjs`

Expected: FAIL. Nástroj `course_logo_set` neexistuje.

- [ ] **Step 4: Implementovat**

V `courseMcp.mjs`:
- import změnit na `import { readLogo, setLogoLocal, EDITABLE } from "./courseLogo.mjs";`
- za `course_background_copy` přidat:

```js
    tool("course_logo_get", "The logo of the course (Visual settings in uuCourseKit: the tile in Plus4U, the picture for sharing and the icon are made from it): title and subtitle (per language), textBackground ('dark' = light text on a dark background, 'light' = dark text), background { from, to, direction bottomRight|topRight }, imageUri (the picture; the uuCourseKit default is <course address>/public/assets/default-logo.svg), imagePlacement upFront|watermark, companyLogoUri (footer). `pending` = fields changed here and not published yet. Also the rules of the section 'Grafika'.", {},
      guard(async () => {
        const logo = await readLogo(dir);
        if (!logo) return text({ ok: false, message: "The logo is not downloaded yet: download the course first." });
        const { imageUrl, pending, ...fields } = logo; // eslint-disable-line no-unused-vars
        return text({ logo: fields, pending, editable: EDITABLE, rules: await backgroundRules(dir) });
      })),
    tool("course_logo_set", "Change the logo of the course: only the given fields (title and subtitle as { cs, en, … } — give every language the logo has; textBackground; background; imageUri (null = no picture); imagePlacement; companyLogoUri). Saved here and uploaded to uuCourseKit when the author publishes, with the pictures generated from it. Read course_logo_get first and say what you change.", {
      title: z.record(z.string(), z.string()).optional(), subtitle: z.record(z.string(), z.string()).optional(), textBackground: z.enum(["dark", "light"]).optional(),
      background: z.object({ from: z.string(), to: z.string().optional(), direction: z.enum(["bottomRight", "topRight"]).optional() }).optional(),
      imageUri: z.string().url().nullable().optional(), imagePlacement: z.enum(["upFront", "watermark"]).optional(), companyLogoUri: z.string().url().nullable().optional(),
    }, guard(async (patch) => {
      const l = await setLogoLocal(dir, patch);
      emit?.("course:logoChanged", { dir });
      return text({ ok: true, pending: l.pending });
    })),
```

Ověřit, jak `courseMcp.mjs` posílá události do okna (`grep -n "emit" src/main/courseMcp.mjs | head`). Když jinak, použít stejný mechanismus. Když žádný není, řádek `emit?.(…)` vynechat. Karta se obnoví při dalším otevření záložky.

`backgroundRules` vrací pravidla pozadí a grafiky. Když ne, použít funkci, kterou bere `assets:styleRules` (`grep -n "styleRules" src/main/api.mjs`).

- [ ] **Step 5: Spustit testy**

Run: `node --test test/agentTools.test.mjs`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/main/courseMcp.mjs test/agentTools.test.mjs
git commit -m "Agent: nástroje course_logo_get a course_logo_set"
```

---

### Task 13: Dokumentace a celková kontrola

**Files:**
- Modify: `docs/user/cs/10-graphics.md`, `docs/user/en/10-graphics.md` (oddíl Logo kurzu, nové uspořádání záložky)
- Modify: `docs/user/cs/11-versions-and-publishing.md`, `docs/user/en/11-versions-and-publishing.md` (logo v publikaci)
- Modify: `docs/dev/04-course-on-disk.md` (`logo.json`, `logo.local.json`)
- Modify: `docs/dev/05-coursekit-model.md` (příkazy `setLogo`, `productLogo/set`)
- Modify: `docs/dev/08-ipc-reference.md` (kanály `course:logo*`)

- [ ] **Step 1: Uživatelská dokumentace**

Do `10-graphics.md` (cs) přidat oddíl na začátek:

```markdown
## Logo kurzu

Karta **Logo kurzu** upravuje vizuální nastavení kurzu v uuCourseKit:
- název a podnadpis (v jazyce, který upravujete)
- barvu textu (Světlé / Tmavé)
- barvy pozadí
- obrázek (výchozí, odkaz nebo žádný) s umístěním V popředí / Vodoznak
- grafiku patičky

Náhled ukazuje logo tak, jak ho kreslí uuCourseKit. Přepínač **Logo · Ikona · Sdílení** ukazuje i ikonu a obrázek pro sdílení odkazu, které se z loga vygenerují.

Změny se ukládají hned a do uuCourseKit se nahrají při **publikaci**: nastavení i oba vygenerované obrázky. Kdo nemá v uuCourseKit právo měnit vizuální nastavení, uvidí při publikaci upozornění a změna loga dál čeká.

Další nastavení (logo, sociální sítě, ikona a horní lišta zvlášť) jsou v menu **⋯ → Otevřít Vizuální nastavení v uuCourseKit**.
```

Popis karet pozadí a obrázků témat upravit na nové uspořádání:
- lišta pravidel
- „Vygenerovat…“ a „⋯“
- klik na náhled varianty

Anglickou verzi napsat stejně.

Do `11-versions-and-publishing.md` (cs a en) přidat odstavec o řádku „Logo kurzu“ v náhledu publikace a o upozornění při konfliktu po stažení.

- [ ] **Step 2: Vývojářská dokumentace**

- `04-course-on-disk.md`: `.studio/logo.json` (celé dtoOut `getLogo` + `image`) a `.studio/logo.local.json` (změněná upravitelná pole, `null` = odebrat)
- `05-coursekit-model.md`: řádek `named calls` doplnit o `setLogo`, `setProductLogo` a krátký odstavec o `productLogo/set` (typy `social`, `icon`, jazyk `en`)
- `08-ipc-reference.md`: `course:logo`, `course:logoSet`, `course:logoDiscard`, `course:logoRefreshImages`, událost `course:logoChanged`

- [ ] **Step 3: Celá sada testů a build**

Run:

```bash
npm test && npm run build:renderer
```

Expected: všechny testy PASS, build bez chyby.

- [ ] **Step 4: Commit**

```bash
git add docs/user docs/dev
git commit -m "Dokumentace: logo kurzu a nové uspořádání záložky Grafika"
```
