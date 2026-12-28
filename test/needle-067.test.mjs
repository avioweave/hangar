// Needle 0.6.7 polish (Lewis's review of 0.6.5 / 0.6.6): trim moves only the elevator and tab, the canopy sits in a
// rubber seal, the nav lights glow on the skin, the spinner wears the paint's PBR values, the dot is an outline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import * as THREE from 'three';
import { buildNeedle } from '../src/models/needle/needle.js';
import { NAV_GLOW } from '../src/models/needle/detailed.js';
import { discOpacity } from '../src/models/needle/textures.js';

const LEVELS = ['high', 'medium', 'low'];

test('trim: the stabilizer and fin never move; the elevator follows pitch and trim; the tab moves opposite the elevator (every level)', () => {
  for (const lv of LEVELS) {
    const p = buildNeedle({ levels: [lv], level: lv }), g = p.levels[lv].group;
    // everything fixed to the airframe: the level's direct child meshes (the stabilizer, fin, wings, body; merged at
    // medium and low), plus the stabilizer by name where it is its own mesh
    const fixed = g.children.filter((o) => o.isMesh);
    assert.ok(fixed.some((o) => /stabilizer|merged-|wings-and-tail/.test(o.name)), `${lv}: stabilizer found`);
    const snap = () => { g.updateWorldMatrix(true, true); return fixed.map((o) => o.matrixWorld.elements.map((e) => e.toFixed(6)).join()).join('|'); };
    const find = (name) => { let r = null; g.traverse((o) => { if (!r && o.name === name) r = o; }); return r; };
    const elev = find('elevator'), tab = find('trim-tab');
    const ang = (o) => { o.updateWorldMatrix(true, false); const q = new THREE.Quaternion(); o.getWorldQuaternion(q); return new THREE.Euler().setFromQuaternion(q, 'XYZ').x; };
    p.update({ instant: true }, 0); const rest = snap(), e0 = ang(elev), t0 = ang(tab);
    for (const s of [{ trim: 1 }, { trim: -1 }, { controls: { elevator: 1 } }, { controls: { elevator: -1 }, trim: 1 }]) {
      p.update({ ...s, instant: true }, 0);
      assert.equal(snap(), rest, `${lv}: the stabilizer moved with ${JSON.stringify(s)}`);
    }
    p.update({ controls: { elevator: 1 }, instant: true }, 0); assert.ok(Math.abs(ang(elev) - e0) > 0.2, `${lv}: elevator follows pitch`);
    p.update({ trim: 1, instant: true }, 0);
    const de = ang(elev) - e0, dt = ang(tab) - ang(elev) - (t0 - e0);
    assert.ok(Math.abs(de) > 0.03 && Math.sign(de) === -Math.sign(dt), `${lv}: trim: elevator ${(de * 57.3).toFixed(1)} deg, tab against it ${(dt * 57.3).toFixed(1)} deg`);
  }
});

test('canopy: a black rubber seal all round the opening, wider at the back, raised off the skin (high and medium)', () => {
  for (const lv of ['high', 'medium']) {
    const p = buildNeedle({ levels: [lv], level: lv }), g = p.levels[lv].group;
    const M = p.levels[lv].materials, seals = []; g.traverse((o) => { if (o.isMesh && o.material === M.seal) seals.push(o); });
    assert.ok(seals.length >= 1, `${lv}: seal meshes`);
    const m = M.seal; assert.ok(m.color.getHSL({}).l < 0.06 && m.roughness >= 0.85 && m.metalness === 0, `${lv}: dark matte rubber`);
    if (lv === 'high') { const seal = g.getObjectByName('canopy-seal'), rear = g.getObjectByName('canopy-seal-rear'); assert.ok(rear.geometry.parameters.radius > seal.geometry.parameters.radius, 'wider at the back'); }
  }
});

test('nav lights: one short-range point light per nav lamp at high and medium, dark when off, lit when on; none at low', () => {
  for (const lv of ['high', 'medium', 'low']) {
    const p = buildNeedle({ levels: [lv], level: lv }), g = p.levels[lv].group, lights = [];
    g.traverse((o) => { if (o.isPointLight && /-skin-glow$/.test(o.name)) lights.push(o); });
    if (lv === 'low') { assert.equal(lights.length, 0); continue; }
    assert.equal(lights.length, 3, `${lv}: left, right, tail`);
    assert.ok(lights.every((l) => l.distance <= 1.5 && !l.castShadow));
    p.update({ lights: { nav: false }, instant: true }, 0); assert.ok(lights.every((l) => l.intensity === 0));
    p.update({ lights: { nav: true }, instant: true }, 0); assert.ok(lights.every((l) => l.intensity === NAV_GLOW));
    assert.equal(lights.find((l) => l.name.startsWith('navLeft')).color.getHex(), 0xff2a1f);
  }
});

test('spinner: painted spinners use the body paint\'s roughness and metalness and no self-light', () => {
  const p = buildNeedle({ levels: ['high'], level: 'high' }), M = p.levels.high.materials;
  p.setSpinner('base');
  assert.equal(M.spinner.emissiveIntensity, 0);
  assert.equal(M.spinner.roughness, M.skin.roughness); assert.equal(M.spinner.metalness, M.skin.metalness);
});

test('spinning prop: the blur disc thins as the rpm climbs', () => {
  assert.equal(discOpacity(0, 0), 0);
  assert.ok(discOpacity(1, 2400) < discOpacity(1, 800) * 0.65, `${discOpacity(1, 2400)} vs ${discOpacity(1, 800)}`);
});
