# 12. Settings and updates

## Settings

**Settings…** (⌘, in the app menu on macOS; **File → Settings…** on Windows and Linux) holds everything that is set once for the whole app.

### Appearance

- **Language**: Czech or English for the menus, dialogs and texts of the app. The course content does not change. The window reloads. (The language in which you edit the course is the [editing language](03-course-screen.md#the-editing-language).)
- **Theme**: **Light**, **Dark** or **System**.
- **Glass effect**: translucent blurred surfaces as in macOS. Off when Reduce transparency is on in the system. macOS only.

### AI agents

- **Claude Code and plugins**: **Open…** shows what is installed and signed in, the plugins of the app and their state (✓ ok, ⚠ disabled or needs an update, ✕ missing; required or recommended). From here you sign in, install plugins, and check for and install their updates.
- **Codex and plugins**: the same for Codex; the same plugins are installed into Codex.
- **Default model**: the model the chat, the fact review and the test coverage check start with when you open a window. You can change it for a single request. **Last used** lets each place start with the model you last used there.

See also [Getting started](01-getting-started.md#first-start).

### Integrations

- **Picture generation (OpenAI)**: **Set up…** turns generation on, saves the key and picks the model (see [Graphics](10-graphics.md#image-generation)). The row shows the state: on, no key, off. **Remove saved key** deletes the key.

**Esc** closes the dialog.

## Updates

At start and then every 6 hours the app checks whether there is:

- a **newer version of the app**: a strip *Version X is available* with **Update** (downloads, installs and restarts), **Notes** (release notes on GitHub) and **Later**,
- **newer plugins** of Claude Code or Codex: a strip *Plugin updates: …* with **Update** and **Later**. The plugins apply from the next message to the agent.

The strips are shown in the course list and in the chat. **Later** hides an offer until a newer one comes.

Check for updates by hand with **Help → Check for Updates…** (on macOS also in the app menu). The app tells whether it is up to date and checks the plugins too.

An app update replaces the copy in Applications and needs no `xattr` command again. When you run the app straight from the downloaded image or from a folder it cannot write to, it says it can’t update itself there; move it to Applications.
