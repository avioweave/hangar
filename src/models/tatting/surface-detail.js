// surface-detail.js (0.8.5) - Tatting's layout on the common surface layer (src/common/surface-detail.js):
//   sail    Dacron: a fine weave, the panel seams running chordwise, the batten pockets (raised, stitched both sides)
//           and the leading-edge pocket's seam; sail uv = (span (s + 1) / 2, airfoil loop v)
//   canopy  the powered parachute's rip-stop nylon, one cell per tile (repeated CELLS times): thread grid, rib seams,
//           line tabs, hem and the dark cell openings at the leading edge
// and the finishes of every other part (anodized aluminum tubes, fiberglass pod, steel fittings, rubber, fabric).
import { field, seam, stamp, ripstop, packField, clamp } from '../../common/surface-detail.js';
import { WING } from './shape.js';
import { PPC } from './ppc.js';

/** Sail uv v of chord fraction x on the upper / lower surface (the loop of build.js loopAt). */
export const loopV = (x, upper) => (upper ? Math.acos(clamp(2 * x - 1, -1, 1)) / (2 * Math.PI) : 0.5 + Math.acos(clamp(1 - 2 * x, -1, 1)) / (2 * Math.PI));
/** Span positions of the battens (also built as geometry on the upper surface). */
export const BATTENS = [0.08, 0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.9].flatMap((s) => [-s, s]);
const SAIL_M = [WING.halfSpan * 2, 2.08 * (WING.rootChord + WING.tipChord) / 2];

export function sailField(W = 2048, H = 512) {
  const F = field(W, H), [mU, mV] = SAIL_M;
  ripstop(F, mU, mV, { cell: 0.004, thread: 0.0012, height: 0.12 });   // the Dacron weave (a fine, low grid)
  for (let k = 1; k < 12; k++) { const u = k / 12; if (Math.abs(u - 0.5) > 0.01) seam(F, [u, 0.02], [u, 0.98], mU, mV, 0.55); }
  seam(F, [0.5, 0], [0.5, 1], mU, mV, 0.8);   // the keel pocket
  for (const s of BATTENS) {   // batten pockets on the upper surface: raised, a stitch line each side
    const u = (s + 1) / 2, v0 = loopV(0.92, true), v1 = loopV(0.06, true);
    for (let v = v0; v < v1; v += 0.0015) stamp(F, u, v, mU, mV, 0.02, (px, py, i) => { const d = Math.abs(px); if (d < 0.011) { F.h[i] += 0.5 * (1 - d / 0.011); F.r[i] -= 0.04; } else if (d < 0.014) { F.h[i] -= 0.2; F.c[i] *= 0.93; } });
  }
  seam(F, [0, loopV(0.1, true)], [1, loopV(0.1, true)], mU, mV, 0.6);    // the leading-edge pocket (mylar inside)
  seam(F, [0, loopV(0.97, true)], [1, loopV(0.97, true)], mU, mV, 0.5);  // trailing-edge hem
  return F;
}

export const CELL_W = PPC.size().flatArea / PPC.P.PLAN.c0 / PPC.P.CELLS, CANOPY_LOOP = 2.08 * PPC.P.PLAN.c0;
export function ppcCanopyField(W = 128, H = 2048) {
  const F = field(W, H), mU = CELL_W, mV = CANOPY_LOOP;
  ripstop(F, mU, mV, { cell: 0.02, thread: 0.0012, height: 0.45 });
  for (const u of [0.004, 0.996]) seam(F, [u, 0], [u, 1], mU, mV, 0.9);
  for (const u of [0.03, 0.97]) for (let v = 0; v < 1; v += 0.004) stamp(F, u, v, mU, mV, 0.003, (px, py, i) => { if (Math.hypot(px, py * 0.5) < 0.0016) { F.h[i] += 0.25; F.c[i] *= 0.95; } });
  // the cell opening on the lower front: dark inside
  const v0 = loopV(0.005, false), v1 = loopV(PPC.P.MOUTH, false);
  stamp(F, 0.5, (v0 + v1) / 2, mU, mV, Math.max(mU, (v1 - v0) * mV), (px, py, i) => {
    const hx = mU / 2 - 0.03, hy = (v1 - v0) * mV / 2, q = Math.hypot(Math.max(0, Math.abs(px) - hx + 0.03), Math.max(0, Math.abs(py) - hy + 0.03)) - 0.03;
    if (q < 0) { const k = clamp(-q / 0.012); F.c[i] *= 1 - 0.8 * k; F.r[i] += 0.3 * k; F.h[i] -= 0.6 * k; }
  });
  for (const x of Object.values(PPC.P.ROWS)) for (const u of [0, 1]) stamp(F, u, loopV(x, false), mU, mV, 0.03, (px, py, i) => { if (Math.hypot(px * 1.4, py) < 0.022) { F.h[i] += 0.3; F.c[i] *= 0.9; } });
  for (const v of [loopV(0.97, true), loopV(0.97, false)]) seam(F, [0, v], [1, v], mU, mV, 0.5);
  return F;
}
let cache = null;
export function tattingDetailMaps() {
  if (!cache) cache = { sail: packField(sailField(), { normalScale: 1.1 }), canopy: packField(ppcCanopyField(), { wrap: true, normalScale: 1.2 }) };
  return cache;
}
/** Finishes while surface detail is on (common PART_FINISH names or values). */
export const TATTING_FINISH = Object.freeze({
  sail: 'dacron', canopy: { roughness: 0.55, metalness: 0 },
  tube: { roughness: 0.28, metalness: 0.85, env: 3.4 },      // anodized aluminum (wing frame, mast, cart tubes)
  frame: { roughness: 0.3, metalness: 0.8, env: 3 },         // the cart's painted / anodized frame in the accent color
  pod: { roughness: 0.18, metalness: 0, env: 1.4 },          // gel-coated fiberglass pod and spats
  steel: 'steel', engine: { roughness: 0.45, metalness: 0.6, env: 2.4 }, carbon: { roughness: 0.22, metalness: 0.05, env: 1.6 },
  tank: 'plastic', seat: 'fabric', harness: 'fabric', suit: 'fabric', helmet: { roughness: 0.25, metalness: 0 }, visor: { roughness: 0.06, metalness: 0.2 },
  rubber: { roughness: 0.92, metalness: 0 }, dark: { roughness: 0.7, metalness: 0 }, skin: { roughness: 0.6, metalness: 0 }, cage: { roughness: 0.35, metalness: 0.35, env: 1.6 },
});
export const CLOTH = Object.freeze({ sheen: 1, sheenRoughness: 0.45, clearcoat: 0 });
