import { test } from "node:test";
import assert from "node:assert/strict";
import { backgroundOf, colourToAlpha, toTile } from "../src/main/topicPicture.mjs";

/** A BGRA picture w × h, white, with a teal square (and its soft edge) at x0..x1, y0..y1. */
function picture(w, h, [x0, y0, x1, y1]) {
  const px = Buffer.alloc(w * h * 4, 255);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = (y * w + x) * 4; px[i] = 160; px[i + 1] = 150; px[i + 2] = 0; px[i + 3] = 255; }
  return px;
}
const at = (px, w, x, y) => { const i = (y * w + x) * 4; return [px[i + 2], px[i + 1], px[i], px[i + 3]]; };

test("the white background becomes transparent, the drawing stays, a soft edge keeps its colour", () => {
  const px = picture(40, 40, [10, 10, 20, 20]);
  assert.deepEqual(backgroundOf(px, 40, 40), [255, 255, 255]);
  const i = (5 * 40 + 5) * 4; px[i] = 235; px[i + 1] = 230; px[i + 2] = 200; // a light teal pixel of an edge (B, G, R)
  colourToAlpha(px, [255, 255, 255]);
  assert.equal(at(px, 40, 0, 0)[3], 0, "white → transparent");
  assert.deepEqual(at(px, 40, 15, 15), [0, 150, 160, 255], "the drawing stays opaque");
  const [r, g, b, a] = at(px, 40, 5, 5);
  assert.ok(a > 25 && a < 55, `soft edge partly transparent (${a})`); assert.equal(r, 0); assert.ok(b > g && g > 0, "premultiplied teal, not grey");
});

test("the tile: cut to the drawing with a margin, widened to 11:6, centred, outside transparent", () => {
  const t = toTile(picture(200, 200, [80, 60, 119, 139]), 200, 200, { ratio: 11 / 6, pad: 0.1 }); // drawing 40 × 80
  assert.equal(t.height, 96); assert.equal(t.width, 176);           // 80 + 2·8 high, widened to 11:6
  assert.deepEqual(at(t.px, t.width, 88, 48).slice(0, 3), [0, 150, 160]); // the middle is the drawing
  assert.equal(at(t.px, t.width, 2, 48)[3], 0);                     // the side is transparent
});

test("a picture without a plain background (a photo) is not made transparent", () => {
  const px = picture(20, 20, [0, 0, 9, 19]); // half teal, half white: the corners disagree
  assert.equal(backgroundOf(px, 20, 20), null);
});

test("near-white noise of a generated background is transparent too", () => {
  const px = picture(30, 30, [10, 10, 19, 19]);
  for (let i = 0; i < px.length; i += 4) if (px[i] === 255) { const v = [254, 255, 253][(i / 4) % 3]; px[i] = v; px[i + 1] = v; px[i + 2] = v; } // 253–255 as generated
  const t = toTile(px, 30, 30, { ratio: 1, pad: 0 });
  assert.equal(t.width, 10); assert.equal(t.height, 10); // cut to the drawing, the noise is not "drawn"
});
