# uuCourseKit Studio

Desktop app (macOS, Windows, Linux) in which authors create content of uuCourseKit g02
courses with an AI model (Claude Code, Codex) using their own subscription: course
structure (block → topic → lesson), knowledge cards, questions (T01–T09, incl. uuBml
diagrams), tests, translations and graphics. Courses are kept offline in versions
(snapshots) and published back to the course branch (`bid`).

| Folder | Content |
|---|---|
| `uun_uucoursekitstudio_desktopg01` | the Electron app |
| `docs/plan.md` | design and phases |
| `docs/coursekit-model.md` | uuCourseKit g02 data model and uuCmds |

Releases (installers, self-update feed): https://github.com/UnicornUniversity/uun_uucoursekitstudio/releases

Depends on two shared packages from the sibling repo `../uun_uustudio` (local `file:` dependencies during development):
`@uun/uustudio-core` (main process: agents, Plus4U, project data, rules, content, help) and `@uun/uustudio-ui` (the window:
chat, plan canvas, editors, dialogs, i18n, theme and the shared look). The window bundles the ui package with Vite and configures it in
`src/renderer/src/studioUi.jsx`.

```bash
cd uun_uucoursekitstudio_desktopg01 && npm install && npm test
```

GPL-3.0-only with an additional permission for the Claude Agent SDK — see `LICENSE` and `NOTICE`.
