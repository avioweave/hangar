// shape.js - Doily's sizes and layout: the lens-shaped hull, the rim band and its light pods, the dome, the landing
// legs, the boarding ramp, the round cabin with its seats, and the walk space the cabin makes for the shared walk
// system (src/common/walk/walk.js). Pure math, node tested.
//
// Doily (working name) is MADE-UP FUN: a friendly cartoon flying saucer for the bonus saucer courses. Nothing here is
// a real aircraft. Sizes still follow people: an 11 m hull, a cabin you can stand up in (2 m), a ramp you can walk.
// Model frame: the foot pads on y = 0 with the legs down, x right, z toward the back (-z is the way it usually
// travels, its "front"), meters.

export const HULL = {
  radius: 5.5,        // the rim (11 m across)
  rimY: 3.0,          // the rim's height with the legs down
  lowerDepth: 1.0,    // the underside bulges 1 m below the rim (its center 2 m over the ground)
  upperH: 1.8,        // the top bulges 1.8 m above the rim
  topR: 2.15,         // the top hull ends here; the dome sits over it
  emitterR: 0.72,     // the central underside emitter (the tractor beam comes out of it)
};
export const RIM = { r0: 5.32, r1: 5.68, y0: 2.8, y1: 3.2, pods: 16 };   // the rim band (it can spin) and its light pods
/** The underside's height at radius r (an ellipse: 2 m at the center, the rim at r = 5.5). */
export const lowerY = (r) => HULL.rimY - HULL.lowerDepth * Math.sqrt(Math.max(0, 1 - (r / HULL.radius) ** 2));
/** The top's height at radius r. */
export const upperY = (r) => HULL.rimY + HULL.upperH * Math.sqrt(Math.max(0, 1 - (r / HULL.radius) ** 2));
export const BOTTOM_Y = lowerY(0);   // 2.0 m: people (1.75 m) walk under the middle standing up

// the dome: a clear spherical cap on a dark gasket ring
export const DOME = (() => {
  const a = 2.25, h = 1.45, baseY = upperY(a), rho = (a * a + h * h) / (2 * h);
  return { baseR: a, height: h, baseY, sphereR: rho, centerY: baseY + h - rho, topY: baseY + h };
})();

// the round cabin (high detail only): a floor, a wall, a ceiling ring under the dome
export const CABIN = { r: 3.6, floor: 2.3, ceiling: 4.3, collarR: 2.15 };
CABIN.height = CABIN.ceiling - CABIN.floor;

// the boarding ramp: a panel in the floor (and underside), hinged at its outer edge; its inner end swings down under
// the saucer's middle and an extension slides out to the ground. Walk up it from under the saucer into the cabin.
export const RAMP = { halfW: 0.6, z0: 0.85, z1: 3.4, length: 3.6, openAt: 0.6 };
RAMP.panel = RAMP.z1 - RAMP.z0;                       // 2.55 m panel
RAMP.extension = RAMP.length - RAMP.panel;            // 1.05 m slides out of its inner end
RAMP.angle = Math.asin(CABIN.floor / RAMP.length);    // about 40 degrees down when open
/** The ramp's angle (radians, down from level) and extension (m) for ramp 0..1: it swings down, then extends. */
export function rampPose(t) {
  const k = Math.min(1, Math.max(0, t));
  const swing = Math.min(1, k / RAMP.openAt), ext = Math.max(0, (k - RAMP.openAt) / (1 - RAMP.openAt));
  const e = (x) => x * x * (3 - 2 * x);
  return { angle: e(swing) * RAMP.angle, extension: e(ext) * RAMP.extension };
}
/** Where the ramp's walking surface is (y) at z along its middle, fully open; null off the ramp. */
export function rampSurfaceY(z) {
  const run = RAMP.length * Math.cos(RAMP.angle), d = RAMP.z1 - z;
  if (d < 0 || d > run) return null;
  return CABIN.floor - d * Math.tan(RAMP.angle);
}
export const rampFootZ = () => RAMP.z1 - RAMP.length * Math.cos(RAMP.angle);

// three telescoping landing legs (a tripod), each in a short sleeve under the hull; pads on y = 0 when down
export const LEGS = (() => {
  const r = 3.9, angles = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];   // front, back right, back left (from +x toward +z)
  const splay = (10 * Math.PI) / 180, top = lowerY(r) + 0.06, sleeve = 0.5, pad = { r: 0.38, h: 0.12 };
  const down = (top - pad.h / 2) / Math.cos(splay);    // sleeve top to the pad's middle, along the leg, legs down
  const up = sleeve + 0.06;                              // ... legs up (pad tucked under the sleeve)
  return { r, angles, splay, top, sleeve, pad, down, up, travel: (down - up) * Math.cos(splay) };
})();
/** A leg's sleeve-top point (x, y, z) and its unit direction (down and out) in the model frame. */
export function legFrame(i) {
  const a = LEGS.angles[i], c = Math.cos(a), s = Math.sin(a);
  return { top: [c * LEGS.r, LEGS.top, s * LEGS.r], dir: [c * Math.sin(LEGS.splay), -Math.cos(LEGS.splay), s * Math.sin(LEGS.splay)] };
}
/** The lowest point of the pads (model frame, body not lifted) for legs 0 (up) .. 1 (down). */
export const padBottom = (legs) => LEGS.travel * (1 - Math.min(1, Math.max(0, legs)));

// inside: the pilot at the glyph console (front), four guest seats round the sides (seats as data, walk.js format)
export const SEAT = { w: 0.56, d: 0.56, h: 0.45, back: 0.75 };
export const CONSOLE = { x0: -1.36, x1: 1.36, z0: -3.32, z1: -2.22, top: CABIN.floor + 0.86, r0: 2.45, r1: 3.3, half: 0.42 };
export const SEATS = [
  { id: 'pilot', role: 'pilot', x: 0, z: -1.75, yaw: 0, standAt: [0.62, -1.55] },
  { id: 'g1', role: 'passenger', x: -2.65, z: -0.7, yaw: 90, standAt: [-1.95, -0.7] },
  { id: 'g2', role: 'passenger', x: 2.65, z: -0.7, yaw: 270, standAt: [1.95, -0.7] },
  { id: 'g3', role: 'passenger', x: -2.65, z: 0.85, yaw: 90, standAt: [-1.95, 0.85] },
  { id: 'g4', role: 'passenger', x: 2.65, z: 0.85, yaw: 270, standAt: [1.95, 0.85] },
].map((s) => ({ id: s.id, role: s.role, pose: 'seated', at: [s.x, CABIN.floor + SEAT.h, s.z], yaw: s.yaw, standAt: s.standAt }));
/** The direction a seat faces (unit x, z) from its yaw (walk.js: yaw 0 faces -z). */
export const facing = (yaw) => [Math.sin((yaw * Math.PI) / 180), -Math.cos((yaw * Math.PI) / 180)];
/** A seat's solid box (cushion and back) for the walk system. */
export function seatBox(s) {
  const [x, , z] = s.at, [fx, fz] = facing(s.yaw), h = 0.36, bx = x - fx * 0.06, bz = z - fz * 0.06;
  return { id: `seat-${s.id}`, min: [bx - h, CABIN.floor, bz - h], max: [bx + h, CABIN.floor + SEAT.h + SEAT.back, bz + h] };
}
/** Where a walker who boards is put: inside the cabin beside the hatch. */
export const BOARDING_SPOT = [1.35, CABIN.floor, 1.9];

/**
 * The walk space (walk.js format) for the ramp as it stands. The cabin floor is a stack of strips that follow the
 * round wall (walls are where floors end); the hatch strip over the ramp is floor only while the ramp is shut
 * (flag 'hatch'); the ramp's own steps (each under 45 cm) only when it is down (door 'ramp'); the ground round the
 * saucer only when it is parked (flag 'ground'). The console, seats and legs are solids.
 */
export function walkSpaceDef({ ramp = 0, ground = true } = {}) {
  const C = CABIN, R = RAMP, rr = C.r - 0.03, floors = [], step = 0.25;
  for (let z = -rr; z < rr - 1e-9; z += step) {
    const z1 = Math.min(rr, z + step), far = Math.max(Math.abs(z), Math.abs(z1)), hw = Math.sqrt(Math.max(0, rr * rr - far * far));
    if (hw < 0.3) continue;
    const id = `cabin${floors.length}`;
    if (z1 > R.z0 && z < R.z1) {   // beside the hatch: left, hatch (shut only), right
      floors.push({ id: `${id}L`, min: [-hw, z], max: [-R.halfW, z1], y: C.floor });
      floors.push({ id: `${id}R`, min: [R.halfW, z], max: [hw, z1], y: C.floor });
      const a = Math.max(z, R.z0), b = Math.min(z1, R.z1);
      floors.push({ id: `${id}H`, min: [-R.halfW, a], max: [R.halfW, b], y: C.floor, requires: ['hatch'] });
      if (z < R.z0) floors.push({ id: `${id}F`, min: [-R.halfW, z], max: [R.halfW, R.z0], y: C.floor });
      if (z1 > R.z1) floors.push({ id: `${id}B`, min: [-R.halfW, R.z1], max: [R.halfW, z1], y: C.floor });
    } else floors.push({ id, min: [-hw, z], max: [hw, z1], y: C.floor });
  }
  // the ramp's steps, top (by the hinge) to bottom (on the ground under the middle)
  const n = 6, run = R.length * Math.cos(R.angle);
  for (let k = 0; k < n; k++) {
    const za = R.z1 - (run * (k + 1)) / n, zb = R.z1 - (run * k) / n, y = rampSurfaceY((za + zb) / 2);
    floors.push({ id: `ramp${k}`, min: [-R.halfW + 0.04, za], max: [R.halfW - 0.04, zb], y, requires: ['door:ramp'] });
  }
  floors.push({ id: 'ground', min: [-20, -20], max: [20, 20], y: 0, requires: ['ground'] });
  const legSolids = LEGS.angles.map((a, i) => {
    const x = Math.cos(a) * (LEGS.r + 0.2), z = Math.sin(a) * (LEGS.r + 0.2);
    return { id: `leg${i}`, min: [x - 0.45, 0, z - 0.45], max: [x + 0.45, 1.9, z + 0.45], requires: ['ground'] };
  });
  return {
    floors,
    solids: [
      ...SEATS.map(seatBox),
      { id: 'console', min: [CONSOLE.x0, C.floor, CONSOLE.z0], max: [CONSOLE.x1, CONSOLE.top, CONSOLE.z1] },
      ...legSolids,
    ],
    doors: [{ id: 'ramp', min: [-R.halfW, C.floor - 0.25, R.z0], max: [R.halfW, C.floor - 0.05, R.z1], open: ramp }],
    seats: SEATS.map((s) => ({ ...s, at: s.at.slice(), standAt: s.standAt.slice() })),
    flags: { ground: !!ground, hatch: ramp < 0.02 },
  };
}
