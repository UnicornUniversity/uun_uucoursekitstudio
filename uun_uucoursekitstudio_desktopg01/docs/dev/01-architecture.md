# 1. Architecture

```
┌──────────────────────────────── Electron main (Node) ─────────────────────────────────┐
│ main.mjs: window, app:// protocol, menu, Plus4U auth, IPC registration, updater       │
│ api.mjs: every channel (projects, course, edits, undo, sources, rules, publish, …)    │
│   courseStore / courseModel/* / snapshots / history      sync/pull, sync/publish      │
│   agentSession ── ClaudeAgent | CodexAgent (core) ── MCP server "course-studio"       │
│   auditRunner  ── the same agents ── MCP server "course-audit"                        │
│   courseKitClient (uuCmd over HTTPS with the user's Plus4U token)                     │
└───────────────▲─────────────────────────────────────────────────────▲─────────────────┘
     IPC: window.studio.call(channel, …) / on(event, …)              │ https
┌───────────────┴──────────── renderer (app://studio/index.html) ────┴─────────────────┐
│ uu5 loader + React/uu5g05 from the Plus4U CDN; dist/app.js (Vite, SystemJS)           │
│ App → Dashboard | CourseScreen (tree, tabs, editors, chat, preview, check, publish)   │
└──────────────────────────────────────────────────────────────────────────────────────┘
        uuCourseKit g02 branch  ◄── pull / publish ──  course folder on disk
```

## Processes

- **Main process** (`src/main/main.mjs`): registers the privileged `app://` scheme and serves `src/renderer` from it (`app://studio/index.html`, not `file://` or localhost, so the uu5 loader uses the production library registry); creates the single `BrowserWindow`, the application menu, the Plus4U sign-in (`createPlus4uAuth` of the core), the setup of Claude Code / Codex / picture generation (`setup.mjs`), the API (`createApi` in `api.mjs`) and the updater (`appUpdate.mjs`). Every function of the API object becomes an `ipcMain.handle(channel)`; the wrapper returns `{ ok: true, data }` or `{ ok: false, error: { message, code } }`, so a handler simply throws.
- **Preload** (`src/main/preload.cjs`): `window.studio` with `call(channel, …args)` (only channels in its `CHANNELS` set; a failed call becomes a thrown `Error` with `code`), `on(event, fn)` (only `EVENTS`; returns the unsubscribe function) and `pathOf(file)` (the path of a dropped file, `webUtils.getPathForFile`). The window runs with `contextIsolation`, `sandbox` and no Node integration.
- **Renderer** (`src/renderer`): `index.html` loads the uu5 loader and the uu5g05 example config from the Plus4U CDN, then imports `dist/app.js`, the Vite build of `src/renderer/src/main.jsx` (a SystemJS module; React and uu5g05 stay external and come from the loader). See [Renderer](03-renderer.md).

`api.mjs` imports nothing from Electron: everything Electron-specific (dialogs, `shell`, `safeStorage`, `nativeImage`) is injected by `main.mjs`, so the API is tested directly (`test/api.test.mjs`).

## The shared window package

`@uun/uustudio-ui` (`file:../../uun_uustudio/uun_uustudio_uig01`) is the shared window: chat, plan canvas, editors, dialogs, i18n, theme and the look. Vite bundles it into `dist/app.js`; the course configures it and passes its own parts as props. See [03](03-renderer.md).

## The shared core package

`@uun/uustudio-core` is a local dependency (`file:../../uun_uustudio/uun_uustudio_coreg01`, symlinked into `node_modules`). It holds what uu5Mock Studio and uuCourseKit Studio share, without UI and without an Electron import:

| Area | Modules (core `src/`) | Used here for |
| --- | --- | --- |
| Agent providers | `claudeAgent.mjs` (Agent SDK `query()`), `codexAgent.mjs` (`codex exec --json`), `events.mjs` (one event shape for both), `prompts.mjs` (`PLAN_MODE`, `ECONOMY_MODE`, `NEXT_STEP_RULE`), `agents.mjs` (`listAgents`), `limits.mjs`, `usage.mjs`, `chats.mjs` | the chat and the check of a course |
| Environment | `claudeEnv.mjs`, `codexEnv.mjs`, `codexPlugins.mjs`, `prerequisites.mjs`, `pluginUpdates.mjs` | Settings: Claude Code, Codex and their plugins |
| MCP over HTTP | `studioMcpHttp.mjs` (`startBrowserMcpHttp`) | the course tools for Codex |
| Plus4U | `plus4uAuth.mjs`, `plus4uOidc.mjs`, `signInRelay.mjs`, `ebcClient.mjs` (`multipart`) | tokens for uuCourseKit, uuBookKit, uuManagementKit, Plus4U People |
| Updates | `githubUpdates.mjs` (`checkGithub`), `selfUpdate.mjs` | [Self-update](09-self-update.md) |
| Other | `imageGen.mjs` (images by OpenAI or Google, key stores; the request of Google in `googleImages.mjs`), `repo.mjs` (`accessPolicy`), `cdnCache.mjs`, `uiLang.mjs` (`L(cs, en)` of the main process) | pictures, the agent's file access, texts of the main process |
| Project data | `store.mjs` (`.studio`, `writeJson`, `hashOf`), `history.mjs` (undo / redo), `journal.mjs`, `snapshots.mjs`, `backup.mjs`, `attachments.mjs` (chat pictures) | undo, the change history, versions, backups — the course parts are in `src/main` (`journal.mjs`, `snapshots.mjs`, `backup.mjs` configure them) |
| Rules and content | `rules.mjs`, `rulesDoc.mjs`, `rulesShare.mjs`, `sources.mjs`, `bookDownload.mjs`, `uubmlDiagram.mjs` + `vendor/uubml`, `inlineImages.mjs`, `imagePrompt.mjs`, `color.mjs` | rules, study materials, offline books and documents, uuBml diagrams, pictures in texts |
| Help | `helpDocs.mjs`, `helpSearch.mjs` | the user guide (also in the window) and the macOS Help menu |

`appConfig.mjs` configures the core once at start (`configureCore`): the plugins the agent needs (`uu5bricks` required, `uu5-development` recommended, and from the `uu-business-products-mp` marketplace `uu-uubml-diagram`, `uubookkit`, `uumanagementkit`) and the GitHub repository of the releases (`UnicornUniversity/uun_uucoursekitstudio`). A change of the core is a change of every app that uses it: run the core tests too (`npm test` in the core folder).

## Data flows worth knowing

1. **Link a course** → `projects:peek` (reads `branch/load` for the name) → `projects:create` writes `.studio/project.json` and `rules.md` → `course:pull` downloads the branch into JSON files (see [The course on disk](04-course-on-disk.md#pull)).
2. **Edit in an editor** → `useDraft` keeps a draft → ⌘S → `course:mutate(dir, "updateEntity", key, data)` → `courseModel/edit.mjs` changes the model in memory → only the entities whose hash changed are written → an undo step is recorded → the result carries validation issues.
3. **Chat message** → `agent:send` → `agentSession.mjs` builds the instructions and the MCP server for this request → the agent calls `course-studio` tools, which run the same edit functions → every change emits `course:changed { dir, keys }` → the window reloads the tree and the open editor (`revision`). Answer pieces arrive as `agent:event`.
4. **Publish** → `publish:preview` (three-way compare with the branch, a list of uuCmd calls, conflicts) → the author resolves conflicts → `publish:run` (snapshot, calls in reference order, then a fresh pull). See [Publish](04-course-on-disk.md#publish).
5. **Check** → `audit:run` starts a background run lesson by lesson → `audit:progress` events → findings in `.studio/audit.json` → the author accepts a proposal (`audit:accept`, an undoable `course:mutate`). See [The check of a course](07-check.md).

## Folders

| Folder | Content |
| --- | --- |
| `src/main` | main process modules, `courseModel/` (model, schemas, edits, tests, numbers), `sync/` (pull, publish); see [02](02-main-process.md) |
| `src/renderer` | `index.html`, `styles.css` (the course screens), `assets/`, `src/` (JSX sources), `dist/` (the build, with `dist/ui/`: the shared look and `theme.js` of `@uun/uustudio-ui`) |
| `test` | unit tests and `fixtures/remoteCourse.mjs` (a small course in the shape uuCourseKit returns it) |
| `build` | `icon.svg` / `icon.png`, `adhocSign.cjs`, `entitlements.mac.plist` |
| `scripts` | `make-icon.mjs` (renders the icon with Electron) |
| `spikes` | throw-away experiments of phase 0 (reading a course, rendering uu5strings); not part of the app |
| `docs/dev` | this documentation (in the repository only) |
| `docs/user/<cs or en>` | the user guide shown in Help → User Guide… |
| `../docs` | design and model notes, `RELEASING.md`, release notes |
