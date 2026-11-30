# 11. Versions and publishing

## Undo

**⌘Z** outside a text field (or **Edit → Undo**) undoes your last change of the course: an editor save, a move, a delete, a change of state, an accepted fix from the check. **⇧⌘Z** (**Edit → Redo**) redoes it. The app always says what it undid (*Undone: …*).

- In a text field ⌘Z undoes the typing, not the changes of the course.
- The history belongs to the open course while the app runs.
- When the agent or a new download has changed the same items meanwhile, undo stops instead of overwriting their changes. Use [versions](#versions) then.

## Versions

The **Versions** tab (or **Course → Versions**) lists saved versions of the whole course. Versions are created:

| Kind | When |
| --- | --- |
| **Download from uuCourseKit** | after every download of the course |
| **Before download** | before a download that overwrites local changes |
| **Before publishing** | before every publish |
| **Before restore** | before restoring items from a version |
| **Manual version** | when you save one yourself |

Save a manual version at the top: write a **Version description** (e.g. *Before editing lesson 3*) and click **Save version**. It is useful before a bigger task for the agent.

Each version shows its numbers of lessons, cards and questions and a **Compare with current** button. The comparison lists items **changed**, **only in the version** and **only in the current state**, with the changed fields. Tick the items to bring back and click **Restore selected from this version**. The items are replaced with their state from the version; items not in the version are removed. The current state is saved first as the **Before restore** version, so a restore can be undone too.

## Downloading again

**Course → Pull from uuCourseKit** (⇧⌘R) loads the current state of the branch and **overwrites** the working state. Local changes are then in the **Before download** version. So publish changes not sent yet first, or restore them from the version after the download.

## Publishing

Publishing sends the local changes to the course branch in uuCourseKit. Open it with **Publish** in the header (its number is the number of local changes), **Course → Publish to uuCourseKit…** (⇧⌘P) or the **Publishing** tab. You must be signed in to Plus4U.

### What will be sent

The app compares three states: the last download, your working state and the branch in uuCourseKit now (*Comparing with uuCourseKit…*). Then it shows groups:

- **New – will be created in uuCourseKit**,
- **Changed – will be saved to uuCourseKit**,
- **Deleted – will be deleted in uuCourseKit**,
- **Conflicts – changed here and in uuCourseKit**,
- **Changes in uuCourseKit – downloaded after publishing** and **Deleted in uuCourseKit**,
- **Warnings** and the list **Operations in uuCourseKit** (the calls in the order they will run).

**Check again** repeats the comparison. When the course is the same as in uuCourseKit, you see *The course is the same as in uuCourseKit. Nothing to publish.*

### Conflicts

A conflict is an item changed both here and in uuCourseKit since the last download. For each, choose **Which version applies**: **Mine** or **From uuCourseKit** (for an item deleted in uuCourseKit also **Restore mine** or **Delete**). You cannot publish until the conflicts are resolved. Your version is also kept in the **Before publishing** version.

### Publishing itself

1. Click **Publish**.
2. The confirmation says how many operations will be written to the branch (new, changed, deleted). **Deletions in uuCourseKit cannot be undone.**
3. After you confirm, the app saves the **Before publishing** version, runs the operations one after another (*Publishing…*) and finally downloads the course again (*Downloading the result from uuCourseKit…*).

The operations run in the right order: parents before children, tests after lessons and questions, and a new checkpoint is linked to its block as soon as it exists. New topic and answer pictures are uploaded with their items. Items uuCourseKit deletes are closed first and then deleted.

### When publishing stops

If an operation fails, publishing stops (*Publishing stopped*) and shows how many operations completed and where the error happened. Created items already have their uuCourseKit ids, so publishing again picks up where it stopped. The state before publishing is in **Versions**.

## Open the course in uuCourseKit

**Course → Open in uuCourseKit** (or in the course switcher menu) opens the linked course branch in the browser.
