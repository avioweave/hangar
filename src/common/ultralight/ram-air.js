// ram-air.js (0.8.5) - a flying ram-air canopy and its line rig for any planform (canopy-shape.js): the cell grid
// with puffed cells and closed tips, the A-D lines cascading to the two riser tops on each side, and the steering
// (brake) lines from the trailing edge down to a pulley and on to whatever pulls them (a hand toggle, a foot bar).
// Tatting's powered parachute flies it; Bobbin builds its own copy of the same grid (it also lays the wing out on
// the ground for the foot launch).
import * as THREE from 'three';

/**
 * opts: { shape (makeCanopyShape), parent, mesh(geo, mat, parent, name), material, spanPerCell, loopN, bulge,
 *         attachEvery, cascade, brakesEvery, rows: ['A', 'B', 'C', 'D'], colors: { A, B, C, D, brake } }
 * Returns { canopy, lines, update({ left, right }, tops(side) -> { a, r, hang }, brakeTo(side) -> Vector3),
 *           lineSegments(), lineKinds() }.
 */
export function buildRamAir({ shape, parent, mesh, material, spanPerCell = 2, loopN = 16, bulge = 1, attachEvery = 2, cascade = 3, brakesEvery = 3, rows = ['A', 'B', 'C', 'D'], colors }) {
  const S = shape, CELLS = S.P.CELLS, ROWS = S.P.ROWS;
  const spanRings = Math.max(4, Math.round(CELLS * spanPerCell)), ss = Array.from({ length: spanRings + 1 }, (_, i) => -1 + 2 * i / spanRings);
  const N = loopN, loop = Array.from({ length: N + 1 }, (_, j) => { const v = j / N; return v < 0.5 ? { v, x: (1 + Math.cos(Math.PI * 2 * v)) / 2, upper: true } : { v, x: (1 - Math.cos(Math.PI * (2 * v - 1))) / 2, upper: false }; });
  const uv = [], idx = [];
  for (const s of ss) for (const L of loop) uv.push((s + 1) / 2, L.v);
  for (let i = 0; i < ss.length - 1; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const capBase = ss.length * (N + 1);
  for (const [k, ring] of [[0, 0], [1, ss.length - 1]]) {
    const o = capBase + k * (N + 2);
    for (let j = 0; j <= N; j++) uv.push(ring / (ss.length - 1), loop[j].v);
    uv.push(ring / (ss.length - 1), 0.25);
    for (let j = 0; j < N; j++) k ? idx.push(o + N + 1, o + j + 1, o + j) : idx.push(o + N + 1, o + j, o + j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((capBase + 2 * (N + 2)) * 3), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const canopy = mesh(g, material, parent, 'canopy'); canopy.userData.keep = true;
  const brakeDrop = (m, s) => { const side = s < 0 ? m.left : m.right, a = Math.abs(s); return 0.55 * side * Math.min(1, Math.max(0, (a - 0.15) / 0.6)); };
  function shapeCanopy(m) {
    const a = g.attributes.position.array;
    for (let i = 0; i < ss.length; i++) { const drop = brakeDrop(m, ss[i]); for (let j = 0; j <= N; j++) { const q = S.canopyPoint(ss[i], loop[j].x, loop[j].upper, { drop, bulge }); a.set([q.x, q.y, q.z], (i * (N + 1) + j) * 3); } }
    for (const [k, ring] of [[0, 0], [1, ss.length - 1]]) {
      const o = capBase + k * (N + 2), c = new THREE.Vector3();
      for (let j = 0; j <= N; j++) { const src = (ring * (N + 1) + j) * 3; a.copyWithin((o + j) * 3, src, src + 3); c.x += a[src]; c.y += a[src + 1]; c.z += a[src + 2]; }
      c.divideScalar(N + 1); a.set([c.x, c.y, c.z], (o + N + 1) * 3);
    }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
  }
  // lines
  const R = S.ribs(), half = CELLS / 2, attachRibs = [], brakeRibs = [];
  for (let k = Math.max(1, attachEvery / 2 | 0); k < half - 0.5; k += attachEvery) attachRibs.push(k);
  for (let k = Math.round(half * 0.2); k <= half; k += brakesEvery) brakeRibs.push(Math.min(half, k));
  const groups = Math.ceil(attachRibs.length / cascade), nLines = rows.length * 2 * (attachRibs.length + (cascade > 1 ? groups : 0)) + 2 * (brakeRibs.length + Math.ceil(brakeRibs.length / 3) + 2) + 8;
  const pos = new Float32Array(nLines * 6), col = new Float32Array(nLines * 6), lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); lg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true })); lines.name = 'lines'; lines.frustumCulled = false; parent.add(lines);
  let kinds = [], last = '';
  function update(m, tops, brakeTo) {
    const key = `${m.left.toFixed(4)}|${m.right.toFixed(4)}|${[brakeTo(-1), brakeTo(1)].flat().map((v) => v.toArray().join()).join('|')}`;
    if (key === last) return; last = key;
    shapeCanopy(m);
    let n = 0; kinds = [];
    const seg = (a, b, kind) => { pos.set([a.x, a.y, a.z, b.x, b.y, b.z], n * 6); const c = new THREE.Color(colors[kind]); col.set([c.r, c.g, c.b, c.r, c.g, c.b], n * 6); kinds.push(kind); n++; };
    for (const side of [-1, 1]) {
      const T = tops(side);
      for (const row of rows) {
        const top = row === 'A' || row === 'B' ? T.a : T.r;
        const pts = attachRibs.map((k) => { const s = R[half + side * k]; return S.canopyPoint(s, ROWS[row], false, { drop: brakeDrop(m, s), bulge: 0 }); });
        for (let gI = 0; gI < pts.length; gI += cascade) {
          const grp = pts.slice(gI, gI + cascade);
          if (cascade > 1) { const c = grp.reduce((acc, p) => acc.add(p), new THREE.Vector3()).divideScalar(grp.length), j = c.clone().lerp(top, 0.3); for (const p of grp) seg(p, j, row); seg(j, top, row); }
          else for (const p of grp) seg(p, top, row);
        }
      }
      const pulley = T.r.clone().add(new THREE.Vector3(0, -0.05, 0.03));
      const te = brakeRibs.map((k) => { const s = R[half + side * k]; return S.canopyPoint(s, 0.995, true, { drop: brakeDrop(m, s), bulge: 0 }); });
      const mainJ = te.reduce((acc, p) => acc.add(p), new THREE.Vector3()).divideScalar(Math.max(1, te.length)).lerp(pulley, 0.55);
      for (let gI = 0; gI < te.length; gI += 3) { const grp = te.slice(gI, gI + 3), c = grp.reduce((acc, p) => acc.add(p), new THREE.Vector3()).divideScalar(grp.length), j = c.clone().lerp(mainJ, 0.35); for (const p of grp) seg(p, j, 'brake'); seg(j, mainJ, 'brake'); }
      seg(mainJ, pulley, 'brake');
      const route = [pulley, ...[brakeTo(side)].flat()];   // a point, or a run through pulleys to the toggle / foot bar
      for (let k = 0; k + 1 < route.length; k++) seg(route[k], route[k + 1], 'brake');
    }
    lg.setDrawRange(0, n * 2); lg.attributes.position.needsUpdate = true; lg.attributes.color.needsUpdate = true;
  }
  const lineSegments = () => { const a = pos, out = []; for (let i = 0; i < lg.drawRange.count / 2; i++) out.push([new THREE.Vector3(a[i * 6], a[i * 6 + 1], a[i * 6 + 2]), new THREE.Vector3(a[i * 6 + 3], a[i * 6 + 4], a[i * 6 + 5])]); return out; };
  return { canopy, lines, update, lineSegments, lineKinds: () => kinds.slice(), brakeDrop };
}
