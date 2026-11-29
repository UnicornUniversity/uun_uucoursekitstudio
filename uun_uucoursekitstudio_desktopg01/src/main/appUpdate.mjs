// The app updates itself from the releases on GitHub, as uu5Mock Studio: a check at start and every 6 hours (and Check for Updates…
// in the menu); a newer version is offered in a strip; Update downloads the zip of the release, checks it (size, sha256, bundle id,
// version), and a script swaps the app bundle after the app quits and opens the new one. Without a way to replace itself (not
// packaged, not macOS, a read-only place) the strip offers the download page instead.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkGithub, githubRepo, compareVersions, selfUpdate } from "@uun/uustudio-core";

const SIX_HOURS = 6 * 3600 * 1000;
const BUNDLE_ID = "net.uun.uucoursekitstudio";

/** `app`, `net`, `shell` of Electron; `emit(channel, payload)` to the window; `file` where the state is kept (userData/update.json). */
export function createAppUpdater({ app, net, shell, emit, file }) {
  const load = () => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return {}; } };
  const save = (patch) => { const s = { ...load(), ...patch }; fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(s, null, 2)); return s; };
  // STUDIO_UPDATE_AS_VERSION (debugging): the app acts as that version, to try a whole update with a build of the newest one
  const version = () => process.env.STUDIO_UPDATE_AS_VERSION || app.getVersion();
  const enabled = () => app.isPackaged || Boolean(process.env.STUDIO_UPDATE_CHECK);
  const repoUrl = (url) => typeof url === "string" && url.startsWith(`https://github.com/${githubRepo()}/`);
  const fetchJson = async (url) => { const r = await net.fetch(url, { headers: { Accept: "application/vnd.github+json", "User-Agent": "uuCourseKit-Studio" }, signal: AbortSignal.timeout(15000) }); return { status: r.status, json: r.ok ? await r.json() : null }; };
  /** The newer version found earlier and not postponed ("Later"), or null. */
  const known = () => { const s = load(), u = s.update; return u && compareVersions(version(), u.version) < 0 && s.later !== u.version ? u : null; };
  /**
   * The bundle to replace. A downloaded app that still has the quarantine mark runs translocated (macOS starts it from a random
   * read-only place, …/AppTranslocation/…): then the real copy is the one in Applications with the same name and bundle id.
   */
  const installedBundle = () => {
    const b = selfUpdate.bundlePath(process.execPath);
    if (!b || !/\/AppTranslocation\//.test(b)) return b;
    for (const dir of ["/Applications", path.join(os.homedir(), "Applications")]) {
      const p = path.join(dir, path.basename(b));
      try { if (fs.readFileSync(path.join(p, "Contents", "Info.plist"), "utf8").includes(`<string>${BUNDLE_ID}</string>`)) return p; } catch { /* not there */ }
    }
    return null;
  };
  const canReplace = () => {
    const b = installedBundle();
    return b ? selfUpdate.canSelfUpdate({ packaged: app.isPackaged, execPath: path.join(b, "Contents", "MacOS", path.basename(process.execPath)) }) : false;
  };

  async function check({ manual = false } = {}) {
    if (!enabled()) return { status: "off" };
    const s = load();
    if (!manual && s.checkedAt && s.checkedBy === version() && Date.now() - s.checkedAt < SIX_HOURS) { const u = known(); if (u) emit("update:event", { type: "available", ...u, canReplace: await canReplace() }); return { status: "skipped" }; }
    const r = await checkGithub({ current: version(), fetchJson });
    if (r.status === "error") return r; // reported only to someone who asked
    save({ checkedAt: Date.now(), checkedBy: version(), update: r.status === "available" ? { version: r.version, url: r.url, notes: r.notes, zip: r.zip ?? null } : null });
    if (r.status === "available" && (manual || s.later !== r.version)) emit("update:event", { type: "available", version: r.version, url: r.url, notes: r.notes, canReplace: Boolean(r.zip) && await canReplace() });
    return r;
  }

  let installing = false;
  async function install() {
    if (installing) throw new Error("The update is already being installed.");
    const u = load().update;
    if (!u?.zip || compareVersions(version(), u.version) >= 0) throw new Error("There is no newer version to install.");
    if (!repoUrl(u.zip.url)) throw new Error("The update is not from the repository of the app.");
    if (!(await canReplace())) throw new Error("The app cannot replace itself here. Download the installer instead.");
    installing = true;
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "uucoursekit-update-")), bundle = installedBundle(), stageDir = path.join(path.dirname(bundle), `.uucoursekit-update-${process.pid}`);
    try {
      const zip = path.join(work, u.zip.name);
      await selfUpdate.downloadTo(zip, u.zip.url, { fetchFn: net.fetch, size: u.zip.size, sha256: selfUpdate.digestHex(u.zip.digest), onProgress: (percent) => emit("update:event", { type: "progress", percent }) });
      emit("update:event", { type: "installing", version: u.version });
      const staged = await selfUpdate.unpackAndCheck(zip, stageDir, { bundleId: BUNDLE_ID, version: u.version });
      selfUpdate.startSwap({ target: bundle, staged, stageDir });
      setTimeout(() => app.quit(), 400);
      return { ok: true };
    } catch (e) {
      fs.rmSync(stageDir, { recursive: true, force: true }); installing = false;
      throw e;
    } finally { fs.rmSync(work, { recursive: true, force: true }); }
  }

  /** Background checks: soon after start, then every 6 hours. */
  function start() {
    if (!enabled()) return;
    setTimeout(() => check().catch(() => {}), 8000);
    setInterval(() => check().catch(() => {}), SIX_HOURS).unref?.();
  }

  return {
    start,
    channels: {
      "update:check": () => check({ manual: true }),
      "update:state": async () => { const u = known(); return u ? { ...u, canReplace: Boolean(u.zip) && await canReplace() } : null; },
      "update:install": () => install(),
      "update:later": (version) => { save({ later: String(version) }); return true; },
      "update:open": (url) => { if (!repoUrl(url)) throw new Error("Only pages of the repository of the app can be opened."); shell.openExternal(url); return true; },
    },
  };
}
