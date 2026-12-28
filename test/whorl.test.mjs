// Whorl, the helicopter: state rules (pure) and the built levels (three.js in node with a stand-in document, so
// nothing is drawn): rotor speeds, coning, disc tilt, doors, searchlight, levels of detail, paint roles.
import './helpers/fake-document.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  normWhorlState, restWhorl, stepWhorl, rotorRpm, coning, discTilt, searchlightAngles, rotorBlur, ROTOR, SEARCHLIGHT, buildWhorl, MODELS,
} from '../src/index.js';
import { section, openings, solidAt, doorWindowAt, paintU, PILOT_DOOR, CABIN_DOOR, Z0, Z1 } from '../src/models/whorl/shape.js';
import { sideX } from '../src/models/whorl/build.js';

const close = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test('state: defaults, clamping, junk never throws; rotorRpm works as well as rotor', () => {
  const n = normWhorlState();
  assert.equal(n.rotor, 0); assert.deepEqual(n.doors, { left: 0, right: 0 }); assert.deepEqual(n.searchlight, { pan: 0, tilt: 0.35 });
  assert.ok(Object.values(n.lights).every((v) => v === false));
  const c = normWhorlState({ rotor: 3, doors: 1, pilotDoors: { left: 0.5 }, searchlight: { pan: -7, tilt: 2 }, controls: { aileron: 9 } });
  assert.equal(c.rotor, 1); assert.deepEqual(c.doors, { left: 1, right: 1 }); assert.deepEqual(c.pilotDoors, { left: 0.5, right: 0 });
  assert.deepEqual(c.searchlight, { pan: -1, tilt: 1 }); assert.equal(c.controls.aileron, 1);
  assert.equal(normWhorlState({ rotorRpm: ROTOR.mainRpm / 2 }).rotor, 0.5);
  for (const junk of [null, 5, 'x', { rotor: NaN, lights: 3, searchlight: 'up' }]) assert.doesNotThrow(() => normWhorlState(junk));
});

test('rotor: 100 % = 395 rpm main, 6 times that on the tail; blades droop at rest and cone at speed; blur', () => {
  assert.deepEqual(rotorRpm(1), { main: 395, tail: 2370 });
  assert.deepEqual(rotorRpm(0.5), { main: 197.5, tail: 1185 });
  assert.equal(coning(0), ROTOR.droopDeg); assert.equal(coning(1), ROTOR.coneDeg);
  assert.ok(coning(0.4) > coning(0.2));
  assert.equal(rotorBlur(0), 0); assert.equal(rotorBlur(1), 1); assert.ok(rotorBlur(0.5) > 0 && rotorBlur(0.5) < 1);
});

test('motion: doors and searchlight travel at their rates; cyclic tilts the disc 3 degrees, Show systems twice that', () => {
  let m = restWhorl();
  const want = normWhorlState({ doors: 1, searchlight: { pan: 1, tilt: 1 }, controls: { aileron: 1, elevator: -1, rudder: 1 } });
  m = stepWhorl(m, want, 0.5);
  assert.ok(close(m.doorLeft, 0.4)); assert.ok(close(m.pan, 0.5)); assert.ok(close(m.tilt, 0.35 + 0.25));
  for (let i = 0; i < 10; i++) m = stepWhorl(m, want, 0.5);
  assert.equal(m.doorLeft, 1); assert.equal(m.pan, 1); assert.equal(m.tilt, 1);
  assert.deepEqual(searchlightAngles(m), { pan: SEARCHLIGHT.panDeg, tilt: 90 });
  const t = discTilt(m), d = discTilt(m, 'demo');
  assert.deepEqual(t, { roll: 3, pitch: -3, pedal: 14 }); assert.ok(close(d.roll, 6));
  assert.equal(stepWhorl(restWhorl(), normWhorlState({ doors: 1, instant: true }), 0).doorRight, 1);
});

test('shape: the body narrows into a slim boom; windows and doors are cut where they should be', () => {
  assert.ok(section(-0.4).hw > 0.7 && section(5).hw < 0.16);
  assert.ok(section(-0.4).top - section(-0.4).bot > 1.3);
  const O = openings();
  assert.equal(O.windows.length, 2); assert.equal(O.doors.length, 2);
  const mid = (D) => [(paintU(D.z0) + paintU(D.z1)) / 2, (D.v0 + D.v1) / 2];
  assert.ok(!solidAt(...mid(CABIN_DOOR))); assert.ok(solidAt(...mid(CABIN_DOOR), false), 'with doors shut the opening counts as body');
  assert.ok(doorWindowAt(paintU((CABIN_DOOR.z0 + CABIN_DOOR.z1) / 2), 0.7));
  assert.ok(!solidAt(paintU(-2.3), 0.9), 'windscreen'); assert.ok(solidAt(paintU(3), 0.5), 'tail boom');
  assert.ok(close(sideX(-0.4, (section(-0.4).top + section(-0.4).bot) / 2), section(-0.4).hw, 1e-6));
  assert.ok(Z0 < -2.4 && Z1 > 6);
});

test('built: three levels, fewer triangles each step down, the same parts move on every level', () => {
  const h = buildWhorl({ level: 'high' });
  assert.equal(MODELS.whorl.build, buildWhorl);
  assert.deepEqual(h.builtLevels, ['high', 'medium', 'low']);
  const s = h.lodStats();
  assert.ok(s.high.triangles > s.medium.triangles && s.medium.triangles > s.low.triangles, JSON.stringify(s));
  assert.ok(s.low.triangles < 1500 && s.high.triangles > 10000, JSON.stringify(s));
  for (const lv of h.builtLevels) {
    const g = h.levels[lv].group;
    for (const name of ['fuselage', 'glass', 'main-rotor', 'tail-rotor', 'searchlight', 'rotor-disc']) assert.ok(g.getObjectByName(name), `${lv} ${name}`);
    assert.equal(h.levels[lv].group.getObjectsByProperty('name', 'main-blade').length, 3, lv);
    assert.equal(h.levels[lv].group.getObjectsByProperty('name', 'tail-blade').length, 2, lv);
  }
  assert.ok(h.levels.high.group.getObjectByName('cabin-interior') && !h.levels.medium.group.getObjectByName('cabin-interior'), 'cabin interior only at high');
});

test('built: blades turn at the rotor rate, doors and searchlight move, Show systems shows the aim line (no rotor rings)', () => {
  const h = buildWhorl({ level: 'high' }), P = h.levels.high.parts;
  h.update({ rotor: 1, instant: true }, 0);
  const a0 = P.rotor.rotation.y, t0 = P.tail.rotation.x;
  h.update({ rotor: 1 }, 0.01);
  const da = P.rotor.rotation.y - a0, dt = P.tail.rotation.x - t0;
  assert.ok(close(da, 395 / 60 * Math.PI * 2 * 0.01, 1e-9), `main ${da}`);
  assert.ok(close(dt, 2370 / 60 * Math.PI * 2 * 0.01, 1e-9), `tail ${dt}`);
  assert.equal(h.view.mainRpm, 395); assert.ok(h.view.mainDisc > 0.99);
  assert.ok(P.disc.visible && h.levels.low.parts.disc.visible, 'the blur disc shows at full speed on every level');
  h.update({ rotor: 0, doors: 1, pilotDoors: 1, instant: true, lights: { searchlight: true }, searchlight: { pan: 0.5, tilt: 0.5 } }, 0);
  const door = P.doors['cabin-right'].pivot.children.find((c) => c.name === 'cabin-door'), swing = P.doors['pilot-left'].pivot.rotation.y;
  door.geometry.computeBoundingBox();
  assert.ok(door.geometry.boundingBox.min.z > 0.3, `the sliding door rolled back ${door.geometry.boundingBox.min.z}`);
  assert.ok(swing < -1.2, `pilot door ${swing}`);
  assert.ok(close(P.searchlight.pan.rotation.y, -60 * Math.PI / 180) && close(P.searchlight.tilt.rotation.x, -45 * Math.PI / 180));
  assert.ok(P.searchlight.beam.visible && P.searchlight.spot.visible, 'beam and ground spot when lit and aimed down');
  // the spot lands where the beam axis meets the ground: right and ahead of the lamp at 60 degrees right, 45 down
  const sp = P.searchlight.spot.position; assert.ok(sp.x > 0.5 && sp.z < -1.5 && Math.abs(sp.y) < 0.02, sp.toArray().join());
  assert.equal(h.view.coneDeg, ROTOR.droopDeg);
  assert.ok(!P.searchlight.aimLine.visible, 'Realistic (default): no aim line');
  h.setMode('demo'); assert.ok(P.searchlight.aimLine.visible);
  h.setMode('sim'); assert.ok(!P.searchlight.aimLine.visible);
  assert.equal(h.mode, 'sim');
});

test('built: paint roles map onto real parts, and the role materials take the livery colors', () => {
  const h = buildWhorl({ colors: { base: 0x112233, primary: 0x445566, accent: 0x778899 } });
  const parts = h.paintParts();
  for (const r of ['base', 'stripe', 'accent']) assert.ok(parts[r].length >= 2, `${r}: ${parts[r]}`);
  assert.ok(parts.base.includes('fuselage') && parts.stripe.includes('stabilizer') && parts.accent.includes('endplate'), JSON.stringify(parts));
  const M = h.levels.high.materials;
  assert.equal(M.stripe.color.getHex(), 0x445566); assert.equal(M.accent.color.getHex(), 0x778899); assert.equal(M.base.color.getHex(), 0x112233);
  h.setLivery({ ...h.livery, pattern: 'checker-band', second: 'yellow-tips' });
  assert.equal(h.livery.pattern, 'checker-band'); assert.equal(h.livery.second, 'yellow-tips');
  // the blade tips: the outer 20 cm of each main blade takes the tip color
  const g = h.levels.high.parts.bladeGeo, p = g.attributes.position, c = g.attributes.color, y = new THREE.Color(0xffd640);
  let tip = 0, tipOk = 0;
  for (let i = 0; i < p.count; i++) if (p.getX(i) > ROTOR.radius - 0.15) { tip++; if (close(c.getX(i), y.r, 1e-6) && close(c.getY(i), y.g, 1e-6)) tipOk++; }
  assert.ok(tip > 0 && tipOk === tip, `${tipOk}/${tip}`);
});
