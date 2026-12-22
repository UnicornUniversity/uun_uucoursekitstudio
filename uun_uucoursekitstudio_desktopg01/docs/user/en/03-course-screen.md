# 3. The course screen

The course screen has three parts: the **agent** on the left (the chat, see [The agent](06-agent.md)), the **course tree** in the middle and the **content** with its tabs on the right. At the top is the header with the course switcher and the main actions.

## The header

- **Course menu** (name ▾): at the top the full name of the course and when it was downloaded; then **Course settings**, **Course rules** (with their number), **Study materials** (with their number), **Versions**, **Export a backup…** and **Import a backup…**; under **uuCourseKit** **Download again** (⇧⌘R, for a course without a link **Link with uuCourseKit…**) and **Open in uuCourseKit**; under **Switch course** the other linked courses; at the bottom **All courses** (⇧⌘D) and **Add a course**.
- **Plan to approve**: appears when the agent proposed a plan and is waiting for you. A click opens it ([Plans](06-agent.md#plans)).
- **Agent**: shows a hidden chat (⇧⌘L).
- **Preview**: the course as a student sees it, and the review (⌥⌘V, see [Preview and review](08-check-and-review.md#preview-and-review)).
- **Download**: loads the current state from uuCourseKit (⇧⌘R); with local changes it asks whether to keep or overwrite them ([Downloading again](02-linking-courses.md#downloading-again)). The number on the button is the number of changes in uuCourseKit since the last download.
- **Publish**: opens the Publishing tab; the number on the button is the number of local changes (⇧⌘P). Before the first download **Download course** is in its place.
- The Plus4U **account button**.

Under the header is a line with the branch (`branch <bid> · open in uuCourseKit ↗ · downloaded <when> · N new changes in uuCourseKit · local changes: N`); clicking **downloaded …** downloads the course, the link opens the course with this branch in the browser and, for a course in several languages, the **Editing language** switch.

## The editing language

A course can have several languages (e.g. `cs` and `en`). The language switch above the tabs on the right sets the language in which you edit texts: all editors, the tree, the preview and the agent work with it. The other languages don't change. The switch is shown only when the course has more than one language (they are set in the [course settings](04-editing-content.md#course-settings)).

The editing language is not the app language. The language of menus and dialogs (Czech or English) is set in [Settings](12-settings-and-updates.md#settings).

## The course tree

The tree shows the course in the order of uuCourseKit:

- **Course settings** and **Course rules** at the top,
- the **Structure** section: blocks → topics → lessons. A block has a **CP ✓** tag (it has a checkpoint) or **CP –** (it has none). A lesson shows the number of its items; an expanded lesson shows its cards (**KC**) and questions (**T01**–**T09**), hidden questions have a crossed-out eye icon,
- **Add block** under the structure,
- the **Tests** section with the list of tests (kind, name, the block of a checkpoint, **!** for a test with errors in its settings) and the **Add test** button.

Click the **Structure** and **Tests** headings to collapse and expand them (the app remembers it). **Walk-through** next to Structure opens the course from start to end: the blocks, their checkpoints in between and the final test at the end; a missing checkpoint or final test can be created right there. **List** next to Tests opens the Tests tab. Blocks, topics and lessons expand with their arrow (or the → and ← keys). The coloured dot of an item shows its [state](09-states.md); a **right click** changes it. A 💬 icon means you wrote a comment for the agent on the item.

A click on an item opens its editor in the detail tab.

The switch under the Structure heading narrows the tree: **All**, **Cards** (knowledge cards only) or **Graphics** (cards and questions with a picture or a uuBml diagram). The number shows how many such items the course has. The arrows in the editor head (⌥↑ / ⌥↓) then go only through what the tree shows.

### Pinning and hiding the tree

The pin button in the tree header (**Unpin structure** / **Pin structure**) hides the tree at the left edge. A narrow rail stays there with the icons **Course settings**, **Course rules**, **Course structure** and **Add block**; hovering or clicking the structure icon slides the tree out over the content. In a narrow window (below about 820 points) the tree always works this way and hides again after you pick an item.

## The tabs

| Tab | What it shows |
| --- | --- |
| **Overview** | The numbers of the course, content by topic, question types, states, tests and the coverage map of lessons by tests. |
| **Structure** | At the top the course from start to end (blocks, their checkpoints and the final test), below it an overview of blocks, topics and lesson cards, where you comment on anything for the agent. |
| *the open item* | An item picked in the tree (**Course settings**, **Course rules**, a block, topic, lesson, card, question, test) opens as a page of its own: no tab is highlighted then, the item is highlighted in the tree, and a tab takes you back. Above a block, topic, lesson and their items is the path (block › topic › lesson); its steps open the item above. **Publishing** (the Publish button, which then stays highlighted) opens the same way. The head of an editor has the tools of the item on the right (add, move ↑↓, delete) and the state of the changes: **✓ Saved**, or **Discard** and **Save**. |
| **Materials** | Study materials and their coverage of lessons ([Rules and study materials](07-rules-and-materials.md)). |
| **Tests** | Where the tests of the course belong, what they examine, problems of the tests ([Tests](05-tests.md)). |
| **Graphics** | Topic pictures and pictures in questions ([Graphics](10-graphics.md)). |
| **Check** | Fact review, persona test, test coverage ([Check and review](08-check-and-review.md)). |
| **States** | How much content is in which state, workflow steps, changes in bulk ([States](09-states.md)). |

The tabs follow the work on a course: the overview and the structure (what the course is made of), the inputs (materials), the rest of the content (tests, graphics), and last the check and the states before publishing. Before the course is downloaded only Overview and Materials show; the others appear once it is downloaded. A badge on a tab shows a number: the number of items on Materials and Tests, 💬 the number of comments for the agent on Structure, and in orange the number of open findings on Check.

## Overview

**Overview** is the default tab. At the top are four tiles: **Content** (lessons, cards, questions with the hidden ones, blocks; a click opens the question browser), **Tests** (how many lessons no test examines; a click opens the Tests tab), **Materials** (how many lessons have no material) and **Review** (the share of cards and questions reviewed by an author, how many lessons the agent checked and how many findings are open; a click opens Check).

Below them:

- **Content by topic**: a bar for each topic (cards, visible and hidden questions); a click opens the topic. **Show hidden questions** opens the browser with hidden questions only.
- **Question types**: how many questions of each type. A click on a type opens the **question browser**: the questions in the order of the course and the selected one as a student sees it, with the correct answer. Browse with ↑↓; **Edit** opens the editor.
- **States of cards and questions**.
- **Tests of the course**: each test with its limit, pass threshold and the expected number of questions from each topic. A warning tells when part of a test has no questions to draw from.
- a link to the lessons × tests table in the [Tests](05-tests.md#what-the-tests-examine) tab.
- A summary of the course: structure, content, languages, structure type, authors, branch and the data model check.

## Structure and comments for the agent

The **Structure** tab draws the course as blocks, topics and a grid of lesson cards with their cards and questions. Use the bubble next to a block, topic, lesson, card or question to write what should change there (Enter saves). The comments:

- go to the agent with your **next message** in the chat,
- or right away with **Apply comments** (the agent edits the course directly) and **Plan changes** (the agent proposes a plan first).

The names on the cards are links to the editors.
