/** electron-builder configuration of uuCourseKit Studio (as uu5Mock Studio). Signing and notarization are opt-in through environment variables. */
const env = process.env;

module.exports = {
  appId: "net.uun.uucoursekitstudio",
  productName: "uuCourseKit Studio",
  copyright: "Unicorn Vysoká škola",
  directories: { output: "dist", buildResources: "build" },
  asar: true,
  electronLanguages: ["en", "cs"],
  artifactName: "uuCourseKit-Studio-${version}-${arch}.${ext}",
  // the license texts travel with every build (Contents/Resources on macOS); they sit in the repository root, next to this folder
  extraResources: [{ from: "../LICENSE", to: "LICENSE" }, { from: "../NOTICE", to: "NOTICE" }],
  asarUnpack: ["native/**/*.node"], // a native module cannot be loaded from inside the asar archive
  files: [
    "package.json",
    "build/icon.png",
    "src/main/**/*",
    "docs/user/**/*.md", // the user guide shown in the app (Help → User Guide…)
    // the window: the built bundle and the static files, not its sources
    "src/renderer/index.html", "src/renderer/logo-render.html", "src/renderer/theme.js", "src/renderer/styles.css",
    "src/renderer/vendor/**/*", "src/renderer/assets/**/*", "src/renderer/dist/**/*",
    "!src/renderer/src/**",
    // modules of the window that the main process uses too (plans, rules, the language)
    "src/renderer/src/coursePlan.js", "src/renderer/src/rulesDoc.js", "src/renderer/src/i18n.js", "src/renderer/src/helpDocs.js",
    "native/*/build/*.node", // macOS: the user guide in the search field of the Help menu (scripts/build-native.mjs)
    // The Agent SDK ships a ~240 MB native `claude` per platform. The app drives the user's own Claude Code
    // (pathToClaudeCodeExecutable), so those binaries are never used — neither from the app nor from the shared core.
    "!node_modules/@anthropic-ai/claude-agent-sdk-*/**",
    "!node_modules/@uun/uustudio-core/node_modules/**",
    "!node_modules/@uun/uustudio-core/test/**",
    "!**/*.map",
  ],

  afterSign: "build/adhocSign.cjs",

  mac: {
    category: "public.app-category.education",
    icon: "build/icon.png",
    // zip next to dmg: the app updates itself on macOS from the zip of a release
    target: ["dmg", "zip"],
    hardenedRuntime: true,
    gatekeeperAssess: false,
    entitlements: "build/entitlements.mac.plist",
    entitlementsInherit: "build/entitlements.mac.plist",
    // Needs APPLE_ID, APPLE_APP_SPECIFIC_PASSWORD, APPLE_TEAM_ID (and a Developer ID certificate via CSC_LINK / keychain)
    notarize: Boolean(env.APPLE_TEAM_ID),
  },
  dmg: { title: "uuCourseKit Studio ${version}", sign: false },

  win: { target: [{ target: "nsis", arch: ["x64"] }], icon: "build/icon.png" },
  nsis: { oneClick: false, allowToChangeInstallationDirectory: true, perMachine: false },

  linux: { target: [{ target: "AppImage", arch: ["x64"] }], category: "Education", icon: "build/icon.png", synopsis: "AI authoring of uuCourseKit courses" },
};
