// Needle 0.6.1 review fixes, each with a geometry test: wheel wells and doors, the nose wheel fairing and hubcaps
// (with steering and spin), canopy clearance, the beacon on the fin, the pitot size, no wing inside the cabin,
// propeller ground clearance, wing incidence and washout, and which lights a viewer can see.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import * as THREE from 'three';
import { buildNeedle } from '../src/index.js';
import { insideMainWell, insideNoseWell } from '../src/models/needle/wells.js';
import { canopyClearance } from './helpers/canopy-check.mjs';
import { fixture, BEACON, BEACON_X, finThickness } from '../src/models/needle/lights.js';
import { FIN, WING, wingSurfaceY, wingLE, wingChord, wingIncidence, insideHull } from '../src/models/needle/shape.js';
import { NOSE_FAIRING, PITOT } from '../src/models/needle/detailed.js';
import { PROP } from '../src/models/needle/prop.js';
import { lightVisibility, lampPositions, EYES, inCabin } from '../src/models/needle/visibility.js';

const v = new THREE.Vector3();
const eachVertex = (root, fn) => { root.updateMatrixWorld(true); root.traverse((m) => { if (!m.isMesh) return; const pa = m.geometry.attributes.position; for (let i = 0; i < pa.count; i++) fn(v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld), m); }); };
const built = {};
const plane = (level) => (built[level] ||= buildNeedle({ levels: [level], level }));

test('wheel wells: gear up, every tire, hub, strut, axle and fairing point lies inside its well (high, medium)', () => {
  for (const level of ['high', 'medium']) {
    const p = plane(level); p.update({ gear: { nose: 0, left: 0, right: 0 }, instant: true }, 0);
    const g = p.levels[level].group;
    for (const key of ['left', 'right']) {
      const pivot = g.getObjectByName(`strut-${key}`).parent;
      let n = 0, out = 0, worst = null;
      eachVertex(pivot, (q, m) => { if (m.name === 'leg-door') return; n++; if (!insideMainWell(q.x, q.y, q.z, 0.004)) { out++; worst ||= `${m.name} ${q.toArray().map((x) => x.toFixed(3))}`; } });
      assert.ok(n > 50 && out === 0, `${level} ${key}: ${out}/${n} outside, e.g. ${worst}`);
    }
    const nose = g.getObjectByName('wheel-nose').parent.parent;   // the nose pivot: oleo, steering fork, wheel, fairing
    let n = 0, out = 0, worst = null;
    eachVertex(nose, (q, m) => { n++; if (!insideNoseWell(q.x, q.y, q.z, 0.004)) { out++; worst ||= `${m.name} ${q.toArray().map((x) => x.toFixed(3))}`; } });
    assert.ok(n > 50 && out === 0, `${level} nose: ${out}/${n} outside, e.g. ${worst}`);
    p.update({ gear: { nose: 1, left: 1, right: 1 }, instant: true }, 0);
  }
});

test('wheel wells: gear down, the shut wheel doors and the open nose doors stay clear of the wheels', () => {
  const p = plane('high'); p.update({ gear: { nose: 1, left: 1, right: 1 }, instant: true }, 0);
  const g = p.levels.high.group; g.updateMatrixWorld(true);
  for (const [door, wheel] of [['main-door', 'wheel-left'], ['main-door', 'wheel-right'], ['nose-door', 'wheel-nose']]) {
    const box = new THREE.Box3().setFromObject(g.getObjectByName(wheel)).expandByScalar(0.005);
    g.traverse((m) => { if (m.name === door) eachVertex(m, (q) => assert.ok(!box.containsPoint(q), `${door} point ${q.toArray()} inside ${wheel}`)); });
  }
});

test('nose wheel: the fairing clears the tire all round, hubcaps on the axle, at steer -30/0/+30 and while the wheel spins', () => {
  const p = buildNeedle({ levels: ['high'], level: 'high' }), g = p.levels.high.group;
  const steer = g.getObjectByName('nose-steer'), w = g.getObjectByName('wheel-nose'), tire = w.getObjectByName('tire'), fairing = g.getObjectByName('fairing-nose');
  assert.ok(steer && fairing.parent === steer && w.parent === steer, 'fairing and wheel turn together on the steering fork');
  for (const deg of [-30, 0, 30]) for (const spin of [0, 1.1, 2.5]) {
    steer.rotation.y = deg * Math.PI / 180; w.rotation.x = spin; g.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(steer.matrixWorld).invert(), axle = new THREE.Vector3(0, w.position.y, 0);
    // tire points above the fairing's lower rim must be inside its ellipsoid, 5 mm clear
    const rim = Math.cos(Math.PI * NOSE_FAIRING.cover) * NOSE_FAIRING.y; let worst = -9;
    eachVertex(tire, (q) => {
      const l = q.clone().applyMatrix4(inv).sub(axle); l.z -= NOSE_FAIRING.dz;
      if (l.y < rim) return;
      const e = Math.hypot(l.x / (NOSE_FAIRING.x - 0.005), l.y / (NOSE_FAIRING.y - 0.005), l.z / (NOSE_FAIRING.z - 0.005));
      worst = Math.max(worst, e);
    });
    assert.ok(worst < 1, `steer ${deg} spin ${spin}: tire reaches ${worst.toFixed(3)} of the fairing`);
    // hubcaps: centered on the axle line (1 mm), smaller than the rim, no tire point inside a cap
    const caps = [], wInv = new THREE.Matrix4().copy(w.matrixWorld).invert();
    w.traverse((m) => { if (m.name === 'hubcap') caps.push(m); });
    const rimR = (() => { const r = w.getObjectByName('rim'); r.geometry.computeBoundingBox(); return r.geometry.boundingBox.max.y; })();
    for (const c of caps) {
      c.geometry.computeBoundingBox(); const b = c.geometry.boundingBox, ctr = b.getCenter(new THREE.Vector3());
      assert.ok(Math.hypot(ctr.y, ctr.z) < 0.001, `cap center ${ctr.toArray()}`);
      assert.ok(b.max.y < rimR, `cap radius ${b.max.y} vs rim ${rimR}`);
      eachVertex(tire, (q) => { const l = q.clone().applyMatrix4(wInv); assert.ok(!b.containsPoint(l), 'tire point inside a hubcap'); });
    }
  }
});

test('canopy: over 24 steps of the slide the hood clears the skin by at least 5 mm everywhere (all levels)', () => {
  for (const level of ['high', 'medium', 'low']) {
    const w = canopyClearance(level, 24);
    console.log(`  canopy ${level}: min clearance ${(w.d * 1000).toFixed(1)} mm at t=${w.t?.toFixed(3)} (${w.part}), ${w.samples} samples`);
    assert.ok(w.d >= 0.005, `${level}: ${JSON.stringify(w)}`);
  }
});

test('beacon: no wider than the fin tip anywhere along its housing, seated on the fin cap, a 4-6 cm lens (all levels)', () => {
  const finTop = FIN.y + FIN.span, zc = FIN.le(FIN.span) + BEACON_X * FIN.chord(FIN.span), c = FIN.chord(FIN.span);
  const f = fixture('beacon', { seg: 12 });
  for (const geo of [f.base, f.lamp]) {
    const pa = geo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), z = zc + pa.getZ(i), cx = (z - FIN.le(FIN.span)) / c;
      assert.ok(cx > 0 && cx < 1 && Math.abs(x) <= finThickness(cx) / 2 + 1e-4, `beacon point x ${x.toFixed(4)} at chord ${cx.toFixed(2)} vs fin half-thickness ${(finThickness(cx) / 2).toFixed(4)}`);
    }
  }
  assert.ok(BEACON.lensL >= 0.04 && BEACON.lensL <= 0.06 && BEACON.lensW <= BEACON.width, JSON.stringify(BEACON));
  for (const level of ['high', 'medium']) {
    const g = plane(level).levels[level].group, base = g.getObjectByName('beacon-base');
    const b = new THREE.Box3().setFromObject(base);
    assert.ok(Math.abs(b.min.y - finTop) < 0.0015, `${level}: base bottom ${b.min.y} vs fin top ${finTop}`);
    assert.ok(b.max.x - b.min.x <= finThickness(BEACON_X) + 1e-4, `${level}: base width ${b.max.x - b.min.x}`);
  }
  const low = plane('low').levels.low.group; let wid = 0;
  eachVertex(low, (q) => { if (Math.abs(q.z - zc) < 0.07 && q.y > finTop - 0.0005) wid = Math.max(wid, Math.abs(q.x) * 2); });
  assert.ok(wid <= finThickness(BEACON_X - 0.15) + 0.002, `low: beacon width ${wid}`);
});

test('pitot: an 8 mm tube 20 cm long along the airflow on a thin mast that stays under the wing; none at the low level', () => {
  assert.ok(PITOT.radius * 2 <= 0.012 && PITOT.length >= 0.15 && PITOT.length <= 0.25, JSON.stringify(PITOT));
  const g = plane('high').levels.high.group, tube = g.getObjectByName('pitot-tube'), mast = g.getObjectByName('pitot-mast');
  const tb = new THREE.Box3().setFromObject(tube);
  assert.ok(tb.max.x - tb.min.x <= 0.0121 && tb.max.y - tb.min.y <= 0.0121 && tb.max.z - tb.min.z >= 0.15 && tb.max.z - tb.min.z <= 0.25, `tube box ${JSON.stringify(tb)}`);
  eachVertex(mast, (q) => { const s = Math.abs(q.x), cx = (q.z - wingLE(s)) / wingChord(s); if (cx > 0 && cx < 1) assert.ok(q.y <= wingSurfaceY(s, cx, true) - 0.01, 'mast pokes up through the wing'); });
  assert.ok(!plane('low').levels.low.group.getObjectByName('pitot-tube'), 'low level drops the pitot');
});

test('cabin: no wing, flap or aileron point inside the cabin, canopy shut or open (high)', () => {
  const p = plane('high'), g = p.levels.high.group;
  for (const canopy of [0, 1]) {
    p.update({ canopy, instant: true }, 0);
    let n = 0;
    g.traverse((m) => {
      if (!m.isMesh || !/^(wing|wingtip|flap|aileron)-/.test(m.name)) return;
      eachVertex(m, (q) => { n++; assert.ok(!(inCabin(q) && insideHull(q.x, q.y, q.z, 0.02)), `${m.name} point ${q.toArray().map((x) => x.toFixed(3))} inside the cabin`); });
    });
    assert.ok(n > 1000, String(n));
  }
});

test('propeller: the lowest blade tip clears the ground by at least 23 cm (FAR 23.925 asks 18 cm)', () => {
  const p = plane('high'), g = p.levels.high.group, prop = g.getObjectByName('propeller');
  const hub = new THREE.Vector3(); prop.getWorldPosition(hub);
  const clear = hub.y - PROP.radius - p.groundY;
  console.log(`  propeller tip clearance ${(clear * 100).toFixed(1)} cm`);
  assert.ok(clear >= 0.23, `${clear}`);
});

test('wing incidence: +1.5 degrees at the root, washing out to -1.0 at the tip (chord lines read from the mesh)', () => {
  const g = plane('high').levels.high.group;
  const at = (s) => {
    let le = null, te = null;
    g.getObjectByName('wing-right') && eachVertex(g.getObjectByName('wing-right'), (q) => { if (Math.abs(q.x - s) < 1e-3) { if (!le || q.z < le.z) le = q.clone(); if (!te || q.z > te.z) te = q.clone(); } });
    return Math.atan2(le.y - te.y, te.z - le.z) * 180 / Math.PI;
  };
  const root = at(0.66), tip = at(WING.tipStart);
  assert.ok(Math.abs(root - wingIncidence(0.66)) < 0.15 && Math.abs(tip - wingIncidence(WING.tipStart)) < 0.15, `root ${root.toFixed(2)} tip ${tip.toFixed(2)}`);
  assert.ok(root > tip + 1.8, 'washout (2.5 degrees over the whole span)');
});

test('lights: real coverage and the airframe decide what a viewer sees', () => {
  const L = lampPositions(), seen = (name, eye) => lightVisibility(name, L[name], eye).k > 0.5;
  // from the pilot's seat: not the tail strobe or the beacon (behind the seat), the wingtips only dimly
  assert.ok(inCabin(EYES.pilot));
  assert.ok(!seen('strobeTail', EYES.pilot) && !seen('beacon', EYES.pilot) && !seen('tail', EYES.pilot));
  assert.ok(lightVisibility('navLeft', L.navLeft, EYES.pilot).cockpit);
  // from straight behind: white tail yes, red and green no
  const behind = { x: 0, y: 1.6, z: 25 };
  assert.ok(seen('tail', behind) && !seen('navLeft', behind) && !seen('navRight', behind));
  // from the front left: red yes, green no (outside its sector and behind the fuselage)
  const fl = { x: -15, y: 1.4, z: -15 };
  assert.ok(seen('navLeft', fl) && !seen('navRight', fl));
  // from below, the wing hides the strobe on its top... and the fin hides the beacon from straight under the tail? no:
  // the beacon is on top of the fin, so from below the stabilizer/fuselage hide it
  assert.ok(!seen('beacon', { x: 0, y: -8, z: 3.4 }), 'beacon from below');
  // the far wingtip's lights are hidden behind the fuselage seen from the side
  assert.ok(!seen('strobeRight', { x: -20, y: 1.0, z: 0 }));
});
