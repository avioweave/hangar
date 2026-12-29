// tri-overlap.mjs: triangles of meshes in world space, and an exact triangle / triangle overlap count (separating
// axis test; touching counts as overlapping, so coplanar faces that share area are caught).
import * as THREE from 'three';

/** All triangles of the meshes (world space) as [[ax,ay,az],[bx..],[cx..]]. Call updateWorldMatrix first. */
export function trianglesOf(meshes) {
  const out = [], v = new THREE.Vector3();
  for (const m of meshes) {
    const g = m.geometry, p = g.attributes.position, idx = g.index, n = idx ? idx.count : p.count;
    const P = (i) => v.fromBufferAttribute(p, idx ? idx.getX(i) : i).applyMatrix4(m.matrixWorld).toArray();
    for (let i = 0; i + 2 < n; i += 3) out.push([P(i), P(i + 1), P(i + 2)]);
  }
  return out;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** True when two triangles intersect or touch (within eps meters). */
export function trianglesOverlap(A, B, eps = 1e-6) {
  const eA = [sub(A[1], A[0]), sub(A[2], A[1]), sub(A[0], A[2])], eB = [sub(B[1], B[0]), sub(B[2], B[1]), sub(B[0], B[2])];
  const nA = cross(eA[0], eA[1]), nB = cross(eB[0], eB[1]);
  const axes = [nA, nB];
  for (const a of eA) for (const b of eB) axes.push(cross(a, b));
  for (const e of eA) axes.push(cross(nA, e));
  for (const e of eB) axes.push(cross(nB, e));
  for (const ax of axes) {
    const l = Math.hypot(...ax); if (l < 1e-12) continue;
    const u = [ax[0] / l, ax[1] / l, ax[2] / l];
    const pa = A.map((p) => dot(p, u)), pb = B.map((p) => dot(p, u));
    if (Math.max(...pa) < Math.min(...pb) - eps || Math.max(...pb) < Math.min(...pa) - eps) return false;
  }
  return true;
}
/** How many triangles of `a` overlap any triangle of `b` (a bounding-box prefilter keeps it fast). */
export function overlappingTriangles(a, b, eps = 1e-6) {
  const bb = (t) => [0, 1, 2].map((k) => [Math.min(t[0][k], t[1][k], t[2][k]) - eps, Math.max(t[0][k], t[1][k], t[2][k]) + eps]);
  const boxB = b.map(bb);
  let n = 0;
  for (const t of a) {
    const ba = bb(t);
    if (b.some((u, j) => boxB[j].every(([lo, hi], k) => hi >= ba[k][0] && lo <= ba[k][1]) && trianglesOverlap(t, u, eps))) n++;
  }
  return n;
}
