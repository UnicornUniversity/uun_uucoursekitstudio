# 8. Check and review

You examine the quality of a course on the **Check** tab (the agent and automatic checks) and in the **preview** (yourself, as a student). The check changes nothing by itself: it proposes changes and you accept or reject them.

## The Check tab

The tab has four parts: **Report**, **Fact review**, **Persona test** and **Test coverage** (the same table as in [Tests](05-tests.md#what-the-tests-examine)).

## Review report

The **Report** shows how far the review of the course is and what is left to do:

- **lessons checked by the agent**: lessons the fact review went through; *Changed since the check* means a card or question of the lesson changed since,
- **items reviewed by an author**: cards and questions you marked as reviewed in the preview,
- **findings**: open, accepted and rejected, with comments,
- **comments on the structure** from the preview and the Structure tab: at the lesson they belong to (filter **With comments**); the bin icon closes one.

Below the summary are the lessons with their state; open a lesson to see its findings. On a finding you can **Edit proposal** (the text of the fix or of the new card before accepting it) and write **comments** for the other authors. **Pass to the agent** attaches the ticked findings (or all open ones) with their comments to the chat. **Select the shown** ticks the open findings of the unfolded lessons; **Not a problem** in the selection bar closes them at once (the **Resolved** filter can reopen them). The agent closes them the same way when you tell it the findings it was passed are fine. **Share › Export to PDF** saves the report as a PDF for an author who does not have this app: the lessons with their result (Passed, To fix, Changed since the check, Not checked) and, lesson by lesson, the comments of the authors and all findings (open and resolved) with the proposed fix and comments. **Copy** and **Save as a file** export the report as Markdown.

The report travels to the other authors with the **Shared data** of the branch. Every publish uploads them, and every download of the course loads them when you have not changed the rules or materials since the last load. Otherwise a strip appears in the course and you decide. The **Shared data** bar in the report appears only when there is something to do (newer data in the branch, or something not uploaded yet). On loading, the findings, comments and review marks **merge** with yours (nothing is lost; for the same finding the later change wins); the rules and materials are taken from the branch. When someone uploaded meanwhile, **Load, merge and upload** does both. The buttons in the bar are **Load from branch** and **Upload to branch**.

A check runs lesson by lesson in the background; you can work elsewhere meanwhile. The card of a running check shows its scope, the progress (*lesson 3 of 12*) and what the agent is doing (*reading the lesson*, *checking on the web*, *recording a finding*…). The round **Stop the check** button ends it after the current step.

## Fact review

The agent goes through each lesson (cards and questions), checks the facts against the study materials and, for disputable claims, the web. It takes one agent request per lesson.

1. Choose the **Scope** (Whole course, a block or a topic) and the **Model**.
2. Optionally turn on **Verify disputable claims on the web (with sources)**.
3. Click **Run fact review**.

Findings have a category (*Not true*, *Outdated*, *Wrong answer key*, *Ambiguous*, *Weak distractor*, *Not taught in the lesson*, *Language and terms*, *Duplicate*…) and a severity (Error, Warning, Info). Filters above the list: **State** (Open, Resolved, All), **Severity** and **Origin** (Fact review, Automatic).

### What to do with a finding

The row of a finding shows the severity, the category (its origin on hover), the item, the number of comments and at most one state: *preparing a fix*, *new proposal*, the resolution, *maybe solved* or *fix proposed*.

A finding with a proposed fix shows what accepting changes: the changed fields (old struck through, new in green) or a new card. Sometimes the agent offers two options: **Add a card, keep the question** and **Change the question like this**; take one, or **Do both**.

- **Accept fix**: writes the fix into the course (undo with ⌘Z).
- **Propose a fix**: for a finding without a proposal, the agent checks only this item and prepares a fix. **Check again** sits right in the “The finding may be solved already” notice of a finding that may be solved already (you have since accepted a fix of a card in the same lesson), even when it has a proposal: the agent judges whether the finding still holds and, if so, prepares a current fix that replaces the old one.
- In the **⋯** menu (more actions): **Edit proposal** (the text of the fix before accepting it), **Edit by hand** (opens the item in the editor), **Discuss with the agent** (attaches the finding to a chat message; you write what you want and send it yourself) and **Comment**.
- **Not a problem** / **Agree, close it** / **Solved, close it**: closes the finding. **Reopen** brings it back.
- For a duplicate question, **Remove this question**.

After you accept a fix, close a finding or remove a question, the next open finding in the list opens by itself, so you can go through the findings one after another.

Findings close themselves when you remove their item from the course. A finding whose item changed since the review is tagged **Item changed**. A **maybe solved** tag warns that you have since accepted a fix of a card in the same lesson.

## Automatic checks

Checks without a model run every time the tab opens and cost nothing. They find, for example:

- a question that copies another one, or has the same task,
- answers with the same text (for T01 and T02 the question then has two correct ones),
- an “all / none of the above” answer,
- a correct answer much longer than the others,
- a T03 question where all answers are correct,
- a short time limit for the length of the text, a question without feedback, a question in no lesson,
- a card without a back, or with a very short one.

## Persona test

A **persona** is a model student: **Persona name**, **What the student knows**, **Goal in the course**, **Target levels (Bloom)** and the target success (**from** and **to** %). Add personas with **Add persona** and save them with **Save personas**.

First comes a **control run without knowledge**: the model may use nothing of the subject, judges each question on its own and says for each answer what it came from: a clue in the wording (an option repeats words of the question, one option is clearly out of place, "always" and "never", grammar, overlapping options), reasoning, or a guess. Only an answer from a clue in the wording counts as guessable; what a student works out by reasoning is no flaw of the question. Then the persona answers blind (without the key) **before studying**, without the lesson's name so it gives nothing away, and **after studying** the lesson's cards; correctness is computed from the key, not by a model. An evaluator rates the cognitive level (Bloom) and the difficulty for the persona (1–5). It takes four agent requests per lesson.

The persona and the control run are played by a language model that knows more about the subject than it pretends. The success before studying is therefore an upper estimate, not the knowledge of a real student. Choose the scope, the **Persona model** and the **Evaluator model** and click **Run persona test**.

Before studying the persona states for each question whether the student knows it; what they do not know counts only as the chance of a blind guess (or fully when the wording gives it away), never by the model's own knowledge. After studying it estimates the chance the student still answers right a few days later, and that is what counts. The results: success per lesson (one bar per lesson: its lighter start is what the persona knew before studying, the solid part what the lesson taught; green on the target band, orange below, blue above; the number shows the shift, e.g. 41 → 72 %), levels and difficulty, and **Simulated tests** (400 draws of questions by the ranges: mean score, passes, excellent, time). Persona findings (*Guessable from wording* – info: the control run answered right and with confidence from a clue in the wording, which the finding names; *Too easy*, *Too hard*, *Level off target*…) are handled like review findings.

## Preview and review

**Preview** in the header (⌥⌘V, **Course → Preview and Review**) shows the course over the whole window as a student meets it in uuCourseKit: the course menu with topic tiles, the lessons of a topic, and a lesson item by item (flip a card, answer and check a question). It opens at what you have selected. In the top right are **Language**, the **View only** / **Review** switch and **Exit preview**. Esc goes one level up (from a lesson to its topic, from a topic to the course menu) and exits from the course menu. Move through a lesson with **Previous** and **Next** (← and →); Space flips a card. **View only** leaves out hidden questions, as the student never meets them in a lesson; **Review** shows them too, marked **Hidden** (a dashed item and a note above the question).

In **Review** mode a panel for the item is shown alongside:

- **✓ OK** marks the item as reviewed and goes to the next one (**R**); **Remove mark** removes the mark,
- **Comment for the agent** on the item, the lesson or the topic (quick picks like *Wrong correct answer*, *Unclear wording*, *Typo / grammar*); comments go to the agent with your next message,
- **Edit** opens the editor, and the preview remembers where you were.

When a reviewed item changes later, it shows **⚠ Changed after review: check again**. The share of reviewed content is on the **Reviewed** tile in Overview, and reviewed items can be published in one step on [States](09-states.md).

The review shows in the course tree too: a reviewed card or question has **✓**, one changed after review **⚠**, and lessons and topics show *reviewed/all* (**✓** when done). The **Continue review** row at the top of the structure opens the preview in **Review** mode at the first item not reviewed (or changed since) from where you last stopped; in a new course it reads **Start review**.

## Tests in the preview

On the course page of the preview each block ends with its **checkpoint** and the course with its **final test** — where a student meets them. A missing test is shown dashed. **Open in the editor** closes the preview and opens the test.

**Try the test** puts the test together by its rules, as uuCourseKit would: the mandatory questions of the test and its ranges, from each range its share of the questions and within it the share of hidden ones, at random and shuffled. The time limit of the test runs (for the whole test, or per question — when it runs out the question counts as unanswered). You answer like a student, without the key and without a second try. At the end you see the score against the pass threshold and, for each question, whether it was right. **Draw again** makes a new run; when the ranges have too few questions, the header says how many are missing.
