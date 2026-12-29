// shape.js - Darner's sizes, the envelope's shape, the lofted gondola (sections, openings, inner shell), the engines,
// fins and lines, plus the walk space the gondola makes for the shared walk system (src/common/walk/walk.js). Pure
// math, node tested.
//
// A generic light passenger blimp (a non-rigid airship: the envelope keeps its shape from gas pressure) of the
// 130,000-150,000 cubic-foot class: envelope 52 m long and 12.8 m across (fineness 4.1), about 4,200 m3 of helium,
// two air ballonets; four tail fins in a + with rudders and elevators; a gondola 7.4 m long and 2.3 m wide for a pilot,
// a copilot and six passengers (eight seats, the size of the real class); two ducted propellers on outriggers that swivel for vectored thrust; one landing
// wheel under the gondola and a bumper under the lower fin. Model frame: the landing wheel on y = 0, x right, z toward
// the tail, meters (the nose faces -z).

export const ENVELOPE = { length: 52, radius: 6.4, axisY: 9.6, noseZ: -21, maxAt: 0.4, tailPow: 0.85 };
export const TAIL_Z = ENVELOPE.noseZ + ENVELOPE.length;
const NOSE_POW = 2.3;

/** The envelope's radius at a fraction t along it (0 nose .. 1 tail): a blunt elliptic nose, a long tapering tail. */
export function radiusAt(t) {
  const { radius: R, maxAt: m, tailPow: p } = ENVELOPE;
  if (t <= 0 || t >= 1) return 0;
  if (t < m) return R * Math.max(0, 1 - ((m - t) / m) ** NOSE_POW) ** (1 / NOSE_POW);   // (a superellipse: blunter than an ellipse)
  return R * Math.max(0, 1 - ((t - m) / (1 - m)) ** 2) ** p;
}
export const tAtZ = (z) => (z - ENVELOPE.noseZ) / ENVELOPE.length;
export const radiusAtZ = (z) => radiusAt(tAtZ(z));
/** The envelope's volume (m3), a solid of revolution. */
export function envelopeVolume(steps = 2000) {
  let v = 0; const dz = ENVELOPE.length / steps;
  for (let i = 0; i < steps; i++) { const r = radiusAt((i + 0.5) / steps); v += Math.PI * r * r * dz; }
  return v;
}
/** The underside of the envelope (y) at z. */
export const envelopeBottom = (z) => ENVELOPE.axisY - radiusAtZ(z);
/** A point on the envelope skin: a = angle round from the top (+ toward the right side), z along. */
export const envelopePoint = (a, z, lift = 0) => { const r = radiusAtZ(z) + lift; return [Math.sin(a) * r, ENVELOPE.axisY + Math.cos(a) * r, z]; };

// ---- gondola: a lofted shell. Sections are rounded rectangles (flat sides, flat floor and roof, round corners) that
// taper in plan to a rounded bow at the front and a rounded stern at the back; the belly lifts and the roof dips
// toward both ends. The wall is `wall` thick: an outer skin and an inner skin joined round every opening.
const T = 0.06;
export const GONDOLA = {
  front: -4.2, rear: 3.2, halfW: 1.15, wall: T, corner: 0.18,
  noseLen: 1.3, tailLen: 0.6,                          // the tapered bow and stern
  belly: 0.7, floor: 0.85, ceiling: 2.85, roof: 2.95,   // y: the belly skin, the cabin floor, the ceiling, the roof skin
  sill: 1.65, head: 2.55,                               // side window bottoms and tops
  windscreen: { sill: 1.4, head: 2.55, back: -2.75 },   // the wraparound windscreen over the bow, back to z = back
  windows: [[-2.55, -1.85], [-1.6, -0.9], [-0.65, 0.05], [0.3, 1.0]],   // side windows (z ranges), both sides; the left side has one more aft
  windowAftLeft: [1.6, 2.4],
  door: { side: 1, z0: 1.6, z1: 2.5, top: 2.72 },       // on the right, hinged at its front edge, swings out
  wheel: { z: 1.0, r: 0.3, w: 0.16 },
};
GONDOLA.inner = GONDOLA.halfW - T;
GONDOLA.zBow = GONDOLA.front + GONDOLA.noseLen;         // where the full section starts
GONDOLA.zStern = GONDOLA.rear - GONDOLA.tailLen;        // and ends
/** The side heights every section carries (so window, door and floor edges are rows of the loft). */
export const SIDE_ROWS = [GONDOLA.floor, GONDOLA.windscreen.sill, GONDOLA.sill, 2.1, GONDOLA.head, GONDOLA.door.top];

/** The section at z: half width, belly and roof heights, corner radius. inset > 0 = the inner skin. */
export function gondolaSection(z, inset = 0) {
  const G = GONDOLA, n = Math.min(1, Math.max(0, (G.zBow - z) / G.noseLen)), q = Math.min(1, Math.max(0, (z - G.zStern) / G.tailLen));
  const f = n > 0 ? Math.sqrt(Math.max(0, 1 - n * n)) : q > 0 ? Math.sqrt(Math.max(0, 1 - q * q)) : 1;
  const w = Math.max(0, G.halfW * f - inset), yb = G.belly + 0.36 * n * n + 0.32 * q ** 1.5 + inset, yt = G.roof - 0.15 * n * n - 0.22 * q * q - inset;
  const rc = Math.max(0, Math.min(G.corner - inset * 0.5, w * 0.95, (yt - yb) / 2 - 0.01));
  return { w, yb, yt, rc };
}
/**
 * The ring of points round a section (right half from the bottom center up to the top center, then the left half
 * back down), as [x, y] pairs. Every section has the same count, so neighbors join quad by quad. `arc` = points per
 * corner. Side points sit at SIDE_ROWS heights (clamped to the flat side).
 */
export function gondolaRing(z, inset = 0, arc = 4) {
  const { w, yb, yt, rc } = gondolaSection(z, inset), half = [];
  const flat = Math.max(0, w - rc), lo = yb + rc, hi = yt - rc;
  half.push([0, yb], [flat / 2, yb]);
  for (let k = 0; k <= arc; k++) { const a = -Math.PI / 2 + (k / arc) * Math.PI / 2; half.push([flat + Math.cos(a) * rc, lo + Math.sin(a) * rc]); }
  for (const y of SIDE_ROWS) half.push([w, Math.min(hi, Math.max(lo, y))]);
  for (let k = 0; k <= arc; k++) { const a = (k / arc) * Math.PI / 2; half.push([flat + Math.cos(a) * rc, hi + Math.sin(a) * rc]); }
  half.push([flat / 2, yt], [0, yt]);
  const left = half.slice(1, -1).reverse().map(([x, y]) => [-x, y]);
  return [...half, ...left];
}
/** Indices into the ring: the side rows on the right (from the bottom) and their mirror on the left. */
export function ringIndex(arc = 4) {
  const right = (k) => 2 + arc + 1 + k, len = 2 * (2 + 2 * (arc + 1) + SIDE_ROWS.length + 2) - 2;
  return { right, left: (k) => len - right(k), len, rows: SIDE_ROWS.length };
}
/** The stations (z) of the loft: bow and stern clustered, every opening edge exact, the middle filled to `step`. */
export function gondolaStations({ bow = 10, stern = 7, step = 0.35 } = {}) {
  const G = GONDOLA, zs = new Set([G.front, G.rear, G.zBow, G.zStern, G.windscreen.back, G.door.z0, G.door.z1, ...G.windows.flat(), ...G.windowAftLeft]);
  for (let i = 1; i < bow; i++) zs.add(G.zBow - G.noseLen * Math.cos((i / bow) * Math.PI / 2));
  for (let i = 1; i < stern; i++) zs.add(G.zStern + G.tailLen * Math.sin((i / stern) * Math.PI / 2));
  const s = [...zs].sort((a, b) => a - b), out = [s[0]];
  for (let i = 1; i < s.length; i++) { const a = out[out.length - 1], b = s[i], k = Math.ceil((b - a) / step - 1e-9); for (let j = 1; j <= k; j++) out.push(a + (b - a) * j / k); }
  return out.filter((z, i, a) => i === 0 || z - a[i - 1] > 1e-6);
}
/**
 * The openings in the loft: for the quad between stations z0..z1 on side row band k (between SIDE_ROWS[k] and [k+1]),
 * side 'right' | 'left', or the windscreen (both sides and through the bow). Returns 'windscreen' | 'window' | 'door'
 * or null (skin).
 */
export function openingAt(z0, z1, side, k) {
  const G = GONDOLA, zc = (z0 + z1) / 2, y0 = SIDE_ROWS[k], y1 = SIDE_ROWS[k + 1];
  if (y1 === undefined) return null;
  const inRows = (a, b) => y0 >= a - 1e-9 && y1 <= b + 1e-9;
  if (zc < G.windscreen.back && inRows(G.windscreen.sill, G.windscreen.head)) return 'windscreen';
  if (side === 'right' && G.door.side > 0 && zc > G.door.z0 && zc < G.door.z1 && inRows(G.floor, G.door.top)) return 'door';
  const wins = side === 'left' ? [...G.windows, G.windowAftLeft] : G.windows;
  if (wins.some(([a, b]) => zc > a && zc < b) && inRows(G.sill, G.head)) return 'window';
  return null;
}
/** The flat side's x at height y in the full section (outer skin). */
export const sideX = (inset = 0) => GONDOLA.halfW - inset;

export const ENGINE = { x: 2.45, y: 2.05, z: -0.9, duct: 0.78, ductLen: 0.45, prop: 0.7, blades: 5, pivotZ: -0.75, vectorMin: -30, vectorMax: 90 };
ENGINE.ductZ = ENGINE.pivotZ - ENGINE.ductLen / 2 + 0.1;   // (the duct's leading edge; the pod sits ahead of it)
export const FIN = { rootZ0: 20.5, rootZ1: 29.6, tipZ0: 25.2, tipZ1: 29.4, tipR: 7.6, hingeZ: 27.7, thick: 0.12 };
export const FIN_ANGLES = { top: 0, right: Math.PI / 2, bottom: Math.PI, left: -Math.PI / 2 };   // a + of four fins (roll angle from the top, clockwise seen from behind)

// ---- inside: two crew seats at the front, six passenger seats in three rows, a panel, a rear cabinet
const SEAT = { w: 0.5, d: 0.52, h: 0.45, back: 0.68 };
export { SEAT };
export const SEATS = (() => {
  const G = GONDOLA, x = G.inner - 0.06 - SEAT.w / 2;
  const out = [
    { id: 'pilot', role: 'pilot', x: -x + 0.05, z: -2.4 },
    { id: 'copilot', role: 'copilot', x: x - 0.05, z: -2.4 },
  ];
  [-1.3, -0.3, 0.7].forEach((z, i) => { out.push({ id: `p${i * 2 + 1}`, role: 'passenger', x: -x, z }); out.push({ id: `p${i * 2 + 2}`, role: 'passenger', x, z }); });
  // (stand-up spots in the aisle beside each seat, a little toward its side, so the nearest seat is the one you face;
  // the crew stand just behind their seats)
  return out.map((s) => ({ id: s.id, role: s.role, pose: 'seated', at: [s.x, G.floor + SEAT.h, s.z], yaw: 0, standAt: s.role === 'passenger' ? [Math.sign(s.x) * 0.2, s.z - 0.05] : [Math.sign(s.x) * 0.2, s.z + 0.62] }));
})();
export const PANEL = { z0: -3.45, z1: -2.98, y1: GONDOLA.floor + 0.85, half: 0.86 };
export const CABINET = { z0: 2.32, z1: 2.6, y1: GONDOLA.floor + 0.95, x0: -1.02, x1: -0.3 };
/** The cabin floor the walk system uses: the full-width part of the gondola, behind the panel. */
export const CABIN_FLOOR = { x: GONDOLA.inner - 0.005, z0: PANEL.z1, z1: GONDOLA.zStern + 0.05 };
/** A seat's solid box (the seat and its back) for the walk system and the geometry. */
export function seatBox(s) {
  const [x, , z] = s.at, G = GONDOLA;
  return { id: `seat-${s.id}`, min: [x - SEAT.w / 2, G.floor, z - SEAT.d / 2], max: [x + SEAT.w / 2, G.floor + SEAT.h + SEAT.back, z + SEAT.d / 2 + 0.08] };
}

/**
 * The walk space the gondola makes (walk.js format), doors as given. The floor inside, the doorway (through the
 * wall, only with the door open), a step under the door and the ground round the blimp (only when parked, flag
 * 'ground'); the seats, panel, cabinet, landing wheel and engine pods are solids. Walls are where the floor ends.
 */
export function walkSpaceDef({ door = 0, ground = true } = {}) {
  const G = GONDOLA, D = G.door, r = G.inner, s = D.side, C = CABIN_FLOOR;
  const reach = ENGINE.duct * 1.15 + 0.1;   // (the duct swivels: its solid covers every vector angle)
  return {
    floors: [
      { id: 'cabin', min: [-C.x, C.z0], max: [C.x, C.z1], y: G.floor },
      { id: 'doorway', min: [s > 0 ? r - 0.01 : -G.halfW - 0.02, D.z0 + 0.02], max: [s > 0 ? G.halfW + 0.02 : -r + 0.01, D.z1 - 0.02], y: G.floor, requires: ['door:main'] },
      { id: 'step', min: [s > 0 ? G.halfW - 0.02 : -G.halfW - 0.52, D.z0 + 0.02], max: [s > 0 ? G.halfW + 0.52 : -G.halfW + 0.02, D.z1 - 0.02], y: 0.42, requires: ['door:main', 'ground'] },
      { id: 'ground', min: [-14, -24], max: [14, 34], y: 0, requires: ['ground'] },
    ],
    solids: [
      ...SEATS.map(seatBox),
      { id: 'panel', min: [-r, G.floor, PANEL.z0 - 0.5], max: [r, PANEL.y1, PANEL.z1] },
      { id: 'cabinet', min: [CABINET.x0, G.floor, CABINET.z0], max: [CABINET.x1, CABINET.y1, CABINET.z1] },
      // outside (only reachable on the ground): the gondola below the cabin floor, so people outside bump into it and
      // people inside, whose bodies start above the floor, never touch it; the engine pods and ducts
      { id: 'gondola-below', min: [-G.halfW - 0.02, 0, G.front - 0.05], max: [G.halfW + 0.02, G.floor - 0.01, G.rear + 0.05], requires: ['ground'] },
      ...[-1, 1].map((k) => ({ id: k < 0 ? 'engine-left' : 'engine-right', min: [k * ENGINE.x - reach, ENGINE.y - reach, ENGINE.pivotZ - reach], max: [k * ENGINE.x + reach, ENGINE.y + reach, ENGINE.pivotZ + reach] })),
    ],
    doors: [{ id: 'main', min: [s > 0 ? r - 0.02 : -G.halfW - 0.04, G.floor, D.z0], max: [s > 0 ? G.halfW + 0.04 : -r + 0.02, D.top, D.z1], open: door }],
    seats: SEATS.map((x) => ({ ...x, at: x.at.slice(), standAt: x.standAt.slice() })),
    flags: { ground: !!ground },
  };
}

// ---- lines: the ground crew's nose lines (hanging from the mooring cone), the gondola suspension cables (from load
// patches on the envelope's underside to hard points on the gondola roof) and the fin bracing wires
/** A hanging line from a to b sagging `sag` m at its middle, as `n` + 1 points. */
export function catenary(a, b, sag, n = 12) {
  const out = [];
  for (let i = 0; i <= n; i++) { const t = i / n; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
  return out;
}
export const NOSE_LINES = [-1, 1].map((s) => ({ from: [s * 0.25, ENVELOPE.axisY - 0.35, ENVELOPE.noseZ + 0.25], to: [s * 1.6, 0.25, ENVELOPE.noseZ - 3.2], sag: 0.9 }));
/** Load patches along two lines on the envelope's underside (angle from the top) and the cables to the gondola roof. */
export const SUSPENSION = (() => {
  const G = GONDOLA, out = [], zs = [-9, -6, -3.4, 2.2, 5, 8], ang = Math.PI - 0.62;
  for (const s of [-1, 1]) for (const z of zs) {
    const patch = envelopePoint(s * ang, z, 0.01), roofZ = Math.min(G.rear - 0.9, Math.max(G.front + 1.1, z * 0.22));
    out.push({ patch, angle: s * ang, z, roof: [s * 0.55, G.roof + 0.02, roofZ] });
  }
  return out;
})();
