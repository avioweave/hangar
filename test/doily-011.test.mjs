// Doily 0.11.0 (Lewis's review, release 1: exterior and flight). Navigation lights that stay on the pilot's sides while
// the pods turn; gear that folds flush behind doors (doors first, then legs); the belly iris the cow comes in through;
// thrusters that fire on the side away from the push; crop circles from the crop comb with smooth swirled edges; a real
// weather balloon; flying by pitch, roll, yaw and up / down; the pilot on every level; the LOD budgets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import './helpers/fake-document.mjs';
import * as THREE from 'three';
import { buildDoily, LIGHT_PATTERNS, LIGHT_MODES, NAV_LIGHTS, lightFrame, podAzimuth, normDoilyState, stepSaucerFlight, restSaucerFlight, saucerAttitude,
  stepCowIntake, restCowIntake, COW, COW_INTAKE, CROP_PATTERNS, cropField, cropPixels, standingCropPixels, buildCropCircle } from '../src/index.js';
import { LEGS, IRIS, RAMP, THRUSTERS, HULL, gearPose, legFrame, lowerY, upperY, rampFoot, rampFootZ, rampToModel, thrusterAt, walkSpaceDef } from '../src/models/doily/shape.js';

const settle = (d, s, secs = 8, dt = 0.1) => { for (let t = 0; t < secs; t += dt) d.update(s, dt); return d.view; };
const instPoints = (m, step = 3) => {   // world points of every instance of an instanced mesh
  const out = [], t = new THREE.Matrix4(), v = new THREE.Vector3(), p = m.geometry.attributes.position; m.updateWorldMatrix(true, false);
  for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, t); t.premultiply(m.matrixWorld); const pts = []; for (let k = 0; k < p.count; k += step) pts.push(v.fromBufferAttribute(p, k).applyMatrix4(t).clone()); out.push(pts); }
  return out;
};

test('nav lights: the pod passing the pilot\'s left is red, the right one green, the back one white, while the pods turn; the default in Sim', () => {
  assert.deepEqual(LIGHT_PATTERNS.map((p) => p.id), ['chase', 'pulse', 'all-on', 'greeting', 'peace', 'distress'], 'the six signal patterns stay as data (the course quizzes them)');
  assert.equal(LIGHT_MODES[0].id, 'nav'); assert.equal(LIGHT_MODES.length, 7);
  const sideOf = (f, ring) => {
    const red = f.findIndex((x) => x.color === NAV_LIGHTS.left && x.level > 0.9), green = f.findIndex((x) => x.color === NAV_LIGHTS.right && x.level > 0.9), white = f.findIndex((x) => x.color === NAV_LIGHTS.aft);
    return { red: Math.sin(podAzimuth(red, 16, ring)), green: Math.sin(podAzimuth(green, 16, ring)), aft: -Math.cos(podAzimuth(white, 16, ring)), n: f.filter((x) => x.level > 0).length, red_i: red };
  };
  const seen = new Set();
  for (let ring = 0; ring < Math.PI * 2; ring += 0.05) {
    const s = sideOf(lightFrame('nav', 0, 16, null, { ring }), ring);
    // (the pod's x = sin(azimuth): -1 left, +1 right; z = -cos: +1 at the back)
    assert.ok(s.red < -0.98 && s.green > 0.98 && s.aft > 0.98 && s.n === 3, `ring ${ring.toFixed(2)}: ${JSON.stringify(s)}`);
    seen.add(s.red_i);
  }
  assert.ok(seen.size === 16, 'as the band turns every pod takes its turn on the left');
  // it changes pod only once the next one is nearer the left than this one (half a pod's spacing either side)
  const a = lightFrame('nav', 0, 16, null, { ring: 0.17 }), b = lightFrame('nav', 0, 16, null, { ring: 0.22 });
  assert.notEqual(a.findIndex((x) => x.color === NAV_LIGHTS.left), b.findIndex((x) => x.color === NAV_LIGHTS.left), 'the red moves to the next pod past the half-way point (pi/16 = 0.196)');
  assert.equal(normDoilyState({}).lights.pattern, 'nav'); assert.equal(normDoilyState({}, { mode: 'demo' }).lights.pattern, 'chase'); assert.equal(normDoilyState({ lights: 'greeting' }).lights.pattern, 'greeting');
  // the model: the pod lenses at the left show red
  const d = buildDoily({ level: 'low', levels: ['low'] }); settle(d, { ringSpin: 1 }, 2);
  const lit = d.view.litColors.map((c, i) => [c, d.view.lit[i]]).filter(([, l]) => l > 0.5).map(([c]) => c).sort();
  assert.deepEqual(lit, [NAV_LIGHTS.right, NAV_LIGHTS.aft, NAV_LIGHTS.left].sort());
});

test('gear: doors open before the legs move and shut after they are up; folded, every leg part is inside the hull behind shut doors', () => {
  assert.deepEqual(gearPose(0), { doors: 0, ext: 0 }); assert.deepEqual(gearPose(1), { doors: 1, ext: 1 });
  for (let k = 0; k <= 1; k += 0.01) { const g = gearPose(k); if (g.ext > 0) assert.equal(g.doors, 1, `legs ${k.toFixed(2)}: the legs move only with the doors wide open`); }
  const d = buildDoily({ level: 'high', levels: ['high'] }), L = d.levels.high, g = L.group;
  settle(d, { legs: 0 }, 6); g.updateWorldMatrix(true, true);
  const P = L.parts.legs.parts, inv = new THREE.Matrix4().copy(L.saucer.matrixWorld).invert();   // (in the saucer's own frame: it bobs and wobbles)
  const local = (list) => list.map((pts) => pts.map((p) => p.applyMatrix4(inv)));
  let worst = Infinity, who = '';
  for (const [name, m] of Object.entries(P)) {
    if (!m || name === 'door') continue;
    for (const pts of local(instPoints(m))) for (const p of pts) { const gap = p.y - lowerY(Math.hypot(p.x, p.z)); if (gap < worst) { worst = gap; who = name; } }
  }
  console.log(`folded: the lowest leg point is ${(worst * 100).toFixed(1)} cm inside the skin (${who})`);
  assert.ok(worst > 0.005, `folded legs inside the hull: ${worst.toFixed(3)} m (${who})`);
  let flush = 0;
  for (const pts of local(instPoints(P.door, 1))) for (const p of pts) flush = Math.max(flush, Math.abs(p.y - lowerY(Math.hypot(p.x, p.z))));
  console.log(`shut doors within ${(flush * 100).toFixed(1)} cm of the skin`);
  assert.ok(flush < 0.04, `shut doors flush with the hull: ${flush.toFixed(3)} m`);
  // down: the pads on the ground, the doors hanging open, the bottom stage clear of the well's edge
  settle(d, { legs: 1 }, 8); g.updateWorldMatrix(true, true);
  for (const pts of instPoints(P.pad, 1)) assert.ok(Math.abs(Math.min(...pts.map((p) => p.y))) < 0.01, 'pad on the ground');
  let open = 0; for (const pts of instPoints(P.door, 1)) for (const p of pts) open = Math.max(open, lowerY(Math.hypot(p.x, p.z)) - p.y);
  assert.ok(open > 0.3, `doors hang open ${open.toFixed(2)} m below the skin`);
  for (let i = 0; i < 3; i++) {
    const { well, dir } = legFrame(i), w = new THREE.Vector3(...well), u = new THREE.Vector3(...dir);
    const off = (r) => { const q = w.clone(); const d0 = new THREE.Vector3().subVectors(q, w); return d0.sub(u.clone().multiplyScalar(d0.dot(u))).length() + r; };
    assert.ok(off(0.145) < LEGS.well.r - 0.05, 'the widest stage clears the well opening');
  }
});

test('belly iris: shut, its blades cover the opening; open, a clear round hole the cow fits through', () => {
  assert.ok(COW.length < 2 * IRIS.r && COW.width < 2 * IRIS.r, 'a cartoon cow fits through it level');
  const d = buildDoily({ level: 'high', levels: ['high'] }), g = d.levels.high.group;
  const blades = []; g.traverse((o) => { if (o.name === 'iris-blade') blades.push(o); });
  assert.equal(blades.length, IRIS.blades);
  const rays = (iris) => {
    settle(d, { hover: 0, iris }, 3); g.updateWorldMatrix(true, true);
    const rc = new THREE.Raycaster(); let hit = 0, n = 0;
    for (let r = 0; r <= 0.9; r += 0.15) for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
      rc.set(new THREE.Vector3(Math.cos(a) * r, 0.5, Math.sin(a) * r), new THREE.Vector3(0, 1, 0)); n++;
      if (rc.intersectObjects(blades, false).length) hit++;
    }
    return hit / n;
  };
  assert.equal(rays(0), 1, 'shut: every ray from below meets a blade');
  assert.equal(rays(1), 0, 'open: nothing in the opening');
  // the ramp moved aside for it: its hatch never crosses the ring emitter
  for (const [a, c] of [[RAMP.z0, -RAMP.halfW], [RAMP.z0, RAMP.halfW], [RAMP.z1, -RAMP.halfW]]) { const [x, z] = rampToModel(a, c); assert.ok(Math.hypot(x, z) > IRIS.ringR1, 'hatch corner outside the ring emitter'); }
  const nearest = Math.hypot(RAMP.z0 > 0 ? RAMP.z0 : 0, RAMP.zc - RAMP.halfW); assert.ok(nearest > IRIS.ringR1 + 0.05, `hatch ${nearest.toFixed(2)} m from the middle`);
});

test('cow intake: the iris opens, she rises and is aboard, it shuts; the next beam takes her back out the same way', () => {
  let s = restCowIntake(); const io = (beam) => ({ beam, airborne: true, irisY: 4.2, under: true });
  const phases = [], iris = []; let shutAboard = false;
  const run = (beam, secs) => { for (let t = 0; t < secs; t += 0.05) { s = stepCowIntake(s, io(beam), 0.05); if (phases.at(-1) !== s.phase) phases.push(s.phase); iris.push([s.phase, s.iris, s.y]); if (s.phase === 'aboard' && s.iris === 0) shutAboard = true; } };
  run(true, 12); assert.equal(s.phase, 'aboard'); assert.ok(s.inside && shutAboard, 'aboard: inside, the iris shut');
  assert.ok(iris.filter(([p, , y]) => p === 'rising' && y + COW.height > 4.2 - 0.2).every(([, o]) => o === 1), 'the iris is open while she passes');
  run(false, 1); assert.equal(s.phase, 'aboard', 'the beam going off leaves her aboard');
  run(true, 14); assert.equal(s.phase, 'ground'); assert.equal(s.y, 0); assert.equal(s.iris, 0);
  assert.deepEqual(phases, ['rising', 'aboard', 'lowering', 'ground']);
  // the beam going off half way up sets her gently back down
  s = restCowIntake(); run(true, COW_INTAKE.irisTime + 1.5); const mid = s.y; run(false, 6); assert.ok(mid > 0.5 && s.phase === 'ground' && s.y === 0, `set back down from ${mid.toFixed(2)} m`);
});

test('thrusters: the side away from the push fires; the ring emitter glows with the hover; nothing fires on the pad', () => {
  const d = buildDoily({ level: 'medium', levels: ['medium'] });
  let v = settle(d, {}, 2); assert.ok(v.thrusters.every((x) => x === 0), 'on the pad: quiet');
  assert.equal(d.levels.medium.parts.hoverPlume.visible, false);
  v = settle(d, { hover: 1 }, 8); assert.ok(d.levels.medium.parts.hoverPlume.visible, 'hovering: the ring emitter plume shows');
  v = settle(d, { hover: 1, move: { x: 0, z: -1 } }, 4);   // flying ahead (-z): the back (+z) thrusters push
  const back = [], front = [];
  for (let i = 0; i < THRUSTERS.n; i++) (thrusterAt(i).out[1] > 0 ? back : front).push(v.thrusters[i]);
  console.log(`ahead: back ${back.map((x) => x.toFixed(2))}, front ${front.map((x) => x.toFixed(2))}`);
  assert.ok(Math.min(...back) > 0.25 && Math.max(...front) < 0.1, 'the back fires, the front stays dim');
  v = settle(d, { hover: 1, move: { x: 1, z: 0 } }, 4);    // to the right: the left side fires
  const left = v.thrusters.filter((_, i) => thrusterAt(i).out[0] < -0.5), right = v.thrusters.filter((_, i) => thrusterAt(i).out[0] > 0.5);
  assert.ok(Math.min(...left) > 0.25 && Math.max(...right) < 0.1, `right: left ${left} right ${right}`);
  v = settle(d, { hover: 1, thrust: { x: 0, y: 0, z: 1 } }, 1);   // an app's own thrust: backward -> the front fires
  assert.ok(Math.min(...v.thrusters.filter((_, i) => thrusterAt(i).out[1] < -0.5)) > 0.25);
});

test('flying by the controls: pitch flies ahead at the heading, yaw turns, up and down, and it banks into turns', () => {
  let s = restSaucerFlight();
  s = { ...s, yaw: 90 };
  for (let i = 0; i < 40; i++) s = stepSaucerFlight(s, { pitch: 1 }, 0.1, true);
  assert.ok(s.x > 8 && Math.abs(s.z) < 0.5, `heading 90 (to +x): ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
  const a = saucerAttitude(s); assert.ok(a.move.z < -0.8 && Math.abs(a.move.x) < 0.1, 'in its own frame it leans ahead');
  for (let i = 0; i < 20; i++) s = stepSaucerFlight(s, { pitch: 1, yaw: 1 }, 0.1, true);
  assert.ok(s.yaw > 150, `turned right: ${s.yaw.toFixed(0)}`); assert.ok(saucerAttitude(s).attitude.roll > 8, `banks into the turn ${saucerAttitude(s).attitude.roll.toFixed(1)}`);
  for (let i = 0; i < 30; i++) s = stepSaucerFlight(s, { climb: 1 }, 0.1, true);
  assert.ok(s.alt > 5, `up: ${s.alt.toFixed(1)} m`);
  const old = stepSaucerFlight(restSaucerFlight(), { z: -1 }, 1, true); assert.ok(old.vz < 0 && old.yaw === 0, 'the old { x, z } form still works');
  // the model: attitude roll tilts the right side down; altitude lifts it
  const d = buildDoily({ level: 'low', levels: ['low'] });
  const v = settle(d, { hover: 1, attitude: { roll: 15 }, altitude: 6 }, 10);
  assert.ok(v.body.tiltZ < -12 && v.body.lift > 8, JSON.stringify(v.body));
});

test('crop circles: smooth antialiased edges from a distance field, lay swirled round each circle, standing crop darker round it', () => {
  const sp = CROP_PATTERNS.rings;
  assert.ok(cropField(sp, 0, 0).d < 0 && cropField(sp, 3.5, 0).d > 0 && Math.abs(cropField(sp, 5.35, 0).d) < 0.01, 'the ring edge at r 5.35');
  const N = 256, px = cropPixels(sp, N, 1); let mid = 0, full = 0;
  for (let i = 3; i < px.length; i += 4) { if (px[i] > 20 && px[i] < 230) mid++; if (px[i] >= 240) full++; }
  console.log(`crop picture: ${full} solid pixels, ${mid} soft edge pixels`);
  assert.ok(mid > 300, 'soft (antialiased) edge pixels, not on / off steps');
  // the lay turns round the middle: along a circle the streak phase changes with the angle (a swirl)
  const l1 = cropField(sp, 1, 0).lay, l2 = cropField(sp, 0, 1).lay; assert.ok(Math.abs(l1 - l2) > 1);
  const field = standingCropPixels(64), fm = field.reduce((s, v, i) => (i % 4 === 0 ? s + v : s), 0) / (64 * 64);
  let flat = 0, nf = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 240) { flat += px[i]; nf++; }
  assert.ok(flat / nf > fm * 1.3, `flattened crop is lighter (${(flat / nf).toFixed(0)}) than standing (${fm.toFixed(0)})`);
  const m = buildCropCircle(sp, { size: 64, field: true }); assert.ok(m.getObjectByName('crop-field'), 'the standing crop field round it');
});

test('weather balloon: a big pale translucent balloon, a narrow neck, a long string, a small orange parachute, a white radiosonde', () => {
  const d = buildDoily({ level: 'high', levels: ['high'] }), g = d.levels.high.group; settle(d, { disguise: 'balloon' }, 4); g.updateWorldMatrix(true, true);
  const size = (n) => new THREE.Box3().setFromObject(g.getObjectByName(n)).getSize(new THREE.Vector3());
  const env = g.getObjectByName('balloon'); env.geometry.computeBoundingBox(); const b = env.geometry.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(env.getWorldScale(new THREE.Vector3()).x);
  assert.ok(b.x > 7 && b.x < 10, `balloon ${b.x.toFixed(1)} m across`); assert.ok(env.material.transparent && env.material.opacity < 0.7, 'translucent latex');
  const p = env.geometry.attributes.position; let neck = Infinity; for (let i = 0; i < p.count; i++) if (p.getY(i) < -4.5 && p.getY(i) > -5.1) neck = Math.min(neck, Math.hypot(p.getX(i), p.getZ(i)) || neck);
  assert.ok(neck < 0.2, `narrow neck ${neck.toFixed(2)} m`);
  const chute = g.getObjectByName('balloon-parachute'), sonde = g.getObjectByName('radiosonde');
  assert.ok(size('balloon-parachute').x < 1.5 && chute.material.color.getHex() === 0xff6a12, 'small orange parachute');
  const sz = size('radiosonde'); assert.ok(Math.max(sz.x, sz.y, sz.z) < 0.3 && sonde.material.color.getHex() === 0xf8f8f4, 'small white box');
  const top = new THREE.Box3().setFromBufferAttribute(env.geometry.attributes.position).applyMatrix4(env.matrixWorld).min.y, box = new THREE.Box3().setFromObject(sonde).max.y;
  assert.ok(top - box > 7, `a long string: ${(top - box).toFixed(1)} m from the neck to the box`);
  const cy = new THREE.Box3().setFromObject(chute).getCenter(new THREE.Vector3()).y; assert.ok(cy < top - 2 && cy > box + 2, 'the parachute part way down');
  assert.ok(!d.levels.high.saucer.visible, 'the saucer is gone');
});

test('pilot on every level: the app\'s character per level, the placeholder where none is given, hidden at far and dot; the library never imports people', () => {
  const mk = (n) => { const o = new THREE.Group(); o.name = n; o.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.7, 0.3), new THREE.MeshStandardMaterial())); return o; };
  const P = { high: mk('hi'), medium: mk('med'), low: mk('lo') };
  const d = buildDoily({ pilot: P }); d.update({ instant: true }, 0);
  for (const lv of ['high', 'medium', 'low']) { d.setLevel(lv); d.update({}, 0); assert.ok(P[lv].visible && P[lv].parent, `${lv}: its own character`); assert.equal(d.pilotObjects[lv], P[lv]); }
  for (const st of ['far', 'dot']) { d.setLevel(st); d.update({}, 0); assert.equal(P.low.visible, false, `${st}: the character hides`); }
  d.setLevel('low'); d.update({}, 0); assert.ok(P.low.visible, 'back on low it shows again');
  const e = buildDoily({ pilot: true }); for (const lv of ['medium', 'low']) assert.ok(e.levels[lv].pilotFigure?.visible, `${lv}: the placeholder`);
  const f = buildDoily({ level: 'high', levels: ['high'], pilot: mk('only') }); assert.equal(f.pilotObject.name, 'only', 'an Object3D still sits on high (old form)');
  for (const file of readdirSync(new URL('../src/models/doily/', import.meta.url))) assert.doesNotMatch(readFileSync(new URL(`../src/models/doily/${file}`, import.meta.url), 'utf8'), /from ['"][^'"]*avioweave-people/);
});

test('budgets: triangles and draw calls per stage (outside, the placeholder pilot), far under 85 % of low, a 60-triangle dot', () => {
  const d = buildDoily(); d.update({ instant: true }, 0);
  const s = d.lodStats();
  console.log('stages', JSON.stringify(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, [v.triangles, v.drawCalls]]))));
  assert.ok(s.high.triangles <= 36000 && s.high.drawCalls <= 100, `high ${JSON.stringify(s.high)}`);
  assert.ok(s.medium.triangles <= 12000 && s.medium.drawCalls <= 60, `medium ${JSON.stringify(s.medium)}`);
  assert.ok(s.low.triangles <= 6000 && s.low.drawCalls <= 40, `low ${JSON.stringify(s.low)}`);
  assert.ok(s.far.triangles < 0.85 * s.low.triangles && s.far.drawCalls <= s.low.drawCalls && s.dot.triangles <= 60 && s.dot.drawCalls === 1, JSON.stringify(s));
});

test('walk: the ramp (moved aside for the iris) still boards; its foot is clear of the legs', () => {
  const sp = walkSpaceDef({ ramp: 1, ground: true }), [fx, fz] = rampFoot();
  for (const b of sp.solids.filter((x) => /^leg/.test(x.id))) assert.ok(fx < b.min[0] - 0.3 || fx > b.max[0] + 0.3 || fz < b.min[2] - 0.3 || fz > b.max[2] + 0.3, `ramp foot clear of ${b.id}`);
  assert.ok(Math.abs(rampFootZ() - (RAMP.z1 - RAMP.length * Math.cos(RAMP.angle))) < 1e-9);
});
