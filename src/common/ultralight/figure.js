// figure.js (0.8.4) - the ultralight pilot's body parts, shared by Bobbin and Tatting: a shaped jacket over the torso
// capsule (shoulders wider than deep, a waist, a collar), a face under an open helmet with ear cups (paramotor and
// trike pilots wear a headset against the engine noise), a closed fist that wraps a brake toggle or a bar, a laced
// boot, and the arm's two-bone IK with the elbow out and down. Sizes for a 1.78 m adult (anthropometric means:
// shoulder breadth 0.40 m, chest depth 0.24 m, upper arm 0.29 m, forearm 0.27 m, foot 0.27 m).
import * as THREE from 'three';
import { kneeFor } from './rig.js';
import { mergeGeometries } from '../../models/needle/lod.js';
import { loft } from '../../models/needle/shape.js';

export const BODY = Object.freeze({ upperArm: 0.29, forearm: 0.27, armR: 0.05, foreR: 0.043, fistR: 0.04, shoulderHalf: 0.2, chestDepth: 0.25 });

/** Elbow for shoulder -> hand (arm bones L1, L2), pointing out to the side and down (side -1 left, 1 right). */
export function elbowFor(shoulder, hand, side, { L1 = BODY.upperArm, L2 = BODY.forearm, hint = null } = {}) {
  return kneeFor(shoulder, hand, L1, L2, hint || new THREE.Vector3(side * 0.55, -1, 0.45).normalize());
}

/**
 * The jacket: a lofted shell from the hips to the base of the neck along the torso's axis (hip -> top), its section a
 * rounded rectangle that widens from the pelvis (0.34 x 0.23) through the waist to the chest and shoulders
 * (0.42 x 0.26) and closes into a collar. Built round the torso capsule (r 0.13), a little outside it.
 */
export function jacketGeometry(hip, top, { seg = 14, simple = false } = {}) {
  const axis = top.clone().sub(hip), len = axis.length(); axis.normalize();
  const right = new THREE.Vector3(1, 0, 0), fwd = new THREE.Vector3().crossVectors(right, axis).normalize();   // fwd points -z-ish
  // [t along, half width, half depth]
  const prof = simple ? [[0, 0.16, 0.13], [0.5, 0.17, 0.135], [0.95, 0.19, 0.12], [1.04, 0.07, 0.07]]
    : [[-0.03, 0.15, 0.125], [0.05, 0.172, 0.135], [0.3, 0.158, 0.132], [0.55, 0.175, 0.138], [0.78, 0.198, 0.14], [0.9, 0.205, 0.132], [0.97, 0.18, 0.115], [1.02, 0.11, 0.085], [1.06, 0.065, 0.065]];
  const around = simple ? 8 : Math.max(12, seg + 4), E = 3.2;
  const rings = prof.map(([t, hw, hd]) => {
    const c = hip.clone().addScaledVector(axis, t * len);
    return Array.from({ length: around }, (_, j) => {
      const a = j / around * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const x = Math.sign(ca) * Math.abs(ca) ** (2 / E) * hw, z = Math.sign(sa) * Math.abs(sa) ** (2 / E) * hd;
      return c.clone().addScaledVector(right, x).addScaledVector(fwd, z);
    });
  });
  return loft(rings, { capStart: true, capEnd: true });
}

/** A unit sphere pushed toward a rounded box (p < 1 = boxier), w x h x d, centered on the origin. */
export function pillowGeometry(w, h, d, { p = 0.35, seg = 12 } = {}) {
  const g = new THREE.SphereGeometry(1, Math.max(6, seg), Math.max(4, seg * 0.6 | 0)), a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), y = a.getY(i), z = a.getZ(i), f = (v) => Math.sign(v) * Math.abs(v) ** p;
    a.setXYZ(i, f(x) * w / 2, f(y) * h / 2, f(z) * d / 2);
  }
  g.computeVertexNormals();
  return g;
}

/** The open helmet: shell (back and top of the head, over the ears), ear cups, a chin bar left open; origin = head center. */
export function helmetGeometry({ seg = 14, simple = false } = {}) {
  if (simple) { const g = new THREE.SphereGeometry(0.125, seg, Math.max(4, seg * 0.7 | 0)); g.scale(1, 1.06, 1.12); return g; }   // (low: one ball, as before)
  const shell = new THREE.SphereGeometry(0.128, seg, Math.max(5, seg * 0.7 | 0), 0, Math.PI * 2, 0, Math.PI * 0.62);
  shell.scale(1, 1.02, 1.12); shell.translate(0, 0.022, 0.018);
  // the open face: drop the shell's front-lower part by pulling those vertices back over the brow
  const p = shell.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); if (z < -0.06 && y < 0.03) p.setY(i, Math.max(y, 0.03 - (z + 0.06) * 0.2)); }
  shell.computeVertexNormals();
  const parts = [shell.toNonIndexed()];
  for (const side of [-1, 1]) { const cup = new THREE.CylinderGeometry(0.048, 0.05, 0.035, Math.max(8, seg)); cup.rotateZ(Math.PI / 2); cup.translate(side * 0.118, -0.012, 0.012); parts.push(cup.toNonIndexed()); }
  for (const g of parts) { g.deleteAttribute('uv'); }
  return mergeGeometries(parts);
}

/** A face under the helmet: a slightly long head shape (origin = head center). */
export function faceGeometry({ seg = 14 } = {}) {
  const g = new THREE.SphereGeometry(0.1, seg, Math.max(5, seg * 0.7 | 0)); g.scale(0.92, 1.12, 1.02); return g;
}

/** A closed fist round a vertical grip (its center at the origin): fingers wrapped in front, the thumb over them. */
export function fistGeometry({ seg = 10, simple = false } = {}) {
  const palm = new THREE.CapsuleGeometry(BODY.fistR, 0.045, 2, Math.max(6, seg)); palm.scale(1, 1, 0.9);
  if (simple) return palm;
  const thumb = new THREE.CapsuleGeometry(0.014, 0.035, 2, 6); thumb.rotateZ(Math.PI / 2); thumb.translate(0, 0.036, -0.022);
  const g = mergeGeometries([palm.toNonIndexed(), thumb.toNonIndexed()].map((x) => { x.deleteAttribute('uv'); return x; }));
  return g;
}

/** A boot: the ankle at the origin, sole 7.5 cm below, toes toward -z (0.27 m long), a heel and a slightly upturned toe. */
export function bootGeometry({ seg = 10, simple = false } = {}) {
  if (simple) { const b = new THREE.BoxGeometry(0.1, 0.09, 0.26); b.translate(0, -0.03, -0.06); return b; }
  const shaft = new THREE.CylinderGeometry(0.055, 0.06, 0.12, Math.max(8, seg)); shaft.translate(0, 0.0, 0.005);
  const foot = pillowGeometry(0.105, 0.085, 0.27, { p: 0.5, seg }); foot.translate(0, -0.035, -0.07);
  const sole = new THREE.BoxGeometry(0.108, 0.018, 0.27); sole.translate(0, -0.066, -0.07);
  const parts = [shaft, foot, sole].map((x) => { const y = x.index ? x.toNonIndexed() : x; y.deleteAttribute('uv'); return y; });
  return mergeGeometries(parts);
}
