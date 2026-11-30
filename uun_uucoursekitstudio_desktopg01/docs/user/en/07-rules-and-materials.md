# 7. Rules and study materials

## Rules

Rules tell the agent how to build the course: audience, language and tone, structure, cards, question types, picture style… They are plain Markdown files:

- **course rules**: `rules.md` in the course folder, rules `R-001`, `R-002`…,
- **rules for all courses**: `GLOBAL_RULES.md` in the projects folder, rules `G-001`…

The agent gets both with every message. Rules that follow from your requests (“always give questions feedback”) it records itself.

### Where to find the rules

- **Course rules** at the top of the course tree, or **Course → Rules…** (⌥⌘R),
- **File → Rules for All Courses…** (opens even with no course open).

The **Which rules** switch picks **This course** or **All courses**.

### Editing rules

Rules are grouped in sections: **General**, **Course structure**, **Knowledge cards**, **Questions**, **Language and style**, sections of single lessons (**Lesson: …**) and possibly **Grafika** (the picture style).

- Edit the text of a rule in place; it is saved at once. The bin icon deletes a rule.
- Write a new rule into **New rule, then Enter…** at the bottom, with a **Section**.
- **Show Markdown** shows the whole file for free editing; save it with **Save** or ⌘S. **Show rules** goes back.

### Rules from a guide

**From a guide…** creates rules from an existing manual or style guide: paste a link to a uuBookKit book, a uuManagementKit document or a web page (**Load**), or pick an md, txt, docx or html file (**Choose file…** or drag it in). The guide is downloaded into the study materials of the course and the agent proposes rules in a new conversation. A **Proposed rules** card appears in the chat: untick what you do not want and click **Record rules**. Ask for changes to the proposal in the chat; **Discard** drops it.

### Sharing rules

- **Export…** saves the rules into a zip to send to another author.
- **Import…** (or dropping a zip or .md on the dialog) shows what the file holds. Choose **Where** (All courses, This course) and **How**: **Add the missing ones** (rules you already have are skipped, new ones get your numbering) or **Replace mine** (the previous version is not kept; export first).

## Study materials

Materials are what the agent builds the course from: files and links. Find them on the **Materials** tab or under **Study materials** in the course menu.

### Adding a material

- **Files** (md, txt, html, docx): drag them onto the **Drag files here** tile, or click it and choose from disk. The file is copied into the project and its text is extracted.
- **Links**: paste an address into **Paste a link** and press Enter (**Add link**). The app recognises what the link is:
  - a **uuBookKit book** or **uuManagementKit document**: first pick the pages and subpages to download (ticking a page includes its subpages; **Find a page…**), then an offline copy of the text is downloaded with your Plus4U sign-in,
  - a **web page**: its text is downloaded.
- You can also paste an address with ⌘V anywhere on the tab outside a text field.
- Files dropped into the agent's chat are added to the materials too.

PDF files cannot be added yet.

### Working with materials

The list has two parts: **In the project (offline)** and **Links (online)**. Each material has actions:

- **View**: the text the agent reads, with **Search the text** and the way to the original (**Open online**, **Open file**, **Show in folder**),
- **Download offline** / **Update the offline copy**: downloads or refreshes the text of a document (with progress *Downloading 3/40…*),
- **Remove**: removes the material from the project (for a file, its copy too); the course content does not change.

The agent reads materials part by part, searches them, and can work with uuBookKit books and uuManagementKit documents directly.

### Lesson coverage by materials

The **Lesson coverage by materials** table shows which lesson is based on which material; tick a box to set it. Lessons without a material are highlighted. The agent records coverage itself when it builds a lesson from materials. The coverage also feeds the [coverage map of tests](05-tests.md#what-the-tests-examine) and the **Materials** tile in Overview.

For a material with chapters (a uuBookKit book, a file with `##` headings) the table shows the columns of its **first-level chapters** beside the material column; the arrow in the header hides or shows them. The number in a cell says how many sections of the chapter the lesson teaches (hover to see which); a grey cell means the lesson has not been checked yet. The **Chapter coverage** row at the bottom shows what percentage of the chapter's sections at least one lesson teaches. The chapter columns are filled by the coverage check (the **Check coverage** button above the table) and cannot be ticked by hand.
