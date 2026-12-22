# 11. Versions and publishing

## Undo

**⌘Z** outside a text field (or **Edit → Undo**) undoes your last change of the course: an editor save, a move, a delete, a change of state, an accepted fix from the check. **⇧⌘Z** (**Edit → Redo**) redoes it. The app always says what it undid (*Undone: …*).

- In a text field ⌘Z undoes the typing, not the changes of the course.
- The history belongs to the open course while the app runs.
- When the agent or a new download has changed the same items meanwhile, undo stops instead of overwriting their changes. Use the [change history](#change-history) or [versions](#versions) then.

## Change history

The **History** tab among the views of the course (also **Course → Change history**, ⇧⌘H) shows **who changed the course, when and how**. The switch at the top goes between **Changes** (this list) and **Versions** (saved versions of the whole course, see below). The number on the tab is the count of unpublished changes; the **(history)** link next to "local changes" in the course header opens it with **Only since the last publish**. In the chat, the steps of an agent request that changed the course have **Changes** (opens the entry of that request) and **Undo** (undoes everything the request changed). The history is saved with the course on disk, so it stays after the app is closed. It records:

| Kind | What |
| --- | --- |
| **Edit** | your changes in the editors and the tree; saving the same item again within two minutes is one entry |
| **Agent** | all changes of one request to the agent as one entry, named after the request |
| **Undo / Redo** | undo and redo with ⌘Z and ⇧⌘Z |
| **Download** | what a download from uuCourseKit changed in the course |
| **Publish** | which items went to uuCourseKit |
| **Taken over** | changes taken over from a colleague |
| **Restore** | a restore from a version or from the history |

The entries are grouped by day, with the [versions](#versions) between them as milestones (a version has a **Changes since this version** link). At the top you filter by the kind of change, the author, the kind of item and the name. **Only since the last publish** shows what happened since the last publish or download.

Click an entry to open it: its items are grouped by lesson. Click an item to see what changed (the old value struck through, the new one in green). Then you can:

- **Open the item** in its editor,
- **Undo this change**: the item gets the content it had before this change,
- **Restore this version**: the item gets the content it had after this change.

An entry with more items has **Undo the whole change**. When somebody has changed the item since, the app asks whether to overwrite the later changes. Before every restore the current state is saved as the **Before restore** version and the restore is recorded in the history, so it can be undone too.

### History of one item

The editors of a block, topic, lesson, card, question and test have a **History** button with the number of changes. It shows the changes of that item only, newest first, with the differences and **Restore this version**. For a lesson you can turn on **Including the cards and questions of the lesson**.

The history is kept on your computer only (colleagues do not see it; their changes appear in it when you download). Entries older than 180 days are removed.

## Versions

**History** › **Versions** (or **Course → Versions**) lists saved versions of the whole course. Versions are created:

| Kind | When |
| --- | --- |
| **Download from uuCourseKit** | after every download of the course |
| **Before download** | before a download from uuCourseKit while there are local changes |
| **Before publishing** | before every publish |
| **Before restore** | before restoring items from a version |
| **Manual version** | when you save one yourself |
| **From a backup** | when you load a backup of the course (see below) |

Save a manual version at the top: write a **Version description** (e.g. *Before editing lesson 3*) and click **Save version**. It is useful before a bigger task for the agent.

Each version shows its numbers of lessons, cards and questions and a **Compare with current** button. The comparison lists items **changed**, **only in the version** and **only in the current state**, with the changed fields. **Review the changes** under the comparison goes through them item by item with the content before and after. Tick the items to bring back and click **Restore selected from this version**. The items are replaced with their state from the version; items not in the version are removed. The current state is saved first as the **Before restore** version, so a restore can be undone too.

## Course backup

**Course → Export a Backup…** (also in the course menu in the header and in the **Versions** tab) saves the whole course into one file `<course>-<date>.ckbackup`, usable without a connection:

- the content (blocks, topics, lessons, cards, questions, tests, settings), the rules and the study materials,
- the graphics: new pictures waiting for publishing and the pictures already in uuCourseKit (topic tiles, answer pictures, pictures in texts, background, logo). Pictures you have not opened in the app yet are downloaded before the export. Signed out or offline, the backup is made anyway and the dialog says how many pictures it lacks,
- versions, the change history, the review, the check of the course and the chats with the agent including its conversations, so a chat goes on after a restore.

The file holds the whole course: keep it in a safe place. It never contains sign-in data or keys.

**File → Import a Backup…** (or **Import a backup** on the dashboard) reads the backup, shows what it holds and offers:

- **Create a new course**: a new folder with everything the backup holds. Unpublished changes of the backup stay unpublished, so you can review and publish them. The dialog asks what to link the course with:
  - **With the course the backup belongs to**: after the import the course is linked with the same course (branch) in uuCourseKit as the backup. Useful after losing a disk or on another computer. When the app already has a course linked with that branch, the option cannot be chosen: two courses linked with one course would overwrite each other on publish. The dialog then starts at **Into an existing course**.
  - **With another course in uuCourseKit**: you paste the address of a course (the project name is read from uuCourseKit). The app downloads the course (settings, logo, name) and puts the content of the backup into it, as **Replace the content** does with a backup of another course. Then publish the course. The versions, history and check results of the backup are not taken over.
  - **Do not link yet**: the course is in the app without a link (see **A course without a link** below). Useful when you do not have the address of the course in uuCourseKit yet.
- **Into an existing course**: the backup goes into a course you have in the app (linked or not). The link of the course stays and nothing is sent to uuCourseKit until you publish the course. You choose the course (the course the backup belongs to is marked) and how to load the backup:
  - **Add as a version**: the current state does not change; the backup appears in the **Versions** tab as **From a backup**, where you compare it, restore all of it or chosen items and then publish the course. A backup of another course is loaded with new items, so they are not paired with the items of the course: restoring the whole version replaces the content of the course, chosen items are added as new ones. **Import a backup…** in the **Versions** tab does the same.
  - **Replace the content**: the blocks, topics, lessons, cards, questions, tests, rules and study materials of the backup replace the content of the course. The name, logo and background of the course stay. When the backup is of the same course (the same branch), the items keep their ids and **Publish** sends only the differences to uuCourseKit. A backup of another course gets new items, so **Publish** creates them in uuCourseKit and deletes what the branch had; the pictures from uuCourseKit the backup holds become pictures of the course and are uploaded again on publish. The current state is first saved into `.backups` (`…-before-import.ckbackup`) and as the version **Before restore**. The versions, history and chats of the backup are not taken over. This is how a new course in uuCourseKit becomes a copy of another: create an empty course, link it, replace its content with that of the backup and publish.
    - **Take over the versions, change history and chats of the backup too** (only for a backup of the same course): the whole course is replaced, the graphics, versions, history and chats too. The folder and the name of the course stay. The current state is saved first as a backup in the hidden `.backups` folder of the courses folder, and the dialog shows its name afterwards. To undo the replacement, import that backup the same way. While the agent works in the course, a check runs or the course is being published, the replacement is refused.

Versions in the app are local only: uuCourseKit keeps one branch per course and **Publish** sends it the state you have in the app. So you choose which version goes into the course by restoring it in the **Versions** tab and publishing.

You can also load a backup into the open course with **Course → Import a Backup…** (or **Import a backup…** in the course menu in the header).

The app checks that the file is a course backup and is not damaged (a checksum of every file). A damaged backup is not imported.

### A course without a link

A course created from a backup with **Do not link yet** shows **not linked** on the dashboard. You can edit it, check it, see it in the preview, work in it with the agent and export a backup of it. It cannot be downloaded or published: the header shows **Link with uuCourseKit** in place of **Publish**.

**Link with uuCourseKit** (in the header, in the course menu or **Course → Link with uuCourseKit…**) asks for the address of a course and offers the project name from it:

- **The course the content comes from** (the branch of the backup): the link comes back and everything stays as it is. Then download the current state; your unpublished changes are kept.
- **Another course**: the course is downloaded from uuCourseKit, so the course gets its settings, logo and name. The content, rules and study materials go into it as new items and **Publish** creates them in uuCourseKit. When the course in uuCourseKit already has content, the dialog warns that publishing replaces it. The versions, change history and check results belong to the original course, so they are not taken over.

Before linking, the app saves the whole course as a backup into `.backups` (`…-before-link.ckbackup`). When linking fails (for example you are signed out or the address does not lead to a course), the course stays as it was.

## Downloading again

The **Download** button in the header (⇧⌘R) loads the current state of the branch. With local changes you choose whether to **keep** them (only the changes from uuCourseKit are taken, you decide the conflicts) or **overwrite** them. The state before the download is always in the **Before download** version. Details: [Downloading again](02-linking-courses.md#downloading-again).

## Publishing

Publishing sends the local changes to the course branch in uuCourseKit. Open it with **Publish** in the header (its number is the number of local changes), **Course → Publish to uuCourseKit…** (⇧⌘P) or the **Publishing** tab. You must be signed in to Plus4U.

### What will be sent

The app compares three states: the last download, your working state and the branch in uuCourseKit now (*Comparing with uuCourseKit…*). Then it shows groups:

- **New – will be created in uuCourseKit**,
- **Changed – will be saved to uuCourseKit**,
- **Deleted – will be deleted in uuCourseKit**,
- **Conflicts – changed here and in uuCourseKit**,
- **Changes in uuCourseKit – downloaded after publishing** and **Deleted in uuCourseKit**,
- **Warnings** and the list **Operations in uuCourseKit** (the calls in the order they will run). The warnings also name items uuCourseKit will refuse (such as an order under each other with more than 5 items): publishing would stop at them, so fix them first. When publishing stops, the logo is not sent and waits for the next publish, so its message does not hide the error.

**Check again** repeats the comparison. When the course is the same as in uuCourseKit, you see only *Everything is published* with the time of the last comparison, and the Publish button is hidden.

Under the header it says which branch you publish to (the tooltip shows the branch and course IDs). The **All changes (N)** / **Pick…** switch decides what is sent. Next to it is the **Unchanged too (send again)** option. The switch and the option are always at the same place at the top, also when everything is published.

### Pick what to publish

With **Pick…** on, the tree of the changes appears: blocks › topics › lessons › cards and questions, then tests and the course settings. Ticking a block, topic or lesson picks everything under it. What the picked changes need is added by itself and listed under the tree (*Published too, because the picked changes need it: …*), e.g. the new lesson of a new question or the lesson a new question is added to. References to new items you did not pick are not sent to uuCourseKit yet. After the publish the course is downloaded again and the changes you did not pick stay unpublished. Every conflict must be decided, also those outside the pick.

### Publish everything

With **Unchanged too (send again)** on, every block, lesson, card, question and test goes to uuCourseKit again, unchanged ones too. Changes made only in uuCourseKit are not overwritten. Topics go only when they changed: uuCourseKit unlinks the picture of a topic from every update that comes without it, so Studio sends the picture with each update of a topic, and each such upload adds a file to the attachments of the topic. Together with **Pick…** it sends only the picked items again, even unchanged ones: turn on **Unchanged too**, switch to **Pick…** and tick in the tree what to publish again.

### The unified look

When some cards or questions do not have the unified look (made earlier or downloaded from uuCourseKit), a **Course upkeep** card with their number appears at the top of **Check › Report**. Its **Unify the look** button wraps the texts of the whole course in `Uu5Bricks.Section` with `Uu5RichTextBricks.Block`: card task 28 px bold centred, solution 15 px; question task 18–24 px by its length centred, answers 15 px. Gap questions (T01, T09) and texts with their own section stay as they are. New and edited cards and questions get this look automatically. **Undo** takes it back.

### Course logo on publish

Unpublished edits of the [course logo](10-graphics.md#course-logo) show up in the publish preview as a **Course logo** row. With **Pick…** you tick it like the other items. Publishing sends only the changed fields and then generates and uploads the picture for sharing and the icon (a picture uuCourseKit has of its own is left alone). At the end it downloads the logo again. If you may not change the visual settings, the app reports it separately, the content of the course is published anyway and the logo edits stay for the next try.

On **Download** the logo settings are fetched again and your local edits stay. A field you changed both here and in uuCourseKit is reported with a conflict message; your edit applies until you discard it.

### Conflicts

A conflict is an item changed both here and in uuCourseKit since the last download. For each, choose **What applies**: **Mine** or **From uuCourseKit** (for an item deleted in uuCourseKit also **Restore mine** or **Delete**). The buttons in the head of the group decide all of them at once: **All mine** / **All from uuCourseKit**, **Restore all mine** / **Delete all**. You cannot publish until the conflicts are resolved. Your version is also kept in the **Before publishing** version.

### Publishing itself

1. Click **Publish**.
2. The confirmation says how many operations will be written to the branch (new, changed, deleted). **Deletions in uuCourseKit cannot be undone.** The [shared data](08-check-and-review.md) (rules, materials, check results) go to the branch attachments with the publish.
3. After you confirm, the app saves the **Before publishing** version, runs the operations one after another (*Publishing…*) and finally downloads the course again (*Downloading the result from uuCourseKit…*).

The operations run in the right order: parents before children, tests after lessons and questions, and a new checkpoint is linked to its block as soon as it exists. New topic and answer pictures are uploaded with their items. Items uuCourseKit deletes are closed first and then deleted.

### When publishing stops

If an operation fails, publishing stops (*Publishing stopped*) and shows how many operations completed and where the error happened. Created items already have their uuCourseKit ids, so publishing again picks up where it stopped: the items it managed to create are only updated and put in place (not created again); review marks, Check findings and comments move to the new ids. Publishing keeps running when you switch to another tab; when you come back you see its progress, and a second publish of the same course cannot start meanwhile. The state before publishing is in **Versions**.

## Changes in the course

**Changes in the course** show only what changed, item by item in the order of the course. For each change you see how the student sees it, **what changed** (the old value struck through, the new one in green) and the open findings of the check on the item. Open them:

- with the **local changes: N** link in the course header or the **Changes to review** card in the Report (Check tab),
- after a download from uuCourseKit with **Review them** in the message, with **from the server: N changes** in the branch line or with the **What came from the server** row in the Report,
- in **Versions**, in the comparison of a version, with **Review the changes**.

At the top you pick which changes: **Unpublished changes**, **What came from the server**, **Taken over from a colleague** or **Since a version**. The arrows (or **Next**) move between changes. You can comment on a change, open it in the editor or **put it back** (the previous state stays in Versions). The review of the content is done on the Check tab and in the preview.

The changes from the server are already in the course: nothing is published or confirmed with them. Once you have gone through them, click **Acknowledge** (in the changes window or in the Report). The link in the branch line and the row in the Report disappear; the list stays in the changes window under **What came from the server**. The next download that brings changes offers them again.

## Handing changes over to a colleague

When you cannot publish the changes yourself, choose **Hand over** on the **Publish** tab, write a note and **Upload the changes to the branch**. The changes (cards, questions, structure, new pictures) go to the attachments of the branch in uuCourseKit with the comments and review marks; nothing is written into the course.

When the colleague opens the course they are offered **Take over**. They see what is taken over, what they already have the same and where the **conflicts** are (they changed the item too) – for those they pick **Mine** or **Theirs**. A version “Before taking changes” is saved first. Then they review the changes (**Taken over from a colleague**) and publish. You then see that they published your changes, and you download the course.

## Open the course in uuCourseKit

**Course → Open in uuCourseKit** (or in the course switcher menu) opens the linked course branch in the browser.
