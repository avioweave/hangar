// photo.js - the "blurry photo" (made-up fun for the blurry-photos course): a frame of the 3D view turned into the
// classic out-of-focus, shaken, grainy snapshot, as an image a course page can show. blurPixels is pure (node
// tested); blurryPhoto draws a canvas (the page's renderer canvas needs preserveDrawingBuffer, or render first).
//
//   const url = blurryPhoto(renderer.domElement).toDataURL('image/jpeg', 0.85);

export const PHOTO_DEFAULTS = { width: 480, height: 320, defocus: 4, motion: 14, angle: 0.35, grain: 0.13, vignette: 0.55, warm: 0.12, seed: 7 };

/** Separable box blur of radius r on RGBA bytes (in place, alpha untouched). */
function boxBlur(d, w, h, r) {
  if (r < 1) return;
  const tmp = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let c = 0; c < 3; c++) {           // across
    let acc = 0, n = 0;
    for (let x = -r; x < w + r; x++) {
      const xa = x + r, xr = x - r - 1;
      if (xa < w && xa >= 0) { acc += d[(y * w + xa) * 4 + c]; n++; }
      if (xr >= 0 && xr < w) { acc -= d[(y * w + xr) * 4 + c]; n--; }
      if (x >= 0 && x < w) tmp[(y * w + x) * 3 + c] = acc / Math.max(1, n);
    }
  }
  for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {           // down
    let acc = 0, n = 0;
    for (let y = -r; y < h + r; y++) {
      const ya = y + r, yr = y - r - 1;
      if (ya < h && ya >= 0) { acc += tmp[(ya * w + x) * 3 + c]; n++; }
      if (yr >= 0 && yr < h) { acc -= tmp[(yr * w + x) * 3 + c]; n--; }
      if (y >= 0 && y < h) d[(y * w + x) * 4 + c] = acc / Math.max(1, n);
    }
  }
}
/**
 * Make RGBA bytes (w x h) into a blurry snapshot in place: defocus (box blur twice ~ a soft lens), a shake streak of
 * `motion` px at `angle` (radians), warm faded color, grain and a dark vignette. Deterministic for a given seed.
 */
export function blurPixels(d, w, h, opts = {}) {
  const o = { ...PHOTO_DEFAULTS, ...opts };
  const r = Math.round(o.defocus); boxBlur(d, w, h, r); boxBlur(d, w, h, Math.max(1, r >> 1));
  if (o.motion > 0) {
    const src = new Uint8ClampedArray(d), n = Math.max(2, Math.round(o.motion)), dx = Math.cos(o.angle), dy = Math.sin(o.angle);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let R = 0, G = 0, B = 0;
      for (let k = 0; k < n; k++) {
        const t = k - n / 2, sx = Math.min(w - 1, Math.max(0, Math.round(x + dx * t))), sy = Math.min(h - 1, Math.max(0, Math.round(y + dy * t))), i = (sy * w + sx) * 4;
        R += src[i]; G += src[i + 1]; B += src[i + 2];
      }
      const i = (y * w + x) * 4; d[i] = R / n; d[i + 1] = G / n; d[i + 2] = B / n;
    }
  }
  let s = o.seed >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, vx = x / w - 0.5, vy = y / h - 0.5, vig = 1 - o.vignette * Math.min(1, (vx * vx + vy * vy) * 2.2);
    const g = (rnd() - 0.5) * 2 * o.grain * 255;
    const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
    const fade = (v, k) => (v * (1 - o.warm) + l * o.warm * k + 18 * o.warm) * vig + g;   // a little faded and warm
    d[i] = Math.max(0, Math.min(255, fade(d[i], 1.15))); d[i + 1] = Math.max(0, Math.min(255, fade(d[i + 1], 1.0))); d[i + 2] = Math.max(0, Math.min(255, fade(d[i + 2], 0.8)));
  }
  return d;
}
/** A blurry snapshot of `source` (a canvas or image) as a new canvas, cropped to the photo's aspect from the middle. */
export function blurryPhoto(source, opts = {}) {
  const o = { ...PHOTO_DEFAULTS, ...opts };
  const c = document.createElement('canvas'); c.width = o.width; c.height = o.height;
  const g = c.getContext('2d'), sw = source.width, sh = source.height, k = Math.min(sw / o.width, sh / o.height), cw = o.width * k, ch = o.height * k;
  g.drawImage(source, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, o.width, o.height);
  const img = g.getImageData(0, 0, o.width, o.height);
  blurPixels(img.data, o.width, o.height, o);
  g.putImageData(img, 0, 0);
  return c;
}
