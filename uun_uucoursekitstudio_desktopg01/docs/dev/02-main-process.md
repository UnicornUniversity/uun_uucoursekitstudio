# 2. Main process modules (`src/main`)

## App shell

| File | Responsibility |
| --- | --- |
| `main.mjs` | Entry point. The `app://` protocol (`serveRenderer`, refuses paths outside `src/renderer`), the window (hidden-inset title bar on macOS, `setWindowOpenHandler` and `will-navigate` send https links to the browser), Plus4U auth (tokens in `userData/plus4u-tokens.enc`, session partition `persist:plus4u`), `createSetup`, `createApi`, `createAppUpdater`; registers every API function as an IPC handler, plus `app:menuContext`, `app:setLang`, `theme:set`, and the Help channels `help:docs` (the user guide) / `help:openUrl`. `STUDIO_SCRIPT` support. |
| `preload.cjs` | `window.studio`: `call`, `on`, `pathOf`, with allow-lists of channels and events. A new channel must be added here too. |
| `menu.mjs` | `buildMenuTemplate({ platform, appName, projects, current, isDev, lang, send })`: the native menu as a plain template (testable without Electron). Custom items send an action id; `main.mjs` handles `app:about`, `project:reveal`, `folder:reveal` and forwards the rest as `menu:action` to the window. Undo / Redo show their shortcut but do not register it (`registerAccelerator: false`), so text fields keep their own ⌘Z. Rebuilt when the open course, the list of courses or the language changes. |
| `appConfig.mjs` | `APP_NAME`, `GITHUB_REPO`, the plugin prerequisites; `configureCore()`. |
| `setup.mjs` | `createSetup`: the channels of Settings (`setup:*` for Claude Code / Codex and their plugins, `imagegen:*`), settings in `userData/settings.json`, the image keys encrypted with `safeStorage` in `userData/openai-key.bin` and `gemini-key.bin`, the image generator of the core with `saveCourseImage` (into `assets/`), `fitTopicPicture` (topic tiles via `nativeImage`). |
| `appUpdate.mjs` | Self-update from GitHub releases. See [Self-update](09-self-update.md). |

## The API

`api.mjs` exports `createApi({ … })`, an object `channel → async function`. Dependencies are injected with defaults: `auth`, `emit`, `reveal`, `openPath`, `openUrl`, `pickFiles`, `pickImage`, `pickRulesFile`, `saveFile`, `setup`, `agents` (`createAgentSessions`), `audits` (`createAuditRunner`), `agentList`, `limits`, `root` (the projects folder) and `clientFor(baseUri)` (a `CourseKitClient` whose token comes from `auth.tokenFor(baseUri, { interactive: true })`). Tests replace `clientFor` with a fake client.

Rules every handler follows:

- every course folder that comes from the window goes through `inRoot(dir)`: both paths are resolved with `realpath` and the folder must lie strictly inside the projects root;
- changes of the model go through `course:mutate`, which allows only the operations in `MUTATIONS`, writes only changed entities and records an undo step (`changeLabel` names it);
- what changes a course emits `course:changed { dir, keys }`, so the window reloads.

`uuAppGetter(auth, emit)` makes GET calls of any Plus4U uuApp with the user's token (uuBookKit, uuManagementKit, Plus4U People); when no token exists yet it emits `auth:signing { base, on }` while the sign-in may be shown. The sign-in runs in the system browser (`openExternal` of `createPlus4uAuth`): the answer comes to a loopback server, `onWaiting` drives the strip `auth:browser`, `onSignedIn` brings the window to the front. There is no silent sign-in: a kept or refreshed token serves, else the browser opens.

## Projects and storage

| File | Responsibility |
| --- | --- |
| `projects.mjs` | `projectsRoot()` (`STUDIO_PROJECTS_DIR` or `~/Documents/uuCourseKit Studio`), `listProjects` (folders with `.studio/project.json`, newest pull first, with the logo), `createProject` (a folder from `slugOf(name)`, `-2`, `-3` … when taken; the course address must have `?bid=`). |
| `courseUri.mjs` | `parseCourseUri` / `formatCourseUri`: `https://<gateway>/uu-coursekit-maing02/<awid>/<route>?bid=<branch>` → `{ gateway, awid, baseUri, route, bid }`. |
| `courseStore.mjs` | The course on disk: `readModel`, `writeEntity`, `deleteEntity`, `writeModel`, `readProject` / `writeProject`, `readRemote` / `writeRemote`, `writeJson` (atomic, serialized per file). See [The course on disk](04-course-on-disk.md). |
| `snapshots.mjs` | Versions of a course on the core's `snapshots` (`parts` = `course.json`, `rules.md`, the entity folders; `counts` per kind): `createSnapshot`, `listSnapshots`, `diffModels` / `fieldChanges`, `restoreEntities`, `NOT_CONTENT`. |
| `journal.mjs` | The core's change journal with the course's `NOT_CONTENT` (`configureJournal`). |
| `backup.mjs` | The `.ckbackup` of a course (prefix `course/`, kind `uucoursekit-studio-backup`), pictures of uuCourseKit (`remoteImages`), restore as a new course, replace, version, content import; the zip, checksums and agent conversations come from the core's `backup`. |
| `review.mjs` | What the author marked as reviewed (`.studio/review.json`), with a fingerprint without `state`. |
| `courseLogo.mjs` | The logo of Visual settings (`getLogo`) kept in `.studio/logo.json` and `logo.<ext>` for the course tile. |
| `assets.mjs` | New pictures in `assets/` (`importImage`, `readAsset`, `assetFile` refuses paths outside), the cache of pictures already in uuCourseKit (`.studio/images/<fileOid>.<ext>`), `toDataUrl`. |

## uuCourseKit and sync

| File | Responsibility |
| --- | --- |
| `courseKitClient.mjs` | `createCourseKitClient({ baseUri, token })`: GET / POST / multipart calls of uuCmd, paging, binaries. See [The uuCourseKit model and client](05-coursekit-model.md#the-client). |
| `courseModel/normalize.mjs` | `KINDS` (folders), `normalizeCourse` (dtoOut → local model + `meta`), `courseTree`, `entityMap`, `hashOf` / `stableStringify`. |
| `courseModel/schemas.mjs` | zod schemas of every kind, `validateEntity`, `QUESTION_TYPES`, `STATES`. |
| `courseModel/edit.mjs` | Every change of the model that keeps references consistent (add, link, move, reparent, remove, update, states, tests, ranges, hidden questions). |
| `courseModel/testKinds.mjs`, `testCheck.mjs`, `stats.mjs` | Kinds and presets of tests, the checks of a test and its ranges, the numbers of the overview and the test simulation. |
| `sync/pull.mjs` | `fetchRemote`, `pull`, `localChanges`. |
| `sync/publish.mjs` | `compare`, `toDtoIn`, `planOps`, `execute`, `applyIdMap`, `previewPublish`, `publishCourse`. |

## Study materials

| File | Responsibility |
| --- | --- |
| `sources.mjs` | The core's `sources` (files, links, web pages, `readSource`, `searchSources`) plus `setCoverage` (which lessons a source covers). |
| `pdfSource.mjs` | PDF materials: the core's `createPdfSource` (text page by page, pdf.js for the pages as pictures) with the `unpdf` of this app; `PDFJS_DIR` is served to the hidden window. |
| `materialFigure.mjs` | A slide, a part of it or a picture of a pdf / pptx / docx material as a picture of the course: `takeFigure` (into `assets/`), `figureTag`, `withFigure` (the picture and its caption as one element of a text). Seeing the files is in the core: `materialPages` (index, look, take), `materialTools` (the agent's tools), `materialRender` (the hidden window `main.mjs` creates; no preload, no network). |
| `inlineImages.mjs` | The core's `inlineImages` plus `IMAGE_KINDS` (the course entities whose texts hold pictures). |

## The agent and the check

| File | Responsibility |
| --- | --- |
| `agentSession.mjs` | One agent per course, chats in `.studio/state.json`, the turn (instructions, MCP server, permissions). See [The agent](06-agent.md). |
| `agentPrompt.mjs` | `courseAgentPrompt`, `MODEL_REFERENCE`, the plan format, `RULES_MODE`. |
| `courseMcp.mjs` | `createCourseTools`: the MCP server `course-studio`, `WRITE_TOOLS`, `checkUu5String`. |
| `rules.mjs`, `rulesShare.mjs` | The core's `rules` / `rulesShare` with the course's texts: `TEMPLATE`, `GLOBAL_TEMPLATE` of `rules.md` (`R-001` …) and `GLOBAL_RULES.md` (`G-001` …), the zip kind `uucoursekit-rules`. |
| `imagePrompt.mjs`, `topicPicture.mjs` | The prompts of a topic picture, the course background and the logo (the rules about pictures and `logoContrast` from the core); making a generated picture fit the tile (colour to alpha, crop, 11:6). |
| `audit.mjs`, `auditHeuristics.mjs`, `auditPrompt.mjs`, `auditRunner.mjs` | The check of a course. See [The check of a course](07-check.md). |
