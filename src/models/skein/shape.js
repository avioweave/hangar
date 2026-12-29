// shape.js - Skein's sizes and the envelope's natural shape. Pure math (three.js only for the curve), node tested.
//
// A generic sport balloon of about 2,550 m3 (90,000 cubic feet; the common 3-4 person size): envelope 19.8 m tall and
// 16.6 m across, the mouth 4.2 m across, a 1.5 x 1.2 m wicker basket for a pilot and up to three passengers, four
// 20 US gallon (75 L) propane cylinders in its corners. Model frame: the skids on the ground at y = 0, x right, z toward
// the back, meters. (0.9.1: the basket stands on two hardwood skids; its floor top is BASKET.floor above the ground.)
import * as THREE from 'three';

// basket: w x d outside, walls `wall` thick (woven willow and rattan), h tall from its base to the rim, a plywood floor
// `deck` thick inside the walls (inset `inset` from them), on skids `skid` tall. floor = the floor's top above ground.
export const BASKET = { w: 1.5, d: 1.2, h: 1.16, wall: 0.045, rim: 0.055, deck: 0.04, inset: 0.003, skid: 0.06 };
BASKET.base = BASKET.skid;                       // the bottom of the wicker walls and the floor
BASKET.floor = BASKET.base + BASKET.deck;        // the floor's top (people stand here)
BASKET.top = BASKET.base + BASKET.h;             // the top of the walls (the padded rim sits on it)
/** The floor deck: inside the walls with a small gap, so floor and walls never share a face (box min / max). */
export const floorBox = () => {
  const B = BASKET, x = B.w / 2 - B.wall - B.inset, z = B.d / 2 - B.wall - B.inset;
  return { min: [-x, B.base, -z], max: [x, B.floor, z] };
};
/** The four walls as boxes (front -z, right +x, back +z, left -x); the long walls run the full width. */
export function wallBoxes() {
  const B = BASKET, hw = B.w / 2, hd = B.d / 2, t = B.wall, y0 = B.base, y1 = B.top;
  return [
    { side: 'front', min: [-hw, y0, -hd], max: [hw, y1, -hd + t] }, { side: 'right', min: [hw - t, y0, -hd + t], max: [hw, y1, hd - t] },
    { side: 'back', min: [-hw, y0, hd - t], max: [hw, y1, hd] }, { side: 'left', min: [-hw, y0, -hd + t], max: [-hw + t, y1, hd - t] },
  ];
}
/** Toe holes woven into the long walls for climbing in (two steps on each long side): { side, a (along), y, w, h }. */
export const TOE_HOLES = ['front', 'back'].flatMap((side) => [{ side, a: -0.22, y: 0.36, w: 0.14, h: 0.09 }, { side, a: 0.12, y: 0.68, w: 0.14, h: 0.09 }]);
/** The optional door (basketDoor: true; big passenger baskets have one): on the right wall, hinged at its front edge. */
export const BASKET_DOOR = { side: 'right', a0: -0.27, a1: 0.27, y0: 0.14, y1: 0.98 };
// propane: four upright 20 US gallon (75 L) aluminum cylinders, 30.5 cm across and 78 cm tall to the valve collar,
// in padded covers, one in each corner
export const TANK = { r: 0.1525, h: 0.78, cover: 0.016 };
export const TANK_SPOTS = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => [sx * (BASKET.w / 2 - BASKET.wall - TANK.r - TANK.cover - 0.004), sz * (BASKET.d / 2 - BASKET.wall - TANK.r - TANK.cover - 0.004)]);
/** Where people stand (pilot first, at the front by the instruments), between the cylinders. */
export const PEOPLE_SPOTS = [[0.26, -0.175], [-0.26, -0.175], [0.26, 0.175], [-0.26, 0.175]];
export const PERSON_R = 0.17;   // the widest part of a figure (the torso), for clearance tests
export const BURNER = { y: 2.15, frame: 0.72, coil: 0.12, coilH: 0.28, x: 0.165 };
/** Envelope panels between the mouth and the vent: the horizontal load tapes sit on their joins. */
export const PANELS = 12;
export const MOUTH_Y = 5.4;                  // the mouth ring (bottom of the envelope, top of the skirt)
export const SKIRT = { h: 1.9, flare: 0.25 };
export const ENVELOPE = { height: 19.8, maxR: 8.28, ventR: 1.6, crownR: 3.6, bulge: 0.028 };   // (0.7.0: 2,550 m3, a 90,000 cubic-foot envelope)
export const TOP_Y = MOUTH_Y + ENVELOPE.height;

// the profile from the mouth (first point) to the crown top (last), as (radius, height above the mouth)
const PROFILE = [[2.3, 0], [3.5, 1.8], [5.7, 4.8], [7.6, 7.9], [8.7, 10.8], [9.0, 13.2], [8.6, 15.6], [7.4, 17.6], [5.3, 19.2], [3.0, 20.3], [1.0, 20.9], [0, 21]];
const KR = ENVELOPE.maxR / 9.0, KY = ENVELOPE.height / 21;   // the drawn profile (a 21 m, 18 m-wide shape) scaled to size
const curve = new THREE.CatmullRomCurve3(PROFILE.map(([r, y]) => new THREE.Vector3(r * KR, y * KY, 0)), false, 'centripetal');
const TABLE = curve.getSpacedPoints(400).map((p) => ({ r: Math.max(0, p.x), y: p.y }));
/** The profile at arc fraction t (0 mouth .. 1 crown top): { r, y } (y measured from the model's floor). */
export function profileAt(t) {
  const f = Math.min(1, Math.max(0, t)) * (TABLE.length - 1), i = Math.min(TABLE.length - 2, Math.floor(f)), k = f - i;
  return { r: TABLE[i].r + (TABLE[i + 1].r - TABLE[i].r) * k, y: MOUTH_Y + TABLE[i].y + (TABLE[i + 1].y - TABLE[i].y) * k };
}
/** The arc fraction where the radius first drops below r on the way to the top (the crown cut, the vent edge). */
export function tAtTopRadius(r) {
  for (let i = TABLE.length - 1; i > 0; i--) if (TABLE[i - 1].r >= r) return (i - 1 + (TABLE[i - 1].r - r) / Math.max(1e-6, TABLE[i - 1].r - TABLE[i].r)) / (TABLE.length - 1);
  return 0;
}
export const T_CROWN = tAtTopRadius(ENVELOPE.crownR);   // above this the crown (a top projection for liveries)
export const T_VENT = tAtTopRadius(ENVELOPE.ventR);     // the parachute vent's edge
/** The fraction of the way round where the widest point is (for the registration and the turning vents). */
export const T_EQUATOR = (() => { let best = 0, bi = 0; TABLE.forEach((p, i) => { if (p.r > best) { best = p.r; bi = i; } }); return bi / (TABLE.length - 1); })();

/** A point on the envelope: gore g of n, x across the gore (0..1), arc fraction t. The fabric bulges between tapes. */
export function envelopePoint(g, x, t, n, out = new THREE.Vector3()) {
  const { r, y } = profileAt(t), a = ((g + x) / n) * Math.PI * 2;
  const bulge = 1 + ENVELOPE.bulge * Math.sin(Math.PI * x) * Math.min(1, r / 3);
  return out.set(Math.sin(a) * r * bulge, y, -Math.cos(a) * r * bulge);
}
/** The envelope's volume (m^3) from the profile (a solid of revolution, mouth to top). */
export function envelopeVolume() { let v = 0; for (let i = 0; i + 1 < TABLE.length; i++) { const a = TABLE[i], b = TABLE[i + 1]; v += Math.PI * (b.y - a.y) * (a.r * a.r + a.r * b.r + b.r * b.r) / 3; } return v; }
/** Paint height v: 0 at the crown top .. 1 at the mouth (by arc length). */
export const paintV = (t) => 1 - t;
/** Livery V on a gore: 0 at the crown cut .. 1 at the mouth (Fleet: V=0 meets the crown, V=1 the skirt). */
export const goreV = (t) => Math.min(1, Math.max(0, (T_CROWN - t) / T_CROWN));
/** Livery crown projection (top view, centered): (x, z) -> (u, v), front (-z) at the top. */
export const crownUV = (x, z) => [0.5 + x / (2 * ENVELOPE.crownR), 0.5 + z / (2 * ENVELOPE.crownR)];
