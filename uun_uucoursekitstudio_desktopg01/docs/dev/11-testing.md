# 11. Testing

## Unit tests

```bash
npm test                                   # node --test "test/*.test.mjs"
node --test test/publish.test.mjs          # one file
node --test --test-name-pattern "conflict" test/publish.test.mjs
```

Plain `node:test` and `node:assert/strict`, no framework and no Electron: the main process modules take their Electron dependencies as arguments, so the tests import them directly. Tests that need a course create a temporary projects root (`mkdtemp`), a project linked to the fixture address and pull the fixture course into it. The suite runs in a couple of seconds (about 120 tests).

## The fixture

`test/fixtures/remoteCourse.mjs` is a small course in the shape uuCourseKit g02 returns it (dtoOut of `branch/load`, `branch/loadStructure`, `lesson/loadContentByBidAndOid`, `test/listByBid`; shapes from `docs/phase0-findings.md`, content made up):

- `AWID`, `BID`, `BASE`, `URL_WITH_BID`, `OID` (stable oids of its block, topics, lessons, cards, questions);
- `remoteCourse()` — a fresh copy of the branch;
- `fakeClient(remote, calls)` — an object with the reading methods of `courseKitClient.mjs` (`loadBranch`, `loadStructure`, `loadLessonContent`, `listTests`, `getLogo`, `getBinary`) that serves copies of `remote` and records every call in `calls`. `publish.test.mjs` extends it with fake write commands for the publish tests.

`createApi({ root, auth, clientFor: () => fakeClient(…) })` gives the whole API over the fixture; agents are injected the same way (`makeClaude`, `makeCodex`, `startHttp` of `createAgentSessions` and `createAuditRunner`) with fakes that call the tools as a model would.

## What the files cover

| File | Area |
| --- | --- |
| `core.test.mjs` | the app configures the shared core (plugins, release repository) |
| `menu.test.mjs` | the menu template per platform, items needing an open course, the Help menu |
| `courseUri.test.mjs`, `schemas.test.mjs`, `data.test.mjs` | course addresses, schemas, normalizing a pull, the store, snapshots and diffs |
| `edit.test.mjs`, `states.test.mjs`, `history.test.mjs` | edit functions and reference consistency, states, undo / redo and its refusal after outside changes |
| `tests.test.mjs` | test kinds, presets, linking, ranges, hidden questions, test checks |
| `publish.test.mjs` | compare, plan order, dtoIn, execute with id mapping, publish end to end, pictures, new checkpoints and exams |
| `api.test.mjs` | the API over a pulled fixture course |
| `agentTools.test.mjs`, `agentSession.test.mjs` | the `course-studio` tools, the turn for Claude and Codex, the prompt, concurrent saves of the chat state |
| `coursePlan.test.mjs`, `rules.test.mjs`, `rulesProposal.test.mjs`, `rulesShare.test.mjs` | plans, rules files, rules proposals, rules export / import |
| `audit.test.mjs` | blind questions and scoring, checks without a model, stale findings, the runner with a fake agent, accepting a proposal |
| `bookDownload.test.mjs`, `attachments.test.mjs`, `imagePrompt.test.mjs`, `topicPicture.test.mjs`, `review.test.mjs` | book and document text, chat pictures, picture prompts and tile fitting, review marks |

The core package has its own suite (`npm test` in `uun_uustudio_coreg01`): agents, events, chats, GitHub updates, self-update, Plus4U OIDC, MCP over HTTP and more. Run it after changing the core.

## Running the app with a script

`STUDIO_SCRIPT=<file.mjs> npm start` runs a module after the window has loaded and quits when it ends. The module exports `default async ({ win, js, capture, wait, auth }) => …`: `js(code)` evaluates in the window (for example `js("window.studio.call('projects:list')")`), `capture(file)` saves a PNG of the window, `wait(ms)` pauses. Use it to check a screen or reproduce a bug without clicking; combine with `STUDIO_PROJECTS_DIR` to work on a throw-away folder of courses and `STUDIO_DEBUG=1` to see the renderer console.

## Manual checks

What tests do not reach — the uu5 rendering, the rich text editor, the real Plus4U sign-in, uuCourseKit itself and the packaged app — is checked by hand with a test course branch: link it, pull, edit, ask the agent, publish and pull again in uuCourseKit. Use a branch that is not the production one.
