# 10. Build and release

The step-by-step release procedure (in Czech) is `docs/RELEASING.md` in the repository root. This chapter explains what the build does.

## Prerequisites

- Node 22 (`engines`), npm.
- The shared packages cloned next to this repository: `../../uun_uustudio/uun_uustudio_coreg01` and `../../uun_uustudio/uun_uustudio_uig01` relative to the app folder. `npm install` links them as `node_modules/@uun/uustudio-core` and `node_modules/@uun/uustudio-ui`; run `npm install` in each package folder too (their own dependencies; the ui package links the core).
- To run the agent: Claude Code (signed in) and / or Codex on the computer. The app uses their binaries and sign-in, never its own.

## Scripts

| Script | What it does |
| --- | --- |
| `npm start` | `vite build && electron .` |
| `npm run dev` | the same with `STUDIO_DEBUG=1` |
| `npm run build:renderer` | only the window bundle |
| `npm test` | `node --test "test/*.test.mjs"` |
| `npm run icon` | renders `build/icon.svg` to `build/icon.png` (1024 × 1024) with Electron (`scripts/make-icon.mjs`) |
| `npm run pack` | an unpacked app in `dist/<platform>-unpacked` |
| `npm run dist:mac`, `dist:mac:x64` | macOS arm64 / x64: `.dmg` and `.zip` |
| `npm run dist:win` | Windows x64 NSIS installer |
| `npm run dist:linux` | Linux x64 AppImage |

Every packaging script runs `vite build` first.

## The window bundle (Vite)

`vite.config.mjs`: root `src/renderer`, entry `src/main.jsx`, output `src/renderer/dist/app.js` as a **SystemJS** library with a source map; `react`, `react-dom`, `uu5g05`, `uu5g05-elements`, `uu5g05-forms` are external (the uu5 loader supplies them at run time). JSX is compiled to `React.createElement` without the automatic runtime.

## Packaging (electron-builder)

`electron-builder.config.cjs`:

- `appId` `net.uun.uucoursekitstudio` (the updater checks it), `productName` `uuCourseKit Studio`, artifacts `uuCourseKit-Studio-${version}-${arch}.${ext}`, `asar: true`, Electron locales `en` and `cs`;
- `files`: `package.json`, the icon, `src/main/**`, the user guide `docs/user/**/*.md`, the static files of the window and `src/renderer/dist/**`, without `src/renderer/src/**` except `coursePlan.js`, which the main process imports (its `i18n.js` comes from `@uun/uustudio-ui`). This technical documentation is not packed;
- excluded: the native `claude` binaries of `@anthropic-ai/claude-agent-sdk-*` (about 240 MB per platform; the app runs the user's Claude Code through `pathToClaudeCodeExecutable`), the own `node_modules` and tests of the core and ui packages, source maps;
- `extraResources`: `LICENSE` and `NOTICE` from the repository root (GPL-3.0-only);
- macOS: category education, `target: ["dmg", "zip"]` (the zip is what the self-update installs), hardened runtime with `build/entitlements.mac.plist` (JIT, unsigned executable memory, disabled library validation — needed by Electron and the Node modules), notarization when `APPLE_TEAM_ID` is set;
- Windows: NSIS, per user, the installation folder can be changed; Linux: AppImage.

## Signing

Without a Developer ID certificate electron-builder leaves only the linker signature of the Electron binary, which does not seal `Info.plist` and the resources, and macOS calls the downloaded app damaged. `build/adhocSign.cjs` (`afterSign`) therefore signs the whole bundle ad hoc (`codesign --force --deep --sign -`) unless `CSC_LINK` or `APPLE_TEAM_ID` is set. Build without a certificate with `CSC_IDENTITY_AUTO_DISCOVERY=false`. An ad-hoc signed app opens through System Settings › Privacy & Security › Open Anyway, or after `xattr -dr com.apple.quarantine` on the installed app. The self-update verifies this signature (`codesign --verify --deep --strict`) before it swaps the bundle.

Real signing and notarization: `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`.

## Releasing

1. Raise the version (`npm version <x.y.z> --no-git-tag-version` in the app folder), write `docs/release-notes/<x.y.z>.md` in the repository root, commit and push.
2. Build the installers (`npm run dist:mac`, `dist:mac:x64` …).
3. Create the GitHub release `v<x.y.z>` in `UnicornUniversity/uun_uucoursekitstudio` with the notes and the `.dmg` and `.zip` files (`gh release create …`, see `docs/RELEASING.md`).

The tag must match the version in `package.json`: the self-update compares the version of the unpacked app with the release. A release without the zip of an architecture leaves those users with the notice only. See [Self-update](09-self-update.md).

Verified so far: macOS arm64 (build, the packaged app, Claude Code and Codex found, the course, the editor, the chat, the update check). Windows and Linux builds are made but have not been run.

## The native help search (macOS)

`native/helpsearch/helpsearch.mm` registers a search handler for the field of the macOS Help menu, so the sections of the user guide appear there as Help Topics; picking one sends `help:open:<file>#<id>` (Show All Help Topics: `help:search:<words>`) to the window, which opens the User Guide there. `scripts/build-native.mjs` builds it with clang against the Node-API headers into `native/helpsearch/build/helpsearch.node` (universal, ABI-stable, ignored by git). It runs after `npm install` and, with `--strict`, before `pack` and `dist:mac`; electron-builder unpacks it from the asar (`asarUnpack`). `src/main/helpSearch.mjs` loads it and feeds it the guide in the language of the app (again when the language changes). Without the module the Help menu searches only its menu items.
