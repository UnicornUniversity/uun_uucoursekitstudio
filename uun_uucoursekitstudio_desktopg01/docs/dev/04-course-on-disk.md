# 4. The course on disk

A course project is a folder in the projects root (`STUDIO_PROJECTS_DIR` or `~/Documents/uuCourseKit Studio`), linked to one branch of one uuCourseKit g02 course. Everything the author and the agent do changes only this folder; uuCourseKit changes only on **Publish**.

## Project folder layout

```
<projects root>/
  GLOBAL_RULES.md                 rules of all courses (G-001 …)
  <course-slug>/
    course.json                   the course settings (branchConfig)
    rules.md                      rules of this course (R-001 …)
    blocks/<oid>.json  topics/<oid>.json  lessons/<oid>.json
    cards/<oid>.json   questions/<oid>.json  tests/<oid>.json
    assets/                       new pictures (topic tiles, answers of T04 / T05) until they are uploaded
    sources/
      sources.json                the study materials and the lessons each covers
      files/<id>-<name>           original files
      text/<id>.md                extracted / downloaded text the agent reads
    .studio/
      project.json                name, createdAt, course { gateway, awid, baseUri, route, bid, url }
                                  course null + origin { … } = not linked (restored without its link, courseLink.mjs)
      remote.json                 the state of the last pull: pulledAt, branch, courseName, entities { key: { hash, rev, id, … } }
      state.json                  the chats with the agent (entries, session ids of Claude / Codex)
      review.json                 entities marked as reviewed, with fingerprints
      audit.json, personas.json   the check of the course (runs, findings, answers) and its personas
      logo.json, logo.<ext>       the server copy of the course logo: the whole dtoOut of `getLogo` (FIELDS of `courseLogo.mjs`; primaryColor, textBackground also feed the fallback colours of the background) + `image` (the file name of the downloaded picture `imageUri`, or null)
      logo.local.json             the author's edits of the logo, not published yet: only the changed editable fields (EDITABLE), `null` = remove the field; a field equal to the server copy is dropped
      images/<fileOid>.<ext>      cache of pictures already in uuCourseKit
      attachments/                screenshots pasted into the chat
      material-pages/<id>/        slides and pictures of materials the agent looked at (can be made again)
      snapshots/<id>/             versions (same layout as the course + manifest.json)
      journal/                    the change history (journal.mjs): log.jsonl, open.json, objects/<hash>.json, pruned.json
```

The folders of the kinds come from `KINDS` in `courseModel/normalize.mjs`. One entity = one JSON file named by its oid (`fileNameOf`); an entity created in the app has a local id `local:<12 hex>` until it is published, stored as `local-<12 hex>.json` (":" is not allowed on Windows). Keeping one file per entity makes changes small, diffs readable and lets the agent's tools and the editors write the same files without rewriting the course.

Outside the course folders the app keeps, in Electron's `userData`: `plus4u-tokens.enc` (encrypted tokens), `settings.json`, `openai-key.bin` and `gemini-key.bin` (encrypted), `update.json` (the updater) and `photos/` (cached photos of people).

## Reading and writing

`readModel(dir)` reads `course.json` and every `*.json` of the kind folders into `{ course, block, topic, lesson, knowledgeCard, question, test }` (maps oid → entity). The same function reads a snapshot folder. `writeJson` writes through a temporary file and `rename` (a crash never leaves half a file) and serializes writes of one file. `writeModel` writes a whole model and removes files of entities that are no longer in it (used by pull).

Every change made by the window or the agent follows one pattern (`course:mutate` in `api.mjs`, `change()` in `courseMcp.mjs`): read the model, hash every entity, run an edit function of `courseModel/edit.mjs` on the model in memory, write only the entities whose hash changed and delete the ones that disappeared, then validate the changed ones and return `{ result, changed, removed, issues }`.

## Local changes

`localChanges(model, remote)` (in `sync/pull.mjs`) compares the hash of every entity with the hash stored in `remote.json` at the last pull: the keys that differ or disappeared are the local changes. `course:open` returns them, so the window can mark changed items and count them. Hashes use `stableStringify` (sorted keys), so formatting and key order do not count as changes.

## Undo and redo

`history.mjs` keeps, per course and in memory (100 steps), every `course:mutate` as `{ label, before, after }` where both map the touched keys to the entity or `null` (did not exist). Undo writes `before`, redo writes `after`. Before writing, `take()` checks that the entities are still exactly as the step left them; if the agent or a pull has changed them meanwhile, the whole history of that course is dropped and the user gets a message instead of an overwrite. The agent's own changes are not in the undo history: the author reverts them from the change history (journal) or with a version (snapshot).

## Change history (journal)

`journal.mjs` keeps, on disk, who changed what and when. An entry is `{ id, at, updatedAt, by: { name, uuIdentity, agent? }, source, label, group, items: [{ key, change, name, fields, before, after }] }`; `before` / `after` are content hashes (`hashOf`) and the contents are stored once in `.studio/journal/objects/<hash>.json`. `log.jsonl` holds the closed entries (append only); `open.json` holds the newest one, which takes in the next change of the same `group`:

- `edit` (`course:mutate`): group `edit:<uuIdentity>:<sorted keys>`, merged within `MERGE_WITHIN` (2 minutes), so typing in an editor is one entry;
- `agent` (`change()` in `courseMcp.mjs`): group per request, set in `agentSession.mjs` `send()` (label = the first line of the request);
- `undo` / `redo` (`travel()`), `pull` / `take` / `restore` (`journaled()` in `api.mjs`: the diff of the model before and after), `publish` (`recordPublish` with the keys `publishCourse` returns).

Each item keeps its first `before` and its last `after`; an item edited back to where it started drops out, an entry with no items is removed. `fields` come from `fieldChanges` without `NOT_CONTENT`. After a publish `carryStudioData` calls `remapJournal`, which moves keys and contents from local ids to oids. `pruneJournal` (on open, at most once a day) drops entries older than 180 days and contents no entry needs. IPC: `journal:list` (filters `keys`, `source`, `by`, `until`, `limit`; adds lessons, names, snapshots and `current`), `journal:entry`, `journal:revert` (`which` `before` | `after`; returns `{ conflicts }` without `force` when an item changed since; makes a `before-restore` snapshot and records a `restore`). The window hears `journal:changed`. A failure of the journal never fails the change itself.

## Versions (snapshots)

`createSnapshot(dir, { label, kind })` copies `course.json`, `rules.md` and the kind folders into `.studio/snapshots/<ISO time>-<slug>/` with a `manifest.json` (`id`, `label`, `kind`, `createdAt`, `counts`). Kinds: `manual` (the Versions tab), `pull`, `before-pull`, `before-restore`, `before-publish`. `diffModels(a, b)` lists added, removed and changed entities with the changed fields (`fieldChanges`: top-level keys, LSI texts per language as `task.cs`). `restoreEntities(dir, id, keys)` makes a `before-restore` snapshot and then writes the chosen entities back (an entity missing in the snapshot is deleted). Snapshot ids are checked against `^[\w-]+$`.

## Backup (offline export and restore)

`backup.mjs` packs the whole project folder into one file `<slug>-<date>.ckbackup` (a ZIP): `manifest.json` (`kind: "uucoursekit-studio-backup"`, `version`, `appVersion`, `name`, `course`, `courseName`, `pulledAt`, `counts`, `snapshots`, `chats`, `agentSessions`, `missingImages`, and `files: { "<path in the zip>": { size, sha256 } }`), `course/…` (every regular file of the folder, `.studio/` included; links, `.DS_Store` and `*.tmp` are left out) and `agent-sessions/…`: the conversations of the chats (`sessionId` → `~/.claude/projects/<key>/<id>.jsonl` and its `<id>/` folder of subagents; `codexSessionId` → `~/.codex/sessions/…/*<id>.jsonl`). Claude Code keeps conversations per working folder (`claudeProjectKey`: the path with every non-alphanumeric character as `-`), so they move with the course; `CLAUDE_CONFIG_DIR` and `CODEX_HOME` are respected.

The pictures of uuCourseKit are cached in `.studio/images` by the pull and when someone looks at them; one can still be missing (the pull was offline, or the course was pulled by a version before 0.3.44). `remoteImages(model)` lists all the course uses (the background maps, every `imageOid` (a string or a map per language) and the `src` of pictures in texts); `backup:export` downloads the missing ones first (the first alone: offline or signed out it fails at once and all are recorded in `missingImages`; then 4 at a time), then calls `exportBackup`. The ZIP is streamed to a temporary file and renamed; pictures and office files are stored, the rest deflated, every entry with a fixed date.

`readBackup` refuses what is not a backup, a newer `version` and any unsafe path (`safeRel`: no `..`, `.`, empty parts, backslash, drive letter or leading `/`); every extracted file is checked against its size and hash. `restoreAsProject` extracts `course/` into a temporary folder of the projects root, writes `restoredAt` / `restoredFrom` into `project.json` and renames it to a free folder (`freeDir`); a failure leaves nothing behind. The conversations are then placed under the new folder's key without overwriting (a failure there is only a warning). `replaceProject` (same `bid` only) first exports the course as it is into `<root>/.backups/<slug>-<time>-before-replace.ckbackup` (a dot folder, so not a course), extracts the backup into a temporary folder (keeping the project name and `createdAt`), moves the course aside, moves the new one into its folder and removes the old one; if the second rename fails the course moves back. The conversations of the backup overwrite those under the folder's key, so they match its chats (the previous ones are in the safety backup). `importAsSnapshot` (same `bid` only) writes the content (`course.json`, `rules.md`, the kind folders) as a snapshot of kind `backup` and adds the pictures (`assets/`, `.studio/images`) that are not there yet; the Versions tab compares and restores it like any snapshot.

A course **not linked** (`restoreAsProject({ linked: false })`, or a backup of such a course) has `course: null` and `origin` (the branch its content came from); its backup's manifest carries `course: null, origin`. Everything that talks to uuCourseKit goes through `linkOf(project)` in `api.mjs`, which refuses a course not linked; the remote status and the shared data return `null` for it. `courseLink.mjs` `linkProject` links it: first the whole course is exported into `<root>/.backups/…-before-link.ckbackup`. The same branch as `origin` only writes the link back. Another branch is read first (`loadBranch`: no access stops before anything changes), the folder is copied aside, the branch state of `.studio` (`BRANCH_STATE`: remote, snapshots, journal, review, audit, notes, packs, logo…) is removed, the branch is pulled (its course settings, logo, title) and `importContent` puts the content of the safety backup into it as new local ids; a failure puts the copy back.

## Review marks

`review.mjs` stores in `.studio/review.json` what the author marked as reviewed in the preview. A mark keeps a fingerprint of the entity without its `state`, so setting the state (for example publishing what was reviewed) does not undo the review, while any change of the content shows the mark as `changed`.

## Pull

`pull({ dir, client, onProgress })` (`sync/pull.mjs`):

1. When the working state differs from the last pull, a `before-pull` snapshot keeps it (local changes are not merged: they are kept and can be restored).
2. `fetchRemote`: `branch/load`, `branch/loadStructure`, `lesson/loadContentByBidAndOid` for every lesson (4 in parallel), `test/listByBid`; progress `pull:progress { step: branch | structure | lessons | tests | logo | images | write | done }`.
3. `normalizeCourse` turns the dtoOut into the local model: technical attributes (`sys`, `awid`, `bid`, `id`, `commitTs`, `uuEbcData` …) are left out of the entity and the ones needed later go to `meta`; read names that differ from write names are mapped (`blockList` → `blockOidList`, `trialTestsOrder` → `trialTestOidList`, a card's `lessonList` → `lessonOidList`).
4. Every entity is validated (problems are returned, not fatal); the logo is saved (`getLogo`, failure ignored).
5. `downloadImages`: the pictures of uuCourseKit the course uses (`remoteImages`: background, topic tiles, answers, pictures in texts) that are not in `.studio/images` yet, progress `images { done, total }`; the first alone (offline or without access only one is tried), then 4 at a time; failures do not stop the pull and are returned as `images { total, downloaded, failed }` (the window says so; a picture is downloaded again when it is shown). The type comes from `Content-Type`, else from the first bytes (`sniffImageType`): older files of uuCourseKit are served as `application/octet-stream`.
6. `writeModel`, then `remote.json` with the hash and meta of every entity, then a `pull` snapshot.

## Publish

`sync/publish.mjs`, three steps:

1. **Compare** (`compare({ base, local, remote })`): three ways per entity — the last pull (`remote.json` hashes), the working state and the branch fetched now. Statuses: `create` (a local id), `update` (changed here), `incoming` (changed there), `delete` (deleted here), `conflict` (changed on both sides, or deleted on one side and changed on the other), `remoteDeleted` (deleted there, unchanged here). Each change lists its fields.
2. **Plan** (`planOps`): the uuCmd calls in an order that respects references. Unresolved conflicts block the plan; the window resolves each as `mine` (push it; a `remoteDeleted` one is recreated) or `theirs` (leave it). Order: creates parents first (`block`, `topic`, `lesson`, `knowledgeCard`, `question`) without the ordering lists, with `setStateByBidAndOid` when the new entity has a state; then updates with the lists (`itemList`, `lessonOidList`, `topicOidList`); state changes (`setStateClosedByBidAndOid` for `closed`); pictures of T04 / T05 answers (`question/addImageByBidAndOid`); tests (they reference lessons and questions); links of blocks to checkpoints created now; `branch/updateConfig` for the course settings (block order, final test, trial tests); deletes last, children first, each as close + `deleteByBidAndOid` (uuCourseKit deletes only closed entities). A new topic picture goes with the create or update of the topic as the multipart field `image`. `toDtoIn` picks the writable attributes of each kind (`PICK`), drops nulls and empty LSI languages (`clean`) and replaces local ids by the oids already created (`resolveRefs`).
3. **Execute** (`execute`): one call after another; the oid of each created entity goes into `idMap`; the first failure stops the run.

`publishCourse` makes a `before-publish` snapshot first. After a failure it rewrites the model with the oids obtained so far (`applyIdMap`), so a retry continues instead of creating duplicates. After success it pulls again, so the working state equals the branch (changes left as `theirs` or `incoming` are taken from the branch). `previewPublish` does the compare and plan without writing and adds warnings (for example an answer of a new T04 / T05 question without a picture).

## The background of the course

`course.json` keeps `fullBackgroundImageMap` / `dimmedBackgroundImageMap` (`{ m, l, xl }` uuEbc file oids of the branch) and the colour configs `fullBackgroundColorConfig` / `dimmedBackgroundColorConfig`. The pull keeps the pictures in `.studio/images/<fileOid>` (`branch/ebc/file/getDataByOid`). A new background waits in the local field `course.backgroundFile` (`{ full: { m, l, xl } | { remove: true }, dimmed: … }`, files in `assets/`); publish sends the course settings and then one `branch/updateConfig` per variant and size (`background.variant`, `background.size` and the file part `background.data`; removal as `background: { variant, size, data: null }`). The upload was checked on a real branch on 2026-11-30: each picture lands in its variant and size of the image maps; the removal is not tried yet. How uuStudyEngine resolves the look is in `courseBackground.mjs` (`resolveLook`, after BackgroundProvider of uu_coursekitg02-core).
