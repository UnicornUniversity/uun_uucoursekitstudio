# 5. Tests

## Kinds of tests

uuCourseKit knows a test by its category, its hiding and where the course points to it. The app names the usual combinations, so you pick a kind and get sensible settings:

| Kind | Where | Note |
| --- | --- | --- |
| **Checkpoint** | the test at the end of a block, shown in the course menu | at most one per block |
| **Final test** | the final test of the whole course | at most one per course |
| **Trial test** | a practice test among the trial tests | there can be several |
| **Exam** | a test with a **limit per test** (one time limit for the whole test, e.g. a certification exam) outside the course menu and the trial tests | a new exam is hidden (students reach it by its link) and has a share of hidden questions |
| **Other test** | a test with a limit per question, another category (prerequisite, placement…) | kept as it is |

## Adding a test

You add a test in several ways:

- in the course tree with **Add test** ▾ under the Tests section,
- on the **Tests** tab with **Add test** ▾ or the button of an empty slot (**Create checkpoint**, **Create final test**, **Create exam**),
- in the block editor (**Checkpoint of the block**),
- by asking the agent.

The **Add test** menu shows only what can be created: a **Block checkpoint** for blocks without one, the **Final test** only when the course has none, and always **Exam** and **Trial test**.

A new test starts with presets by its kind:

| Kind | Time limit | Questions | Duration | Pass | Excellent | Hidden questions |
| --- | --- | --- | --- | --- | --- | --- |
| Checkpoint | limit per test | 20 | 40 min | 60 % | 90 % | 0 % |
| Final test | limit per test | 30 | 60 min | 60 % | 90 % | 0 % |
| Trial test | limit per test | 20 | 40 min | 60 % | 90 % | 0 % |
| Exam | limit per test | up to 30 | 15 min | 1 % | 90 % | 30 % |

All start with 30 % of questions picked from those answered wrong before; the exam is hidden and shuffles questions between ranges.

## The test editor

Open a test in the tree or on the Tests tab. The editor holds:

- **Kind of test** (for a checkpoint also its **Block**), **Name**, **Description**, **Category**,
- **Time limit of the test**: **Limit per test** (the default; one time limit for the whole test, the number of questions is the most a student gets) or **Limit per question** (each question has its own time limit, the max duration of the test is an upper bound); **Number of questions** and **Max duration of the test (min)**,
- **Share of previously wrong answers (%)**, **Minimum to pass (%)**, **Minimum for excellent (%)**,
- **Show the test among the trial tests** (off: the test is neither in the course menu nor among the trial tests, students reach it by its link only; not offered for a checkpoint and the final test, which are always in the course menu), **Show answers after the test**, **Shuffle questions between ranges**, **Evaluate ranges separately** (each range has its own minimum to pass),
- **Questions of the test – lesson ranges (1–10)**,
- **Delete test** (the test is unlinked from its block or course and deleted; undo with ⌘Z).

## Lesson ranges

A **range** is a continuous run of lessons of the course (**From lesson**, **To lesson**). **Share of test (%)** says what percentage of the test's questions come from it; the shares of all ranges must make 100 % (**Sum of shares** shows it). **Hidden questions (%)** sets what percentage of the range's questions are hidden.

Each range shows how many lessons it holds and how many questions the test takes from it, and the **visible** and **hidden** indicators as *needed / available*. Red means there are not enough questions; amber means fewer than twice as many (a student who repeats the test sees the same questions).

You can also set:

- **Shuffle questions** in the range,
- **Mandatory questions** (up to 10) the test always gives,
- **Selected questions (only these)** (up to 10), when the range should take only certain questions,
- with **Evaluate ranges separately** also the range's **Minimum to pass** and **Minimum for excellent**.

**Add range** adds another one (up to 10), **Split by topics** splits the lessons of the test into ranges by topics with shares by the number of questions.

## Checks of tests

The app checks the tests continuously. Errors and warnings are shown with the test (**!** in the tree, a tag with the number of errors and warnings on the Tests tab) and in the editor. Among others it checks that:

- the test has a range and the shares make 100 %,
- the score for excellent is not below the score to pass, the duration or the number of questions is set,
- a range has a start and an end, does not start after its end, a checkpoint does not reach outside the lessons of its block,
- a range has enough visible and hidden questions,
- a picked question is in the course and inside the lessons of its range,
- an exam uses hidden questions,
- the time limits of the questions together fit into the duration of the test.

For the whole course it reports a block without a checkpoint, a course without a final test and hidden questions that no test can show.

## The Tests tab

The **Tests** tab shows where the tests of the course belong: each block with its checkpoint (or **no checkpoint**), **Final test of the course**, **Exam** (optional), trial and other tests. Each test has a summary (e.g. *20 questions · 40 min · pass 60 %*) and its check (**OK**, the number of errors or warnings). A click opens the editor.

## What the tests examine

The table **What the tests examine: lessons × tests** (on the Tests tab, and in Overview as the coverage map) has the lessons by topic in its rows and the tests in its columns. A cell is an estimate of what share of the test's questions comes from the lesson (a range is split over its lessons by their questions). Other columns show the lesson's materials, its visible and hidden questions and how many tests examine it. A lesson no test examines is highlighted; the **No pool (lost)** row shows the part of a test that has no questions to draw from.

Switch **Cell colours** between **Share in test**, **Review findings** and **Persona success** (after a [check](08-check-and-review.md)). A click on a test's header shows which study materials the test draws from and what part of its questions come from lessons without material.

Tests reach uuCourseKit when you publish; a new checkpoint is linked to its block as soon as it exists in uuCourseKit.
