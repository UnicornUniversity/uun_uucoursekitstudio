// The pictures uuCourseKit generates from the logo (social, icon), drawn in a hidden window by the renderer page #logo-render with the same
// Plus4U components and captured as PNG at pixel ratio 1.
export function createLogoRenderer({ BrowserWindow, origin, preload, timeout = 30000 }) {
  return async function renderLogo(logo, types) {
    const { imageUri, ...rest } = logo; // the picture by its address (the window loads it from uuCourseKit)
    const payload = Buffer.from(JSON.stringify({ logo: { ...rest, imageUri, imageUrl: imageUri }, types }), "utf8").toString("base64url");
    const w = new BrowserWindow({ show: false, width: 1300, height: 900, useContentSize: true, transparent: true, backgroundColor: "#00000000", webPreferences: { preload, contextIsolation: true, sandbox: true, nodeIntegration: false, offscreen: true, zoomFactor: 1 } });
    try {
      await w.loadURL(`${origin}/index.html#logo-render=${payload}`);
      const started = Date.now();
      let rects = null;
      while (!rects) {
        if (Date.now() - started > timeout) throw new Error("Drawing the logo took too long.");
        const r = await w.webContents.executeJavaScript("({ rects: window.__logoRects ?? null, error: window.__logoError ?? null })");
        if (r.error) throw new Error(`The logo could not be drawn: ${r.error}`);
        rects = r.rects;
        if (!rects) await new Promise((res) => setTimeout(res, 200));
      }
      const out = {};
      for (const t of types) {
        if (!rects[t]?.width) continue;
        // the rectangle must be inside the viewport: scroll the element to the top left, measure again
        const r = await w.webContents.executeJavaScript(`(() => { const box = document.querySelector('[data-logo="${t}"]'), el = box.firstElementChild ?? box; el.scrollIntoView({ block: "start", inline: "start" }); const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), width: Math.ceil(b.width), height: Math.ceil(b.height) }; })()`);
        let img = await w.webContents.capturePage(r);
        if (img.getSize().width !== r.width) img = img.resize({ width: r.width, height: r.height, quality: "best" });
        out[t] = img.toPNG();
      }
      return out;
    } finally { w.destroy(); }
  };
}
