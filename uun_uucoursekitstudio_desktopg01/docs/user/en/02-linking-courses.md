# 2. Adding and downloading a course

## The course list

After the start you see **Courses**. On the left are the app's brand, the **All courses** navigation and the **Projects folder** with a **Show** button (opens it in Finder). On the right are **Your courses**:

- **Search courses…** filters by the project and course names,
- the filters **All**, **Downloaded** and **Not downloaded**,
- the **Grid** / **List** switch.

Each course has a tile (from the Visual settings of the course in uuCourseKit, otherwise the first letter of its name), the project name, the course name and a **downloaded …** or **not downloaded yet** tag. A click opens the course.

Strips offering an update of the app or of the plugins may appear under the header (see [Updates](12-settings-and-updates.md#updates)).

## Adding a course

1. Open the course in uuCourseKit and copy its address from the browser. It must contain the **`?bid=`** parameter: it selects the **course branch** you will work with. For example `https://uuapp.plus4u.net/uu-coursekit-maing02/…/courseMenu?bid=…`. The address of the branch page `https://uuapp.plus4u.net/uu-coursekit-maing02/…/branch?id=…` is accepted too.
2. Click **Add course** in the course list (or **File → Add a Course from uuCourseKit…**, ⌘N).
3. Paste the address into **Course address**. As soon as it is valid, the app loads the course and branch names from uuCourseKit (for example *Course “IoT Essentials”, branch …*). Without a Plus4U sign-in the name is not loaded; enter it manually.
4. **Project name** is filled with the course name (for a branch other than `master` with the branch name too). You can change it.
5. Click **Add and download**. The course appears in the list, opens and is downloaded right away (see [Downloading the course](#downloading-the-course)). The course stays linked with its branch in uuCourseKit: it is downloaded from there and published there.

An address that is not a uuCourseKit g02 course with `?bid=` is refused (*The address must be a uuCourseKit g02 course with the ?bid= parameter or a branch page (branch?id=).*).

Each course (branch) in uuCourseKit can be linked in the app only once: two courses linked with one course would overwrite each other on publish. When the address leads to a course you already have in the app, the dialog says so and does not add it again. The same holds for importing a backup and for **Link with uuCourseKit** of a course not linked.

## Downloading the course

An added course is downloaded right after it is added (you must be signed in to Plus4U). When you are not signed in or the download fails, the course stays empty: sign in and click **Download course** in the top right of the course screen. The line under the header shows the progress: *Loading branch*, *Loading structure*, *Loading lessons*, *Loading tests*, *Saving*. At the end the app tells how many lessons, cards, questions and tests it downloaded.

After the download:

- the **course tree** and all the tabs appear,
- a **Download from uuCourseKit** version is created (see [Versions](11-versions-and-publishing.md#versions)),
- the **Overview** tab tells whether all items match the uuCourseKit data model. Items that don't are listed.

The course is now on your computer and you can work with it **offline** too. Nothing is written to uuCourseKit until you publish.

## Downloading again

Start a download with the **Download** button in the header (next to **Publish**), by clicking **downloaded …** in the branch line, with ⇧⌘R (**Course → Pull from uuCourseKit**) or with **Download again** in the course menu. It loads the current state of the branch.

- **Without local changes** the course downloads at once.
- **With local changes** the app asks first:
  - **Download and keep my changes** takes the changes from uuCourseKit and leaves your changes ready to publish. Where an item changed both here and in uuCourseKit since the last download, you choose **Mine** or **From uuCourseKit** for each (or **All mine** / **All from uuCourseKit**). Nothing is written to uuCourseKit.
  - **Download and overwrite my changes** makes the course an exact copy of the branch.

Either way the state before the download is kept in the **Before download** version, from which you can restore it.

### Changes in uuCourseKit

When the course opens and then every 15 minutes, the app checks whether the course changed in uuCourseKit since the last download. If it did, the number of changes shows on the **Download** button and in the branch line (**N new changes in uuCourseKit**). Nothing is downloaded by the check: you take the changes by downloading.

## Removing a course

Point at the tile of the course in the course list and click the trash icon. The course disappears from Studio and its folder goes to the Trash, from where you can put it back (the course then shows in the list again). The course in uuCourseKit stays as it is, and you can link it again at any time. When the course has unpublished changes, the dialog says so: after the removal they stay only in the folder in the Trash. A course cannot be removed while publishing, the agent or a check runs on it.

## Where courses live

Each course is a folder in the **projects folder**, by default `~/Documents/uuCourseKit Studio`. The course folder holds:

- `course.json` and the folders `blocks`, `topics`, `lessons`, `cards`, `questions`, `tests` (one JSON file per item),
- `rules.md` (course rules), `sources/` (study materials), `assets/` (new pictures),
- the hidden `.studio/` folder (the link, the state of the last download, versions, agent chats, the check, the review).

The projects folder also holds `GLOBAL_RULES.md`, the rules for all courses. Open the folder with **File → Show the Courses Folder in Finder**, the folder of the open course with **File → Show the Course in Finder**.

## Switching courses

On the course screen the **course switcher** (course name ▾) is in the header. Its menu holds the actions of the open course (see [The course screen](03-course-screen.md#the-header)) and, under **Courses**, the other courses, **All courses** and **Add a course**. You can also open a course from **File → Open Course**. Go back to the list with **File → Dashboard** (⇧⌘D) or **File → Close Course** (⇧⌘W).

## The order of the courses

Drag a tile on the dashboard (a row in the list view) before or after another one; a blue line shows where the course goes. With the keyboard: ⌥ + an arrow on the focused tile. The order is saved in the projects folder (the file `.order.json`) and File › Open Course follows it. A newly linked course appears at the start.
