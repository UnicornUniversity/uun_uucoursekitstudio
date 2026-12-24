# 12. Settings and updates

## Settings

**Settings…** (⌘, in the app menu on macOS; **File → Settings…** on Windows and Linux) holds everything that is set once for the whole app.

### Appearance

- **Language**: Czech or English for the menus, dialogs and texts of the app. The course content does not change. The window reloads. (The language in which you edit the course is the [editing language](03-course-screen.md#the-editing-language).)
- **Theme**: **Light**, **Dark** or **System**.
- **Glass effect**: translucent blurred surfaces as in macOS. Off when Reduce transparency is on in the system. macOS only.

### AI agents

- **Claude Code and plugins**: **Open** shows what is installed and signed in, the plugins of the app and their state (✓ ok, ⚠ disabled or needs an update, ✕ missing; required or recommended). From here you sign in, install plugins, and check for and install their updates.
- **Codex and plugins**: the same for Codex; the same plugins are installed into Codex.
- **Access to uuCodebase**: when a plugin is missing (and any time with the **Access to uuCodebase** button of the dialog), both dialogs show whether access to uuCodebase, where the plugins come from, works. Step by step: git, an SSH key (without a passphrase or loaded in ssh-agent – the agent cannot ask for it), the uuCodebase server verified, and access to each repository. If you have no SSH key yet, **Create SSH key** makes one (ed25519, never overwriting an existing key): the passphrase is optional, but uuCodebase recommends at least 12 characters. The app loads a key with a passphrase into ssh-agent (on macOS into the Keychain too). It copies the public part to the clipboard, and **Store in uuCodebase** stores it in uuCodebase with your Plus4U sign-in (uuCodebase keeps one key per user, so it replaces the previous one; the app asks first). The same button is next to a repository uuCodebase refuses. The manual way (copying the key, terminal commands, the uuCodebase guides) is folded under **Set up by hand**. When everything works, the section shows a single line. Each step says what to do: a command to copy, **Copy public key**, **Open uuCodebase** (the Home page where the public key is stored) or **Verify and trust** (the app compares the server key with the official fingerprint from the uuCodebase guide and only then stores it in `~/.ssh/known_hosts`). At the bottom are links to the SSH key guide and the uuCodebase user guide.
- **Default model**: the model the chat, the fact review and the test coverage check start with when you open a window. You can change it for a single request. **Last used** lets each place start with the model you last used there.

See also [Getting started](01-getting-started.md#first-start).

### Integrations

- **Picture generation**: **Set up** turns generation on, picks the service (OpenAI or Google), saves its key and picks the model (see [Graphics](10-graphics.md#image-generation)). The row shows the state: on, no key, off. **Remove saved key** deletes the key.

**Esc** closes the dialog.

## Updates

At start and then regularly (every half hour for a new version of the app, every 6 hours for plugins) the app checks whether there is:

- a **newer version of the app**: a strip *Version X is available* with **Update** (downloads, installs and restarts), **Notes** (release notes on GitHub) and **Later**,
- **newer plugins** of Claude Code or Codex: a strip *Plugin updates: …* with **Update** and **Later**. The plugins apply from the next message to the agent.

The strips are shown in the course list and in the chat. **Later** hides an offer until a newer one comes.

Check for updates by hand with **Help → Check for Updates…** (on macOS also in the app menu). The app tells whether it is up to date and checks the plugins too.

An app update replaces the copy in Applications and needs no `xattr` command again. When you run the app straight from the downloaded image or from a folder it cannot write to, it says it can’t update itself there; move it to Applications.
