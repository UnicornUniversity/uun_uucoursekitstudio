# 8. IPC reference

The window calls `call(channel, …args)` (`src/renderer/src/api.js`) → `window.studio.call` (`preload.cjs`, only channels of its `CHANNELS` set) → `ipcRenderer.invoke` → the handler registered in `main.mjs`, which returns `{ ok: true, data }` or `{ ok: false, error: { message, code } }`; the preload turns the error back into a thrown `Error` with `code`. Events go the other way with `webContents.send(event, payload)` and are subscribed with `on(event, fn)` (only `EVENTS`).

Almost every handler is in `api.mjs`; `setup:*` and `imagegen:*` come from `setup.mjs`, `update:*` from `appUpdate.mjs`, and `app:menuContext`, `app:setLang`, `theme:set`, `help:*` are defined in `main.mjs`. `dir` is always the course folder and always passes `inRoot` (it must lie inside the projects root). A new channel needs a handler **and** an entry in `CHANNELS`.

## Calls

### App, window, help

| Channel | Arguments → result |
| --- | --- |
| `app:info` | → `{ root, version, packaged, platform }` |
| `app:menuContext` | `dir | null` → rebuilds the menu for the open course |
| `app:setLang` | `"cs" | "en"` → the language of the main process texts and the menu |
| `theme:set` | `"light" | "dark" | other` → `nativeTheme.themeSource` |
| `help:docs` | `lang` → `[{ file, text }]`, the Markdown chapters of the user guide `docs/user/<cs or en>` |
| `help:openUrl` | `url` → opens an https link in the browser (anything else throws) |

### Updates and setup

| Channel | Arguments → result |
| --- | --- |
| `update:check` | → the GitHub check result (`available`, `current`, `off`, `error`); manual, ignores "Later" |
| `update:state` | → the known newer version with `canReplace`, or null |
| `update:install` | → downloads, checks and installs the update, then quits (see [Self-update](09-self-update.md)) |
| `update:later` | `version` → hides the offer of that version |
| `update:open` | `url` → opens a page of the app's GitHub repository only |
| `setup:claude` | `refresh?` → Claude Code: installed, signed in, plugins |
| `setup:claudeInstallPlugins`, `setup:claudeCheckUpdates`, `setup:claudeUpdatePlugins(ids)`, `setup:claudeLogin` | install / check / update the plugins, sign in; steps arrive as `setup:progress` |
| `setup:codex`, `setup:codexEnsurePlugins` | Codex status and version, install its plugins |
| `imagegen:status`, `imagegen:save({ enabled, provider, keys, models, quality })`, `imagegen:clearKey(provider)` | picture generation (`createImageGeneration` of the core): on / off, the service (`openai`, `google`), `keys` and `models` by service, the keys encrypted |

### Account and people

| Channel | Arguments → result |
| --- | --- |
| `account:status`, `account:login`, `account:logout`, `account:photo` | the Plus4U sign-in (`plus4uAuth` of the core, in the system browser); login asks for the audiences of all linked courses |
| `account:cancelLogin`, `account:reopenLogin` | Cancel / Open again of the sign-in that waits in the system browser |
| `people:find` | `name` (≥ 2 characters) → `{ items: [{ name, uuIdentity }], more, total }` from Plus4U People |
| `people:photo` | `uuIdentity` → data URL or null (cached in `userData/photos`, a missing photo remembered for a week) |

### Projects and the course

| Channel | Arguments → result |
| --- | --- |
| `projects:list` | → the course projects |
| `projects:peek` | `courseUrl` → `{ courseName, branchName, branchCode, primaryLanguage }` |
| `projects:create` | `{ name, courseUrl }` → the new project |
| `projects:reveal` | `dir?` → shows the course (or the root) in the file manager |
| `projects:removeInfo` | `dir` → `{ unpublished, busy }`: the count of unpublished changes (null when it cannot be told) and whether publishing, the agent or a check runs |
| `projects:remove` | `dir` → `true`; moves the course folder to the system trash (`shell.trashItem`) and drops it from `.order.json`; refused while something runs; uuCourseKit is not touched |
| `course:open` | `dir` → `{ project, course, tree, tests, lessons, counts, states, remote, localChanges, invalid, testIssues }` |
| `course:entity` | `dir, key` → `{ key, data, validation }` |
| `course:lesson` | `dir, oid` → the lesson, its items with data, sharing and validation, the languages |
| `course:mutate` | `dir, op, …args` → `{ result, changed, removed, issues }`; `op` from `MUTATIONS` (functions of `courseModel/edit.mjs`) |
| `course:undo`, `course:redo`, `course:history` | `dir` → `{ label, keys, undo, redo }` / `{ undo, redo }` labels |
| `course:testInfo` | `dir, oid, draft?` → kind, block, lesson order, pools, ranges, issues, hidden shortfall (of the draft when given) |
| `course:stats` | `dir` → the overview numbers (`courseStats`) and the persona used |
| `course:questions` | `dir, { type, hidden, state }` → questions in course order with lesson and topic names |
| `course:logo` | `dir` → the logo for the window (server copy merged with the local edits): the fields, `imageUrl`, `pending` (the fields edited and not published) |
| `course:logoSet`, `course:logoDiscard`, `course:logoRefreshImages` | `course:logoSet(dir, patch)` saves local edits of the editable fields (`logo.local.json`) and returns the logo; `course:logoDiscard(dir)` drops them; `course:logoRefreshImages(dir)` draws and uploads the generated pictures (social, icon) as uuCourseKit has the logo (`{ ok, types }`, `{ ok: false, error }`). `logoSet` and `logoDiscard` emit the event `course:logoChanged { dir }` (so do `course:pull` and a `publish:run` that published the logo) |
| `course:logoGenerate` | `course:logoGenerate(dir, { extra, lang })` (options may be null) generates the picture of the logo (`logoPicture.mjs`: prompt from the graphics rules — `styleRules` + `backgroundRules` —, the course and the logo colours, plus the wish `extra`, at most 300 characters, and a random variation, so each request gives a new picture rather than the cached one; square on white, the white made transparent and cut to the drawing, at most 256 px and 60 kB, PNG) and saves it as a local edit `imageUri = data:image/png;base64,…`, the only copy (the full-size picture in `assets/` is deleted after it is made small, unless it came from the cache of generated pictures). One generation per course at a time (a second one gets "generování už běží"). Returns `{ ok, reused?, message?, logo }`: `ok: false` with a message in the language of the app (off, no key, no model, not downloaded, too large, busy, an error of OpenAI) and the logo unchanged. Emits `course:logoChanged`. Not verified: whether uuCourseKit `setLogo` accepts a `data:` `imageUri`. If `setLogo` fails with one, `publish:run` sends the other logo fields once more without it; the result `logo` then has `imageRefused: true`, `imageError` and `message`, and the picture stays a local edit |
| `course:background`, `course:backgroundImage` | `dir` → both variants of the background as uuStudyEngine resolves them (`{ full, dimmed: { image, config, look, url, download? }, pending, rules }`); `course:backgroundImage(dir, variant)` downloads a picture of uuCourseKit not in the cache |
| `course:backgroundColors(dir, variant, config)`, `course:backgroundGenerate(dir, { mode, extra, colors, lang, dimmed })`, `course:backgroundPrompt(dir, extra, lang)`, `course:backgroundPick(dir, { dimmed, variant })`, `course:backgroundCopy(dir, courseUrl)`, `course:backgroundRemove(dir, variant, undo)` | change the background (undoable changes of the course settings; the pictures wait in `course.backgroundFile` until publish) |
| `course:pull` | `dir` → `{ pulledAt, counts, logo, issues, localChangesKept, beforeSnapshot, snapshot }`; progress `pull:progress` |
| `course:rules`, `course:setRules` | `dir` (, `text`) → `rules.md` as text |
| `review:get`, `review:set` | `dir` (, `key, ok`) → `{ [key]: "ok" | "changed" }` |

### Versions and publishing

| Channel | Arguments → result |
| --- | --- |
| `snapshots:list` | `dir` → manifests, newest first |
| `snapshots:create` | `dir, label` → a manual snapshot |
| `snapshots:diff` | `dir, from, to = "working"` → `[{ key, kind, oid, change, name, fields }]` |
| `snapshots:restore` | `dir, id, keys` → `{ restored, before }` |
| `backup:export` | `dir, { download = true }` → `null` (cancelled) or `{ path, size, files, counts, snapshots, chats, agentSessions, images, downloaded, missingImages }`; progress `backup:progress` |
| `backup:inspect` | `file?` (else a file dialog) → `null` or the manifest without the file list, `{ file, size, files, matches: [{ dir, name }], projects: [{ dir, name }] }` (matches: courses of the same branch; projects: every linked course, for mode "content") |
| `backup:restore` | `file, { mode: "new", name }` → `{ mode, dir, name, course, chatsRestored, warnings }`; `file, { mode: "replace", dir }` → `{ mode, dir, name, safety, chatsRestored, warnings }` (refused while the agent, a check or a publish runs; clears the undo history); `file, { mode: "version", dir }` → `{ mode, dir, name, snapshot }`; `file, { mode: "content", dir }` → `{ mode, dir, name, from, safety, counts, pictures, warnings }`: the content of a backup of any course into the linked course `dir` (`importContent` + `courseModel/transplant.mjs`: new local ids, link/name/logo/backgrounds kept, pictures of the source branch → `assets/`; safety backup and a `before-restore` version first) |
| `backup:reveal` | `file` (a `.ckbackup`) → shows it in Finder / Explorer |
| `publish:preview` | `dir, resolutions, { full, only }` → `{ changes, ops, blocked, warnings, target, tree, selected, added }`; `only`: the picked keys (a partial publish, `sync/selection.mjs`: what they need is added, references to unpicked new entities left out); `tree`: the changes as the course tree for picking; writes nothing |
| `publish:run` | `dir, resolutions, { full, only }` → (with `only`, the download after the publish keeps the unpicked local changes on top of the branch) `{ ok, done, total, snapshot, idMap, … }` or `{ ok: false, blocked | failed }`; progress `publish:progress` |

### Pictures

| Channel | Arguments → result |
| --- | --- |
| `assets:pickImage` | `dir` → asks for a file, copies it into `assets/` → `{ path, dataUrl }` |
| `assets:pickTopicImage` | `dir` → the same, reduced to fit the topic tile |
| `assets:read` | `dir, rel` → data URL of a picture in `assets/` |
| `assets:remote` | `dir, kind, oid, fileOid` → data URL of a picture in uuCourseKit (cached) |
| `assets:generate` | `dir, prompt` → `{ path, url }` (picture of an answer) |
| `assets:styleRules`, `assets:topicPrompt(dir, oid, lang, extra)` | the picture style of the course, the prompt of a topic picture |
| `assets:topicGenerate(dir, oid, prompt)`, `assets:topicFit(dir, rel)`, `assets:topicTidy(dir, oid)`, `assets:topicSet(dir, oid, file)` | generate a topic picture, fit a picture to the tile, tidy the current one, set or drop it (an undoable change) |

### Study materials

| Channel | Arguments → result |
| --- | --- |
| `sources:list` | `dir` → the materials |
| `sources:addFiles` | `dir` → asks for files → `{ added, failed }` |
| `sources:addPaths` | `dir, paths` → adds dropped files (absolute paths, at most 20) |
| `sources:addLink` | `dir, url, title?, pages?` → a link (a web page is fetched at once) |
| `sources:preview` | `url` → `{ kind, title, pages }` of a uuBookKit book / uuManagementKit document |
| `sources:refresh` | `dir, id` → downloads a link again (books and documents with the user's sign-in); progress `sources:progress` |
| `sources:read` | `dir, id` → the text (up to 2 MB) |
| `sources:open`, `sources:reveal`, `sources:remove` | open the original, show it in the file manager, remove it |
| `sources:setCoverage` | `dir, lessonOid, ids` → which materials a lesson is based on |

### Rules

| Channel | Arguments → result |
| --- | --- |
| `rules:get`, `rules:set` | `dir, scope` (, `text`) — `scope` `course` (`rules.md`) or `global` (`GLOBAL_RULES.md`) |
| `rules:add` | `dir, scope, text, section` → the new rule |
| `rules:update` | `dir, id, text` → changes or (empty text) deletes rule `R-…` / `G-…` |
| `rules:export` | `dir, scope, title` → asks where to save the zip → `{ path, count }` |
| `rules:importRead` | `file?` → reads a zip / md / txt (≤ 5 MB) |
| `rules:importApply` | `dir, { text, target, mode }` → `{ added, skipped }` (`mode` `replace` or merge) |

### The agent and the chat

| Channel | Arguments → result |
| --- | --- |
| `agent:models`, `agent:limits` | `refresh?` / `provider, refresh?` → models of Claude and Codex, the plan limits |
| `agent:chats`, `agent:newChat`, `agent:switchChat`, `agent:deleteChat`, `agent:saveEntries` | the chats of the course |
| `agent:plans` | `dir` → every plan of every chat |
| `agent:send` | `dir, { chatId, prompt, model, plan, economy, context, lang, rulesOnly }` → resolves when the agent finishes; events `agent:event` |
| `agent:stop` | `dir` → stops the request |
| `chat:saveImages`, `chat:readImage` | `dir, items` / `dir, rel` → screenshots of the chat |

### The check

| Channel | Arguments → result |
| --- | --- |
| `audit:get` | `dir` → runs, findings (with the checks without a model), personas, answers, success, names, the running run and its progress |
| `audit:run` | `dir, opts` → `{ runId, total }`; events `audit:progress` |
| `audit:stop` | `dir` → stops the run |
| `audit:setStatus` | `dir, id | id[], "rejected" | "open"` (an array: bulk, returns `{ changed, missing }`) |
| `audit:accept` | `dir, id, edited?, choice` → the result of applying the proposal |
| `audit:clear` | `dir, { origin? }` → removes findings (and persona answers) |
| `audit:personas`, `audit:setPersonas` | `dir` (, `list`) |

## Events

| Event | Payload | Sent by |
| --- | --- | --- |
| `menu:action` | action id (`settings:open`, `project:new`, `project:open:<dir>`, `project:close`, `rules:global`, `edit:undo`, `edit:redo`, `course:*`, `chat:*`, `agent:plans`, `update:check`, `app:help`, `app:tour`) | the menu |
| `course:changed` | `{ dir, keys }` | edits by the agent, undo / redo, publish, accepted findings, sources |
| `course:logoChanged` | `{ dir }` (the real path of the course: compare by the folder name, as `sameCourse`) | `course:logoSet`, `course:logoDiscard`, `course:logoGenerate`, the agent tools `course_logo_set` and `course_logo_picture_generate` (`agentSession` `onLogo`), `course:pull` (always) and `publish:run` when the result has `logo`; the logo card and the course switcher reload |
| `rules:changed` | `{ dir }` | the agent's rules tools, rules import |
| `agent:event` | `{ dir, chatId, ev }` (event shape of the core) | `agentSession.mjs` |
| `audit:progress` | `{ dir, runId, … }` | `auditRunner.mjs` |
| `pull:progress`, `publish:progress` | `{ dir, step, done?, total?, label? }` | pull, publish |
| `backup:progress` | `{ dir, step: images \| read \| write \| done, done?, total? }` | `backup:export` |
| `sources:progress` | `{ dir, id, done, total }` | downloading a book or document |
| `auth:signing` | `{ base, on }` | a uuApp call that may need the Plus4U sign-in |
| `auth:browser` | `{ on }` | the Plus4U sign-in waits in the system browser (the strip `SignInWait.jsx`) |
| `account:changed` | — | the Plus4U tokens changed |
| `setup:progress` | `{ kind, … }` | installing and updating plugins |
| `update:event` | `{ type: "available" | "progress" | "installing", … }` | the updater |
