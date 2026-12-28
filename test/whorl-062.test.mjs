// Whorl 0.6.2: Lewis's review, each item measured (geometry, not screenshots). Browser checks: test/browser-whorl.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import * as THREE from 'three';
import { buildWhorl } from '../src/models/whorl/whorl.js';
import { ROTOR, DEMO_TILT, discTilt, bladeCyclic } from '../src/models/whorl/state.js';
import { ROTOR_HEAD, TAIL_HEAD, section, Z0, CABIN_DOOR, DOOR_SLIDE, CABIN_ZONE } from '../src/models/whorl/shape.js';
import { sideX, doorTravel, REG, INNER, cowlPoint } from '../src/models/whorl/build.js';
import { lightVisibility, EYES, WHORL_COVERAGE } from '../src/models/whorl/visibility.js';

const LEVELS = ['high', 'medium', 'low'];
const heli = (level) => buildWhorl({ levels: [level], level });
const world = (m, i, pos = m.geometry.attributes.position) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
const local = (obj, v) => obj.worldToLocal(v.clone());

// every pose the rotor head can take: droop and full coning, full cyclic both ways, pedals both ways, turning
const POSES = [];
for (const rotor of [0, 1]) for (const e of [-1, 0, 1]) for (const a of [-1, 1]) for (const r of [-1, 1]) POSES.push({ rotor, controls: { elevator: e, aileron: a, rudder: r } });

test('main blades: every blade root sits inside its grip, and every grip reaches into the hub, in every pose (gap <= 1 mm)', () => {
  for (const level of LEVELS) {
    const h = heli(level), g = h.levels[level].group;
    let worst = -Infinity, n = 0;
    for (const s of POSES) for (const angle of [0, 1.1, 2.3]) {
      h.update({ ...s, instant: true }, 0); h.update({ ...s, instant: true }, angle / (ROTOR.mainRpm / 60 * Math.PI * 2) || 0);
      g.updateMatrixWorld(true);
      const grips = [], blades = [], hub = g.getObjectByName('rotor-hub');
      g.traverse((m) => { if (m.name === 'blade-grip') grips.push(m); if (m.name === 'main-blade') blades.push(m); });
      assert.equal(grips.length, ROTOR.blades); assert.equal(blades.length, ROTOR.blades);
      for (let k = 0; k < blades.length; k++) {
        const b = blades[k], grip = grips[k], p = b.geometry.attributes.position;
        // the root ring (smallest x in the blade's frame): every vertex inside the grip's cylinder
        let x0 = Infinity; for (let i = 0; i < p.count; i++) x0 = Math.min(x0, p.getX(i));
        for (let i = 0; i < p.count; i++) {
          if (p.getX(i) > x0 + 1e-6) continue;
          const q = local(grip, world(b, i));   // grip frame = blade frame (same parent, same offset)
          const radial = Math.hypot(q.y, q.z), gap = radial - ROTOR_HEAD.gripR;
          worst = Math.max(worst, gap); n++;
          assert.ok(q.x >= ROTOR_HEAD.gripIn && q.x <= ROTOR_HEAD.gripOut, `${level}: root inside the grip's length`);
        }
        // the grip's inner end: inside the hub cylinder
        const inner = local(hub, grip.localToWorld(new THREE.Vector3(ROTOR_HEAD.gripIn, 0, 0)));
        assert.ok(Math.hypot(inner.x, inner.z) < ROTOR_HEAD.hubR && Math.abs(inner.y) < ROTOR_HEAD.hubH / 2, `${level}: grip reaches into the hub ${inner.toArray()}`);
      }
    }
    assert.ok(worst <= 0.001, `${level}: worst blade-root gap ${(worst * 1000).toFixed(1)} mm over ${n} samples`);
  }
});

test('tail rotor: every blade root is inside the hub at both pedal extremes and at any angle', () => {
  for (const level of LEVELS) {
    const h = heli(level), g = h.levels[level].group;
    for (const s of POSES.filter((p) => p.rotor === 1)) {
      h.update({ ...s, instant: true }, 0.013); g.updateMatrixWorld(true);
      const hub = g.getObjectByName('tail-hub'); const blades = []; g.traverse((m) => { if (m.name === 'tail-blade') blades.push(m); });
      for (const b of blades) {
        const p = b.geometry.attributes.position; let y0 = Infinity; for (let i = 0; i < p.count; i++) y0 = Math.min(y0, p.getY(i));
        for (let i = 0; i < p.count; i++) {
          if (p.getY(i) > y0 + 1e-6) continue;
          const q = local(hub, world(b, i));   // hub axis is along its local y (a rotated cylinder)
          assert.ok(Math.hypot(q.x, q.z) <= TAIL_HEAD.hubR + 0.001 && Math.abs(q.y) <= TAIL_HEAD.hubL / 2 + 0.001, `${level}: tail blade root outside the hub ${q.toArray()}`);
        }
      }
    }
  }
});

test('swashplate rides on its sleeve on the mast, and every pitch link joins the swash ring to its blade horn (<= 1 mm), in every pose', () => {
  for (const level of ['high', 'medium']) {
    const h = heli(level), g = h.levels[level].group, parts = h.levels[level].parts;
    assert.ok(g.getObjectByName('swash-sleeve') || g.getObjectByName('merged-swash-sleeve') || level !== 'high', 'sleeve');
    // the plates' hole radius vs the sleeve
    const st = g.getObjectByName('swash-stationary'), p = st.geometry.attributes.position; let rin = Infinity;
    for (let i = 0; i < p.count; i++) rin = Math.min(rin, Math.hypot(p.getX(i), p.getZ(i)));
    assert.ok(rin - ROTOR_HEAD.sleeveR >= 0 && rin - ROTOR_HEAD.sleeveR <= 0.002, `${level}: plate hole ${((rin - ROTOR_HEAD.sleeveR) * 1000).toFixed(1)} mm off the sleeve`);
    let worst = 0;
    for (const s of POSES) for (const dt of [0, 0.01, 0.023]) {
      h.update({ ...s, instant: true }, dt); g.updateMatrixWorld(true);
      for (let k = 0; k < parts.links.length; k++) {
        const [a, b] = parts.links[k].userData.ends, horn = g.worldToLocal(parts.horns[k].getWorldPosition(new THREE.Vector3()));
        worst = Math.max(worst, b.distanceTo(horn));
        // the lower end on the rotating ring's top face, within its annulus
        const q = a.clone().sub(parts.swash.position).applyEuler(new THREE.Euler(-parts.swash.rotation.x, 0, 0)).applyEuler(new THREE.Euler(0, 0, -parts.swash.rotation.z));
        assert.ok(Math.abs(q.y - 0.037) < 0.001 && Math.hypot(q.x, q.z) <= ROTOR_HEAD.swashR * 0.92 && Math.hypot(q.x, q.z) >= ROTOR_HEAD.sleeveR, `${level}: link foot on the ring`);
      }
    }
    assert.ok(worst <= 0.001, `${level}: pitch link top ${(worst * 1000).toFixed(2)} mm from its horn`);
  }
});

// boundary edges after welding vertices by position (1e-5 m)
function boundaryEdges(geo) {
  const p = geo.attributes.position, key = (i) => `${Math.round(p.getX(i) * 1e5)},${Math.round(p.getY(i) * 1e5)},${Math.round(p.getZ(i) * 1e5)}`;
  const ids = new Map(), vid = []; for (let i = 0; i < p.count; i++) { const k = key(i); if (!ids.has(k)) ids.set(k, ids.size); vid.push(ids.get(k)); }
  const idx = geo.index ? geo.index.array : Array.from({ length: p.count }, (_, i) => i), edges = new Map();
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const v = [vid[idx[t]], vid[idx[t + 1]], vid[idx[t + 2]]]; if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
    for (let e = 0; e < 3; e++) { const a = v[e], b = v[(e + 1) % 3], k = a < b ? `${a}_${b}` : `${b}_${a}`; edges.set(k, (edges.get(k) || 0) + 1); }
  }
  let open = 0; for (const c of edges.values()) if (c === 1) open++;
  return open;
}
test('every Whorl mesh is closed, or double-sided, or an inner skin, decal, glass or light effect (no open single-sided shells)', () => {
  const report = [];
  for (const level of LEVELS) {
    const g = heli(level).levels[level].group;
    g.traverse((m) => {
      if (!m.isMesh) return;
      const open = boundaryEdges(m.geometry), side = m.material.side, kind = m.userData.surface;
      if (open === 0) return;
      const paired = kind === 'outer' && m.parent.children.some((c) => c.userData.surface === 'inner');   // a door: outer skin + its inner lining
      const ok = side === THREE.DoubleSide || paired || ['inner', 'decal', 'glass', 'effect'].includes(kind) || m.material.transparent && /lens|cover|disc|beam|spot|aim|glass|window/.test(m.name);
      if (!ok) report.push(`${level} ${m.name}: ${open} open edges, single-sided`);
    });
    for (const name of ['exhaust', 'rotor-hub', 'rotor-cap', 'blade-grip', 'main-blade', 'tail-blade', 'tail-hub', 'cowling', 'fuselage']) {
      const m = g.getObjectByName(name); if (!m) continue;
      assert.equal(boundaryEdges(m.geometry), 0, `${level} ${name} is closed`);
    }
  }
  assert.deepEqual(report, []);
});

test('decals lie on their surface: intake screens on the cowling (1-8 mm), the tail number in front of the boom skin (3-12 mm)', () => {
  for (const level of LEVELS) {
    const g = heli(level).levels[level].group; g.updateMatrixWorld(true);
    g.traverse((m) => {
      if (m.name !== 'registration') return;
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), out = Math.abs(x) - sideX(z, y), q = section(z);
        assert.ok(out >= 0.003 && out <= 0.012, `${level} registration ${out.toFixed(4)} m off the skin at ${[x, y, z].map((v) => v.toFixed(2))}`);
        const v = (y - q.bot) / (q.top - q.bot); assert.ok(v >= REG.v0 - 0.01 && v <= REG.v1 + 0.01, 'inside the boom side band');
      }
      // every triangle's middle too (a chord across the curve must not sink in)
      const idx = m.geometry.index.array;
      for (let t = 0; t < idx.length; t += 3) {
        const c = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, idx[t + k])).reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / 3);
        assert.ok(Math.abs(c.x) - sideX(c.z, c.y) > 0.001, `${level}: registration triangle sinks into the skin`);
      }
    });
    const intake = g.getObjectByName('intake');
    if (intake) {
      const p = intake.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 3) {
        const v = new THREE.Vector3().fromBufferAttribute(p, i);
        // nearest cowl point: search t, theta
        let best = Infinity;
        for (let t = 0.15; t <= 0.38; t += 0.005) for (let th = 0; th <= Math.PI; th += 0.01) best = Math.min(best, cowlPoint(t, th).distanceTo(v));
        assert.ok(best <= 0.008, `${level}: intake screen ${(best * 1000).toFixed(1)} mm from the cowling`);
      }
    }
  }
});

test('cabin inside (high): at least 200 sampled points of the interior all >= 2 cm inside the outer skin; the inner skin 3 cm in', () => {
  const g = heli('high').levels.high.group; g.updateMatrixWorld(true);
  let n = 0, worst = Infinity;
  g.traverse((m) => {
    if (m.name !== 'cabin-interior') return;
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = world(m, i), q = section(v.z), margin = Math.min(sideX(v.z, v.y) - Math.abs(v.x), v.y - q.bot, q.top - v.y);
      worst = Math.min(worst, margin); n++;
      assert.ok(margin >= 0.02, `interior point ${v.toArray().map((x) => x.toFixed(2))} only ${(margin * 100).toFixed(1)} cm inside`);
    }
  });
  assert.ok(n >= 200, String(n));
  assert.equal(INNER, 0.03);
  console.log(`  interior: ${n} points, closest ${(worst * 100).toFixed(1)} cm inside the skin`);
  for (const name of ['cabin-lining', 'opening-frames', 'cabin-interior']) assert.ok(g.getObjectByName(name), name);
  for (const name of ['cabin-interior']) { let mats = new Set(); g.traverse((m) => { if (m.name === name) mats.add(m.material.uuid); }); assert.ok(mats.size <= 4, 'interior merged by material'); }
});

test('sliding doors: 1-5 cm off the skin over the whole travel, never inside it; rails above and below reach past the open door', () => {
  for (const level of LEVELS) {
    const h = heli(level), g = h.levels[level].group;
    let lo = Infinity, hi = -Infinity;
    for (let s = 0; s <= 20; s++) {
      h.update({ doors: s / 20, instant: true }, 0); g.updateMatrixWorld(true);
      for (const key of ['left', 'right']) {
        const d = g.getObjectByName(`cabin-door-${key}`), m = d.children.find((c) => c.name === 'cabin-door'), p = m.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), out = Math.abs(x) - sideX(z, y); lo = Math.min(lo, out); hi = Math.max(hi, out); }
      }
    }
    assert.ok(lo >= 0.01 && hi <= 0.05, `${level}: door ${(lo * 100).toFixed(1)}..${(hi * 100).toFixed(1)} cm off the skin`);
    if (level !== 'low') {
      const rails = []; g.traverse((m) => { if (/door-rail/.test(m.name)) rails.push(m); });
      assert.ok(rails.length >= 1);
      const b = new THREE.Box3(); for (const r of rails) b.expandByObject(r);
      assert.ok(b.max.z >= CABIN_DOOR.z1 + DOOR_SLIDE.back, 'rails reach past the open door');
    }
  }
  assert.deepEqual(doorTravel(0), { extra: 0, slide: 0 });
  assert.ok(Math.abs(doorTravel(1).slide - DOOR_SLIDE.back) < 1e-9);
});

test('cyclic: realistic disc tilt 3 degrees and blade cyclic pitch 10 degrees at full stick; Show systems tilts the disc 2x (6 degrees)', () => {
  const m = { aileron: 1, elevator: -1, rudder: 0 };
  assert.deepEqual(discTilt(m, 'sim'), { roll: 3, pitch: -3, pedal: 0 });
  assert.equal(DEMO_TILT, 2); assert.deepEqual(discTilt(m, 'demo'), { roll: 6, pitch: -6, pedal: 0 });
  assert.deepEqual(bladeCyclic(m), { lon: -10, lat: 10 });
  const h = heli('low'); const v = h.update({ controls: { elevator: 1 }, instant: true }, 0);
  assert.equal(v.discTiltDeg.pitch, 3);
});

test('no rotor de-ice rings: the tip-path and tail rings are gone; Show systems makes nothing glow on the rotors', () => {
  for (const level of LEVELS) {
    const h = heli(level), g = h.levels[level].group;
    assert.ok(!g.getObjectByName('tip-path-ring') && !g.getObjectByName('tail-path-ring'));
    h.setMode('demo'); h.update({ rotor: 1, instant: true }, 0.1);
    assert.equal(h.levels[level].materials.blade.emissive.getHex(), 0);
  }
});

test('lights: real fixtures, small halos; one visibility source; from the pilot seat no tail light or fin beacon', () => {
  const h = heli('high'), L = h.levels.high;
  h.update({ lights: { nav: true, beacon: true, strobe: true }, instant: true }, 0); L.group.updateMatrixWorld(true);
  for (const name of ['navLeft', 'navRight', 'strobeLeft', 'strobeRight', 'tail', 'beacon']) {
    const cov = L.group.getObjectByName(`${name}-cover`);
    const b = new THREE.Box3().setFromObject(cov || L.lamps[name].lens), size = b.getSize(new THREE.Vector3());
    assert.ok(Math.max(size.x, size.y, size.z) <= 0.2, `${name}: fixture ${size.toArray().map((x) => x.toFixed(3))}`);
    assert.ok(L.lamps[name].glow.scale.x <= 1.0, `${name}: small halo`);
    assert.equal(L.lamps[name].glow.frustumCulled, false);
  }
  const at = (n) => L.lamps[n].position;
  assert.equal(lightVisibility('tail', at('tail'), EYES.pilot).k, 0, 'tail light behind the pilot');
  assert.equal(lightVisibility('beacon', at('beacon'), EYES.pilot).k, 0, 'fin beacon above and behind');
  assert.ok(lightVisibility('navRight', at('navRight'), { x: 8, y: 1.5, z: -6 }).k > 0.5, 'green seen from ahead right');
  assert.equal(lightVisibility('navRight', at('navRight'), { x: -8, y: 1.5, z: -6 }).k, 0, 'green not from ahead left');
  assert.ok(lightVisibility('tail', at('tail'), { x: 0, y: 1.6, z: 15 }).k > 0.5, 'white tail from behind');
  assert.ok(WHORL_COVERAGE.beacon && WHORL_COVERAGE.beaconBelly);
});

test('cabin lights: avionics light the screens and a small panel light; the dome light works with avionics on or off', () => {
  const h = heli('high'), P = h.levels.high.parts, M = h.levels.high.materials;
  for (const [avionics, dome] of [[false, false], [true, false], [false, true], [true, true]]) {
    h.update({ avionics, lights: { panel: dome }, instant: true }, 0);
    assert.equal(P.panelLight.intensity > 0, avionics, `panel light with avionics ${avionics}`);
    assert.equal(P.domeLight.intensity > 0, dome, `dome light ${dome} with avionics ${avionics}`);
  }
});
