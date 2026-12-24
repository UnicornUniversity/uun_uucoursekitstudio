# 12. Security

## The window

- The window runs with `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`. Its only access to the system is `window.studio` (`preload.cjs`): `call` accepts only the channels of `CHANNELS`, `on` only the events of `EVENTS`, `pathOf` only resolves the path of a file the user dropped.
- It is served from `app://studio/`; the protocol handler resolves the path inside `src/renderer` and refuses anything outside it (`..`) or missing.
- The Content-Security-Policy of `index.html` allows scripts and styles only from the app and `https://*.plus4u.net` (the uu5 loader and libraries; fonts also from Google Fonts), connections only to the app and `*.plus4u.net`, pictures from the app, data, blob and https.
- Navigation away from `app://studio` is prevented; `window.open` is denied. In both cases an **https** link is opened in the system browser and anything else is dropped.

## What may be opened

| Where | Allowed |
| --- | --- |
| Links in the window (`setWindowOpenHandler`, `will-navigate`) | `https://` only, in the browser |
| `sources:open` | the original file of a study material (`shell.openPath`) or its link (`openUrl`: `https://` only) |
| `help:openUrl` | `https://` only |
| `update:open` | pages under `https://github.com/<release repository>/` only |
| `update:install` | a zip whose URL is under the release repository, verified before use (see [Self-update](09-self-update.md)) |
| `projects:reveal`, `sources:reveal` | the course folder, the projects root or a source file, in the file manager |

## Paths

- Every `dir` from the window goes through `inRoot` (`api.mjs`): both the projects root and `dir` are resolved with `realpath`, and `dir` must be strictly inside the root, so neither `..` nor a symlink leads elsewhere.
- Paths inside a course are made by the main process, not taken from the window: entity files from oids (`fileNameOf` replaces anything but `\w.-`), snapshots by ids checked against `^[\w-]+$`, pictures only inside `assets/` (`assetFile`; topic pictures must also match `^assets/[^/]+$`), cached pictures only by a 24-hex `fileOid`, chat attachments under `.studio/attachments` with generated names.
- Inputs are limited: pictures 10 MB and known types (chat pictures are checked by magic bytes, at most 8 at a time), dropped files at most 20 and absolute paths only, rules files 5 MB, the text of a source read by the window 2 MB, `people:photo` only for a valid uuIdentity.

## Tokens and secrets

- **Plus4U**: the sign-in runs in an app window of the session partition `persist:plus4u` (uuIdentity OIDC with PKCE, `plus4uAuth.mjs` of the core). Tokens are kept per audience, encrypted with Electron `safeStorage` (the system keychain) in `userData/plus4u-tokens.enc` with mode 0600; without encryption available they live only in memory for the run. Tokens never reach the window: the main process adds them to its own requests (`courseKitClient.mjs`, `uuAppGetter`). A binary is fetched with the token only when it belongs to the same uuApp (`getBinary`).
- **OpenAI and Gemini keys** (picture generation, optional): encrypted with `safeStorage` in `userData/openai-key.bin` and `gemini-key.bin`; the window sees only whether a key is set.
- **Claude Code / Codex**: the app stores no credentials of them; it runs the user's binaries with their own sign-in. When the Claude account is to be used, `ANTHROPIC_API_KEY` is not passed to the child process (core `claudeEnv.mjs`).
- The app writes no token into a course folder, a log or a snapshot.

## What the agent may do

- **Claude**: `Bash`, `Write`, `Edit`, `MultiEdit` and `NotebookEdit` are disallowed; the course is changed only through the `course-studio` MCP tools, which validate and keep references consistent. Other tool calls go through `canUseTool` → `accessPolicy` of the core with the course folder as the working folder: reading inside the course (sources, attachments) and the Claude plugin folders is allowed, everything else is denied with a message. In Plan mode the write tools are removed as well, in Rules mode also the tools that record rules and download links.
- **Codex**: the same tools over MCP on `127.0.0.1` with a random token in the URL and a checked `Host` header (so no web page can call them); sandbox read-only in Plan mode, workspace-write otherwise, approvals off.
- **The check**: the reviewer has only reading tools and its findings tools (web search only when the run allows it); the persona and the evaluator have no file or web tools at all.
- Everything the agent changes is local: nothing reaches uuCourseKit until the author publishes, and every publish, pull and restore is preceded by a snapshot.
- The rules and study materials are put into the prompt as data inside tags; their size is limited (rules 12 000 characters each).

## Network

The app itself talks to: the Plus4U CDN (the window's libraries), uuCourseKit (the linked course), uuBookKit, uuManagementKit and Plus4U People (when the author uses them, with the author's token), web pages the author adds as study materials, the GitHub API and release assets (updates), and, only when picture generation is on and a key is set, the service the author picked: `api.openai.com` or `generativelanguage.googleapis.com` (with `store: false`, so Google does not keep the request for later retrieval). The agents reach their own services.
