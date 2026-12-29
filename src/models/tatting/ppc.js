// ppc.js (0.8.5) - Tatting's powered-parachute variant: the cart under a ram-air parachute, steered by two foot bars
// that pull the steering lines. Real single-seat powered parachutes (public specs): 400-550 sq ft (37-51 m^2)
// rectangular, low-aspect canopies (aspect about 2.3), 6-8 m lines, risers on the cart frame at about shoulder height,
// flying at 26-35 mph; the propeller is always caged (the lines must never reach it).
import * as THREE from 'three';
import { makeCanopyShape } from '../../common/ultralight/canopy-shape.js';

/** The riser attachment points on the cart (one a side, on the T bar over the mast), cart frame. */
export const PPC_HANG = { x: 0.42, y: 1.45, z: 0.17 };
export const PPC = makeCanopyShape({
  ARC: { A: 5.2, B: 7.6, y0: 1.4, theta: 50 * Math.PI / 180 },
  PLAN: { c0: 4.4, taper: 0.25, le0: PPC_HANG.z - 0.36 * 4.4, sweep: 0.15 },
  FOIL: { t0: 0.18, t1: 0.15, camber: 0.04, lower: 0.55 },
  CELLS: 22,
  HANG: PPC_HANG,
  RISER: { len: 0.5, gap: 0.14 },
  ROWS: { A: 0.08, B: 0.3, C: 0.55, D: 0.8 },
  MOUTH: 0.07,
});
/** The foot steering bars: each pivots at its foot on a cross tube over the base tube and pushes its top forward. */
export const STEER_BAR = { x: 0.17, pivot: new THREE.Vector3(0, 0.42, -1.0), len: 0.3, pushDeg: 24 };
/** Steering-line pulleys: one on the T bar beside each riser, one a side low on the frame ahead of the seat. */
export const PULLEY_LOW = new THREE.Vector3(0.46, 0.44, -0.62);
/** Steering input -1 (left) .. 1 (right) -> how far each steering line is pulled (0..1). */
export const brakesFor = (steer) => ({ left: Math.max(0, -steer), right: Math.max(0, steer) });
/** Where a foot bar's top (the pedal) is with `push` 0..1, cart frame. */
export function pedalAt(side, push) {
  const a = -push * STEER_BAR.pushDeg * Math.PI / 180, P = STEER_BAR.pivot;
  return new THREE.Vector3(side * STEER_BAR.x, P.y + Math.cos(a) * STEER_BAR.len, P.z + Math.sin(a) * STEER_BAR.len);
}
