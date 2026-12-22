# 3. Renderer

## Loading

`src/renderer/index.html` sets a Content-Security-Policy (scripts and styles only from the app and `*.plus4u.net`, connections only to the app and `*.plus4u.net`), loads the stylesheets (`dist/ui/*.css` of `@uun/uustudio-ui`, then `styles.css`), `dist/ui/theme.js` (applies the theme before the first paint; `data-storage-prefix="ckstudio."`), the uu5 loader (`uu5loaderg01`) and the uu5g05 example config from the Plus4U CDN, then `Uu5Loader.import("dist/app.js")`. A failure is shown in the boot `<div>` instead of a blank window.

`dist/app.js` is built by Vite (`vite.config.mjs`) from `src/main.jsx` as one SystemJS library. `react`, `react-dom`, `uu5g05`, `uu5g05-elements` and `uu5g05-forms` are external: the loader supplies them, so the window uses the same uu5 libraries as uuCourseKit itself. JSX is compiled with `React.createElement`. Other uu5 libraries are imported on demand where they are needed (for example `uu5richtextg01` in `RichEditor.jsx`, `uu_bml_drawg04` in `BmlEditor.jsx`).

Run `npm start` (or `npm run build:renderer`) after changing anything under `src/renderer/src` or in `@uun/uustudio-ui`: the window loads the built bundle, never the sources.

## The shared window package

The generic parts of the window live in `@uun/uustudio-ui` (`../../uun_uustudio/uun_uustudio_uig01`, a `file:` dependency, bundled into `dist/app.js`): the chat, the plan canvas, the editors of rich text and uuBml, Settings and the setup dialogs, update strips, the account button, the sign-in strip, help, the tour, states, `i18n.js`, `markdown.js`, `useDraft.js`, `useTheme.js`, `ui.jsx`, `api.js` and the look. Its Vite plugin (`studioUi()` in `vite.config.mjs`) copies `mockstudio-app.css`, `mockstudio-glass.css`, `studio.css` and `theme.js` into `dist/ui/`. The course plugs in its own parts:

| File | What it gives the package |
| --- | --- |
| `studioUi.jsx` | `configureUi`: the prefix `ckstudio.` (keys in `localStorage`, events `ckstudio:settings`, `ckstudio:defaultModel`), the name, the channels `course:entity` / `course:mutate`, the course's words (`texts`). Imported first in `main.jsx`. |
| `chatProfile.js` | The `profile` of `ChatPanel`: the MCP server `course-studio` and its tool labels, the fences `course-plan` / `course-questions` / `course-rules`, the plan (`coursePlan.js`), comments on the structure, dragged course items (`dragItem.js`: `dragProps` makes a row draggable in `CourseTree.jsx`, the search hits of `CourseSearch.jsx` and the links of `StructureView.jsx`). |
| `CoursePlanStructure.jsx` | The `model` of `PlanCanvas`: blocks → topics → lesson cards (reading, drag and drop, comments) or the outline, counts, comments, contents. |
| `tourCards.jsx` | The cards of the welcome tour and its version. |
| `api.js` | The shared bridge plus `KIND_LABEL`. |

## Talking to the main process

`api.js` is the only door: `call(channel, …args)` and `on(event, fn)` wrap `window.studio`; `useMenuAction(fn, useRef, useEffect)` subscribes to `menu:action` and always calls the latest `fn`. Helpers: `lsiText(v, lang)` (the first non-empty text of an LSI map), `formatTs`, `KIND_LABEL`.

## Components

| File | What it is |
| --- | --- |
| `main.jsx`, `App.jsx` | Root: the theme, the account (`account:status`, reloaded on `account:changed` and on window focus), the open project, Settings, the rules of all courses; handles the menu actions `settings:open`, `rules:global`, `project:*`, `update:check`. |
| `Dashboard.jsx`, `CourseTile.jsx` | The start screen: the grid of course projects (tile drawn from the course logo), Link a course (`projects:peek` while typing, `projects:create`, then a pull). |
| `CourseScreen.jsx` | A course: sidebar with `CourseTree.jsx`, the header (pull, account, course menu), the tabs and the chat. Owns the selection, the editing language, `revision` (grows on `course:changed`, reloading the tree and the open editor), the global Undo / Redo (menu `edit:undo` / `edit:redo`: in a text field the browser undo, else `course:undo` / `course:redo`), and the context string sent to the agent ("what the author has open"). |
| Tabs | `OverviewDashboard.jsx` (+ `CoverageMatrix.jsx`, `QuestionBrowser.jsx`), `StructureView.jsx` (the course from start to end in `CourseFlow.jsx` — blocks, their checkpoints, the final test — then comments on the structure for the agent), the entity editor, `TestsView.jsx` (+ `TestSlots.jsx`), `AuditView.jsx` (the Check tab), `StatesView.jsx`, `GraphicsView.jsx` (+ `TopicImage.jsx`), `SourcesPanel.jsx` (+ `LinkPreview.jsx`), `SnapshotsPanel.jsx` (Versions), `PublishPanel.jsx`. Structure, Tests, Check, States and Graphics appear only once the course has been pulled. |
| `editors.jsx` | `CourseEditor`, `StructureEditor` (block, topic), `LessonEditor` (items in order, add card / question menu), `CardEditor`, `QuestionEditor` (answers by type, pictures of T04 / T05), `TestEditor` (+ `TestRangesEditor.jsx`), `RulesEditor`. Each edits a draft and saves it as a whole. `Frame` is the head of every editor, one card (`.ed-hcard`): the breadcrumb of `CourseScreen` (given through the `EditorCrumbs` context, so it stays in the head while the item loads) with `ItemNav` on its right, the kicker and name with the save state, the tools. `ItemNav` (compact: the filter chip, arrows, the position over a native select of the items) goes through what `CourseTree` shows: the items of the lesson, or with its filter (`all | cards | graphics`, `ckstudio.treeFilter`, `matchesFilter`) the matching items of the whole course (`CourseScreen` builds `nav.items` from `courseItems`; tree items carry `graphics`, the count of pictures and uuBml diagrams, from `courseTree`). |
| `fields.jsx`, `PersonPicker.jsx` (+ `RichEditor.jsx`, `BmlEditor.jsx` of the ui package) | Form fields (one language of an LSI map at a time), the WYSIWYG uu5string editors: `EccEditor.jsx` (the section editor `UuEcc.Section` of uuEcc without its server, as in uuCourseKit: the visual view of `Uu5Field`; loaded by its namespace through `Utils.LibraryRegistry.importLibrary("UuEcc")`, which also maps its dependencies; it gives its content out only when the editing of a component ends, so `useDraft.save()`, the view switch and leaving an editor in `CourseScreen.jsx` first call `flushPendingEdits()` of `pendingEdits.js`; a change of a uuBml diagram, saved in the modal of uuEcc (`bmlChanged` of `uu5Same.js`) or in `BmlEditor.jsx` (the **Edit diagram** button), calls `requestSave()` of `pendingEdits.js` and `useDraft` saves the item at once when it has a change) and `RichEditor.jsx` (`Uu5RichTextForms.Editor` for answers, gap tasks and the sources; its value's `toString()` is the uu5string stored), uuBml diagrams inside a uu5string, authors picked from Plus4U People (`people:find`, `people:photo`). |
| `ItemPreview.jsx`, `CoursePreview.jsx` | A card or question as a student sees it (answers shuffled, Check with feedback), and the preview / review of the whole course over the window (marks `review:set`, comments for the agent). |
| `ChatPanel.jsx`, `PlanCanvas.jsx`, `PlanQuestions.jsx` (ui package; `chatProfile.js`, `CoursePlanStructure.jsx` here) | The chat (modes Agent / Plan / Rules, the model picker, Eco, limits, attachments, plans and rules proposals as cards), the plan over the canvas, the agent's questions answered with options. See [The agent](06-agent.md). |
| `RulesDialog.jsx` | The rules of the course / all courses, rendered (edit one rule in place) or as Markdown; export and import. |
| `SettingsDialog.jsx`, `SetupDialogs.jsx`, `UpdateStrips.jsx`, `AccountButton.jsx` (ui package) | Settings (language, theme, glass, Claude Code, Codex, picture generation), the update strips of the app and the plugins, the Plus4U account button. |
| `HelpDialog.jsx` | Help → User Guide…: loads the chapters of `docs/user/<cs or en>` through `help:docs`, shows them with a search; links between chapters open inside it, https links go through `help:openUrl`. The welcome tour is `Tour.jsx` of the ui package with the cards of `tourCards.jsx` (Help → Welcome Tour…, opened by itself on the first run; `localStorage` key `ckstudio.tourSeen`). This technical documentation is not shown in the app. |
| `ui.jsx`, `states.jsx` (ui package) | Icons, toast (`useToast`), dialogs; state names, colours, dots and the state menu. |

## Pure modules

These hold logic without React; several are used by the main process and the tests too (and are therefore listed in the packed `files` of electron-builder):

| File | Purpose |
| --- | --- |
| `coursePlan.js` | Plans of the agent: the `course-plan` and `course-questions` blocks cut out of an answer, editing of the plan tree, the approval message; `plansFromHistory` (also used by `agentSession.mjs`). |
| `structureNotes.js` | The author's comments on the structure, kept in `localStorage` per course until they are sent to the agent. |

## State

There is no global store. `App` holds the account and the open project; `CourseScreen` holds everything of the open course; data are loaded from the main process with `call` and reloaded when `revision` changes. The source of truth is always the course folder: the window never keeps a model of its own beyond drafts.

Per-viewer preferences live in `localStorage` with the prefix `ckstudio.` (for example `ckstudio.lang`, `ckstudio.theme`, `ckstudio.glass`, `ckstudio.chat`, `ckstudio.tree`, `ckstudio.model`, `ckstudio.eco`, `ckstudio.auditModel`, `ckstudio.personaModel`, `ckstudio.previewMode`, `ckstudio.dashView`, `ckstudio.chatdock`, `ckstudio.pluginCheck`). Every access is wrapped in `try`.

## Language: `t(cs, en)`

Every text of the window is written as `t("Uložit", "Save")`, both versions side by side in the code (`i18n.js` of the ui package; the main process imports it through `coursePlan.js` too). `uiLang` is read once from `localStorage` (`ckstudio.lang`, default Czech); `setUiLang` stores the choice, tells the main process (`app:setLang`, which rebuilds the menu and switches `L()` of `uiLang.mjs`) and reloads the window. `plural(n, cs, en)` handles Czech plural forms, `locale()` gives `cs-CZ` or `en-GB`. The editing language of the course content is a different thing: it comes from the course (`languages`, `primaryLanguage`) and is chosen in the course header.

## Styles and theme

The look is taken from uu5Mock Studio: `mockstudio-app.css` and `mockstudio-glass.css` (copied stylesheets of that app), then `studio.css` (the chat, plan, rules, states, tour, setup dialogs, the button system), all three from the ui package in `dist/ui/`, then `styles.css` for the course screens. `theme.js` keeps `auto | light | dark` and the macOS glass effect in `localStorage`, sets `data-theme` and `data-platform` on `<html>`, tells the main process (`theme:set`, so native parts follow) and exposes `window.__theme` for `useTheme`. uu5 content follows through `AppBackgroundProvider` / `BackgroundProvider` in `App.jsx`.

## Buttons

One system for the whole app (the comment above the rules in `studio.css` of the ui package is the reference):

- **Shape:** actions are pills 32 px high everywhere (the base rules in `studio.css` apply to every `button` without a class or with primary / quiet / danger; an empty `class=""` counts as none); icon buttons are 32 px circles. An icon goes before the label where it helps (✦ generate, ↑ upload, + add, trash for delete).
- **primary** — the one action that completes the task of a view, card or dialog (Save, Publish, Create, Accept, Run). At most one per area; adding (Add ▾, Add test ▾) and tools are not primary.
- **default** (no class) — tools and other actions, outlined on the panel colour.
- **quiet** — stepping back: Cancel, Discard, Discard the new picture.
- **danger** — filled red only inside a confirmation; elsewhere deleting is `icon ed-del` (a quiet trash icon, red on hover).
- **link** — words inside a sentence or a heading.
- Labels start with a verb; "…" when the button opens a dialog or asks for more.

The base rules use `:where()`, so they weigh as much as a plain `button` and the special controls (tabs, segmented switches, tree rows, tiles) keep their own look.
