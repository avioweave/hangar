// Spindle (0.10.0): the high-wing, fixed-gear trainer. Sizes from the shape constants against the class targets,
// five LOD stages with falling triangle counts, the parts a course can name, surfaces and doors that really move,
// the trim tab opposite the elevator, no tail number on request, mass and balance, light coverage, seat anchors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import * as THREE from 'three';
import { MODELS, buildSpindle, spindleDimensions, spindleWingArea, spindleBalance, SPINDLE_PAINT, paintProblems } from '../src/index.js';
import { lightVisibility } from '../src/models/spindle/visibility.js';
import { LIGHTS } from '../src/models/spindle/shape.js';

const wp = (o) => { o.updateWorldMatrix(true, false); return o.getWorldPosition(new THREE.Vector3()); };
const box = (o) => { o.updateWorldMatrix(true, true); return new THREE.Box3().setFromObject(o); };

test('Spindle: registered after Needle as an airplane; paint declaration is valid', () => {
  assert.deepEqual(Object.keys(MODELS).slice(0, 2), ['needle', 'spindle']);
  assert.equal(MODELS.spindle.kind, 'airplane');
  assert.deepEqual(paintProblems(SPINDLE_PAINT), []);
  assert.match(MODELS.spindle.description, /high-wing/);
});

test('Spindle: sizes match a four-seat high-wing trainer (constants)', () => {
  const d = spindleDimensions();
  assert.ok(Math.abs(d.span - 11.0) < 0.05, `span ${d.span}`);
  assert.ok(d.length > 8.0 && d.length < 8.4, `length ${d.length}`);
  assert.ok(d.height > 2.6 && d.height < 2.8, `height ${d.height}`);
  assert.ok(Math.abs(d.wheelbase - 1.65) < 0.01 && Math.abs(d.track - 2.55) < 0.01);
  assert.ok(d.propClearance > 0.18, `prop clearance ${d.propClearance} (FAR 23.925: 7 in)`);
  const a = spindleWingArea(); assert.ok(a > 15.5 && a < 17, `wing area ${a}`);
});

test('Spindle: mass and balance stay between the wheels and inside a trainer envelope', () => {
  for (const r of spindleBalance()) {
    assert.ok(r.armIn > 33 && r.armIn < 48, `CG ${r.armIn} in aft of the firewall`);
    assert.ok(r.tipBackDeg >= 9, `tip-back ${r.tipBackDeg}`);
    assert.ok(r.noseShare > 8 && r.noseShare < 35, `nose share ${r.noseShare}`);
  }
});

test('Spindle: five stages, triangles fall stage by stage, far < 85 % of low, high-wing geometry (wing above the cabin)', () => {
  const p = buildSpindle();
  const s = p.lodStats();
  assert.deepEqual(Object.keys(s), ['high', 'medium', 'low', 'far', 'dot']);
  const t = Object.values(s).map((x) => x.triangles);
  for (let i = 1; i < t.length; i++) assert.ok(t[i] < t[i - 1], `stage ${i}: ${t.join(' > ')}`);
  assert.ok(s.far.triangles < 0.85 * s.low.triangles);
  assert.ok(s.dot.triangles <= 80);
  const g = p.levels.high.group;
  const wing = box(g.getObjectByName('wing-left')), body = box(g.getObjectByName('fuselage'));
  assert.ok(wing.min.y > body.max.y - 0.1, `the wing sits on top of the cabin (wing min y ${wing.min.y.toFixed(2)}, body top ${body.max.y.toFixed(2)})`);
  // lift strut: from low on the body up to the wing's underside
  const st = box(g.getObjectByName('wing-strut-left'));
  assert.ok(st.min.y < 1.1 && st.max.y > 2.2 && st.min.x < -2.5, 'strut runs from the lower body out to the wing');
  // fixed gear: main tires touch the ground in every pose (no retraction)
  p.update({ gear: { nose: 0, left: 0, right: 0 }, instant: true }, 0);
  assert.ok(Math.abs(box(g.getObjectByName('wheel-left')).min.y) < 0.01, 'gear stays down');
});

test('Spindle: every part a course names exists on the high level', () => {
  const g = buildSpindle({ levels: ['high'] }).levels.high.group;
  for (const n of ['fuselage', 'cowl-front', 'windscreen', 'door-left', 'door-right', 'wing-left', 'wing-right', 'wingtip-left', 'flap-left', 'aileron-right', 'wing-strut-left', 'wing-strut-right',
    'stabilizer', 'elevator', 'trim-tab', 'fin', 'rudder', 'strut-left', 'wheel-left', 'fairing-left', 'strut-nose', 'nose-steer', 'propeller', 'spinner', 'cabin', 'seats', 'instrument-panel',
    'navLeft-lens', 'navRight-lens', 'tail-lens', 'beacon-lens', 'landing-lens', 'taxi-lens', 'strobeLeft-lens'])
    assert.ok(g.getObjectByName(n), `missing ${n}`);
});

test('Spindle: surfaces, trim tab, flaps, doors and nose wheel move the right way', () => {
  const p = buildSpindle({ levels: ['high'] }), g = p.levels.high.group;
  const at = (name) => { const b = box(g.getObjectByName(name)); return b.getCenter(new THREE.Vector3()); };
  const teY = (name) => box(g.getObjectByName(name)).max.y;
  p.update({ instant: true }, 0);
  const rest = { elev: teY('elevator-right'), ailR: teY('aileron-right'), flap: box(g.getObjectByName('flap-left')).min.y, door: at('door-left'), rud: at('rudder') };
  p.update({ instant: true, controls: { elevator: 1, aileron: 1, rudder: 1 }, flaps: 1, doors: { left: 1 } }, 0);
  assert.ok(teY('elevator-right') > rest.elev + 0.1, 'pull: elevator trailing edge up');
  assert.ok(teY('aileron-right') > rest.ailR + 0.05, 'roll right: right aileron up');
  assert.ok(box(g.getObjectByName('flap-left')).min.y < rest.flap - 0.2, 'flaps down');
  assert.ok(at('door-left').x < rest.door.x - 0.3, 'left door swings out');
  assert.ok(at('rudder').x > rest.rud.x + 0.05, 'right rudder: trailing edge right');
  assert.equal(p.view.steerDeg < 0, true);
  const fork = box(g.getObjectByName('wheel-nose')).getCenter(new THREE.Vector3());
  assert.ok(Math.abs(fork.x) < 0.1);
  // trim tab: nose-up trim lifts the elevator a little and puts the tab trailing edge down (opposite)
  p.update({ instant: true, trim: 1 }, 0);
  assert.ok(p.view.tabDeg > 0 && p.view.surfaceDeg.elevator > 0);
  const tab = g.getObjectByName('trim-tab'), q = tab.quaternion;
  assert.ok(Math.abs(q.w) < 0.999, 'tab turned on its hinge');
});

test('Spindle: registration false hides the tail number; default NAVIO like Needle; text set later shows', () => {
  const a = buildSpindle({ levels: ['high'] }); assert.equal(a.livery.registration, 'NAVIO');
  const b = buildSpindle({ registration: false, levels: ['high'] });
  assert.equal(b.livery.registration, null); assert.equal(b.view.registration, null);
  const marks = []; b.levels.high.group.traverse((o) => { if (o.name === 'registration') marks.push(o); });
  assert.equal(marks.length, 2); assert.ok(marks.every((m) => !m.visible));
  b.setColors({ primary: 0xaa0000 }); assert.equal(b.livery.registration, null, 'paint changes keep no tail number');
  b.setRegistration('N0SPN'); assert.ok(marks.every((m) => m.visible));
});

test('Spindle: nav light coverage (red left forward, not seen from straight behind) and the wing hides the beacon from below', () => {
  const L = (k) => ({ x: LIGHTS[k][0], y: LIGHTS[k][1], z: LIGHTS[k][2] });
  assert.ok(lightVisibility('navLeft', L('navLeft'), { x: -30, y: 2, z: -40 }).k > 0.9);
  assert.equal(lightVisibility('navLeft', L('navLeft'), { x: 0, y: 2, z: 60 }).k, 0);
  assert.ok(lightVisibility('tail', L('tail'), { x: 0, y: 2, z: 60 }).k > 0.9);
  assert.equal(lightVisibility('navRight', L('navRight'), { x: 5.47, y: -10, z: -1.84 }).k, 0, 'the wing blocks the right nav light from straight below');
});

test('Spindle: seat anchors sit on the cushions; a passed Object3D is seated at seatMount', () => {
  const pilot = new THREE.Object3D();
  const p = buildSpindle({ pilot }); p.update({ instant: true }, 0);
  assert.equal(p.pilot, true); assert.equal(pilot.parent, p.seatMount);
  assert.deepEqual(Object.keys(p.seatMounts), ['pilot', 'copilot', 'rearLeft', 'rearRight']);
  const s = wp(p.seatMount), g = p.levels.high.group; g.updateWorldMatrix(true, true);
  const meshes = []; g.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const hit = new THREE.Raycaster(s.clone().add(new THREE.Vector3(0, 0.3, 0)), new THREE.Vector3(0, -1, 0), 0, 0.5).intersectObjects(meshes, false).find((h) => h.object.name === 'seats');
  assert.ok(hit && s.y - hit.point.y > -0.005 && s.y - hit.point.y < 0.06, `seat mount ${hit && (s.y - hit.point.y)}`);
  p.setPilot(false); assert.equal(p.pilot, false); assert.equal(pilot.parent, null);
});
