// surface-detail.js - Whorl's close-up surface layer (0.8.3), on the shared machinery in src/common/surface-detail.js:
// panel seams and access-panel outlines, rivet lines (mostly flush; raised only on the tail boom splices), the fuel
// filler caps with a placard plate beside them, the engine cowling's access doors with quarter-turn fasteners, a
// faint well-kept exhaust stain behind the exhaust stack, and the finish of every metal part.
//
//   maps:
//     body   the body's paint uv (shape.js paintU / paintV: u = nose -> tail end, v = keel -> top of the local
//            section; both sides alike, as on the real airframe), 4096 x 512
//     cowl   the engine cowling's own uv (u = t front -> back, v = angle round it from the bottom: right side 0.25,
//            top 0.5, left side 0.75), 1024 x 512, so the stain stays on the exhaust's (right) side
// Levels: high = cavity, normals, roughness / metalness maps and the soot; medium = a faint cavity only; low = the
// flat finish values. The demo's Surface detail box switches it; off = plain paint (no maps, no
// environment map, no clear coat).
import { Z0, Z1, section, paintU, COWL, PILOT_DOOR, CABIN_DOOR } from './shape.js';
import { field, stamp, seam, plate, ring, fastener, soft, streak, rivetRow, fillerCap, packField, clamp } from '../../common/surface-detail.js';

const LEN = Z1 - Z0;
const heightAt = (z) => { const q = section(z); return q.top - q.bot; };

/** Body features (z stations in meters, v = keel 0 .. top 1). Tests sample these. */
export const BODY_PANEL = Object.freeze({
  // full-height skin joints, kept off the door openings (the doors wear the same uv): ahead of the pilot doors, the
  // aft cabin bulkhead, the cabin-to-tail-cone joint, the boom attach ring and the boom's own joints, the tail cone
  rings: [-1.24, 0.75, 1.1, 1.7, 2.3, 3.45, 5.0, 5.62],
  lowerLap: { v: 0.06, z0: -2.25, z1: 1.1 },                       // the lower skin's lap joint along the belly
  sideLap: { v: 0.5, z0: 0.75, z1: 2.3 },                          // the aft fuselage's side lap joint
  baggage: { z0: 0.8, z1: 1.06, v0: 0.2, v1: 0.55 },               // baggage door outline with a flush latch
  noseBay: { z0: -2.25, z1: -1.95, v0: 0.015, v1: 0.085 },          // avionics access panel under the nose
  fuelCap: { z: 1.3, v: 0.8, r: 0.042 },                           // filler cap each side (main left, auxiliary right)
  placard: { du: 0.1, dv: -0.005, hx: 0.04, hy: 0.022 },           // the plate beside it (no text drawn)
  boomRivets: { v: [0.22, 0.78], z0: 2.3, z1: 5.95, pitch: 0.04 },  // longitudinal rows on the boom
  spliceRivets: [2.3, 3.45, 5.0],                                  // raised rivet rows each side of these joints
});
/** Cowling features: t = 0 front .. 1 back, a = angle round it (0 = right side, PI/2 = top). */
export const COWL_PANEL = Object.freeze({
  rings: [0.1, 0.9],
  door: { t0: 0.42, t1: 0.72, a0: 0.18, a1: 1.05 },                 // an access door each side (mirrored on the left)
  exhaust: { t: 0.8, a: Math.PI / 2 - 0.5 },                       // where the stack stands (build.js)
  stain: { t0: 0.84, t1: 1.0, amount: 0.52 },
});
export const cowlV = (a) => ((a + Math.PI / 2) / (Math.PI * 2) + 1) % 1;
export const bodyUV = (z, v) => [paintU(z), v];
const COWL_LEN = COWL.z1 - COWL.z0, COWL_ROUND = 2.2;   // meters along / round (the round is approximate)

const inDoor = (z) => (z > PILOT_DOOR.z0 - 0.03 && z < PILOT_DOOR.z1 + 0.03) || (z > CABIN_DOOR.z0 - 0.03 && z < CABIN_DOOR.z1 + 0.03);

/** The body raster (paint uv). Exported for tests. */
export function bodyField(W = 4096, H = 512) {
  const F = field(W, H), U = (z) => (z - Z0) / LEN, P = BODY_PANEL;
  const vline = (z, v0 = 0, v1 = 1, depth = 0.85) => seam(F, [U(z), v0], [U(z), v1], LEN, heightAt(z), depth);
  const hline = (v, z0, z1, depth = 0.7) => {
    const n = Math.max(1, Math.ceil((z1 - z0) / 0.2));
    for (let k = 0; k < n; k++) { const a = z0 + (z1 - z0) * k / n, b = z0 + (z1 - z0) * (k + 1) / n; if (inDoor((a + b) / 2) && v > 0.08) continue; seam(F, [U(a), v], [U(b), v], LEN, heightAt((a + b) / 2), depth); }
  };
  for (const z of P.rings) if (!inDoor(z)) vline(z);
  hline(P.lowerLap.v, P.lowerLap.z0, P.lowerLap.z1);
  hline(P.sideLap.v, P.sideLap.z0, P.sideLap.z1);
  // flush rivets along the cabin's aft joints and the side lap (barely there), raised ones at the boom splices
  for (const z of [0.75, 1.1, 1.7]) for (const dz of [-0.015, 0.015]) rivetRow(F, [U(z + dz), 0.04], [U(z + dz), 0.96], LEN, heightAt(z), { pitch: 0.045 });
  rivetRow(F, [U(P.sideLap.z0), P.sideLap.v + 0.012], [U(P.sideLap.z1), P.sideLap.v + 0.012], LEN, heightAt(1.5), { pitch: 0.045 });
  for (const z of P.spliceRivets) for (const dz of [-0.018, 0.018]) rivetRow(F, [U(z + dz), 0.01], [U(z + dz), 0.99], LEN, heightAt(z), { pitch: 0.03, raised: true, r: 0.003 });
  for (const v of P.boomRivets.v) rivetRow(F, [U(P.boomRivets.z0), v], [U(P.boomRivets.z1), v], LEN, heightAt(4), { pitch: P.boomRivets.pitch });
  // access panels
  { const b = P.baggage, zc = (b.z0 + b.z1) / 2, h = heightAt(zc);
    plate(F, U(zc), (b.v0 + b.v1) / 2, (b.z1 - b.z0) / 2, (b.v1 - b.v0) / 2 * h, 0.02, LEN, h);
    fastener(F, U(b.z1 - 0.03), (b.v0 + b.v1) / 2, LEN, h, { r: 0.009, metal: true }); }   // its flush latch
  { const b = P.noseBay, zc = (b.z0 + b.z1) / 2, h = heightAt(zc);
    plate(F, U(zc), (b.v0 + b.v1) / 2, (b.z1 - b.z0) / 2, Math.max(0.02, (b.v1 - b.v0) / 2 * h), 0.01, LEN, h);
    for (const dz of [-1, 1]) fastener(F, U(zc + dz * ((b.z1 - b.z0) / 2 - 0.02)), (b.v0 + b.v1) / 2, LEN, h, { metal: true }); }
  // fuel filler cap with its placard
  { const f = P.fuelCap; fillerCap(F, U(f.z), f.v, LEN, heightAt(f.z), { r: f.r, placard: P.placard }); }
  // light wear: a little grime along the belly by the skid cross tubes
  soft(F, 0.3, 0.0, LEN, heightAt(-0.5), 1.2, (px, py) => Math.max(0, 1 - Math.abs(py) / 0.05) * Math.max(0, 1 - Math.abs(px) / 1.2), { dark: 0.03, rough: 0.06 });
  return F;
}

/** The cowling raster (cowl uv). Exported for tests. */
export function cowlField(W = 1024, H = 512) {
  const F = field(W, H), C = COWL_PANEL;
  for (const t of C.rings) seam(F, [t, 0.02], [t, 0.98], COWL_LEN, COWL_ROUND, 0.8);
  for (const side of [1, -1]) {
    const d = C.door, a0 = side > 0 ? d.a0 : Math.PI - d.a1, a1 = side > 0 ? d.a1 : Math.PI - d.a0;
    const v0 = cowlV(a0), v1 = cowlV(a1), tc = (d.t0 + d.t1) / 2, vc = (v0 + v1) / 2;
    plate(F, tc, vc, (d.t1 - d.t0) / 2 * COWL_LEN, Math.abs(v1 - v0) / 2 * COWL_ROUND, 0.02, COWL_LEN, COWL_ROUND);
    // quarter-turn fasteners round the door (bare stainless)
    for (let k = 0; k <= 4; k++) for (const v of [Math.min(v0, v1) + 0.006, Math.max(v0, v1) - 0.006]) fastener(F, d.t0 + (d.t1 - d.t0) * k / 4, v, COWL_LEN, COWL_ROUND, { metal: true });
    for (const t of [d.t0 + 0.012, d.t1 - 0.012]) fastener(F, t, vc, COWL_LEN, COWL_ROUND, { metal: true });
  }
  // the exhaust: a heat ring round the stack's base and a faint soot streak aft of it
  { const e = C.exhaust, v = cowlV(e.a), s = C.stain;
    stamp(F, e.t, v, COWL_LEN, COWL_ROUND, 0.14, (px, py, i) => { const d = Math.hypot(px, py); if (d < 0.14 && d > 0.07) F.s[i] = Math.max(F.s[i], 0.18 * (1 - (d - 0.07) / 0.07)); });
    streak(F, s.t0, v, COWL_LEN, COWL_ROUND, { len: (s.t1 - s.t0) * COWL_LEN, w0: 0.06, w1: 0.13, drift: 0.04, amount: s.amount, lanes: 3, rough: 0.03, seed: 3, fade: 0.9 }); }
  return F;
}

let cache = null;
/** The shared map sets { body, cowl } (made once, the first time a Whorl is built). */
export function whorlDetailMaps() {
  if (!cache) cache = { body: packField(bodyField()), cowl: packField(cowlField()) };
  return cache;
}
/** The finish of Whorl's metal and other parts while surface detail is on. */
export const WHORL_FINISH = Object.freeze({
  rotor: 'steel',                                   // rotor head, grips, mast, pitch links, tail hub and shaft, intake slats
  swash: { roughness: 0.3, metalness: 0.9, env: 4 },     // machined swashplate and sleeve
  skid: { roughness: 0.38, metalness: 0.6, env: 2.4 },   // aluminum skid tubes under a clear lacquer
  chrome: 'chrome',                                 // door handles
  hinge: 'steel',
  exhaust: 'heat',
  blade: { roughness: 0.3, metalness: 0.1 },        // painted composite blades
  grille: { roughness: 0.75, metalness: 0.4, env: 1.2 }, // intake mesh
});
export { clamp };
