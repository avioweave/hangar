// surface-detail.js - Bobbin's close-up surface layer (0.8.4), on src/common/surface-detail.js: the canopy as rip-stop
// nylon (a reinforcing thread grid in the normal map, satin sheen from a cloth clear-coat twin), rib seams with
// their stitching, the cell openings along the leading edge dark inside, the line tabs on the lower surface and a
// trailing-edge hem; the finish of every other part (fabric harness and webbing, steel buckles and carabiners,
// aluminum frame, cast engine, carbon propeller, HDPE tank).
//
//   map: ONE cell of the canopy (u = across the cell, rib to rib; v = the airfoil loop: 0 upper trailing edge ..
//        0.5 leading edge .. 1 lower trailing edge), 128 x 2048, repeated CELLS times across the span
//        (detailUvScale = [CELLS, 1] on the canopy's own uv, which runs evenly from tip to tip).
import { CELLS } from './paint.js';
import { MOUTH, ROWS, ARC, PLAN } from './shape.js';
import { field, stamp, seam, ripstop, packField, clamp } from '../../common/surface-detail.js';

/** Meters per unit of the tile: across one cell (mid-span), round the loop (twice the root chord, about). */
export const CELL_W = (2 * ARC.theta * (ARC.A + ARC.B) / 2) / CELLS, LOOP_M = 2.08 * PLAN.c0;
/** v of a chord fraction x on the lower (or upper) surface (shape.js loopAt inverted). */
export const loopV = (x, upper) => (upper ? Math.acos(clamp(2 * x - 1, -1, 1)) / (2 * Math.PI) : 0.5 + Math.acos(clamp(1 - 2 * x, -1, 1)) / (2 * Math.PI));
export const CANOPY_PANEL = Object.freeze({
  mouth: { v0: 0.502, v1: loopV(MOUTH, false), u0: 0.07, u1: 0.93 },   // the cell opening on the lower leading edge
  ripstop: 0.02,                                                        // reinforcing thread grid (m)
  hem: 0.03,                                                            // the trailing-edge hem (chord fraction)
  rowsV: Object.values(ROWS).map((x) => loopV(x, false)),               // line tabs on the ribs, lower surface
});

/** The canopy tile raster. Exported for tests. */
export function canopyField(W = 128, H = 2048) {
  const F = field(W, H), P = CANOPY_PANEL, mU = CELL_W, mV = LOOP_M;
  ripstop(F, mU, mV, { cell: P.ripstop, thread: 0.0012, height: 0.45 });
  // rib seams at both edges of the cell (the rib is sewn to the top and bottom skins), with a stitch line beside
  for (const u of [0.004, 0.996]) seam(F, [u, 0], [u, 1], mU, mV, 0.9);
  for (const u of [0.035, 0.965]) for (let v = 0; v < 1; v += 0.004) stamp(F, u, v, mU, mV, 0.003, (px, py, i) => { if (Math.hypot(px, py * 0.5) < 0.0016) { F.h[i] += 0.25; F.c[i] *= 0.95; } });
  // the cell opening: dark inside (the inner rib and the far wall in shadow), rounded at the ribs
  { const m = P.mouth, uc = (m.u0 + m.u1) / 2, vc = (m.v0 + m.v1) / 2, hx = (m.u1 - m.u0) / 2 * mU, hy = (m.v1 - m.v0) / 2 * mV;
    stamp(F, uc, vc, mU, mV, Math.max(hx, hy) + 0.01, (px, py, i) => {
      const q = Math.hypot(Math.max(0, Math.abs(px) - hx + 0.02), Math.max(0, Math.abs(py) - hy + 0.02)) - 0.02;
      if (q < 0) { const k = clamp(-q / 0.012); F.c[i] *= 1 - 0.78 * k; F.r[i] += 0.3 * k; F.h[i] -= 0.6 * k; }
    }); }
  // line tabs: small reinforced patches on the ribs at each attachment row (lower surface)
  for (const v of P.rowsV) for (const u of [0, 1]) stamp(F, u, v, mU, mV, 0.03, (px, py, i) => { const d = Math.hypot(px * 1.4, py); if (d < 0.022) { F.h[i] += 0.3; F.c[i] *= 0.9; F.r[i] -= 0.05; } });
  // trailing-edge hem on both surfaces, and the leading edge's reinforcement seam on top
  for (const v of [loopV(1 - P.hem, true), loopV(1 - P.hem, false)]) seam(F, [0, v], [1, v], mU, mV, 0.5);
  seam(F, [0, loopV(0.12, true)], [1, loopV(0.12, true)], mU, mV, 0.35);
  return F;
}
let cache = null;
/** The canopy tile set (made once), wrapped so it repeats across the span. */
export function bobbinDetailMaps() {
  if (!cache) cache = { canopy: packField(canopyField(), { wrap: true, normalScale: 1.2 }) };
  return cache;
}
/** Finishes while surface detail is on (common PART_FINISH names or values). */
export const BOBBIN_FINISH = Object.freeze({
  canopy: { roughness: 0.55, metalness: 0 },          // rip-stop nylon (sheen from the cloth twin)
  harness: 'fabric', webbing: { roughness: 0.75, metalness: 0 }, suit: 'fabric', boots: { roughness: 0.7, metalness: 0 },
  helmet: { roughness: 0.25, metalness: 0 }, visor: { roughness: 0.06, metalness: 0.2 },
  frame: { roughness: 0.3, metalness: 0.85, env: 3 },  // polished aluminum / stainless frame
  cage: { roughness: 0.35, metalness: 0.35, env: 1.6 },// powder-coated aluminum hoops
  steel: 'steel',                                      // buckles, carabiners, sleeves, prop hub, exhaust
  engine: { roughness: 0.45, metalness: 0.6, env: 2.4 },// cast aluminum, fins
  carbon: { roughness: 0.22, metalness: 0.05, env: 1.6 },// carbon-fiber propeller and reduction cover
  tank: 'plastic', skin: { roughness: 0.6, metalness: 0 }, speedbar: { roughness: 0.35, metalness: 0.8, env: 2.6 },
});
export const CLOTH = Object.freeze({ sheen: 1, sheenRoughness: 0.45, clearcoat: 0 });
