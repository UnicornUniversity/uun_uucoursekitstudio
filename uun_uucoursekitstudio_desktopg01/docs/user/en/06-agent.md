# 6. The agent

The agent is your Claude Code (or Codex) with tools for working with the course. It reads the structure, lessons, rules and study materials and creates or edits content through the same tools and the same data model checks as the editors.

The app works without an agent too: when neither Claude Code nor Codex is installed and signed in on the computer, the chat and the buttons that need the agent are hidden (with a link to **Settings** instead). The editors, the preview, tests, automatic checks, the review report, publishing and sharing keep working.

## The chat

The chat is docked to the left of the content and is available once the course is downloaded. **Agent → Show / Hide Agent** (⇧⌘L) hides and shows it. The buttons in the chat header:

- **New conversation** (⇧⌘N): the previous one stays in history,
- **Conversation history**: switch to an older conversation, **Delete conversation** (the course content stays unchanged),
- **Agent plans** (⌥⌘P), see [Plans](#plans),
- **Floating window / docked panel**: the chat as a separate window you move by its header and resize by its edges,
- **Minimize chat**: the floating chat becomes a round bubble.

Write what the agent should do and press Enter (Shift+Enter is a new line). For example:

- *“Propose a course structure based on the study materials.”*
- *“Create lesson content: 3 cards and 6 questions of different types.”*
- *“Translate the selected lesson into Czech.”*

At the end of an answer the agent suggests the **next step**: it appears greyed out in the empty message field (e.g. “Add 6 questions to the lesson   ⇥ Tab”). **Tab** or **→** puts it into the field to edit or send; type something else and it is not used. The conversation remembers the suggestion when you open it again. The agent knows what you have open (a lesson, card, question, test), so “this lesson” or “the selected question” is enough.

While it works, the chat shows what the agent is doing (*Reading a lesson*, *Adding a question*, *Setting a test range*…). **Stop** interrupts it. The tree and the open editor reload by themselves after the agent's changes.

**You can send another message while it works.** Write it and press **Enter**: it joins the queue above the message field and the agent takes it once it is done with its current work. Messages go one by one in the order you sent them; the pencil puts a waiting message back into the field to edit, the cross removes it. A message does not reach into the work in progress; to make the agent stop at once, use **Stop**. After a stop, after an error, or while a proposed plan or rules wait for you, the queue waits and you start it with **Continue**.

## Modes, Eco and the model

Under the message field are the options of this request:

- **Mode**: **Agent** creates and edits the course content directly; **Plan** proposes the structure and content first and changes nothing until you approve the plan.
- **Eco**: the agent thinks less, changes only what you ask for and answers briefly (saves tokens).
- **Model**: the Claude models (Default, Opus, Sonnet, Haiku) and, when Codex is installed, its models.
- **Effort**: the bars next to the model set how hard the model thinks: **Low**, **Medium**, **High**, **Extra high**, **Max** (only the levels the model has). A higher level tends to be more careful, but slower, and uses more tokens. **Default** leaves the level to the settings of Claude Code or Codex. The choice is remembered for each model; with **Eco** on it is always **Low**. A model without levels shows no bars.
- **Subscription limits**: the ring shows the usage of your subscription (like `/usage` in Claude Code); a click shows the limit windows and when they reset. A line under each answer shows the tokens it used.

## Attachments

You can attach to a message:

- **files** (md, docx, pptx, pdf, html, txt): with **Attach files** or by dragging them into the chat. The files are added to the study materials of the course and to the message,
- **study materials**: the **Materials** button in the chat lists the course materials, **Attach** adds one to the message; **Manage materials** opens the Materials tab,
- a **picture** (a screenshot): paste it with ⌘V or drop it (up to 10 MB); the agent looks at it,
- a **link** to a uuBookKit book or a uuManagementKit document in the message: the app offers its pages to download, downloads them with your sign-in and attaches them as a material.

Comments on the structure ([The course screen](03-course-screen.md#structure-and-comments-for-the-agent)), comments from the preview and check findings sent with **Discuss with the agent** go with the message too. You can also **drag a block, topic, lesson, card, question or test into the chat** from the course tree, from the search results above the tree or from the **Structure** tab: it is attached to the message as a *Part of the course*, and you just write what to do with it. Attachments are shown above the message field; the cross removes them.

## Plans

In **Plan** mode the agent answers with a plan: the proposed structure (blocks → topics → lessons → cards and questions), a summary and possibly questions. The plan opens over the whole window:

- **Read**: the structure as a grid of lesson cards. Drag lessons, cards, questions, topics and blocks with the mouse; the bubble adds a comment for the agent.
- **Edit**: an outline with fields: names, lesson goals, item types, what the plan does with each part of the course (keep, new, modify, delete), adding and removing.
- **Summary and questions** are at the top of the plan, above its structure: first the agent's summary (**Edit text**), under it its questions with options (**Other…** for your own answer). **Update plan from answers** sends the answers and the agent revises the plan. The contents on the left jump to both; unanswered questions also show on the **Questions** button in the header.

At the bottom are **Revise** (sends the plan back with your comments and a general note: **Send for revision**), **Discard plan**, **Agent's proposal** (drops your edits) and **Carry out plan**, after edits **Carry out edited plan**. The agent then carries the plan out in Agent mode. Esc or the cross closes the plan.

While a plan waits for approval, the header shows **Plan to approve**. All plans of the course from all conversations (proposals, approved, superseded, discarded) are in **Agent → Agent Plans…** (⌥⌘P).

## What the agent may do and how to undo it

- The agent changes the course files only through its tools, with the same data model checks as the editors. It does not write to uuCourseKit: changes are sent when you [publish](11-versions-and-publishing.md#publishing).
- Rules that follow from your requests are recorded by the agent in the course rules ([Rules](07-rules-and-materials.md#rules)).
- The agent reads and changes the personas of the persona test apart from the rules ([Persona test](08-check-and-review.md#persona-test)). The target group in the rules guides how the agent writes; the persona test reads only the personas. When you change the target group, the agent asks whether the persona should follow.
- Before a bigger task for the agent, save a [manual version](11-versions-and-publishing.md#versions). The agent's changes are undone by restoring items from a version; ⌘Z undoes only your own changes and stops when the agent has changed the same items meanwhile.
