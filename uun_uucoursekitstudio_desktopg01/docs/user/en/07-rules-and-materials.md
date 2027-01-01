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

**From a guide** creates rules from an existing manual or style guide: paste a link to a uuBookKit book, a uuManagementKit document or a web page (**Load**), or pick an md, txt, docx, pptx, pdf or html file (**Choose file** or drag it in). The guide is downloaded into the study materials of the course and the agent proposes rules in a new conversation. A **Proposed rules** card appears in the chat: untick what you do not want and click **Record rules**. Ask for changes to the proposal in the chat; **Discard** drops it.

### Sharing rules

- **Export** saves the rules into a zip to send to another author.
- **Import** (or dropping a zip or .md on the dialog) shows what the file holds. Choose **Where** (All courses, This course) and **How**: **Add the missing ones** (rules you already have are skipped, new ones get your numbering) or **Replace mine** (the previous version is not kept; export first).

## Study materials

Materials are what the agent builds the course from: files and links. Find them on the **Materials** tab or under **Study materials** in the course menu.

### Adding a material

- **Files** (md, txt, html, docx, pptx, pdf): drag them onto the **Drag files here** tile, or click it and choose from disk. The file is copied into the project and its text is extracted.
- **Links**: paste an address into **Paste a link** and press Enter (**Add link**). The app recognises what the link is:
  - a **uuBookKit book** or **uuManagementKit document**: first pick the pages and subpages to download (ticking a page includes its subpages; **Find a page…**), then an offline copy of the text is downloaded with your Plus4U sign-in,
  - a **web page**: its text is downloaded.
- You can also paste an address with ⌘V anywhere on the tab outside a text field.
- Files dropped into the agent's chat are added to the materials too.

### Working with materials

The list has two parts: **In the project (offline)** and **Links (online)**. Each material has actions:

- **View**: the text the agent reads, with **Search the text** and the way to the original (**Open online**, **Open file**, **Show in folder**),
- **Save offline** / **Update the offline copy**: saves or refreshes the text of a document in the project (with progress *Saving 3/40…*),
- **Remove**: removes the material from the project (for a file, its copy too); the course content does not change.

The agent reads materials part by part, searches them, and can work with uuBookKit books and uuManagementKit documents directly.

### Pictures in materials

The agent can **look at pdf, pptx and docx files**, not only read them. This also holds for files you added before the app could do it.

- The agent finds out which slide or page the pictures are on and opens only those it needs. Just write *“look at the scheme on slide 20”* or *“the attached presentation has a scheme of the ecosystem, put it on the back of this card”*.
- **pdf and pptx**: it sees the whole page or slide, so also schemes drawn from lines and shapes. It can take the whole page or slide, one picture or a part of it into the course.
- **docx**: it sees the single pictures and drawings, not whole pages. A Word document has no fixed pages, so the agent goes by the heading and the caption at the picture.
- A picture taken over gets a caption with its source under it (the name of the file and the page or slide), or the caption the rules of the course want. It can go into a card, a question, a text answer and the description of a lesson, topic, block or test. In T04 and T05 questions it becomes the picture of an answer, which has no caption.
- A PDF without text (scanned pages or a scheme alone) can be added too; the agent reads it from the picture. Searching the text and the coverage check find nothing in it, though.
- It is uploaded to uuCourseKit when you publish, like every new picture.

The app draws slides and Word drawings itself, so small things (fonts, line breaks, effects) may differ from PowerPoint and Word. It cannot draw charts inserted from Excel, TIFF pictures and drawings of old versions of Word, and the agent says so. Saving the file as PDF and adding it to the materials helps, or pasting a screenshot into the chat.

### Lesson coverage by materials

The **Lesson coverage by materials** table shows which lesson is based on which material; tick a box to set it. Lessons without a material are highlighted. The agent records coverage itself when it builds a lesson from materials. The coverage also feeds the [coverage map of tests](05-tests.md#what-the-tests-examine) and the **Materials** tile in Overview.

For a material with chapters (a uuBookKit book, a file with `##` headings; in a presentation a chapter is a slide, in a PDF of more pages a page) the table shows the columns of its **first-level chapters** beside the material column; the arrow in the header hides or shows them. The number in a cell says how many sections of the chapter the lesson teaches (hover to see which); a grey cell means the lesson has not been checked yet. The **Chapter coverage** row at the bottom shows what percentage of the chapter's sections at least one lesson teaches. The chapter columns are filled by the coverage check (the **Check coverage** button above the table) and cannot be ticked by hand.
