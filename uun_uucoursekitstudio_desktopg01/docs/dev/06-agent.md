# 6. The agent

The app does not ship a model: it drives the user's own **Claude Code** (through the Claude Agent SDK) or **Codex** (`codex exec --json`), with their sign-in and subscription. Both are wrapped by the core (`ClaudeAgent`, `CodexAgent`) and send one event shape to the window (`events.mjs` of the core): `init`, `status`, `text_delta`, `turn`, `tool_result`, `result` (with usage), `stopped`, `app_error`; any event may carry `sessionId`.

## Sessions

`agentSession.mjs` — `createAgentSessions({ emit, images, fetchLink })`:

- one agent per course folder; a new request while one runs is refused;
- the provider follows the model id: `codex` or `codex:<model>` runs Codex, anything else Claude (empty = the default of Claude Code) — `providerOfModel`;
- chats live in `.studio/state.json` (`chats` of the core: list, current, entries, `sessionId` / `codexSessionId` per chat); `updateState` serializes read–change–write per course, because the window saves entries while the agent records its session id;
- `send(dir, { chatId, prompt, model, plan, economy, context, lang, rulesOnly })` resumes the chat's session, builds the turn, prefixes the message with its mode (`[Mode: Agent — …]`, `[Mode: Plan — …]`, `[Mode: Rules — …]`; the instructions alone did not stop a long conversation from staying in an earlier mode) and streams events as `agent:event { dir, chatId, ev }`;
- `stop`, `chats`, `newChat`, `switchChat`, `deleteChat`, `saveEntries`, `plans` (every plan of every chat, newest first).

## The turn of one request

`turnFor()` is called by the agent at the start of every request, so the instructions always reflect the current files. It reads the model, `rules.md`, `GLOBAL_RULES.md` of the projects root, the sources and the project, then returns:

- `instructions` — `courseAgentPrompt(…)` of `agentPrompt.mjs`;
- for Claude: `mcpServers: { "course-studio": <in-process SDK server> }`, `disallowed: ["Bash", "Write", "Edit", "MultiEdit", "NotebookEdit"]` (the project is changed only through the tools), `planDenied` (the write tools in Plan mode; in Rules mode also `rules_add`, `rules_update`, `source_add_link`), and `verdict(tool, input)`: MCP tools are allowed, file tools go through `accessPolicy` of the core with the course folder as `cwd` (reading inside the course, e.g. the sources and attachments, is allowed);
- for Codex: the same tools served over HTTP (`studioMcpHttp.startBrowserMcpHttp`: 127.0.0.1, a random token in the path, Host checked), passed as `httpServers`; Codex runs with `sandbox_mode` read-only in Plan mode, else workspace-write.

## The prompt

`courseAgentPrompt` assembles: the role (an author creates a uuCourseKit course with you), the course name, languages and the **editing language**, "work only through the course-studio tools", read before change, study materials as the base (record coverage), `MODEL_REFERENCE` (the data model, uu5string conventions, question types and how they store the correct answer, test kinds, ranges and hidden questions), the global rules and the course rules (each cut to 12 000 characters, wrapped in tags as data), how to treat links (add them with `source_add_link`, never fetch them directly), how to record rules, states (one `state_set` for many entities), pictures, adding a language, the context of what the author has open, the mode, `ECONOMY_MODE` when Eco is on and `NEXT_STEP_RULE` (the last line suggests the next request; the window hides it and offers it in the empty field). The shared parts come from `prompts.mjs` of the core.

## Modes

| Mode | Request | Effect |
| --- | --- | --- |
| Agent | `plan: false` | the agent changes the course with the tools |
| Plan | `plan: true` | write tools are taken away; the answer must contain a ```` ```course-plan ```` JSON block (blocks → topics → lessons → items, with `change` add / modify / keep / remove and existing oids, plus `tests`) and optionally ```` ```course-questions ```` (at most 4 questions with options) |
| Rules | `rulesOnly: true` | only reading (`source_read`, `rules_get`); the answer is a ```` ```course-rules ```` block with `{ scope, rules: [{ section, text, replaces? }] }` |

The window (`coursePlan.js`) cuts the plan blocks out of the answer and shows the plan as an editable tree over the canvas (`PlanCanvas.jsx`) with the questions as options (`PlanQuestions.jsx`). Approving sends a message with the edited plan and the answers in Agent mode. Plans keep a state in the chat entry (proposed, approved, superseded); `agent:plans` lists them for the Agent ▸ Plans menu. A Rules answer becomes a card (`rulesProposal.js`) where the author picks which rules to record (`rules:add`, `rules:update`).

## The MCP tools (`course-studio`)

`createCourseTools({ dir, onChange, onRules, images, fetchLink, materialPages, lang })` in `courseMcp.mjs`. Every write tool runs an edit function of `courseModel/edit.mjs` through `change()` (write changed entities, emit `course:changed`), then reports `changed`, `removed` and `problems` (schema issues and uu5string problems from `checkUu5String`: the prefix and balanced tags), asking the agent to fix them with `entity_update`. Errors are returned as tool errors, never thrown.

| Tool | Purpose |
| --- | --- |
| `course_outline` | settings, states, the tree with oids and item counts, tests with their problems |
| `entity_get`, `lesson_get` | one entity; a lesson with all its cards and questions |
| `structure_add`, `structure_move`, `structure_remove` | blocks, topics, lessons |
| `card_add`, `question_add`, `entity_update`, `item_move`, `item_remove` | content of lessons |
| `state_set` | states of many entities at once |
| `test_add`, `test_update`, `test_remove`, `test_range_set`, `test_ranges_auto`, `test_check`, `question_set_hidden` | tests, ranges, hidden questions |
| `findings_list`, `finding_set_status` | findings of the Check tab: list them, close many as not a problem (with a note as a comment) or reopen; emits `audit:changed` |
| `course_background_get`, `course_background_generate`, `course_background_copy`, `course_background_colors_set`, `course_background_remove` | the course background of uuStudyEngine (`courseBackground.mjs`): read both variants and the rules, make a new one (mode `model` by the rules, `pattern` drawn by code; `dimmed` `same` keeps one picture for both variants), take over the background of another course, set the colour configs, remove the pictures on publish |
| `image_generate`, `topic_image_generate` | pictures (OpenAI or Google, only when on in Settings): answers of T04 / T05, topic tiles in the course style |
| `sources_list`, `source_read`, `sources_search`, `coverage_set`, `source_add_link` | study materials; `source_add_link` exists only when the app can download links with the author's sign-in |
| `source_pages`, `source_page_view`, `source_figure_insert` | the pictures of pdf, pptx and docx materials: where they are, a look at a page, a slide or a picture (the picture itself is in the answer, for Claude and Codex alike), taking one over into a text with a caption of its origin or into an answer of T04 / T05. Only with `materialPages` (the app passes it; the check does not) |
| `rules_get`, `rules_add`, `rules_update` | rules of the course / all courses (allowed in Plan mode) |
| `uu5string_check` | check a uu5string before saving it |

`WRITE_TOOLS` lists the tools Plan mode removes. Picture generation (`setup.images`) is reset per request, so one request makes at most a few pictures and never pays twice for the same description.

## Rules

`rules.md` (course, ids `R-001` …) and `GLOBAL_RULES.md` (projects root, ids `G-001` …) are plain Markdown in sections (`## Obecné` …), one rule per list item. `rules.mjs` reads, writes and appends (`nextRuleId`, `addRule`); `rulesDoc.js` edits one line by id without touching the rest. `rulesShare.mjs` exports rules as a zip (`manifest.json` with kind `uucoursekit-rules`, the Markdown, a README) and imports a zip or an `.md` / `.txt`: merge (skip rules already there) or replace, renumbering ids. A change by the agent emits `rules:changed`.

## Other inputs

- **Context**: the window sends a short description of what is open (the selected lesson, item, tab) with every request.
- **Structure comments** (`structureNotes.js`) and findings of the check can be attached to a message.
- **Screenshots** pasted into the chat are saved by `chat:saveImages` into `.studio/attachments/` and referenced by path; the agent opens them with Read.
- **Files dropped** into the chat become study materials (`sources:addPaths`).
- **Models and limits**: `agent:models` (`listAgents` of the core: Claude and Codex models available on this computer), `agent:limits` (the plan limits shown as a ring in the chat footer).
