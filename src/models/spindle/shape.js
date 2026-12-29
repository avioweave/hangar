// shape.js - Spindle's shape as numbers and pure functions: the fuselage sections, the wing and tail planforms, the
// NACA 2412 section, the cabin openings, the gear and light positions. No three.js here (build.js turns these into
// meshes), so node tests can check the sizes against the realism targets.
//
// Spindle is a generic four-seat high-wing trainer with fixed tricycle gear and a strut-braced wing, sized like the
// common trainers of that class: span 11.0 m over the wingtip lights, length 8.2 m, height 2.72 m to the fin top,
// wheelbase 1.65 m, main-wheel track 2.55 m, propeller about 1.9 m across with about 0.35 m ground clearance.
// Ported from the same author's county simulator (web/js/models/plane-v2.js at county-sim 7f18db6; see README).
// Frame: nose toward -z, +y up, right wing +x, meters, tires touching y = 0.
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smooth = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const DEG = Math.PI / 180;

// ------------------------------------------------------------------ airfoils
/** NACA 4-digit section (m camber, p camber position, t thickness) between chord fractions f0..f1 as a closed loop of [x, y]. */
export function airfoil(m, p, t, f0, f1, n) {
  const up = [], lo = [];
  for (let i = 0; i <= n; i++) {
    const b = Math.PI * (i / n), x = f0 + (f1 - f0) * (1 - Math.cos(b)) / 2;
    const yt = thick(t, x);
    const yc = m === 0 ? 0 : x < p ? (m / (p * p)) * (2 * p * x - x * x) : (m / ((1 - p) ** 2)) * (1 - 2 * p + 2 * p * x - x * x);
    up.push([x, yc + yt]); lo.push([x, yc - yt]);
  }
  return [...up, ...lo.reverse()];
}
export const camber2412 = (x) => (x < 0.4 ? (0.02 / 0.16) * (0.8 * x - x * x) : (0.02 / 0.36) * (0.2 + 0.8 * x - x * x));
export function thick(t, x) { return 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4); }

// ------------------------------------------------------------------ wing
// Planform: constant chord 1.63 m out to 2.6 m, then tapering to 1.13 m at the tip cap (5.38 m); 1.7 degrees of
// dihedral outboard of the cabin; continuous over the cabin roof (stations start at the centerline).
export const WING = { y: 2.3, le: -2.02, rootChord: 1.63, tipChord: 1.13, kink: 2.6, tip: 5.38, tipCap: 5.47, dihedralDeg: 1.7, flap: [0.62, 3.0], aileron: [3.05, 5.25], hingeAt: 0.75 };
/** Span stations (meters from the centerline) and the airfoil at each: { x, y, zLE, chord }. */
export function wingAt(x) {
  const ax = Math.abs(x);
  const chord = ax < WING.kink ? WING.rootChord : WING.rootChord - (ax - WING.kink) / (5.5 - WING.kink) * 0.5;
  return { x, y: WING.y + Math.max(0, ax - 0.55) * Math.tan(WING.dihedralDeg * DEG), zLE: WING.le + (WING.rootChord - chord) * 0.25, chord };
}
export function wingStations(sx, x0, x1, extra = [1.4, 2.6, 4.0]) {
  const xs = [x0];
  for (const x of [0.55, ...extra]) if (x > x0 + 1e-3 && x < x1 - 1e-3) xs.push(x);
  xs.push(x1);
  return (sx < 0 ? xs.reverse() : xs).map((x) => wingAt(sx * x));
}
/** A point on the wing skin: span x (signed), chord fraction f, upper or lower surface. Returns [x, y, z]. */
export function wingPoint(x, f, upper) {
  const s = wingAt(x), c = camber2412(f), t = thick(0.12, f);
  return [x, s.y + (upper ? c + t : c - t) * s.chord, s.zLE + f * s.chord];
}
/** Wing area (both panels, m2) from the planform: about 16.2 m2, like other trainers of this class. */
export function wingArea() {
  let a = 0; const n = 200;
  for (let i = 0; i < n; i++) { const x = WING.tip * (i + 0.5) / n; a += wingAt(x).chord * WING.tip / n; }
  return 2 * a;
}
/** Mean aerodynamic chord: { len, le } (numerical, over one panel). */
export function mac() {
  let s1 = 0, s2 = 0, sl = 0; const n = 200;
  for (let i = 0; i < n; i++) { const w = wingAt(WING.tip * (i + 0.5) / n), dx = WING.tip / n; s1 += w.chord * dx; s2 += w.chord * w.chord * dx; sl += w.chord * w.zLE * dx; }
  return { len: s2 / s1, le: sl / s1 };
}

// ------------------------------------------------------------------ tail
export const STAB = { y: 1.79, half: 1.75, rootChord: 1.15, tipChord: 0.8, hinge: 0.63 };
export const stabAt = (x) => { const c = STAB.rootChord - (Math.abs(x) / STAB.half) * (STAB.rootChord - STAB.tipChord); return { x, y: STAB.y, zLE: 3.2 + (STAB.rootChord - c) * 0.5, chord: c }; };
// fin stations: x = height; the rudder hinges at its leading edge, z 4.02 (bottom) .. 4.04 (top)
export const FIN = [{ x: 1.8, zLE: 3.22, chord: 0.8 }, { x: 2.3, zLE: 3.52, chord: 0.52 }, { x: 2.74, zLE: 3.8, chord: 0.24 }];
export const RUDDER = { bottom: { x: 1.8, zLE: 4.02, chord: 0.27 }, top: { x: 2.72, zLE: 4.04, chord: 0.2 } };
/** The trim tab on the left elevator's trailing edge (span stations from the centerline, chord fractions of the stabilizer). */
export const TAB = { x0: 0.3, x1: 0.85, f0: 0.9 };

// ------------------------------------------------------------------ fuselage sections
/** Monotone cubic (Fritsch-Carlson) through keyframes: smooth, no overshoot between stations. */
export function monotone(xs, ys) {
  const n = xs.length, d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}
// z, top, bottom, waterline (widest), half width, squareness top / bottom. The cowl top rises to the windshield base
// (z -2.62, y 1.95); the windshield rakes up to the roof under the wing (y 2.28); behind the wing the top slopes down
// into the tail cone while the bottom sweeps up.
export const K = [
  [-3.58, 1.56, 1.04, 1.30, 0.30, 2.2, 2.2],
  [-3.48, 1.68, 0.94, 1.30, 0.41, 2.4, 2.4],
  [-3.20, 1.81, 0.88, 1.34, 0.50, 2.6, 2.5],
  [-2.62, 1.95, 0.89, 1.42, 0.555, 2.8, 2.6],
  [-2.30, 2.13, 0.93, 1.50, 0.57, 3.0, 2.8],
  [-1.98, 2.27, 0.95, 1.56, 0.578, 3.4, 3.0],
  [-1.40, 2.28, 0.96, 1.58, 0.58, 3.6, 3.0],
  [-0.70, 2.28, 0.98, 1.58, 0.575, 3.6, 3.0],
  [-0.39, 2.27, 1.00, 1.58, 0.56, 3.4, 2.9],
  [0.30, 2.12, 1.10, 1.60, 0.50, 3.0, 2.7],
  [1.20, 1.96, 1.30, 1.65, 0.36, 2.6, 2.5],
  [2.30, 1.88, 1.52, 1.72, 0.22, 2.3, 2.3],
  [3.40, 1.84, 1.68, 1.77, 0.11, 2.2, 2.2],
  [4.02, 1.82, 1.76, 1.79, 0.04, 2.0, 2.0],
];
export const Z0 = K[0][0], Z1 = K[K.length - 1][0];
const KZ = K.map((r) => r[0]);
const SEC = [1, 2, 3, 4, 5, 6].map((c) => monotone(KZ, K.map((r) => r[c])));
/** The body's cross-section at station z: { top, bot, wl, hw, sqT, sqB }. */
export function section(z) { return { top: SEC[0](z), bot: SEC[1](z), wl: SEC[2](z), hw: SEC[3](z), sqT: SEC[4](z), sqB: SEC[5](z) }; }
/** A point on the skin: a = -pi/2 (keel) .. 0 (waterline) .. pi/2 (top), side +1 right / -1 left; inset moves inward. */
export function fusPoint(z, a, side = 1, inset = 0) {
  const s = section(z), c = Math.max(0, Math.cos(a)), sn = Math.sin(a);
  const sq = sn > 0 ? s.sqT : s.sqB, hh = sn > 0 ? s.top - s.wl : s.wl - s.bot;
  let x = s.hw * Math.pow(c, 2 / sq), y = Math.sign(sn) * hh * Math.pow(Math.abs(sn), 2 / sq);
  if (inset) { x *= Math.max(0, 1 - inset / s.hw); y *= Math.max(0, 1 - inset / hh); }
  return [side * x, s.wl + y, z];
}
/** Half width of the skin at station z and height y. */
export function fusHalfWidth(z, y) {
  const s = section(z);
  const up = y > s.wl, hh = up ? s.top - s.wl : s.wl - s.bot, sq = up ? s.sqT : s.sqB;
  const sn = Math.pow(Math.min(0.999, Math.abs(y - s.wl) / hh), sq / 2);
  return s.hw * Math.pow(Math.sqrt(1 - sn * sn), 2 / sq);
}
/** Inside the body (superellipse section), with an optional margin in meters. */
export function insideBody(x, y, z, margin = 0) {
  if (z < Z0 || z > Z1) return false;
  const s = section(z);
  if (y < s.bot + margin || y > s.top - margin) return false;
  return Math.abs(x) < fusHalfWidth(z, y) - margin;
}

// ------------------------------------------------------------------ cabin openings (section angles a, stations z)
export const A_DB = -0.75;             // door bottom (y ~1.10)
export const A_SILL = 0.08;            // window sill (y ~1.75)
export const A_WT = 0.86;              // window top (y ~2.18)
export const A_RT = 1.09;              // door top / roof edge under the wing (y ~2.235)
export const Z_WB = -2.62;             // windshield base (firewall): the engine cowling ends here
export const NOSE_END = Z_WB;
export const PILLAR = 0.03;            // A-pillar width along z
export const Z_DR = -0.95, Z_B1 = -0.90;   // door rear edge, B-post rear (rear side window front)
export const Z_TE = -0.36;             // rear top window front (just behind the wing trailing edge at -0.39)
export const Z_RW1 = 0.55;             // the rear side window tapers to a point here
export const Z_RT1 = 1.15;             // the rear top window tapers to a point on the top centerline here
export const DOOR_FRAME = 0.025;
export const pillarZ = (a) => -2.0 - (A_RT - clamp(a, A_DB, A_RT)) * 0.32;
export const aSill = (z) => (z <= Z_B1 ? A_SILL : lerp(A_SILL, A_WT, smooth((z - Z_B1) / (Z_RW1 - Z_B1))));
export const aRT = (z) => (z <= Z_TE ? A_RT : lerp(A_RT, Math.PI / 2, smooth((z - Z_TE) / (Z_RT1 - Z_TE))));
export const DOOR_Z0 = (a) => pillarZ(a) + PILLAR;

/** Ring layout per detail d (0 finest .. 3): [kind, param]. */
export function ringsFor(d) {
  const cowl = [[-3.58, -3.52, -3.45, -3.34, -3.2, -3.0, -2.8], [-3.58, -3.5, -3.38, -3.2, -2.95], [-3.58, -3.46, -3.2, -2.9], [-3.58, -3.4, -3.0]][d];
  const wsN = [3, 2, 1, 0][d], doorN = [4, 3, 2, 1][d];
  const tail = [[-0.62, Z_TE, -0.1, 0.2, Z_RW1, 0.85, Z_RT1, 1.5, 1.9, 2.3, 2.75, 3.2, 3.6, 3.85, 4.02],
    [-0.62, Z_TE, 0.1, Z_RW1, 0.85, Z_RT1, 1.6, 2.1, 2.7, 3.3, 3.75, 4.02],
    [Z_TE, 0.1, Z_RW1, Z_RT1, 1.8, 2.6, 3.4, 4.02],
    [Z_TE, Z_RW1, Z_RT1, 2.2, 3.3, 4.02]][d];
  const r = cowl.map((z) => ['z', z]);
  r.push(['z', Z_WB]);
  for (let i = 1; i <= wsN; i++) r.push(['ws', i / (wsN + 1)]);
  r.push(['p0', 0], ['p1', 0]);
  for (let i = 1; i <= doorN; i++) r.push(['door', i / (doorN + 1)]);
  r.push(['z', Z_DR], ['z', Z_B1]);
  for (const z of tail) r.push(['z', z]);
  return r;
}
export function ringZ(ring, a) {
  const [k, p] = ring;
  if (k === 'z') return p;
  if (k === 'ws') return lerp(Z_WB, pillarZ(a), p);
  if (k === 'p0') return pillarZ(a);
  if (k === 'p1') return DOOR_Z0(a);
  return lerp(DOOR_Z0(a), Z_DR, p);
}
export const ringNominal = (ring) => (ring[0] === 'z' ? ring[1] : -1.5);
/** One side's angles (keel -> top) for a ring at nominal station z; block of each cell: 0 belly, 1 door lower, 2 window, 3 roof edge band, 4 roof / rear top window. */
export function sideAngles(z, d) {
  const n = [[5, 3, 3, 2, 4], [4, 2, 3, 1, 3], [3, 2, 2, 1, 2], [2, 1, 1, 1, 1]][d];
  const bounds = [-Math.PI / 2, A_DB, aSill(z), A_WT, Math.max(A_WT + 0.04, aRT(z)), Math.PI / 2];
  const a = [], blk = [];
  for (let b = 0; b < 5; b++) for (let i = 0; i < n[b]; i++) { a.push(lerp(bounds[b], bounds[b + 1], i / n[b])); blk.push(b); }
  a.push(Math.PI / 2);
  return { a, blk };
}
/** The fuselage grid for a detail level: point rows (outer or inset) and a region name per cell. */
export function fuselageGrid(d, inset = 0) {
  const rings = ringsFor(d);
  const P = [], BL = [];
  for (const ring of rings) {
    const { a, blk } = sideAngles(ringNominal(ring), d);
    const M = a.length, row = [], brow = [];
    for (let k = 0; k < M; k++) { row.push(fusPoint(ringZ(ring, a[k]), a[k], 1, inset)); brow.push(blk[k] ?? 4); }
    for (let k = M - 2; k >= 1; k--) { row.push(fusPoint(ringZ(ring, a[k]), a[k], -1, inset)); brow.push(blk[k - 1]); }
    P.push(row); BL.push(brow);
  }
  const iOf = (pred) => rings.findIndex(pred);
  const I = {
    WB: iOf((r) => r[0] === 'z' && r[1] === Z_WB), P0: iOf((r) => r[0] === 'p0'), P1: iOf((r) => r[0] === 'p1'),
    DR: iOf((r) => r[0] === 'z' && r[1] === Z_DR), B1: iOf((r) => r[0] === 'z' && r[1] === Z_B1),
    TE: iOf((r) => r[0] === 'z' && r[1] === Z_TE), RW1: iOf((r) => r[0] === 'z' && r[1] === Z_RW1), RT1: iOf((r) => r[0] === 'z' && r[1] === Z_RT1),
  };
  const region = (i, j) => {
    const b = BL[i][j];
    if (i >= I.WB && i < I.P0 && b >= 2) return 'ws';
    if (i >= I.P1 && i < I.DR && b >= 1 && b <= 3) return 'door';
    if (i >= I.B1 && i < I.RW1 && b === 2) return 'rearSide';
    if (i >= I.TE && i < I.RT1 && b === 4) return 'rearTop';
    return 'skin';
  };
  return { P, I, region, rings };
}

// ------------------------------------------------------------------ paint space (Needle's layout: the shared side patterns)
export const PZ0 = -3.62, PZ1 = 4.08;   // painted length (u 0..1)
export const paintU = (z) => (z - PZ0) / (PZ1 - PZ0);
export const paintV = (z, y) => { const q = section(z); return clamp((y - q.bot) / (q.top - q.bot)); };
/** Where the tail number sits on each side (between the wing's trailing edge and the stabilizer), meters. */
export const REG = { z0: 0.42, z1: 1.98, yc: 1.725, h: 0.27 };

// ------------------------------------------------------------------ gear, propeller, lights, seats
export const GEAR = { mainZ: -1.15, mainX: 1.275, mainR: 0.22, mainW: 0.15, noseZ: -2.8, noseR: 0.18, noseW: 0.12, steerDeg: 29 };
export const GROUND_Y = 0;
export const PROP = { hub: [0, 1.3, -3.6], radius: 0.95, spinnerR: 0.19, spinnerL: 0.34 };
/** Lamp positions, model frame. The landing and taxi lights sit in the left wing's leading edge. */
export const LIGHTS = {
  navLeft: [-5.47, 2.46, -1.84], navRight: [5.47, 2.46, -1.84], strobeLeft: [-5.48, 2.47, -1.62], strobeRight: [5.48, 2.47, -1.62],
  tail: [0, 1.83, 4.3], beacon: [0, 2.74, 3.9], landing: [-2.22, 2.31, -2.03], taxi: [-2.48, 2.31, -2.03],
};
/** Seats: hip point on each cushion [x, y, z] (y = cushion top), recline in radians. */
export const SEATS = {
  pilot: { at: [-0.27, 1.315, -1.2], recline: 0.18 }, copilot: { at: [0.27, 1.315, -1.2], recline: 0.18 },
  rearLeft: { at: [-0.25, 1.355, -0.36], recline: 0.15 }, rearRight: { at: [0.25, 1.355, -0.36], recline: 0.15 },
};
/** The pilot's eye in the left seat (about 0.76 m over the cushion). */
export const EYE = [-0.27, 2.07, -1.45];
/** Overall sizes from the constants (tests compare them with the class targets). */
export function dimensions() {
  return {
    span: 2 * LIGHTS.navRight[0] + 0.06, length: (RUDDER.bottom.zLE + RUDDER.bottom.chord) - (PROP.hub[2] - PROP.spinnerL), height: FIN[2].x,
    wheelbase: GEAR.mainZ - GEAR.noseZ, track: 2 * GEAR.mainX, propClearance: PROP.hub[1] - PROP.radius,
  };
}
