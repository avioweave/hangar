// Bobbin 0.6.3 fixes (Lewis on live 0.6.2): the propeller clears every cage part; the feet push the speed bar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import * as THREE from 'three';
import { buildBobbin } from '../src/models/bobbin/bobbin.js';

const LEVELS = ['high', 'medium', 'low'];
const build = (level) => buildBobbin({ levels: [level], level, paramotor: true });

function bladePoints(prop, motor) {
  const pts = [], inv = new THREE.Matrix4().copy(motor.matrixWorld).invert();
  for (const b of prop.children) {
    if (!b.isMesh) continue;
    const p = b.geometry.attributes.position, idx = b.geometry.index.array, m = new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld);
    const v = (i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m);
    for (let t = 0; t < idx.length; t += 3) {
      const a = v(idx[t]), c = v(idx[t + 1]), d = v(idx[t + 2]);
      for (const [x, y] of [[1, 0], [0, 1], [0, 0], [0.5, 0.5], [0.5, 0], [0, 0.5], [1 / 3, 1 / 3]]) pts.push(a.clone().multiplyScalar(x).addScaledVector(c, y).addScaledVector(d, 1 - x - y));
    }
  }
  return pts;
}
function distTo(part, p) {
  if (part.kind === 'ring') { const q = p.clone().sub(part.c); return Math.hypot(Math.hypot(q.x, q.y) - part.R, q.z) - part.r; }
  const ab = part.b.clone().sub(part.a), t = Math.min(1, Math.max(0, p.clone().sub(part.a).dot(ab) / ab.lengthSq()));
  return part.a.clone().addScaledVector(ab, t).distanceTo(p) - part.r;
}

test('propeller clearance: at 36 prop angles every blade point is at least 5 cm from every cage part (spokes, rings, struts, net), every level', () => {
  for (const level of LEVELS) {
    const b = build(level), L = b.levels[level], { prop, motor, cage } = L.parts;
    b.update({ instant: true }, 0);
    assert.ok(cage.parts.length >= 8, `${level}: cage parts recorded`);
    assert.ok(cage.parts.some((p) => p.name === 'cage-spoke'), 'spokes');
    let worst = Infinity, who = '';
    for (let k = 0; k < 36; k++) {
      prop.rotation.z = k / 36 * Math.PI * 2; L.group.updateMatrixWorld(true);
      for (const p of bladePoints(prop, motor)) for (const part of cage.parts) { const d = distTo(part, p); if (d < worst) { worst = d; who = part.name; } }
    }
    assert.ok(worst >= 0.05, `${level}: closest cage part ${who} ${(worst * 100).toFixed(1)} cm from a blade`);
    console.log(`  ${level}: closest cage part to the blades: ${who}, ${(worst * 100).toFixed(1)} cm`);
  }
});

test('speed bar: the feet push it (heel on the bar within 2 cm at 0.5 and 1), rest at 0 with the bar just in front of the toes', () => {
  for (const level of LEVELS) {
    const b = build(level), L = b.levels[level];
    const at = (sb) => { b.update({ speedbar: sb, instant: true }, 0); return L.legs(); };
    const sole = (s, side) => s.legs[side].ankle.clone().add(new THREE.Vector3(0, -0.089, -0.02));
    for (const sb of [0.5, 1]) {
      const s = at(sb);
      for (const side of [-1, 1]) {
        const bar = s.bar.clone().add(new THREE.Vector3(side * 0.14, 0, 0)), d = sole(s, side).distanceTo(bar);
        assert.ok(d <= 0.02, `${level} sb ${sb}: heel ${(d * 100).toFixed(1)} cm from the bar`);
      }
    }
    const r = at(0);
    for (const side of [-1, 1]) {
      const toe = r.legs[side].ankle.z - 0.18, gap = toe - r.bar.z;   // the boot reaches 18 cm ahead of the ankle
      assert.ok(gap > 0 && gap < 0.1, `${level}: at rest the bar hangs just ahead of the toes (${(gap * 100).toFixed(1)} cm)`);
    }
    // forward and down from the heels-on position to full
    const e = at(0.3).bar, f = at(1).bar;
    assert.ok(f.z < e.z - 0.05 && f.y < e.y - 0.03, `bar goes forward and down: ${e.toArray()} -> ${f.toArray()}`);
  }
});

test('speed bar sweep: bone lengths constant, no joint pops (knee and ankle move <= 3.5 cm per 2 % step), knees bend up, legs clear of the seat board', () => {
  const b = build('high'), L = b.levels.high, { thigh: L1, shin: L2 } = L.legLengths;
  let prev = null;
  const seat = L.group.getObjectByName('harness-seat');
  for (let i = 0; i <= 50; i++) {
    const sb = i / 50; b.update({ speedbar: sb, instant: true }, 0); L.group.updateMatrixWorld(true);
    const s = L.legs();
    for (const side of [-1, 1]) {
      const { hip, knee, ankle } = s.legs[side];
      assert.ok(Math.abs(hip.distanceTo(knee) - L1) < 1e-3 && Math.abs(knee.distanceTo(ankle) - L2) < 1e-3, `bone lengths at ${sb}`);
      const mid = hip.clone().add(ankle).multiplyScalar(0.5); assert.ok(knee.y >= mid.y - 1e-6, 'knee bends up');
      if (prev) assert.ok(knee.distanceTo(prev[side].knee) <= 0.035 && ankle.distanceTo(prev[side].ankle) <= 0.035, `no pop at ${sb}: ${(knee.distanceTo(prev[side].knee) * 100).toFixed(1)} cm`);
      // thigh and shin (capsules) never sink into the seat board
      if (seat) {
        seat.updateWorldMatrix(true, false); const rig = L.parts.rig; rig.updateWorldMatrix(true, false);
        const inv = new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().copy(rig.matrixWorld).invert(), seat.matrixWorld).invert(), half = new THREE.Vector3(0.22, 0.025, 0.23);   // (0.6.7: the seat hangs on a hinge: its matrix in the rig's frame)
        for (const [a, c, r] of [[hip, knee, 0.075], [knee, ankle, 0.06]]) for (let t = 0.15; t <= 1; t += 0.05) {
          const q = a.clone().lerp(c, t).applyMatrix4(inv), inside = Math.abs(q.x) < half.x && Math.abs(q.y) < half.y + r - 0.012 && Math.abs(q.z) < half.z;
          assert.ok(!inside, `leg into the seat at sb ${sb}`);
        }
      }
    }
    prev = s.legs;
  }
});
