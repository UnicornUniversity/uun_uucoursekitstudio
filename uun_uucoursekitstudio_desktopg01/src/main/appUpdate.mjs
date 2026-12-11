// The app updates itself from the releases on GitHub, as uu5Mock Studio: a check at start and every half hour, 6 hours once a newer version is known (and Check for Updates…
// in the menu); a newer version is offered in a strip; Update downloads the zip of the release, checks it (size, sha256, bundle id,
// version), and a script swaps the app bundle after the app quits and opens the new one. Without a way to replace itself (not
// packaged, not macOS, no write access to Applications) the strip says so; the app never sends the user to download a file.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { checkGithub, githubRepo, compareVersions, selfUpdate } from "@uun/uustudio-core";

const SIX_HOURS = 6 * 3600 * 1000;
// a check that found nothing newer is trusted only half an hour: right after a release GitHub may still answer with the previous one
// (the app checked 40 s after 0.3.45 was published and did not see it for 6 hours); unauthenticated GitHub allows 60 requests an hour
const HALF_HOUR = 30 * 60 * 1000;
/** How long the result of the last check stands: a newer version found 6 hours, nothing found half an hour. */
export const checkTtl = (state) => (state?.update ? SIX_HOURS : HALF_HOUR);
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
   * Where the update goes: { target, fresh }. A downloaded app that still has the quarantine mark runs translocated (macOS starts
   * it from a random read-only place, …/AppTranslocation/…), and an app started from the disk image runs from /Volumes: then the
   * real copy is the one in Applications with the same name and bundle id, and without one the update is installed into
   * /Applications as a new app (`fresh`). Null outside a packaged macOS bundle.
   */
  const installTarget = () => {
    const b = selfUpdate.bundlePath(process.execPath);
    if (!b || process.platform !== "darwin") return null;
    if (!/\/AppTranslocation\//.test(b) && !b.startsWith("/Volumes/")) return { target: b, fresh: false };
    for (const dir of ["/Applications", path.join(os.homedir(), "Applications")]) {
      const p = path.join(dir, path.basename(b));
      try { if (fs.readFileSync(path.join(p, "Contents", "Info.plist"), "utf8").includes(`<string>${BUNDLE_ID}</string>`)) return { target: p, fresh: false }; } catch { /* not there */ }
    }
    return { target: path.join("/Applications", path.basename(b)), fresh: true };
  };
  const writable = (p) => { try { fs.accessSync(p, fs.constants.W_OK); return true; } catch { return false; } };
  const canReplace = async () => {
    const t = installTarget();
    if (!t || !app.isPackaged) return false;
    if (t.fresh) return writable(path.dirname(t.target));
    return selfUpdate.canSelfUpdate({ packaged: app.isPackaged, execPath: path.join(t.target, "Contents", "MacOS", path.basename(process.execPath)) });
  };

  async function check({ manual = false } = {}) {
    if (!enabled()) return { status: "off" };
    const s = load();
    if (!manual && s.checkedAt && s.checkedBy === version() && Date.now() - s.checkedAt < checkTtl(s)) { const u = known(); if (u) emit("update:event", { type: "available", ...u, canReplace: await canReplace() }); return { status: "skipped" }; }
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
    const { target: bundle, fresh } = installTarget();
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "uucoursekit-update-")), stageDir = path.join(path.dirname(bundle), `.uucoursekit-update-${process.pid}`);
    try {
      const zip = path.join(work, u.zip.name);
      await selfUpdate.downloadTo(zip, u.zip.url, { fetchFn: net.fetch, size: u.zip.size, sha256: selfUpdate.digestHex(u.zip.digest), onProgress: (percent) => emit("update:event", { type: "progress", percent }) });
      emit("update:event", { type: "installing", version: u.version });
      const staged = await selfUpdate.unpackAndCheck(zip, stageDir, { bundleId: BUNDLE_ID, version: u.version });
      if (fresh) {
        // nothing to replace: the new app goes into Applications now, and a small script opens it once this one has quit
        fs.renameSync(staged, bundle); fs.rmSync(stageDir, { recursive: true, force: true });
        spawn("/bin/sh", ["-c", 'i=0; while kill -0 "$1" 2>/dev/null; do i=$((i+1)); [ "$i" -gt 150 ] && exit 1; sleep 0.2; done; xattr -dr com.apple.quarantine "$2" 2>/dev/null; exec open "$2"', "sh", String(process.pid), bundle], { detached: true, stdio: "ignore" }).unref();
      } else selfUpdate.startSwap({ target: bundle, staged, stageDir });
      setTimeout(() => app.quit(), 400);
      return { ok: true };
    } catch (e) {
      fs.rmSync(stageDir, { recursive: true, force: true }); installing = false;
      throw e;
    } finally { fs.rmSync(work, { recursive: true, force: true }); }
  }

  /** Background checks: soon after start, then every half hour (GitHub is asked only when the last result has expired, checkTtl). */
  function start() {
    if (!enabled()) return;
    setTimeout(() => check().catch(() => {}), 8000);
    setInterval(() => check().catch(() => {}), HALF_HOUR).unref?.();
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
