# 14. Troubleshooting

## The app does not open

macOS says the app is damaged or from an unidentified developer. The builds are not notarized; run once in Terminal:

```bash
xattr -dr com.apple.quarantine "/Applications/uuCourseKit Studio.app"
```

## The agent does not answer or reports an error

- Open **Settings… → Claude Code and plugins → Open…** and check that Claude Code is installed and signed in. **Check again** refreshes the state.
- Install missing plugins with **Install plugins**. Installing from uuCodebase needs SSH access; if it fails, go through **Access to uuCodebase** in the same dialog – it shows which step is missing (git, the SSH key, the server verified, access to the repository) and what to do.
- A used-up subscription shows in the **Subscription limits** ring in the chat; try another model or wait until the limit resets.
- For Codex, sign in with `codex login` in Terminal.
- The agent is stuck: **Stop** and try again, possibly in a **new conversation** (⇧⌘N). Long conversations cost more; **Eco** saves tokens.

## Plus4U

- The account button says the sign-in expired: click it and sign in again.
- **Download course** and **Publish** are disabled: you are not signed in to Plus4U.
- The course name is not loaded when linking: sign in, or type it yourself.
- The course address is refused: it must be a uuCourseKit g02 course with the `?bid=` parameter (copy it from the browser with the course open).

## Changes disappeared after a download

A download from uuCourseKit overwrites the working state. Local changes are in the **Before download** version: on the **Versions** tab compare it with the current state and restore the items you need.

## A change cannot be undone

⌘Z undoes only your changes in the open course while the app runs, and stops when the agent or a download has changed the same items meanwhile. Use [versions](11-versions-and-publishing.md#versions).

## An item does not match the data model

Overview or an editor reports *Doesn’t match the uuCourseKit data model*. The item is saved as a draft; fix the field the editor marks (or ask the agent). Until then it cannot be published.

## Publishing

- **Resolve the conflicts first**: for each conflict choose **Mine** or **From uuCourseKit**.
- **Publishing stopped**: read the error at the operation, fix the cause and publish again; publishing picks up where it stopped.
- The check failed: check your connection and sign-in and click **Check again**.

## Tests report errors

**!** next to a test in the tree, or a tag with errors on the Tests tab: open the test and read its problems. Most often the **Sum of shares** is not 100 % or a range lacks questions; add questions (hidden ones too) or change the ranges ([Tests](05-tests.md#checks-of-tests)).

## Study materials

- Some pages of a book or document failed to load: **Update the offline copy**.
- Only the first 500 pages of a document are downloaded; pick just the pages you need.
- The agent does not see a chart or a picture of a presentation or a document (*not shown*): save the file as PDF in PowerPoint or Word and add it to the materials, or paste a screenshot of it into the chat. See [Pictures in materials](07-rules-and-materials.md#pictures-in-materials).

## Image generation

- *On, but the key is still missing*: enter an API key of the service you picked (OpenAI or Google) in **Settings… → Picture generation**.
- OpenAI or Google reports that the model does not exist: your key has no access to it. Pick another one, or **Another model** and type its name.
- *This computer cannot encrypt the key*: set the `OPENAI_API_KEY` (OpenAI) or `GEMINI_API_KEY` (Google) environment variable and restart the app.
- *Google limit or credit reached*: Google has no free tier for images. Turn on billing of the account in Google AI Studio.
- *cannot draw a transparent background* or *cannot change only a part of a picture*: the Google model you picked cannot do it. Pick `gemini-nano-banana-3`.

## Updates

*The app can’t update itself here*: it runs outside Applications or can’t write there. Move it to Applications. New versions are also on the [releases page](https://github.com/UnicornUniversity/uun_uucoursekitstudio/releases/latest).

## Where the data is

- Courses: `~/Documents/uuCourseKit Studio/<course>` (**File → Show the Course in Finder**).
- Rules for all courses: `GLOBAL_RULES.md` in the projects folder.
- Conversations, versions, the check and the review of a course: the hidden `.studio` folder in the course folder.
