# 9. States

Every block, topic, lesson, card, question and test has a state in uuCourseKit. The state says where the content is on its way from preparation to students.

## States and their colours

| State | Meaning |
| --- | --- |
| **New** | an item without a state yet (initial) |
| **In preparation** | the author is working on it |
| **In review** | waiting to be checked |
| **Published** | done, students see it |
| **Passive** | retired but kept |
| **Closed** | a closed item (uuCourseKit deletes only closed items) |

The coloured dot of an item in the tree shows its state. A change of state is local only, undone with ⌘Z, and reaches uuCourseKit when you publish.

## Changing the state of one item

- The **State** field in the item's editor.
- A **right click** on the item in the tree: pick a state, then **Only this item**, or **With its content (N)** to give the state to everything under it as well (for a block its topics, lessons, cards and questions).

## The States tab

The **States** tab shows how far the course is: how many **lessons**, **cards**, **questions** and **tests** are in each state. It offers three workflow steps in one click:

- **Send all in preparation to review (N)**: blocks, topics, lessons, cards, questions and tests in preparation (and new ones) go to review,
- **Mark what you reviewed as published (N)**: the cards, questions and lessons you marked OK in the [preview](08-check-and-review.md#preview-and-review),
- **Mark everything in review as published (N)**.

“Publish” here means setting the state *Published*; the change is sent to uuCourseKit when you [publish](11-versions-and-publishing.md#publishing).

### Changes in bulk

Under the steps is the course structure with a bar of states for each lesson, topic and block, and the list of tests.

1. **Show** limits the list to one state (**All** shows everything); **Lesson items** expands the cards and questions of the lessons.
2. Tick the rows you want to change. Ticking a topic ticks its lessons.
3. In the **Set state of selected** bar (*N selected*) pick the state. **with content** changes everything under the selected blocks, topics and lessons too.
4. **Clear selection** clears it.

Reviewed items carry a **reviewed** tag in the list; **Open** on a row opens its editor.

## States in Overview

The **Overview** tab has the chart **States of cards and questions** with the numbers in each state.
