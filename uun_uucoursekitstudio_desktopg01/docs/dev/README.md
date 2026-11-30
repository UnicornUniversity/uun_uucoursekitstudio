# uuCourseKit Studio: technical documentation

For people who develop or maintain the app. It describes how the app is built and why, not every function: the code carries comments with the details. uuCourseKit Studio is an Electron desktop app in which an author creates the content of a uuCourseKit g02 course (blocks, topics, lessons, knowledge cards, questions, tests) together with an AI agent (Claude Code or Codex), works on a local copy and publishes it to the course branch in uuCourseKit.

1. [Architecture](01-architecture.md): processes, the shared core package, data flows, folders.
2. [Main process modules](02-main-process.md): what each file of `src/main` does.
3. [Renderer](03-renderer.md): components, state, the language `t(cs, en)`, uu5g05, styles, the Help window and the welcome tour.
4. [The course on disk](04-course-on-disk.md): the project folder, files, local changes, undo, versions, pull and publish.
5. [The uuCourseKit model and client](05-coursekit-model.md): entities, validation, edits, tests, the uuCmd client.
6. [The agent](06-agent.md): Claude Code / Codex sessions, the MCP tools, the prompt, modes, rules, plans.
7. [The check of a course](07-check.md): fact review, checks without a model, the persona test, the overview numbers.
8. [IPC reference](08-ipc-reference.md): the channels between the window and the main process, and the events.
9. [Self-update](09-self-update.md): the GitHub check, the zip, the checks, the swap, translocation and the disk image.
10. [Build and release](10-build-and-release.md): Vite, electron-builder, signing, releasing.
11. [Testing](11-testing.md): unit tests with `node --test`, fixtures, driving the app with a script.
12. [Security](12-security.md): what may be opened, tokens, paths, what the agent may do.

## Where to start

```bash
cd uun_uucoursekitstudio_desktopg01
npm install        # Node 22; ../../uun_uustudio/uun_uustudio_coreg01 must exist (local dependency)
npm start          # vite build + electron .
npm run dev        # the same with STUDIO_DEBUG=1 (renderer console and IPC errors in the terminal)
npm test           # unit tests (node:test)
```

Reading order for a newcomer: `src/main/main.mjs` → `src/main/preload.cjs` → `src/main/api.mjs` → `src/renderer/src/App.jsx` → `CourseScreen.jsx` → the module of the feature you work on. Background documents in the repository root (Czech): `docs/plan.md` (the design and phases), `docs/coursekit-model.md` (the uuCourseKit g02 data model and uuCmd), `docs/phase0-findings.md` (read / write differences found on real courses), `docs/RELEASING.md` (build and release).

## Environment variables

| Variable | Effect |
| --- | --- |
| `STUDIO_PROJECTS_DIR` | the folder of the courses (default `~/Documents/uuCourseKit Studio`) |
| `STUDIO_DEBUG` | renderer console messages and failed IPC calls printed in the terminal |
| `STUDIO_SCRIPT` | a script module run against the window after it loads, then the app quits (see [Testing](11-testing.md)) |
| `STUDIO_UPDATE_CHECK` | update checks in an unpacked (development) run |
| `STUDIO_UPDATE_AS_VERSION` | the updater acts as that version (to try a whole update) |
| `STUDIO_IMAGE_MODEL` | the default OpenAI image model when Settings name none |
| `STUDIO_CLAUDE_BIN`, `STUDIO_CODEX_BIN` | the Claude Code / Codex binary to use (core) |
| `STUDIO_MARKETPLACE_SOURCE`, `STUDIO_MARKETPLACE_NAME` | another plugin marketplace (core, `prerequisites.mjs`) |
| `STUDIO_PLUS4U_DEBUG` | diagnostics of the Plus4U sign-in (core) |
