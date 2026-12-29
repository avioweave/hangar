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
  topR: 2.35,         // the top hull ends here; the dome sits over it (0.9.4: wider, so the glass starts lower)
  emitterR: 0.72,     // the central underside emitter (the tractor beam comes out of it)
};
export const RIM = { r0: 5.32, r1: 5.68, y0: 2.8, y1: 3.2, pods: 16 };   // the rim band (it can spin) and its light pods
/** The underside's height at radius r (an ellipse: 2 m at the center, the rim at r = 5.5). */
export const lowerY = (r) => HULL.rimY - HULL.lowerDepth * Math.sqrt(Math.max(0, 1 - (r / HULL.radius) ** 2));
/** The top's height at radius r. */
export const upperY = (r) => HULL.rimY + HULL.upperH * Math.sqrt(Math.max(0, 1 - (r / HULL.radius) ** 2));
export const BOTTOM_Y = lowerY(0);   // 2.0 m: people (1.75 m) walk under the middle standing up

// the dome: a clear spherical cap on a dark gasket ring (0.9.4: 4.9 m across and 1.5 m tall, was 4.5 x 1.45, so its
// near edge sits farther from the raised pilot and the head and antennae show through the glass from a 3/4 view)
export const DOME = (() => {
  const a = 2.45, h = 1.5, baseY = upperY(a), rho = (a * a + h * h) / (2 * h);
  return { baseR: a, height: h, baseY, sphereR: rho, centerY: baseY + h - rho, topY: baseY + h };
})();

// the round cabin (high detail only): a floor, a wall, a ceiling ring under the dome
export const CABIN = { r: 3.6, floor: 2.3, ceiling: 4.3, collarR: 2.35 };
CABIN.height = CABIN.ceiling - CABIN.floor;

// the boarding ramp: a panel in the floor (and underside), hinged at its outer edge; its inner end swings down under
// the saucer and an extension slides out to the ground. Walk up it from under the saucer into the cabin.
// 0.11.0: the ramp moved off the middle to make room for the belly iris (the cow comes in through it): it now runs
// along +x on the back right, centered on z = zc. RAMP's z0 / z1 / length stay ALONG-the-ramp numbers (a, meters
// along +x), x across it is c (c = zc - z), so the old math still reads the same; rampToModel(a, c) gives [x, z].
export const RAMP = { halfW: 0.6, z0: -0.1, z1: 2.35, length: 3.6, openAt: 0.6, zc: 2.1 };
RAMP.panel = RAMP.z1 - RAMP.z0;                       // 2.45 m panel
RAMP.extension = RAMP.length - RAMP.panel;            // 1.15 m slides out of its inner end
RAMP.angle = Math.asin(CABIN.floor / RAMP.length);    // about 40 degrees down when open
/** A point in the ramp's frame (a along it, c across it) in the model frame: [x, z]. */
export const rampToModel = (a, c = 0) => [a, RAMP.zc - c];
/** ... and back: [a, c] for a model point (x, z). */
export const modelToRamp = (x, z) => [x, RAMP.zc - z];
/** The ramp's angle (radians, down from level) and extension (m) for ramp 0..1: it swings down, then extends. */
export function rampPose(t) {
  const k = Math.min(1, Math.max(0, t));
  const swing = Math.min(1, k / RAMP.openAt), ext = Math.max(0, (k - RAMP.openAt) / (1 - RAMP.openAt));
  const e = (x) => x * x * (3 - 2 * x);
  return { angle: e(swing) * RAMP.angle, extension: e(ext) * RAMP.extension };
}
/** Where the ramp's walking surface is (y) at `a` along its middle, fully open; null off the ramp. */
export function rampSurfaceY(z) {
  const run = RAMP.length * Math.cos(RAMP.angle), d = RAMP.z1 - z;
  if (d < 0 || d > run) return null;
  return CABIN.floor - d * Math.tan(RAMP.angle);
}
/** The ramp foot's position along the ramp (a); rampFoot() gives it in the model frame [x, z]. */
export const rampFootZ = () => RAMP.z1 - RAMP.length * Math.cos(RAMP.angle);
export const rampFoot = () => rampToModel(rampFootZ());

// the belly iris (0.11.0): a round hatch in the middle of the underside, eight blades that turn aside; the tractor beam
// shines out of it and the cow comes in through it (and goes back out the same way). The main ring emitter (the hover
// thruster) is the glowing ring round it. A cartoon cow (2.1 x 0.9 x 1.45 m) fits through it level.
export const IRIS = { r: 1.1, blades: 8, recess: 0.09, ringR0: 1.16, ringR1: 1.4 };
IRIS.y = HULL.rimY - HULL.lowerDepth * Math.sqrt(1 - (IRIS.r / HULL.radius) ** 2);   // where the hull ends (2.02 m)
IRIS.bladeY = IRIS.y + IRIS.recess;                                                     // the blades sit in a short well

// eight small vectoring thrusters round the lower rim (0.11.0): a ball mount and a bell nozzle each, between the legs
export const THRUSTERS = (() => {
  const n = 8, r = 4.9, az = Array.from({ length: n }, (_, k) => ((k + 0.5) / n) * Math.PI * 2);   // from -z, clockwise from above
  return { n, r, az, y: HULL.rimY - HULL.lowerDepth * Math.sqrt(1 - (r / HULL.radius) ** 2), splay: (38 * Math.PI) / 180, swivel: (25 * Math.PI) / 180 };
})();
/** A thruster's position [x, y, z] and outward unit [x, z] (azimuth from -z, clockwise seen from above). */
export function thrusterAt(i) {
  const a = THRUSTERS.az[i], ox = Math.sin(a), oz = -Math.cos(a);
  return { at: [ox * THRUSTERS.r, THRUSTERS.y, oz * THRUSTERS.r], out: [ox, oz] };
}

// surface fittings (0.11.0): the fuel filler on the top by the rim (a teaspoon of starlight, labeled in glyphs), louvered
// vents and access panels. Azimuths from -z, clockwise seen from above; r = radius on the top hull.
export const FITTINGS = {
  filler: { az: (118 * Math.PI) / 180, r: 4.95 },
  vents: [20, 110, 200, 290].map((d) => ({ az: (d * Math.PI) / 180, r: 3.55, w: 0.62, l: 0.34 })),
  panels: [65, 155, 245, 335].map((d) => ({ az: (d * Math.PI) / 180, r: 4.35, w: 0.7, l: 0.46 })),
};

// three telescoping landing legs (a tripod). 0.11.0: they fold away FLUSH: each leg's sleeve is inside the hull, the
// three stages telescope out of a round well in the underside, and two doors close over the well when the leg is up
// (the seam shows where the pad comes out). Going down: doors open, then the leg extends; going up the other way round.
export const LEGS = (() => {
  const angles = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];   // front, back right, back left (from +x toward +z)
  const splay = (10 * Math.PI) / 180, pad = { r: 0.38, h: 0.12 }, well = { r: 0.47, depth: 0.34 };
  const rw = 4.0, yw = HULL.rimY - HULL.lowerDepth * Math.sqrt(1 - (rw / HULL.radius) ** 2);   // the well's middle, on the hull
  const above = 1.2;                                     // the leg's root, inside the hull, this far up the leg from the well
  const tDown = (yw - pad.h / 2) / Math.cos(splay);      // well middle to the pad's middle, along the leg, legs down
  const tUp = -(pad.h / 2 + 0.15);                       // ... legs up: the pad tucked in the well, over the shut doors
  const down = above + tDown, up = above + tUp, r = rw + tDown * Math.sin(splay);
  const travel = yw - tUp * Math.cos(splay) - pad.h / 2; // the pad's bottom over the ground with the legs up (body not lifted)
  return { r, rw, yw, angles, splay, pad, well, above, sleeve: 1.15, top: yw + above * Math.cos(splay), down, up, travel, doors: 0.25 };
})();
/** A leg's root point (x, y, z), inside the hull, and its unit direction (down and out) in the model frame. */
export function legFrame(i) {
  const a = LEGS.angles[i], c = Math.cos(a), s = Math.sin(a), d = [c * Math.sin(LEGS.splay), -Math.cos(LEGS.splay), s * Math.sin(LEGS.splay)];
  const w = [c * LEGS.rw, LEGS.yw, s * LEGS.rw];
  return { top: w.map((v, k) => v - d[k] * LEGS.above), dir: d, well: w };
}
const ease01 = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
/** The gear for legs 0..1: { doors 0 shut .. 1 open, ext 0 up .. 1 down }. Doors first, then the leg (and back). */
export function gearPose(legs) {
  const k = Math.min(1, Math.max(0, legs));
  return { doors: ease01(k / LEGS.doors), ext: ease01((k - LEGS.doors) / (1 - LEGS.doors)) };
}
/** The lowest point of the pads (model frame, body not lifted) for legs 0 (up) .. 1 (down). */
export const padBottom = (legs) => LEGS.travel * (1 - gearPose(legs).ext);

// inside: four guest seats round the sides of the cabin and the pilot up in the dome (seats as data, walk.js format).
// 0.9.4: the pilot sat on the cabin floor, 1.9 m under the dome's rim, so from outside the dome looked empty. Now the
// pilot sits on a raised flight deck: a round deck on a pedestal in the middle of the collar, reached by a ladder at its
// back, with the glyph console on it. The pilot's head and antennae are in the glass, as in the course art.
export const SEAT = { w: 0.56, d: 0.56, h: 0.45, back: 0.75 };   // a guest seat (people up to 1.9 m)
/** The raised flight deck: a disc (center x, z, radius r, top y, thickness) on a pedestal column, ladder at the back. */
export const DECK = { x: 0, z: -1.15, r: 0.92, y: 4.33, thick: 0.1, column: 0.4 };
/** The pilot seat, sized for the Saucer Academy alien (a 0.91 m chibi; avioweave-people 0.1.0's sit clip): a low
 *  perch on the deck. Its legs drop from just in front of the seat contact (the origin) and its big head reaches back
 *  over the seat, so the cushion runs from 4.5 cm in front of the origin to 12.5 cm behind it and the backrest stops
 *  under the head (0.3 m). front/rear: cushion edges along z from seatMount (-z forward). */
export const PILOT_SEAT = { w: 0.4, h: 0.12, back: 0.3, z: -0.95, front: -0.045, rear: 0.125 };
PILOT_SEAT.d = PILOT_SEAT.rear - PILOT_SEAT.front;
/** The glyph console: an arc desk on the deck round the pilot seat (radii from the seat, half angle, top). */
export const CONSOLE = (() => {
  const K = { r0: 0.5, r1: 0.86, half: 0.62, top: DECK.y + 0.3, cx: 0, cz: PILOT_SEAT.z, deck: DECK.y };
  K.x0 = K.cx - K.r1 * Math.sin(K.half); K.x1 = -K.x0; K.z0 = K.cz - K.r1; K.z1 = K.cz - K.r0 * Math.cos(K.half);
  return K;
})();
/** Is a point (model frame) inside the console's arc desk? (for the pilot clearance checks) */
export function inConsole(x, y, z, pad = 0) {
  const K = CONSOLE, dx = x - K.cx, dz = K.cz - z, r = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
  return y > K.deck - pad && y < K.top + pad && r > K.r0 - pad && r < K.r1 + pad && Math.abs(a) < K.half + pad / Math.max(r, 0.1);
}
/** The ladder up to the deck (x half-width, z, from the cabin floor to the deck). */
export const LADDER = { halfW: 0.22, z: DECK.z + DECK.r + 0.03, top: DECK.y + 0.55 };
export const SEATS = [
  { id: 'pilot', role: 'pilot', x: 0, z: PILOT_SEAT.z, y: DECK.y + PILOT_SEAT.h, yaw: 0, standAt: [0, LADDER.z + 0.36] },
  { id: 'g1', role: 'passenger', x: -2.65, z: -0.7, yaw: 90, standAt: [-1.95, -0.7] },
  { id: 'g2', role: 'passenger', x: 2.65, z: -0.7, yaw: 270, standAt: [1.95, -0.7] },
  { id: 'g3', role: 'passenger', x: -2.65, z: 0.85, yaw: 90, standAt: [-1.95, 0.85] },
  { id: 'g4', role: 'passenger', x: 2.65, z: 0.85, yaw: 270, standAt: [1.95, 0.85] },
].map((s) => ({ id: s.id, role: s.role, pose: 'seated', at: [s.x, s.y ?? CABIN.floor + SEAT.h, s.z], yaw: s.yaw, standAt: s.standAt }));
/** The direction a seat faces (unit x, z) from its yaw (walk.js: yaw 0 faces -z). */
export const facing = (yaw) => [Math.sin((yaw * Math.PI) / 180), -Math.cos((yaw * Math.PI) / 180)];
/** A seat's solid box (cushion and back) for the walk system. */
export function seatBox(s) {
  if (s.role === 'pilot') { const P = PILOT_SEAT, [x, y, z] = s.at; return { id: `seat-${s.id}`, min: [x - P.w / 2, DECK.y, z + P.front], max: [x + P.w / 2, y + P.back, z + P.rear + 0.07] }; }
  const [x, , z] = s.at, [fx, fz] = facing(s.yaw), h = 0.36, bx = x - fx * 0.06, bz = z - fz * 0.06;
  return { id: `seat-${s.id}`, min: [bx - h, CABIN.floor, bz - h], max: [bx + h, CABIN.floor + SEAT.h + SEAT.back, bz + h] };
}
/** Where a walker who boards is put: inside the cabin beside the hatch. */
export const BOARDING_SPOT = [0.9, CABIN.floor, 1.25];

/**
 * The walk space (walk.js format) for the ramp as it stands. The cabin floor is a stack of strips that follow the
 * round wall (walls are where floors end); the hatch strip over the ramp is floor only while the ramp is shut
 * (flag 'hatch'); the ramp's own steps (each under 45 cm) only when it is down (door 'ramp'); the ground round the
 * saucer only when it is parked (flag 'ground'). The console, seats and legs are solids. (0.11.0: the ramp runs along
 * +x at z = RAMP.zc, so the strips split at the hatch band's z edges.)
 */
export function walkSpaceDef({ ramp = 0, ground = true } = {}) {
  const C = CABIN, R = RAMP, rr = C.r - 0.03, floors = [], step = 0.25, b0 = R.zc - R.halfW, b1 = R.zc + R.halfW;
  for (let z = -rr; z < rr - 1e-9; z += step) {
    const cuts = [z, ...[b0, b1].filter((q) => q > z + 1e-9 && q < Math.min(rr, z + step) - 1e-9), Math.min(rr, z + step)];
    for (let k = 0; k + 1 < cuts.length; k++) {
      const za = cuts[k], zb = cuts[k + 1], far = Math.max(Math.abs(za), Math.abs(zb)), hw = Math.sqrt(Math.max(0, rr * rr - far * far));
      if (hw < 0.3) continue;
      const id = `cabin${floors.length}`;
      if (za >= b0 - 1e-9 && zb <= b1 + 1e-9) {   // beside the hatch: left of it, the hatch (shut only), right of it
        floors.push({ id: `${id}L`, min: [-hw, za], max: [Math.min(hw, R.z0), zb], y: C.floor });
        if (R.z0 < hw) floors.push({ id: `${id}H`, min: [R.z0, za], max: [Math.min(hw, R.z1), zb], y: C.floor, requires: ['hatch'] });
        if (R.z1 < hw) floors.push({ id: `${id}R`, min: [R.z1, za], max: [hw, zb], y: C.floor });
      } else floors.push({ id, min: [-hw, za], max: [hw, zb], y: C.floor });
    }
  }
  // the ramp's steps, top (by the hinge) to bottom (on the ground under the saucer)
  const n = 6, run = R.length * Math.cos(R.angle);
  for (let k = 0; k < n; k++) {
    const za = R.z1 - (run * (k + 1)) / n, zb = R.z1 - (run * k) / n, y = rampSurfaceY((za + zb) / 2);
    floors.push({ id: `ramp${k}`, min: [za, b0 + 0.04], max: [zb, b1 - 0.04], y, requires: ['door:ramp'] });
  }
  floors.push({ id: 'ground', min: [-20, -20], max: [20, 20], y: 0, requires: ['ground'] });
  const legSolids = LEGS.angles.map((a, i) => {
    const x = Math.cos(a) * LEGS.r, z = Math.sin(a) * LEGS.r;
    return { id: `leg${i}`, min: [x - 0.45, 0, z - 0.45], max: [x + 0.45, 1.9, z + 0.45], requires: ['ground'] };
  });
  return {
    floors,
    solids: [
      ...SEATS.map(seatBox),
      { id: 'console', min: [CONSOLE.x0, DECK.y, CONSOLE.z0], max: [CONSOLE.x1, CONSOLE.top, CONSOLE.z1] },
      // the flight deck's pedestal (floor to deck) and its ladder; the deck itself is over head height (4.08 m)
      { id: 'flight-deck', min: [DECK.x - DECK.column - 0.05, C.floor, DECK.z - DECK.column - 0.05], max: [DECK.x + DECK.column + 0.05, DECK.y, DECK.z + DECK.column + 0.05] },
      { id: 'deck-ladder', min: [-LADDER.halfW - 0.06, C.floor, LADDER.z - 0.06], max: [LADDER.halfW + 0.06, DECK.y, LADDER.z + 0.06] },
      ...legSolids,
    ],
    doors: [{ id: 'ramp', min: [R.z0, C.floor - 0.25, b0], max: [R.z1, C.floor - 0.05, b1], open: ramp }],
    seats: SEATS.map((s) => ({ ...s, at: s.at.slice(), standAt: s.standAt.slice() })),
    flags: { ground: !!ground, hatch: ramp < 0.02 },
  };
}
