// The picture of a topic for the tile of uuCourseKit (176 × 96, a transparent background, the icon filling the tile): the image models
// of OpenAI the app uses mostly cannot draw a transparent background, so a picture is generated on plain white and here
//   1. the background colour (the corners) becomes transparent — "colour to alpha", so the soft edges of lines stay smooth,
//   2. the picture is cut to what is drawn, with a small margin, widened to the shape of the tile (11:6) and centred.
// Pixels are BGRA as Electron's nativeImage gives them (toBitmap / createFromBitmap), premultiplied by alpha.

export const TILE = { width: 352, height: 192 }; // 176 × 96 twice, sharp on Retina

/** The colour of the background: the average of the four corners when they agree (a plain background), else null. */
export function backgroundOf(px, w, h) {
  // the corners a little inside (2 %): an edge line of a scan or a frame does not count
  const at = (x, y) => { const i = (y * w + x) * 4; return [px[i + 2], px[i + 1], px[i], px[i + 3]]; };
  const s = Math.max(1, Math.round(Math.min(w, h) * 0.02));
  const cs = [at(s, s), at(w - 1 - s, s), at(s, h - 1 - s), at(w - 1 - s, h - 1 - s)];
  if (cs.some((c) => c[3] < 250)) return null; // already transparent
  let avg = [0, 1, 2].map((k) => Math.round(cs.reduce((a, c) => a + c[k], 0) / 4));
  if (avg.every((v) => v >= 245)) avg = [255, 255, 255]; // "white" of a generated picture (253–255) is white
  else if (avg.every((v) => v <= 10)) avg = [0, 0, 0]; // and its "black" (0–8) black
  return cs.every((c) => [0, 1, 2].every((k) => Math.abs(c[k] - avg[k]) < 18)) ? avg : null;
}

/**
 * Makes the background colour `key` [r, g, b] transparent in place (premultiplied result). `tolerance` (0–1): differences up to it
 * are background too — generated "white" is never exactly white (noise around 250), which would leave a faint veil.
 */
export function colourToAlpha(px, key, tolerance = 0.08) {
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 255) continue; // keep what is already transparent
    const c = [px[i + 2], px[i + 1], px[i]];
    let a = 0;
    for (let k = 0; k < 3; k++) {
      // the range to the end of the scale, never tiny: with a key of 254 one step to 255 must not count as fully drawn
      const d = c[k] > key[k] ? (c[k] - key[k]) / Math.max(255 - key[k], 64) : (key[k] - c[k]) / Math.max(key[k], 64);
      if (d > a) a = d;
    }
    a = Math.min(1, Math.max(0, (a - tolerance) / (1 - tolerance)));
    // straight colour = key + (c - key) / a; premultiplied = straight · a = key · a + c − key
    const p = c.map((v, k) => Math.max(0, Math.min(Math.round(a * 255), Math.round(key[k] * a + v - key[k])))); // premultiplied: never above alpha
    px[i + 2] = p[0]; px[i + 1] = p[1]; px[i] = p[2]; px[i + 3] = Math.round(a * 255);
  }
  return px;
}

/** The box of what is drawn (alpha above `min`), or null for an empty picture. */
export function drawnBox(px, w, h, min = 20) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (px[(y * w + x) * 4 + 3] > min) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return x1 < 0 ? null : { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/**
 * The bitmap for the tile: transparent background, cut to the drawing with a margin (`pad` of its larger side), in the shape
 * `ratio` (width / height), centred; parts outside the source stay transparent. Returns { px, width, height } (not scaled yet).
 */
export function toTile(src, w, h, { ratio = TILE.width / TILE.height, pad = 0.08 } = {}) {
  const px = Buffer.from(src);
  const key = backgroundOf(px, w, h);
  if (key) colourToAlpha(px, key);
  const box = drawnBox(px, w, h) ?? { x: 0, y: 0, width: w, height: h };
  const m = Math.round(Math.max(box.width, box.height) * pad);
  let cw = box.width + 2 * m, ch = box.height + 2 * m;
  if (cw / ch < ratio) cw = Math.round(ch * ratio); else ch = Math.round(cw / ratio);
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const ox = Math.round(cx - cw / 2), oy = Math.round(cy - ch / 2);
  const out = Buffer.alloc(cw * ch * 4); // transparent
  for (let y = 0; y < ch; y++) {
    const sy = oy + y;
    if (sy < 0 || sy >= h) continue;
    const from = Math.max(0, ox), to = Math.min(w, ox + cw);
    if (to <= from) continue;
    px.copy(out, (y * cw + (from - ox)) * 4, (sy * w + from) * 4, (sy * w + to) * 4);
  }
  return { px: out, width: cw, height: ch };
}
