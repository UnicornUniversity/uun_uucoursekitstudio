# 9. Self-update

`src/main/appUpdate.mjs` (`createAppUpdater({ app, net, shell, emit, file })`) updates the app from the releases of the GitHub repository `UnicornUniversity/uun_uucoursekitstudio` (set by `configureCore`). It builds on `githubUpdates.mjs` and `selfUpdate.mjs` of the core. The app never sends the user to download a file: where it cannot replace itself, the strip says so.

## When it checks

- Only in a packaged app, or with `STUDIO_UPDATE_CHECK=1` in development (`enabled()`).
- 8 seconds after start, then every 6 hours (`start()`), and on Check for Updates… (menu action `update:check` → `checkNow` in `UpdateStrips.jsx` → `update:check`).
- The state is kept in `userData/update.json`: `checkedAt`, `checkedBy` (the version that checked), `update` (`{ version, url, notes, zip }`) and `later` (a version the user postponed). A background check within 6 hours of the last one by the **same version** only re-announces the known update; counting per version means a development build sharing the settings does not hide an update from the packaged app.
- `STUDIO_UPDATE_AS_VERSION=<x.y.z>` makes the updater act as that version, to try a whole update with a build of the newest one.

## The GitHub check

`checkGithub({ current, fetchJson })` reads `GET https://api.github.com/repos/<repo>/releases/latest` (through Electron's `net.fetch`, 15 s timeout, `User-Agent: uuCourseKit-Studio`). Drafts, pre-releases and releases without a tag are ignored; the tag (`v0.2.0` → `0.2.0`) is compared with `compareVersions`. The release gives the page URL, the notes, the installer of this system (`pickAsset`) and the zip of this architecture (`pickZip`: `arm64` in the name for Apple Silicon, without it for Intel) with its size and `digest` (`sha256:<hex>`). 404, rate limiting, other statuses and network errors become `{ status: "error", message }`, shown only after a manual check.

A newer version that was not postponed (or any newer version on a manual check) is sent as `update:event { type: "available", version, url, notes, canReplace }`; the strip in the chat and on the dashboard shows it (`UpdateStrips.jsx`).

## Where the update goes

`installTarget()` decides `{ target, fresh }` from the running bundle (`selfUpdate.bundlePath(process.execPath)`), on macOS only:

- a normal install: the running bundle itself;
- **App Translocation**: an app downloaded with the quarantine mark and started without moving it runs from a random read-only copy (`…/AppTranslocation/…`); a **disk image**: the app runs from `/Volumes/…`. In both cases the real copy is looked up in `/Applications` and `~/Applications` with the same bundle name and bundle id (`net.uun.uucoursekitstudio` in its `Info.plist`);
- when no such copy exists, the update is installed into `/Applications` as a new app (`fresh: true`).

`canReplace()` is true only in a packaged macOS app: for `fresh` the target folder must be writable, otherwise `selfUpdate.canSelfUpdate` checks that the bundle and its folder are writable.

## Installing

`update:install` → `install()`:

1. Refuses when an install already runs, when there is no newer version with a zip, when the zip URL is not under `https://github.com/<repo>/`, or when the app cannot replace itself.
2. Downloads the zip into a temporary folder (`selfUpdate.downloadTo`): the size and (when GitHub reports the asset `digest`) the SHA-256 must match the release asset, else the partial file is removed and the install fails; progress `update:event { type: "progress", percent }`.
3. `update:event { type: "installing" }`; `selfUpdate.unpackAndCheck` unpacks with `ditto` into a staging folder next to the target (`.uucoursekit-update-<pid>`, the same volume, so a rename is atomic) and checks: exactly one `.app`, `CFBundleIdentifier` equal to the bundle id, `CFBundleShortVersionString` equal to the announced version, and `codesign --verify --deep --strict` (the ad-hoc signature must be intact).
4. Normal target: `selfUpdate.startSwap` writes the swap script (`SWAP_SCRIPT`) to the temp folder and starts it detached. It waits for the app's pid to exit (at most 30 s), moves the old bundle to a backup, moves the new one in (restoring the backup if that fails), removes the quarantine attribute, deletes the staging folder and itself, and opens the new app.
5. `fresh` target: the staged app is moved into `/Applications` right away and a small detached shell script waits for the pid, removes the quarantine attribute and opens it.
6. The app quits 400 ms later. Any failure removes the staging folder and resets the state, so the user can retry.

On Windows and Linux, or in an unpacked run, `canReplace` is false and the strip only reports the new version.

## Release requirements

The update depends on the release assets: each macOS release must carry the `.zip` of both architectures next to the `.dmg` (`mac.target: ["dmg", "zip"]` in `electron-builder.config.cjs`), and the version in `package.json` must equal the tag (the unpacked app is checked against it). See [Build and release](10-build-and-release.md).
