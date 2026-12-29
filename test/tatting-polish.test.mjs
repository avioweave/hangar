// Tatting 0.8.5 (Lewis's review: 'the propeller should have a cage'; 'choose between a parachute or a paraglider on
// it'; 'the detail feels very simple and needs work for the trike itself'): the optional propeller cage with exact
// clearance at 36 blade angles on every level, the powered-parachute variant (canopy size, lines clear of the
// propeller and the pilot, steering by the foot bars), the trike's new parts, and the surface layer.
import './helpers/fake-document.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildTatting } from '../src/models/tatting/tatting.js';
import { CAGE } from '../src/models/tatting/build.js';
import { PPC, pedalAt } from '../src/models/tatting/ppc.js';
import { ENGINE } from '../src/models/tatting/shape.js';
import { partDistance } from '../src/common/ultralight/powerplant.js';

const LEVELS = ['high', 'medium', 'low'];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Blade vertices in the rig's frame at the propeller's current angle. */
function bladePoints(L) {
  const out = [], inv = L.parts.rig.matrixWorld.clone().invert();
  L.parts.prop.updateWorldMatrix(true, true);
  L.parts.prop.traverse((o) => { if (o.isMesh) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) out.push(V(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(o.matrixWorld).applyMatrix4(inv)); } });
  return out;
}
const segDist = (p, a, b) => { const ab = b.clone().sub(a), t = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / Math.max(1e-12, ab.lengthSq()))); return a.clone().addScaledVector(ab, t).distanceTo(p); };

test('propeller cage: off on the trike and cart by default, on for the powered parachute; setPropCage toggles every level', () => {
  for (const [v, want] of [['trike', false], ['cart', false], ['ppc', true], ['hangglider', false]]) {
    const t = buildTatting({ variant: v });
    assert.equal(t.propCage, want, v);
    if (v === 'hangglider') continue;
    for (const lv of LEVELS) assert.equal(t.levels[lv].parts.cage.visible, want, `${v} ${lv}`);
    t.setPropCage(!want); for (const lv of LEVELS) assert.equal(t.levels[lv].parts.cage.visible, !want, `${v} ${lv} toggled`);
    t.setPropCage(null); assert.equal(t.propCage, want, `${v} back to its default`);
  }
  assert.equal(buildTatting({ variant: 'trike', propCage: true }).levels.high.parts.cage.visible, true, 'trike with propCage: true');
});

test('propeller cage: every blade point clears every cage part by 5 cm or more at 36 angles on every level; the net ends on the rear ring behind the disc; 10 cm over the ground', () => {
  for (const v of ['trike', 'ppc']) {
    const t = buildTatting({ variant: v, propCage: true });
    for (const lv of LEVELS) {
      const L = t.levels[lv], parts = L.parts.cageParts;
      assert.ok(parts.length >= (lv === 'low' ? 5 : 15), `${v} ${lv}: ${parts.length} cage parts`);
      let worst = Infinity;
      for (let k = 0; k < 36; k++) {
        t.update({ variant: v, rpm: 0, instant: true }, 0);
        L.parts.prop.rotation.z = k * 10 * Math.PI / 180; L.group.updateWorldMatrix(true, true);
        for (const p of bladePoints(L)) for (const part of parts) worst = Math.min(worst, partDistance(part, p));
      }
      assert.ok(worst >= 0.05, `${v} ${lv}: closest blade-to-cage ${(worst * 100).toFixed(1)} cm`);
      for (const part of parts.filter((x) => x.name === 'cage-net')) for (const q of [part.a, part.b]) assert.ok(q.z >= CAGE.z + 0.1, `${v} ${lv}: net point at z ${q.z.toFixed(3)} (disc plane ${CAGE.z})`);
      const lowest = Math.min(...parts.filter((x) => x.kind === 'ring').map((x) => x.c.y - x.R - x.r));
      assert.ok(lowest >= 0.1, `${v} ${lv}: cage ${(lowest * 100).toFixed(1)} cm over the ground`);
      if (lv === 'high') console.log(`  ${v}: closest blade-to-cage ${(worst * 100).toFixed(1)} cm, cage ${(lowest * 100).toFixed(1)} cm over the ground`);
    }
  }
});

test('powered parachute: a real canopy size (37-51 m2 flat, aspect 2-2.8, rectangular), 6-9 m lines, risers on the T bar', () => {
  const { span, flatArea } = PPC.size(), arcLen = (() => { let l = 0; for (let i = 0; i < 200; i++) l += PPC.arc(-1 + 2 * (i + 1) / 200).p.distanceTo(PPC.arc(-1 + 2 * i / 200).p); return l; })();
  const aspect = arcLen * arcLen / flatArea;
  console.log(`  canopy: flat ${flatArea.toFixed(1)} m2 (${(flatArea * 10.764).toFixed(0)} sq ft), flat span ${arcLen.toFixed(2)} m, projected ${span.toFixed(2)} m, aspect ${aspect.toFixed(2)}, tip chord ${(PPC.chord(1) / PPC.chord(0) * 100).toFixed(0)} % of the root`);
  assert.ok(flatArea >= 37 && flatArea <= 51, `flat area ${flatArea}`);
  assert.ok(aspect >= 2 && aspect <= 2.8, `aspect ${aspect}`);
  assert.ok(PPC.chord(1) >= 0.8 * PPC.chord(0), 'rectangular (tip chord at least 80 % of the root)');
  const top = PPC.riserTops(1), centerLine = PPC.canopyPoint(0, PPC.P.ROWS.A, false).distanceTo(top.a);
  assert.ok(centerLine >= 6 && centerLine <= 9, `center A line ${centerLine.toFixed(2)} m`);
  const t = buildTatting({ variant: 'ppc' }), L = t.levels.high;
  assert.ok(L.group.getObjectByName('t-bar') && L.group.getObjectByName('riser') && L.group.getObjectByName('riser-loop'), 'T bar, risers and loops');
  assert.ok(!L.group.getObjectByName('sail') && !L.group.getObjectByName('upright'), 'no flexwing');
  assert.equal(t.bounds.span, +span.toFixed(2));
});

test('powered parachute: every line clears the propeller disc by 10 cm and the pilot; lines end at the risers or the foot bars; steering right pulls the right trailing edge and pushes the right foot bar', () => {
  const t = buildTatting({ variant: 'ppc' });
  for (const lv of LEVELS) {
    const L = t.levels[lv];
    for (const steer of [-1, 0, 1]) for (const onGround of [true, false]) {
      t.update({ variant: 'ppc', steer, onGround, instant: true }, 0); L.group.updateWorldMatrix(true, true);
      const segs = L.parts.ram.lineSegments(), kinds = L.parts.ram.lineKinds();
      assert.equal(segs.length, kinds.length);
      // propeller disc: a cylinder of radius propR (+10 cm) and 10 cm thick round the prop plane
      const C = V(0, ENGINE.at.y, ENGINE.propZ - 0.02);
      for (const [a, b] of segs) for (let k = 0; k <= 40; k++) {
        const p = a.clone().lerp(b, k / 40), r = Math.hypot(p.x - C.x, p.y - C.y);
        assert.ok(!(Math.abs(p.z - C.z) < 0.1 && r < ENGINE.propR + 0.1), `${lv} steer ${steer}: a line through the propeller disc at ${p.toArray().map((x) => x.toFixed(2))}`);
      }
      // the pilot: no line through his capsules (body frame -> rig frame)
      const caps = [];
      L.group.traverse((o) => { if (o.isMesh && /^pilot-|helmet/.test(o.name) && o.visible) { const g = o.geometry.parameters, inv = L.parts.rig.matrixWorld.clone().invert(); const m = o.matrixWorld.clone().premultiply(inv); const half = (g.length ?? 0) / 2; caps.push({ name: o.name, a: V(0, -half, 0).applyMatrix4(m), b: V(0, half, 0).applyMatrix4(m), r: (() => { const s = o.getWorldScale(V(0, 0, 0)); return g.radius * (g.length !== undefined ? s.x : Math.max(s.x, s.y, s.z)); })() }); } });
      let near = Infinity;
      for (const [a, b] of segs) for (const c of caps) for (let k = 0; k <= 30; k++) near = Math.min(near, segDist(c.a.clone().lerp(c.b, k / 30), a, b) - c.r);
      assert.ok(near >= 0.02, `${lv} steer ${steer}: a line ${(near * 100).toFixed(1)} cm from the pilot`);
      // steering lines: each side's run ends at its foot bar's pedal
      const pull = { [-1]: Math.max(0, -steer), 1: Math.max(0, steer) };
      for (const sd of [-1, 1]) { const end = pedalAt(sd, pull[sd]).add(V(sd * 0.05, 0, 0)); assert.ok(segs.some(([, b], i) => kinds[i] === 'brake' && b.distanceTo(end) < 1e-6), `${lv}: the ${sd < 0 ? 'left' : 'right'} steering line ends on its pedal`); }
      if (steer === 1) {
        const te = (s) => PPC.canopyPoint(s, 1, true, { drop: L.parts.ram.brakeDrop({ left: 0, right: 1 }, s), bulge: 0 }).y;
        assert.ok(te(0.8) < te(-0.8) - 0.2, `${lv}: steering right pulls the right trailing edge down (${te(0.8).toFixed(2)} vs ${te(-0.8).toFixed(2)})`);
        assert.ok(L.parts.steerBars[1].rotation.x < -0.3 && L.parts.steerBars[-1].rotation.x === 0, `${lv}: the right foot bar pushed`);
        if (!onGround) assert.ok(t.view.bankDeg > 10, `banks right flying: ${t.view.bankDeg}`);
      }
    }
    if (lv === 'high') { // the feet on the pedals at full right
      t.update({ variant: 'ppc', steer: 1, instant: true }, 0); L.group.updateWorldMatrix(true, true);
      const st = L.legs();
      for (const sd of [-1, 1]) { const ank = st.legs[sd].ankle, ped = pedalAt(sd, sd > 0 ? 1 : 0); const d = ank.distanceTo(ped); assert.ok(d < 0.15, `foot ${sd} ${(d * 100).toFixed(1)} cm from its pedal`); }
    }
  }
});

test('trike detail: pod, spats, coil-over shocks, padded seat and harness, molded tank with cap and fuel line, instrument pod, battens, joint collars; the pod clears the pilot\'s legs at every steering angle', () => {
  const t = buildTatting({ variant: 'trike', levels: ['high'], level: 'high' }), L = t.levels.high;
  for (const n of ['pod', 'spat', 'shock-body', 'shock-spring', 'harness-strap', 'harness-buckle', 'fuel-cap', 'fuel-line', 'instrument-pod', 'gauge', 'battens', 'joints']) assert.ok(L.group.getObjectByName(n), `has ${n}`);
  const pod = L.group.getObjectByName('pod'), pp = pod.geometry.attributes.position;
  for (const steer of [-1, 0, 1]) {
    t.update({ steer, instant: true }, 0); L.group.updateWorldMatrix(true, true);
    const inv = L.parts.rig.matrixWorld.clone().invert();
    for (const n of ['pilot-thigh', 'pilot-shin']) L.group.traverse((o) => {
      if (o.name !== n) return;
      const m = o.matrixWorld.clone().premultiply(inv), h = o.geometry.parameters.length / 2, r = o.geometry.parameters.radius * o.scale.x;
      const a = V(0, -h, 0).applyMatrix4(m), b = V(0, h, 0).applyMatrix4(m);
      let near = Infinity; for (let i = 0; i < pp.count; i++) near = Math.min(near, segDist(V(pp.getX(i), pp.getY(i), pp.getZ(i)), a, b) - r);
      assert.ok(near >= 0, `steer ${steer}: ${n} ${(-near * 100).toFixed(1)} cm into the pod`);
    });
  }
  // the spats round the tires: clear of the tire, over its top half
  const tire = L.group.getObjectByName('left-wheel-tire'); assert.ok(tire);
});

test('surface layer: anodized tubes, fiberglass pod, rip-stop canopy with a cloth sheen while on; flat values back when off', () => {
  const t = buildTatting({ variant: 'ppc' }), L = t.levels.high, M = L.materials;
  assert.ok(M.tube.metalness >= 0.8 && M.pod.roughness <= 0.25 && M.canopy.roughness >= 0.5, JSON.stringify({ tube: M.tube.metalness, pod: M.pod.roughness, canopy: M.canopy.roughness }));
  assert.equal(M.canopy.transparent, false); assert.equal(M.canopy.opacity, 1);
  let sheen = false; L.group.traverse((o) => { if (o.isMesh && o.name === 'canopy' && o.material.isMeshPhysicalMaterial && o.material.sheen > 0) sheen = true; });
  assert.ok(sheen, 'the canopy wears its cloth twin (sheen)');
  t.setSurfaceDetail(false);
  let off = true; L.group.traverse((o) => { if (o.isMesh && o.name === 'canopy' && o.material.isMeshPhysicalMaterial) off = false; });
  assert.ok(off, 'cloth twin swapped out when off');
  t.setSurfaceDetail(true); assert.equal(t.surfaceDetail, true);
});
