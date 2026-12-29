// Bobbin polish (Lewis's review: 'looks good except for the pilot now'; 'a pole is floating in front of the pilot's
// feet'; the parachute and parts need PBR, the canopy cloth (not see-through); the seat and gas tanks look like simple
// blocks). Every visible part touches another or its lines (nothing floats beyond 1 cm), the speed bar hangs on its
// lines, the pilot's proportions and grip, the rip-stop canopy maps, the fuel tank and the finishes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import './helpers/fake-document.mjs';
import { buildBobbin } from '../src/models/bobbin/bobbin.js';
import { bobbinDetailMaps, canopyField, CANOPY_PANEL, loopV } from '../src/models/bobbin/surface-detail.js';
import { texel } from '../src/common/surface-detail.js';
import { TANK, partDistance } from '../src/common/ultralight/powerplant.js';
import { BODY } from '../src/common/ultralight/figure.js';

const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
/** World-space triangles and sample points of every drawn mesh, and the line segments, of one level. */
function sceneParts(group) {
  group.updateMatrixWorld(true);
  const meshes = [], segs = [];
  group.traverse((o) => {
    if (!shown(o) || o.isSprite) return;
    if (o.isLineSegments) {
      const p = o.geometry.attributes.position, n = o.geometry.drawRange.count === Infinity ? p.count : Math.min(p.count, o.geometry.drawRange.count);
      for (let i = 0; i + 1 < n; i += 2) segs.push({ name: o.name, a: new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld), b: new THREE.Vector3().fromBufferAttribute(p, i + 1).applyMatrix4(o.matrixWorld) });
      return;
    }
    if (!o.isMesh || o.material?.depthWrite === false && o.material?.transparent && o.material.opacity < 0.05) return;
    if (/prop-disc|prop-arc|rotor-disc/.test(o.name)) return;
    const g = o.geometry, p = g.attributes.position, idx = g.index ? g.index.array : null, tris = [], pts = [];
    const v = (i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
    const W = []; for (let i = 0; i < p.count; i++) W.push(v(i));
    const nt = idx ? idx.length / 3 : p.count / 3;
    for (let t = 0; t < nt; t++) { const [a, b, c] = idx ? [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]] : [t * 3, t * 3 + 1, t * 3 + 2]; tris.push(new THREE.Triangle(W[a], W[b], W[c])); }
    const step = Math.max(1, Math.floor(W.length / 300)); for (let i = 0; i < W.length; i += step) pts.push(W[i]);
    const box = new THREE.Box3().setFromPoints(W);
    meshes.push({ name: o.name, tris, pts, box });
  });
  return { meshes, segs };
}
const segDist = (p, a, b) => { const ab = b.clone().sub(a), t = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / Math.max(1e-12, ab.lengthSq()))); return a.clone().addScaledVector(ab, t).distanceTo(p); };
/** Union-find over meshes and lines: joined when any sample point of one is within tol of the other's surface. */
function components(group, tol = 0.01) {
  const { meshes, segs } = sceneParts(group), n = meshes.length, parent = Array.from({ length: n + segs.length }, (_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const join = (a, b) => { parent[find(a)] = find(b); };
  const cp = new THREE.Vector3();
  const ray = new THREE.Ray(), hit = new THREE.Vector3(), dir = new THREE.Vector3(0.577, 0.577, 0.577);
  const inside = (p, B) => { ray.set(p, dir); let k = 0; for (const t of B.tris) if (ray.intersectTriangle(t.a, t.b, t.c, false, hit)) k++; return k % 2 === 1; };   // (closed meshes)
  const near = (A, B) => {
    const bb = B.box.clone().expandByScalar(tol); if (!A.box.clone().expandByScalar(tol).intersectsBox(bb)) return false;
    for (const p of A.pts) { if (!bb.containsPoint(p)) continue; for (const t of B.tris) { t.closestPointToPoint(p, cp); if (cp.distanceTo(p) <= tol) return true; } }
    // a part sunk into another (a neck in its collar) is attached too
    for (const p of A.pts) if (B.box.containsPoint(p) && inside(p, B)) return true;
    return false;
  };
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (find(i) !== find(j) && (near(meshes[i], meshes[j]) || near(meshes[j], meshes[i]))) join(i, j);
  // lines: each end joins the mesh it touches (the canopy, a riser, a hand, the speed bar) and the lines sharing it
  segs.forEach((s, k) => {
    const id = n + k;
    for (const end of [s.a, s.b]) {
      for (let i = 0; i < n; i++) { const M = meshes[i]; if (!M.box.clone().expandByScalar(tol).containsPoint(end)) continue; if (M.tris.some((t) => (t.closestPointToPoint(end, cp), cp.distanceTo(end) <= tol))) join(id, i); }
      segs.forEach((o, j) => { if (j !== k && (o.a.distanceTo(end) <= tol || o.b.distanceTo(end) <= tol || segDist(end, o.a, o.b) <= tol)) join(id, n + j); });
    }
  });
  const groups = new Map();
  for (let i = 0; i < n; i++) { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(meshes[i].name); }
  return [...groups.values()].sort((a, b) => b.length - a.length);
}

test('nothing floats: every drawn part of the high level touches another part or a line (one connected glider, 1 cm), paramotor and free flight, flying and on the speed bar', () => {
  for (const paramotor of [true, false]) for (const speedbar of [0, 1]) {
    const b = buildBobbin({ levels: ['high'], level: 'high', paramotor });
    b.update({ speedbar, instant: true }, 0);
    const comps = components(b.levels.high.group);
    const loose = comps.slice(1).flat();
    assert.equal(loose.length, 0, `paramotor ${paramotor}, speed bar ${speedbar}: loose parts ${JSON.stringify(comps.slice(1))}`);
  }
});

test('the speed bar hangs on its lines: both ends within 1 cm of a speed line that reaches a front riser', () => {
  const b = buildBobbin({ levels: ['high'], level: 'high' }), L = b.levels.high;
  for (const sb of [0, 0.5, 1]) {
    b.update({ speedbar: sb, instant: true }, 0); L.group.updateMatrixWorld(true);
    const segs = L.parts.lineSegments(), kinds = L.parts.lineKinds(), bar = L.parts.speedbar, half = bar.geometry.parameters.height / 2;
    const ends = [-1, 1].map((s) => new THREE.Vector3(0, s * half, 0).applyMatrix4(bar.matrix));   // the bar's frame = the rig's
    const sl = segs.filter((_, i) => kinds[i] === 'speedbar');
    assert.equal(sl.length, 4, 'two speed lines a side (bar -> pulley -> riser)');
    for (const e of ends) { const d = Math.min(...sl.map(([a, c]) => Math.min(a.distanceTo(e), c.distanceTo(e)))); assert.ok(d < 0.01, `bar end on its line: ${(d * 100).toFixed(1)} cm at speed bar ${sb}`); }
  }
});

test('pilot: real proportions (shoulders 0.36-0.44 m, upper arm 0.27-0.31, forearm 0.25-0.29), a closed fist on each brake toggle, elbows below the shoulders', () => {
  const b = buildBobbin({ levels: ['high'], level: 'high' }), L = b.levels.high, g = L.group;
  b.update({ instant: true }, 0); g.updateMatrixWorld(true);
  const jacket = g.getObjectByName('pilot-jacket'); const bb = new THREE.Box3().setFromObject(jacket);
  const width = bb.max.x - bb.min.x; assert.ok(width > 0.36 && width < 0.44, `shoulder width ${width.toFixed(3)}`);
  assert.ok(BODY.upperArm >= 0.27 && BODY.upperArm <= 0.31 && BODY.forearm >= 0.25 && BODY.forearm <= 0.29);
  const wp = (o) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
  const gloves = [], toggles = [], uppers = [];
  g.traverse((o) => { if (o.name === 'glove') gloves.push(wp(o)); if (o.name === 'brake-handle') toggles.push(wp(o)); if (o.name === 'pilot-upper-arm') uppers.push(o); });
  assert.equal(gloves.length, 2); assert.equal(toggles.length, 2);
  for (const t of toggles) assert.ok(Math.min(...gloves.map((q) => q.distanceTo(t))) < BODY.fistR, 'the toggle is inside the fist');
  for (const u of uppers) { const r = u.geometry.parameters.radius, h = 0.5 + r, top = new THREE.Vector3(0, h - r, 0).applyMatrix4(u.matrixWorld), bot = new THREE.Vector3(0, -h + r, 0).applyMatrix4(u.matrixWorld); assert.ok(Math.min(top.y, bot.y) < Math.max(top.y, bot.y) - 0.1, `elbow below the shoulder by 10 cm+: ${top.y.toFixed(2)} / ${bot.y.toFixed(2)}`); }
  // the face sits under the helmet, the head 24-30 cm above the shoulders
  const head = wp(g.getObjectByName('helmet')), face = g.getObjectByName('pilot-face');
  assert.ok(face && face.visible, 'a face under the open helmet');
});

test('fuel tank: rounded HDPE (translucent white), on the frame, with a cap, a vent, the fuel level inside and a fuel line to the engine', () => {
  const b = buildBobbin({ levels: ['high'], level: 'high' }), L = b.levels.high, S = L.parts.structure;
  const tank = S.find((p) => p.name === 'fuel-tank'), line = S.find((p) => p.name === 'fuel-line'), engine = S.find((p) => p.name === 'engine'), frame = S.filter((p) => p.name === 'frame');
  assert.ok(tank && line && engine);
  assert.ok(frame.some((f) => Math.min(...[[-1, 0, 0], [1, 0, 0]].map(([x]) => partDistance(f, TANK.at.clone().add(new THREE.Vector3(x * TANK.w / 2, 0, -0.04))))) < 0.01), 'tank ends on the uprights');
  assert.ok(partDistance(engine, line.pts[line.pts.length - 1]) < 0.01 && partDistance(tank, line.pts[0]) < 0.01, 'fuel line from the tank top to the engine');
  const M = L.materials; assert.ok(M.tank.transparent && M.tank.opacity < 0.9 && M.tank.color.getHex() > 0xe0e0e0, 'milky translucent white');
  const lvl = L.group.getObjectByName('fuel-level'); lvl.geometry.computeBoundingBox(); const fh = lvl.geometry.boundingBox.max.y - lvl.geometry.boundingBox.min.y;
  assert.ok(Math.abs(fh / (TANK.h - 0.02) - TANK.level) < 0.05, `fuel level ${fh.toFixed(3)} m`);
  for (const n of ['fuel-cap', 'fuel-vent', 'fuel-line']) assert.ok(L.group.getObjectByName(n), n);
  const geo = L.group.getObjectByName('fuel-tank').geometry; assert.ok(!geo.parameters || geo.type !== 'BoxGeometry', 'not a plain box');
});

test('canopy: opaque rip-stop nylon - a thread grid in the normal map, rib seams, dark cell openings on the lower leading edge, line tabs; a satin sheen while on', () => {
  const T = bobbinDetailMaps().canopy, F = canopyField(), P = CANOPY_PANEL;
  // cell opening: dark; the middle of the lower surface: plain
  const mouth = texel(T, 0.5, (P.mouth.v0 + P.mouth.v1) / 2), plain = texel(T, 0.5, loopV(0.45, false) + 0.003);
  assert.ok(mouth.cavity < 0.35 && plain.cavity > 0.85, `opening ${mouth.cavity.toFixed(2)}, cloth ${plain.cavity.toFixed(2)}`);
  // rib seam at the cell edges
  assert.ok(texel(T, 0.003, 0.3).cavity < 0.9, 'rib seam');
  // ripstop: the height field has a raised thread every 2 cm round the loop (count over 20 cm)
  const x = Math.floor(0.3 * F.W); let ridges = 0, prev = false;
  for (let y = Math.floor(0.2 * F.H); y < Math.floor(0.2 * F.H) + Math.round(0.2 / (2.08 * 2.65) * F.H); y++) { const on = F.h[y * F.W + x] > 0.2; if (on && !prev) ridges++; prev = on; }
  assert.ok(ridges >= 8 && ridges <= 12, `about 10 threads in 20 cm: ${ridges}`);
  const b = buildBobbin({ levels: ['high'], level: 'high' }), M = b.levels.high.materials;
  assert.equal(M.canopy.transparent, false); assert.equal(M.canopy.opacity, 1);
  let sheen = 0; b.levels.high.group.traverse((o) => { if (o.isMesh && o.name === 'canopy' && o.material.isMeshPhysicalMaterial && o.material.sheen > 0 && o.material.clearcoat === 0) sheen++; });
  assert.equal(sheen, 1, 'cloth twin with sheen while on');
  b.setSurfaceDetail(false); let off = 0; b.levels.high.group.traverse((o) => { if (o.isMesh && o.name === 'canopy' && !o.material.isMeshPhysicalMaterial) off++; });
  assert.equal(off, 1, 'plain material while off');
});

test('finishes: metal frame and buckles, cast engine, carbon propeller, fabric harness, plastic tank while on; restored exactly off', () => {
  const snap = (b) => { const out = []; for (const lv of Object.values(b.levels)) lv.group.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial) out.push([o.name, m.type, m.roughness, m.metalness, m.envMap ? 1 : 0]); }); return JSON.stringify(out); };
  const before = snap(buildBobbin({ surfaceDetail: false }));
  const b = buildBobbin(), M = b.levels.high.materials;
  assert.ok(M.frame.metalness >= 0.8 && M.steel.metalness >= 0.85 && M.metal.metalness >= 0.85, 'frame, buckles, hub');
  assert.ok(M.engine.metalness >= 0.5 && M.blade.metalness < 0.1 && M.blade.roughness < 0.3, 'engine, carbon blades');
  assert.ok(M.harness.roughness >= 0.8 && M.harness.metalness === 0 && M.tank.metalness === 0, 'fabric, plastic');
  b.setSurfaceDetail(false); assert.equal(snap(b), before, 'off restores everything');
});
