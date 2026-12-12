// The pictures uuCourseKit generates from the logo (social, icon), drawn in a hidden window by the page logo-render.html (the bundle's
// LogoRender: the same Plus4U components, none of the app's stylesheets or theme) and captured as PNG at pixel ratio 1.
// The window gets no preload (the page loads remote scripts and needs no IPC), cannot navigate or open windows, and is always destroyed
// within `timeout`, even when its renderer hangs or dies.
export function createLogoRenderer({ BrowserWindow, origin, timeout = 30000 }) {
  return async function renderLogo(logo, types) {
    const { imageUri, ...rest } = logo; // the picture by its address (the window loads it from uuCourseKit)
    const payload = Buffer.from(JSON.stringify({ logo: { ...rest, imageUri, imageUrl: imageUri }, types }), "utf8").toString("base64url");
    const w = new BrowserWindow({ show: false, width: 1300, height: 900, useContentSize: true, transparent: true, backgroundColor: "#00000000", webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, offscreen: true, zoomFactor: 1 } });
    w.webContents.on("will-navigate", (e) => e.preventDefault());
    w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    let timer = null, onGone = null;
    // every await below races this: the deadline, or the renderer gone
    const failed = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Drawing the logo took too long.")), timeout);
      onGone = (_e, d) => reject(new Error(`The logo could not be drawn: the page ended (${d?.reason ?? "unknown"}).`));
      w.webContents.on("render-process-gone", onGone);
    });
    failed.catch(() => {});
    const bounded = (p) => Promise.race([p, failed]);
    try {
      await bounded(w.loadURL(`${origin}/logo-render.html#logo-render=${payload}`));
      let rects = null;
      while (!rects) {
        const r = await bounded(w.webContents.executeJavaScript("({ rects: window.__logoRects ?? null, error: window.__logoError ?? null })"));
        if (r.error) throw new Error(`The logo could not be drawn: ${r.error}`);
        rects = r.rects;
        if (!rects) await bounded(new Promise((res) => setTimeout(res, 200)));
      }
      const out = {};
      for (const t of types) {
        if (!rects[t]?.width) continue;
        // the rectangle must be inside the viewport: scroll the element to the top left, measure again
        const r = await bounded(w.webContents.executeJavaScript(`(() => { const box = document.querySelector('[data-logo="${t}"]'), el = box.firstElementChild ?? box; el.scrollIntoView({ block: "start", inline: "start" }); const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), width: Math.ceil(b.width), height: Math.ceil(b.height) }; })()`));
        let img = await bounded(w.webContents.capturePage(r));
        if (img.getSize().width !== r.width) img = img.resize({ width: r.width, height: r.height, quality: "best" });
        out[t] = img.toPNG();
      }
      return out;
    } finally {
      clearTimeout(timer);
      if (!w.isDestroyed()) { w.webContents.off("render-process-gone", onGone); w.destroy(); }
    }
  };
}
