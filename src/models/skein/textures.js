// textures.js - Skein's close-up surface maps, drawn in pure JS (no canvas, no image files, nothing to license), so
// node can build and test them. Each maker returns raw RGBA bytes; skein.js / build.js wrap them in DataTextures.
//   fabricTile     the envelope: one gore wide x one panel tall. Raised load tapes on the seams (vertical) and panel
//                  joins (horizontal), the rip-stop nylon puffed out between them, small puckers along the tapes
//   nomexTile      the skirt: a heavier, coarser fire-resistant weave with a panel seam
//   wickerTile     the basket: horizontal weavers over upright stakes (color, normal, roughness)
//   leatherTile    suede and leather: a soft grain
// Normal maps are tangent space (x right along u, y along v), built from a height field.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
/** A tiny repeatable value noise (integer lattice, wraps every `p` cells). */
function hash(x, y, s = 1) { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s, 2246822519)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) & 65535) / 65535; }
function noise(x, y, p, s = 1) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, w = (a) => ((a % p) + p) % p;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(w(xi), w(yi), s), b = hash(w(xi + 1), w(yi), s), c = hash(w(xi), w(yi + 1), s), d = hash(w(xi + 1), w(yi + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** Height field -> tangent-space normal bytes. mx, my = meters across the tile in x and y; k = strength. */
export function normalsFromHeight(h, W, H, mx, my, k = 1, float = false) {
  const out = float ? new Float32Array(W * H * 4) : new Uint8Array(W * H * 4), at = (x, y) => h[((y + H) % H) * W + ((x + W) % W)], q = float ? (v) => v : (v) => Math.round(v * 255);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) / (2 * mx / W), dy = (at(x, y + 1) - at(x, y - 1)) / (2 * my / H);
    const nx = -dx * k, ny = -dy * k, l = Math.hypot(nx, ny, 1), i = (y * W + x) * 4;
    out[i] = q(nx / l * 0.5 + 0.5); out[i + 1] = q(ny / l * 0.5 + 0.5); out[i + 2] = q(1 / l * 0.5 + 0.5); out[i + 3] = q(1);
  }
  return out;
}
const gray = (v, W, H) => { const o = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i++) { const g = Math.round(clamp(v[i]) * 255); o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = g; o[i * 4 + 3] = 255; } return o; };

/**
 * The envelope tile: x across one gore (0..1 = seam to seam), y along one panel (0..1 = tape to tape). gw, ph = the
 * gore width and panel height in meters (about 3.2 x 1.6 m at the equator of a 90,000 cubic-foot envelope). Heights
 * in meters (the puff is a few cm: the shape itself already bulges between the vertical tapes). Returns
 * { W, H, height, normal, rough } (rough: the satin nylon ~0.55, the tapes a little rougher).
 */
export function fabricTile({ W = 256, H = 128, gw = 3.2, ph = 1.6, tape = 0.05, htape = 0.03 } = {}) {
  const h = new Float32Array(W * H), r = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W, v = (y + 0.5) / H, i = y * W + x;
    const du = Math.min(u, 1 - u) * gw, dv = Math.min(v, 1 - v) * ph;   // meters to the nearest vertical / horizontal tape
    const onV = 1 - smooth(tape * 0.35, tape * 0.6, du), onH = 1 - smooth(htape * 0.35, htape * 0.6, dv);
    const puff = 0.012 * Math.sqrt(Math.sin(Math.PI * u)) * Math.sqrt(Math.sin(Math.PI * v));   // rip-stop puffed out between tapes
    // puckers: shallow wrinkles fanning out from the tapes where the fabric is gathered, fading over ~12 cm
    const near = Math.min(du, dv), fade = Math.exp(-near / 0.12) * (1 - Math.max(onV, onH));
    const wr = Math.sin((u * gw * 9 + v * ph * 4) + 2.2 * noise(u * 6, v * 3, 6, 3)) * 0.0016 * fade;
    h[i] = puff + wr + 0.003 * Math.max(onV, onH) + 0.00008 * (noise(u * 24, v * 12, 24, 7) - 0.5);
    r[i] = 0.55 + 0.12 * Math.max(onV, onH) + 0.03 * (noise(u * 32, v * 16, 32, 9) - 0.5);
  }
  // (float normals: the slopes are gentle, so 8-bit normals would show contour bands once scaled up)
  return { W, H, height: h, normal: normalsFromHeight(h, W, H, gw, ph, 1), normalF: normalsFromHeight(h, W, H, gw, ph, 1, true), rough: gray(r, W, H) };
}

/** The skirt tile: a coarse fire-resistant weave (threads every ~4 mm drawn as a soft basket weave), one seam. */
export function nomexTile({ W = 128, H = 128, size = 0.5 } = {}) {
  const h = new Float32Array(W * H), r = new Float32Array(W * H), n = 64;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W, v = (y + 0.5) / H, i = y * W + x;
    const cx = u * n, cy = v * n, over = (Math.floor(cx) + Math.floor(cy)) % 2;
    const t = over ? Math.sin(Math.PI * (cx % 1)) : Math.sin(Math.PI * (cy % 1));
    const seam = 1 - smooth(0.004, 0.012, Math.min(u, 1 - u) * size);
    h[i] = 0.0006 * t + 0.002 * seam; r[i] = 0.82 + 0.08 * (1 - t) + 0.05 * seam;
  }
  return { W, H, normal: normalsFromHeight(h, W, H, size, size, 1), rough: gray(r, W, H) };
}

/**
 * Wicker: upright stakes every `stake` m with horizontal weavers (cane about 8 mm) passing in front and behind them,
 * alternating row by row. size = meters across the tile. Returns { W, H, color (sRGB bytes), normal, rough }.
 */
export function wickerTile({ W = 256, H = 256, size = 0.32, stake = 0.04, weaver = 0.008 } = {}) {
  const h = new Float32Array(W * H), r = new Float32Array(W * H), col = new Uint8Array(W * H * 4);
  const ns = Math.round(size / stake), nw = Math.round(size / weaver);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W, v = (y + 0.5) / H, i = y * W + x;
    const sx = u * ns, row = Math.floor(v * nw), fy = (v * nw) % 1;
    const front = ((Math.floor(sx) + row) % 2) === 0;   // the weaver passes in front of this stake span
    const bow = Math.sin(Math.PI * (sx % 1));          // weavers bow out between stakes
    const round = Math.sqrt(Math.max(0, 1 - (2 * fy - 1) ** 2));   // a round cane in section
    const gap = smooth(0.02, 0.12, fy) * smooth(0.02, 0.12, 1 - fy);
    h[i] = (0.0025 * round + (front ? 0.0016 : -0.0016) * bow) * gap - 0.002 * (1 - gap);
    const shade = 0.72 + 0.28 * round * gap - (front ? 0 : 0.1 * (1 - bow)) + 0.08 * (hash(row, Math.floor(sx), 5) - 0.5) + 0.05 * (noise(u * 40, v * 6, 40, 2) - 0.5);
    const c = [0.74 * shade, 0.55 * shade, 0.32 * shade].map((k) => Math.round(clamp(k) * 255));
    col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2]; col[i * 4 + 3] = 255;
    r[i] = 0.72 + 0.2 * (1 - gap) + 0.06 * (1 - round);
  }
  return { W, H, color: col, normal: normalsFromHeight(h, W, H, size, size, 1), rough: gray(r, W, H) };
}

/** Leather / suede grain: soft pebbling and a few creases. size = meters across. */
export function leatherTile({ W = 128, H = 128, size = 0.2, suede = false } = {}) {
  const h = new Float32Array(W * H), r = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W, v = (y + 0.5) / H, i = y * W + x;
    const pebble = noise(u * 48, v * 48, 48, 11) * 0.6 + noise(u * 16, v * 16, 16, 12) * 0.4;
    h[i] = 0.0004 * pebble; r[i] = (suede ? 0.9 : 0.62) + 0.08 * (pebble - 0.5);
  }
  return { W, H, normal: normalsFromHeight(h, W, H, size, size, 1), rough: gray(r, W, H) };
}
