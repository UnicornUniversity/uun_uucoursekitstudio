# 4. Editing content

Everything the agent can create you can edit yourself too. Click an item in the course tree to open its editor.

## How the editors work

- An editor edits a **draft** and saves it as a whole: **Save (⌘S)**. **Discard changes** returns to the saved state.
- You edit texts in the [editing language](03-course-screen.md#the-editing-language). **Other languages** next to a field shows what the other languages hold.
- When an item does not match the uuCourseKit data model, the editor shows an error at the field (*Doesn’t match the uuCourseKit data model*). The item is still saved as a draft; it can be published once fixed.
- Every saved change, move and delete is undone with **⌘Z** outside a text field ([Undo](11-versions-and-publishing.md#undo)).
- A saved change lives on your computer only; it reaches uuCourseKit when you [publish](11-versions-and-publishing.md#publishing).

### Formatted texts

Longer texts (tasks, solutions, descriptions) are uu5strings, the content format of uuCourseKit. The field has three views:

- **Visual**: the section editor of uuCourseKit. It shows the whole text with its components (sections, a uuBml diagram, a code sample, a picture). A click on a block of text edits it in place with a formatting toolbar (font size, bold, lists, links, code),
- **Source**: the uu5string source next to a live preview,
- **Preview**: the text as uuCourseKit shows it.

The section editor hands over the edit of a block once you click elsewhere. Saving (⌘S), switching the view and going to another item or tab finish the edits first, so nothing is lost. Picking a new component (**Choose component**) needs a sign-in to uuCourseKit and does not work in Studio yet: insert a picture or a diagram with the buttons above the field, other components in the **Source** view. The task of a gap question (T01, T09) and the sources of the course keep a simpler text editor; the **</>** button in the corner of the preview (shown on hover) reveals its uu5string. The agent draws uuBml diagrams itself: it writes them as Mermaid and Studio lays them out and puts them into the text. A toolbar button inserts an **empty uuBml diagram** and **Edit diagram** opens the diagram editor over the whole window. A diagram saved in its editor (**Save & Close** or **Edit diagram**) saves the whole card or question at once, so you need not press **Save** above it. Edits of the text you still save yourself. Short texts (answers) have an inline editor with **Edit source** / **Edit visually**.

**Picture** on the toolbar inserts a picture from a file (PNG, JPEG, GIF, WebP, SVG up to 10 MB) as `Uu5ImagingBricks.Image`, the way uuCourseKit inserts it. Until you publish it stays in the course (`assets/…`); publishing uploads it into the attachments of the card, question or lesson in uuCourseKit and rewrites its address in the text. Pictures already in uuCourseKit show in the preview (downloaded with your sign-in). Answers have buttons for a picture and a uuBml diagram next to the editor. Pictures in the texts of the course settings are not uploaded: the course has no attachments of its own.

## Course settings

**Course settings** (at the top of the tree) hold: **Course name**, **Title**, **Description**, **Introduction**, **Course languages** (1–10 languages the content can be translated into), **Published languages** (the ones students see), **Primary language**, **Structure type** (Closed, Open, With shortcuts), practice settings (**Questions in practice**, **Practice duration (s)**), the thresholds **Minimum to pass (%)**, **Minimum for full stars (%)**, **Number of stars**, the texts before a lesson and before tests, and the authors (**Lead authors**, **Other authors**, **Technology authors**). Add an author with **Add author** and search Plus4U People (the name and uuIdentity are filled in). The settings also show **Tests of the course** (see [Tests](05-tests.md)).

**Sources** are the literature and links the course draws on; in uuCourseKit they are in *Content settings → Sources*. They are one text for all languages of the course. They are downloaded with the course and published with the other changes (into one section of the Sources; other sections that were there go to the trash). Fill them in by hand, or ask the agent to compile them from the study materials of the course.

## Blocks and topics

The editor of a block or topic has **Name**, **Description** and **State** and the buttons **Add topic** (block), **Add lesson** (topic), **Move up**, **Move down** and **Delete**. A block has a slot for the **Checkpoint of the block** (the test at the end of the block): it opens the existing one or offers **Create checkpoint**. A topic has a **Topic picture** (see [Graphics](10-graphics.md)).

Add a new block with **Add block** in the tree. Deleting a block or topic deletes everything under it too, including cards and questions no other lesson uses. Undo it with ⌘Z or from a version.

## Lessons

The lesson editor starts with **Lesson content**: the cards and questions in the order the student goes through them.

- **Add** ▾ offers **Card** (a knowledge card: a task and solution to remember) or a **Question** of one of the types T01–T09.
- Each item has **Up**, **Down**, **Edit** and removal. An item tagged **shared** is also in another lesson or test: **Remove from lesson (stays in the others)**. Otherwise you choose **Remove from lesson** or **Remove from lesson and delete**. The **needs fixing** tag marks an item that does not match the data model.

Below the content are the fields of the lesson: **Name**, **Description**, **Text at the start of the lesson**, **Study material (link)**, **Minimum to pass (%)**, **Minimum for full stars (%)** and **State**.

## Knowledge cards

A card has a **Name**, **Task (front)**, **Solution (back)**, **Study material (link)** and **State**. The student sees the front, flips the card and reads the back.

The head of the editor is the same for every item: the path to the item at the top, then its kind and name with the save state on the right, then the tools of the item. For a card or question the navigation sits right of the path: **Previous item** (⌥↑), the position (e.g. 3 / 10), which opens the list of items when clicked, and **Next item** (⌥↓). With a filter on, its chip is in front of the arrows. The arrows go through what the course tree shows: without a filter, the items of the lesson. The filter above the structure in the tree (**All**, **Cards**, **Graphics**) leaves only the cards, or the cards and questions with a picture or a uuBml diagram (picture answers of T04 and T05 included), in the tree, and the arrows then go through them across the whole course – so you can go through just the cards, or check the graphics one after another. The number at a filter tells how many such items the course has. The filter is remembered. The second-to-last step of the path in the head leads back to the lesson. Unsaved changes are saved as you move or leave. **Preview** shows how a student will see the item (unsaved changes included); you can **Try as a student** and **Check** the answer.

**Comment** opens a comment for the agent under the head (as in the course preview, with quick picks like *Wrong correct answer* or *Unclear wording*). The editors of a lesson, topic and block have the same button. Enter saves it; it goes to the agent with your next chat message, and the course tree shows 💬 next to the item.

## Questions

| Type | Name | What the student does |
| --- | --- | --- |
| T01 | Fill in the gap | fills a gap by choosing from options |
| T02 | One correct answer | chooses one answer |
| T03 | Multiple correct answers | checks all correct answers |
| T04 | One correct picture | chooses one picture |
| T05 | Multiple correct pictures | chooses several pictures |
| T06 | Pairs / triples | matches pairs or triples |
| T07 | Ordering | puts items in order |
| T08 | True / false | decides whether the statement is true |
| T09 | Multiple gaps | fills several gaps in the text |

Every question has a **Name**, **Instruction**, **Task**, **Answers**, **Feedback – correct**, **Feedback – wrong**, **Feedback in the result**, **Study material (link)**, **Time limit (s)** and **State**. The answers depend on the type:

- T01: write `$1` in place of the gap in the task; the first option is correct. T09: mark the gaps `$1`, `$2` …; the first option of each gap is correct.
- T02, T03: a list of answers with a **Correct** mark; T03 also has **Answers in one column** and **Answer required**.
- T04, T05: pictures as answers, each separately for each language. **Choose picture** from disk or **Generate** from a description (OpenAI, see [Graphics](10-graphics.md)). New pictures are uploaded to uuCourseKit on publish.
- T06: **Pairs** or **Triples**; each row is a correct group, shuffled only within columns.
- T07: the order in the list is the correct order; **Horizontal** (e.g. building a sentence) and **Item labels**. uuCourseKit takes at most 5 items under each other and up to 10 side by side. More items under each other show as an error in the editor.
- T08: **True** / **False** and **Answer style** (Text, Icons, Emoticons).

You can also insert a uuBml diagram into the task.

### Hidden questions

Tick **Hidden question (tests only)** to hide a question from students in the lesson; they get it only in a test with a [share of hidden questions](05-tests.md#lesson-ranges). In the tree it has a crossed-out eye icon. Hidden questions suit exams, so students don't get questions they know from the lessons. **Competition question** is another flag of uuCourseKit.

## States of items

Every block, topic, lesson, card, question and test has a state (the **State** field in the editor, a right click in the tree). More in [States](09-states.md).
