// rooms.js (0.12.0) - Doily's inside, as data: the rooms round the cabin ring, where the furniture and decor stand
// (boxes the walk system bumps into, and what interior.js builds), the portholes, the ceiling lights and the cabin
// radio's stations. Pure numbers: no three.js, no page, node tested. Made-up fun.
//
// Azimuths (az) are measured round the saucer's middle from -z (the front, where the pilot looks) toward +x (the
// pilot's right), in degrees: 90 = right, 180 = back, 270 = left. r = meters from the middle. The cabin wall is at
// r = 3.6; the spiral stair and the pedestal (the engine room) take the middle; the airstair comes up through the
// floor on the back right (az 117-145 by the wall), so nothing stands there.
import { CABIN, DECK, RAMP, aroundDeck, ENGINE_DOOR } from './shape.js';

const rad = (d) => (d * Math.PI) / 180;
/** A point at azimuth az (degrees) and radius r: [x, z]. */
export const atAz = (az, r) => [r * Math.sin(rad(az)), -r * Math.cos(rad(az))];
/** The azimuth (degrees, 0..360) of a point. */
export const azOf = (x, z) => ((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360;

/** The rooms round the ring (az0..az1, degrees; r from rMin out to the wall). Each has a sign over it. */
export const ROOMS = [
  { id: 'cockpit', name: 'Flight deck', az0: 0, az1: 0, deck: true, sign: null },
  { id: 'engine', name: 'Engine room', az0: 0, az1: 0, engine: true, sign: 'ENGINE ROOM' },
  { id: 'viewing', name: 'Passenger viewing area', az0: 22, az1: 112, sign: 'PASSENGER VIEWING' },
  { id: 'boarding', name: 'Boarding', az0: 112, az1: 150, sign: null },
  { id: 'storage', name: 'Storage', az0: 150, az1: 208, sign: 'STORAGE' },
  { id: 'bovine', name: 'Bovine research station', az0: 208, az1: 262, sign: 'BOVINE RESEARCH STATION' },
  { id: 'sleeping', name: 'Sleeping quarters', az0: 262, az1: 302, sign: 'SLEEPING QUARTERS' },
  { id: 'galley', name: 'Galley', az0: 302, az1: 340, sign: 'GALLEY' },
  { id: 'souvenirs', name: 'Souvenir wall', az0: 340, az1: 382, sign: 'SOUVENIRS' },
];
/** The ring rooms Lewis asked for (the walk test visits each one). */
export const RING_ROOMS = ['viewing', 'sleeping', 'galley', 'storage', 'bovine'];
const RING_MIN = 2.05;   // the rooms are the ring outside this radius (the stair and pedestal are inside it)

/** Which room a point (model frame, feet height y) is in: 'cockpit' on the deck, 'engine' inside the pedestal, else
 *  the ring room by azimuth (null in the middle, round the stair). */
export function roomAt(x, z, y = CABIN.floor) {
  if (y > DECK.y - 0.05 && Math.hypot(x - DECK.x, z - DECK.z) < DECK.r + 0.05) return 'cockpit';
  if (y < CABIN.floor + 0.3 && Math.hypot(x - DECK.x, z - DECK.z) < DECK.column - 0.05) return 'engine';
  if (Math.hypot(x, z) < RING_MIN || y > CABIN.floor + 0.5) return null;
  const a = azOf(x, z);
  for (const R of ROOMS) if (R.az1 > R.az0 && ((a >= R.az0 && a < R.az1) || (a + 360 >= R.az0 && a + 360 < R.az1))) return R.id;
  return null;
}

/**
 * The furniture: a box per piece (center az, r, its size along the wall `w`, out from the wall `d`, height `h`, and
 * how far off the floor it starts `y0`), turned to face the middle. `solid` pieces are walk solids. Every piece is
 * built by interior.js under its own `kind`; the walk space and the builder share this one table.
 */
export const FURNITURE = [
  // galley: a fridge with a glass door (Xorgath's lunch shows inside), a counter with the cabin radio, a tip jar
  { id: 'fridge', kind: 'fridge', room: 'galley', az: 312, r: 3.18, w: 0.66, d: 0.6, h: 1.75, solid: true },
  { id: 'counter', kind: 'counter', room: 'galley', az: 327, r: 3.2, w: 0.95, d: 0.55, h: 0.9, solid: true },
  { id: 'radio', kind: 'radio', room: 'galley', az: 324, r: 3.24, w: 0.34, d: 0.16, h: 0.2, y0: 0.9 },
  { id: 'tip-jar', kind: 'tipJar', room: 'galley', az: 332, r: 3.12, w: 0.14, d: 0.14, h: 0.2, y0: 0.9 },
  // sleeping quarters: a two-high bunk (alien-sized pillows) and a crew locker
  { id: 'bunk', kind: 'bunk', room: 'sleeping', az: 282, r: 3.05, w: 1.9, d: 0.75, h: 1.7, solid: true },
  // the bovine research station: a comfy stall with hay, a water bowl and a sign; the beamed-up cow ends up here
  { id: 'stall', kind: 'stall', room: 'bovine', az: 235, r: 2.69, w: 2.3, d: 1.15, h: 1.2 },
  // storage behind the hatch: shelves of crates, the tiny broom and dustpan
  { id: 'storage-shelf', kind: 'storageShelf', room: 'storage', az: 170, r: 3.15, w: 1.1, d: 0.45, h: 1.6, solid: true },
  { id: 'crates', kind: 'crates', room: 'storage', az: 192, r: 3.2, w: 1.0, d: 0.55, h: 0.75, solid: true },
  { id: 'broom', kind: 'broom', room: 'storage', az: 157, r: 3.36, w: 0.3, d: 0.15, h: 0.75 },
  // boarding: the sign by the airstair, the lost-and-found box beside the complaint box over a paper shredder
  { id: 'days-sign', kind: 'daysSign', room: 'boarding', az: 131, r: 3.5, w: 0.9, d: 0.03, h: 0.42, y0: 1.35 },
  { id: 'lost-found', kind: 'lostFound', room: 'storage', az: 197, r: 3.2, w: 0.42, d: 0.36, h: 0.36, y0: 0.75 },
  { id: 'shredder', kind: 'shredder', room: 'storage', az: 206, r: 3.25, w: 0.36, d: 0.3, h: 0.55, solid: true },
  { id: 'complaints', kind: 'complaintBox', room: 'storage', az: 206, r: 3.3, w: 0.3, d: 0.2, h: 0.3, y0: 0.62 },
  // the passenger viewing area: a lectern with the big binder of crop circle designs, a shelf of misunderstood Earth
  // artifacts (the single missing sock among them)
  { id: 'lectern', kind: 'lectern', room: 'viewing', az: 16, r: 3.05, w: 0.5, d: 0.42, h: 1.05, solid: true },
  { id: 'artifacts', kind: 'artifactShelf', room: 'boarding', az: 119, r: 3.38, w: 0.8, d: 0.25, h: 0.05, y0: 1.5 },
  // the souvenir wall at the front: shelves of cheap souvenirs and photos 'collected around the county'
  { id: 'souvenir-shelf', kind: 'souvenirShelf', room: 'souvenirs', az: 352, r: 3.32, w: 1.6, d: 0.3, h: 1.75, solid: true },
];
/** Walk solids for a box turned to azimuth az: axis-aligned boxes, so a long turned piece is split into short
 *  pieces (one big box round a turned bunk or stall wall would block the walkway beside it). */
function turnedBoxes(id, cx, cz, az, w, d, y0, h, piece = 0.3) {
  const a = rad(az), ux = Math.cos(a), uz = Math.sin(a), ox = Math.sin(a), oz = -Math.cos(a), out = [];
  const nw = Math.max(1, Math.ceil(w / piece)), nd = Math.max(1, Math.ceil(d / piece)), sw = w / nw, sd = d / nd;
  for (let i = 0; i < nw; i++) for (let j = 0; j < nd; j++) {
    const dw = -w / 2 + sw * (i + 0.5), dd = -d / 2 + sd * (j + 0.5), px = cx + ux * dw + ox * dd, pz = cz + uz * dw + oz * dd;
    const hx = Math.abs(ux) * sw / 2 + Math.abs(ox) * sd / 2, hz = Math.abs(uz) * sw / 2 + Math.abs(oz) * sd / 2;
    out.push({ id: `${id}-${out.length}`, min: [px - hx, CABIN.floor + y0, pz - hz], max: [px + hx, CABIN.floor + y0 + h, pz + hz] });
  }
  return out;
}
/** A furniture piece's walk solids (short axis-aligned boxes covering its turned footprint). */
export function furnitureBox(f) {
  const [cx, cz] = atAz(f.az, f.r);
  return turnedBoxes(`furniture-${f.id}`, cx, cz, f.az, f.w, f.d, f.y0 || 0, f.h);
}
/** The walk solids of the inside (the stall's three walls: you step in at its open side to see the cow). */
export function furnitureSolids() {
  const out = FURNITURE.filter((f) => f.solid).flatMap(furnitureBox);
  const st = FURNITURE.find((f) => f.id === 'stall');
  if (st) for (const [dw, dd, w, d] of [[-st.w / 2 + 0.04, 0, 0.08, st.d], [st.w / 2 - 0.04, 0, 0.08, st.d], [0, -st.d / 2 + 0.04, st.w, 0.08]]) {
    // (a wall: offset along the wall dw, toward the middle dd from the stall's middle; the back is against the wall)
    const a = rad(st.az), ux = Math.cos(a), uz = Math.sin(a), ox = Math.sin(a), oz = -Math.cos(a), [cx, cz] = atAz(st.az, st.r);
    out.push(...turnedBoxes(`stall-wall-${out.length}`, cx + ux * dw - ox * dd, cz + uz * dw - oz * dd, st.az, w, d, 0, 1.0, 0.2));
  }
  return out;
}
/** Where the stall keeps the cow: [x, y, z] and yaw (degrees, her nose along the wall). */
export function stallCow() {
  const st = FURNITURE.find((f) => f.id === 'stall'), [x, z] = atAz(st.az, st.r + 0.05);
  return { at: [x, CABIN.floor + 0.06, z], yaw: -st.az + 90 };
}
/** A spot in each room to stand on (the walk test visits them; the demo's 'go to room' camera too). Storage is
 *  behind the airstair's hatch: you reach it over the shut hatch (close the stair behind you once aboard). */
export const ROOM_SPOTS = {
  viewing: atAz(70, 2.45), boarding: atAz(122, 3.05), storage: [0.3, 2.45], bovine: atAz(235, 2.5),
  sleeping: atAz(282, 2.22), galley: atAz(320, 2.55), souvenirs: atAz(355, 2.6),
  engine: aroundDeck(0.25, ENGINE_DOOR.phi), cockpit: aroundDeck(0.5, 0),
};

/** The portholes round the cabin wall: azimuths (degrees), the middle's height and the radius. Behind tall furniture
 *  there is none. From outside each one is a dark one-way mirror on the hull; from inside you see out. */
export const PORTHOLES = (() => {
  const list = [];
  for (let k = 0; k < 24; k++) {
    const az = (k + 0.5) * 15;
    const blocked = FURNITURE.some((f) => f.h > 1.0 && Math.abs(((az - f.az + 540) % 360) - 180) < ((f.w / 2 + 0.25) / 3.6) * 57.3);
    if (!blocked) list.push(az);
  }
  return { az: list, y: CABIN.floor + 1.25, r: 0.2, wallR: CABIN.r };
})();
/** Circular recessed ceiling lights (the cabin light): az (degrees) and radius, set into the ceiling ring. */
export const CEILING_LIGHTS = { az: Array.from({ length: 10 }, (_, k) => k * 36 + 18), r: 2.98, size: 0.17 };

/**
 * The cabin radio (0.12.0): four stations Xorgath considers Earth's highest form of psychological warfare. Ships
 * silent: the music is Lewis's own (a pack with radio.json and .m4a files dropped in later; see demo/radio/). Audio
 * loads lazily, only when the radio is switched on, one track at a time.
 */
export const RADIO_STATIONS = [
  { id: 'smooth-jazz', name: 'Smooth Jazz', freq: '88.1', note: 'Smooth jazz: disarms the enemy with saxophone' },
  { id: 'hold', name: 'Hold Music', freq: '94.7', note: 'Your call is important to us (random announcements over the hold loop)' },
  { id: 'lofi-hold', name: 'Lo-fi Hold', freq: '99.9', note: 'Hold music, slowed down until resistance fades' },
  { id: 'aerobics-80s', name: '1980s Aerobics', freq: '104.5', note: 'Feel the burn: 1980s aerobics' },
];
export const RADIO_IDS = RADIO_STATIONS.map((s) => s.id);
/** The sign's number, cleaned: whole days 0..999. */
export const cleanDays = (n) => Math.max(0, Math.min(999, Math.round(Number.isFinite(+n) ? +n : 0)));
export const RAMP_TOP = [RAMP.z1, RAMP.zc];   // (the airstair's top in the model frame, x and z)
