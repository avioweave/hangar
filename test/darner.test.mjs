// Darner 0.8.0: the blimp. Real-world sizes, the flight model and cruise autopilot, paint, the five LOD stages with
// the inside only at high detail, the gondola's walls, glass and seats against the walk space, controls and door
// moving the right way, clearances (fins over the ground, propellers in their ducts, the door past the duct), and the
// model's walk API (walkers, seats, eyes, people drawn).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import * as THREE from 'three';
import { MODELS } from '../src/index.js';
import { buildDarner, BOARDING_SPOT } from '../src/models/darner/darner.js';
import { ENVELOPE, GONDOLA, ENGINE, FIN, SEATS, TAIL_Z, envelopeVolume, radiusAtZ, envelopeBottom, wallOpenings, walkSpaceDef, seatBox } from '../src/models/darner/shape.js';
import { normDarnerState, stepFlight, restFlight, cruise, flightPhase, FLIGHT } from '../src/models/darner/state.js';
import { envelopePaintAt, ENVELOPE_PATTERNS } from '../src/models/darner/paint.js';
import { paintProblems } from '../src/common/paint.js';
import { WALKER } from '../src/common/walk/walk.js';

const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
const box = (o) => { o.updateWorldMatrix(true, true); return new THREE.Box3().setFromObject(o); };

test('sizes match a small passenger blimp; the gondola hangs under the envelope; fins clear the ground', () => {
  const v = envelopeVolume();
  assert.ok(v >= 3800 && v <= 4400, `volume ${v.toFixed(0)} m3`);
  assert.equal(ENVELOPE.length, 52); assert.ok(ENVELOPE.radius * 2 >= 12 && ENVELOPE.radius * 2 <= 14);
  assert.ok(ENVELOPE.length / (ENVELOPE.radius * 2) >= 3.6 && ENVELOPE.length / (ENVELOPE.radius * 2) <= 4.6, 'fineness ratio of a real blimp (about 4)');
  assert.ok(GONDOLA.ceiling - GONDOLA.floor >= 1.95, 'stand-up headroom');
  for (let z = GONDOLA.front; z <= GONDOLA.rear; z += 0.2) assert.ok(envelopeBottom(z) - GONDOLA.roof >= 0.15 && envelopeBottom(z) - GONDOLA.roof < 0.6, `gondola roof under the envelope at z ${z.toFixed(1)}`);
  const b = buildDarner({ level: 'high', levels: ['high'] }); b.update({ instant: true }, 0);
  const fin = box(b.levels.high.group.getObjectByName('fin-bottom'));
  assert.ok(fin.min.y >= 1.5, `bottom fin ${fin.min.y.toFixed(2)} m over the ground`);
  const wheel = box(b.levels.high.group.getObjectByName('wheel')); assert.ok(Math.abs(wheel.min.y) < 0.01, 'the wheel stands on y = 0');
  assert.equal(b.specs.seats, 8); assert.equal(b.specs.volume, Math.round(v));
});

test('state and flight model: never throws; cruise climbs (at most 4 m/s) to 80 m, holds, circles, lands and stops', () => {
  for (const bad of [null, 3, 'x', { rpm: 'q', rudder: 9, door: -2 }]) assert.doesNotThrow(() => normDarnerState(bad));
  assert.equal(normDarnerState({ rudder: 9 }).rudder, 1);
  let s = restFlight(), maxVs = 0, t = 0;
  for (; t < 120; t += 0.1) { s = stepFlight(s, cruise(s, 80), 0.1); maxVs = Math.max(maxVs, Math.abs(s.vs)); }
  assert.ok(Math.abs(s.altitude - 80) < 8 && maxVs <= FLIGHT.maxVs, `at ${s.altitude.toFixed(1)} m, fastest ${maxVs.toFixed(2)} m/s`);
  const yaw0 = s.yaw; let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < 600; k++) { s = stepFlight(s, cruise(s, 80), 0.1); lo = Math.min(lo, s.altitude); hi = Math.max(hi, s.altitude); }
  assert.ok(lo > 72 && hi < 88, `holds ${lo.toFixed(1)}..${hi.toFixed(1)} m`); assert.notEqual(s.yaw, yaw0, 'circles');
  assert.ok(s.speed > 5 && s.speed <= FLIGHT.maxSpeed, `cruise speed ${s.speed.toFixed(1)} m/s`);
  assert.equal(flightPhase(s, 80, true), 'cruising');
  for (let k = 0; k < 6000 && s.altitude > 0; k++) s = stepFlight(s, cruise(s, 0), 0.1);
  assert.equal(s.altitude, 0, 'lands'); assert.equal(cruise(s, 0).rpm, 0, 'propellers stop'); assert.equal(flightPhase(s, 0, true), 'landed');
});

test('paint: valid; every pattern uses the base color and at least one other', () => {
  assert.deepEqual(paintProblems(MODELS.darner.paint), []);
  assert.equal(MODELS.darner.kind, 'blimp'); assert.equal(MODELS.darner.walkable, true);
  for (const p of ENVELOPE_PATTERNS) {
    const seen = new Set(); for (let u = 0; u < 1; u += 0.02) for (let v = 0; v < 1; v += 0.02) seen.add(envelopePaintAt(p, u, v));
    assert.ok(seen.has('base') && seen.size >= 2, `${p}: ${[...seen]}`);
  }
});

test('five stages: fewer triangles each step, draw-call caps, far under 85 % of low, the dot one draw of at most 60; the inside only at high', () => {
  const b = buildDarner(); b.update({ instant: true, rpm: 1 }, 0);
  const s = b.lodStats();
  assert.deepEqual(Object.keys(s), ['high', 'medium', 'low', 'far', 'dot']);
  assert.ok(s.high.triangles > s.medium.triangles && s.medium.triangles > s.low.triangles, JSON.stringify(s));
  assert.ok(s.high.triangles <= 16000 && s.high.drawCalls <= 100, `high ${JSON.stringify(s.high)}`);
  assert.ok(s.medium.drawCalls <= 55 && s.low.drawCalls <= 40 && s.low.triangles <= 2500, JSON.stringify(s));
  assert.ok(s.far.triangles < 0.85 * s.low.triangles && s.far.drawCalls <= s.low.drawCalls, `far ${JSON.stringify(s.far)}`);
  assert.ok(s.dot.triangles <= 60 && s.dot.drawCalls === 1, `dot ${JSON.stringify(s.dot)}`);
  for (const lv of ['high', 'medium', 'low']) {
    const g = b.levels[lv].group, inside = ['gondola-seat', 'gondola-panel', 'gondola-cabinet', 'elevator-wheel'].filter((n) => g.getObjectByName(n));
    if (lv === 'high') assert.equal(inside.length, 4, 'high has the inside'); else assert.deepEqual(inside, [], `${lv}: no inside`);
    const people = g.getObjectByName('people'); assert.equal(people.children.filter(shown).length, lv === 'high' ? 3 : 0, `${lv}: pilot + 2 passengers drawn at high only`);
  }
});

test('gondola: walls at least 5 cm thick (the inside is a separate face), glass only in openings, seats and the walk floor inside the walls', () => {
  const b = buildDarner({ levels: ['high'], level: 'high' }), boxes = b.levels.high.boxes;
  for (const w of boxes.filter((x) => x.tag === 'wall')) {
    const t = Math.min(...w.max.map((v, i) => v - w.min[i]));
    assert.ok(t >= GONDOLA.wall - 1e-9, `wall box ${JSON.stringify(w)} is ${t} m thick`);
  }
  const openings = [...wallOpenings('left'), ...wallOpenings('right')].filter((o) => o.kind === 'window');
  for (const g of boxes.filter((x) => x.tag === 'glass')) {
    const side = Math.abs(g.max[0] - g.min[0]) < 0.05;
    if (!side) continue;
    assert.ok(openings.some((o) => g.min[2] >= o.a0 - 1e-9 && g.max[2] <= o.a1 + 1e-9 && g.min[1] >= o.y0 - 1e-9 && g.max[1] <= o.y1 + 1e-9), `pane ${JSON.stringify(g)} in an opening`);
    assert.ok(Math.abs(Math.abs((g.min[0] + g.max[0]) / 2) - (GONDOLA.inner + GONDOLA.wall / 2)) < 1e-6, 'pane in the middle of the wall');
  }
  const sp = walkSpaceDef(), cabin = sp.floors.find((f) => f.id === 'cabin');
  assert.ok(cabin.min[0] >= -GONDOLA.inner - 1e-9 && cabin.max[0] <= GONDOLA.inner + 1e-9 && cabin.min[1] >= GONDOLA.front && cabin.max[1] <= GONDOLA.rear, 'cabin floor inside the walls');
  for (const s of SEATS) {
    const sb = seatBox(s);
    assert.ok(sb.min[0] >= -GONDOLA.inner && sb.max[0] <= GONDOLA.inner && sb.min[2] > GONDOLA.front + GONDOLA.wall && sb.max[2] < GONDOLA.rear - GONDOLA.wall, `${s.id} inside`);
    const sa = s.standAt; assert.ok(Math.abs(sa[0]) + WALKER.radius <= GONDOLA.inner, `${s.id}: stand spot in the cabin`);
  }
  const door = wallOpenings('right').find((o) => o.kind === 'door'), d = sp.doors[0];
  assert.ok(Math.abs(d.min[2] - door.a0) < 1e-9 && Math.abs(d.max[2] - door.a1) < 1e-9 && d.max[1] === door.y1, 'the walk door matches the door opening');
  assert.ok(GONDOLA.door.top - GONDOLA.floor >= 1.85, 'door at least 1.85 m tall');
});

test('controls move the right way; the door swings out past the duct; propellers turn inside their ducts', () => {
  const b = buildDarner({ levels: ['high'], level: 'high' }), g = b.levels.high.group;
  const tip = (name) => { const o = g.getObjectByName(name); o.updateWorldMatrix(true, true); const p = o.children.find((c) => c.isMesh) || o; const bb = new THREE.Box3().setFromObject(p); return bb.getCenter(new THREE.Vector3()); };
  b.update({ instant: true }, 0); const rest = { r: tip('rudder-top'), e: tip('elevator-right'), el: tip('elevator-left'), rb: tip('rudder-bottom') };
  b.update({ instant: true, rudder: 1, elevator: 1 }, 0);
  assert.ok(tip('rudder-top').x > rest.r.x + 0.2 && tip('rudder-bottom').x > rest.rb.x + 0.2, 'rudder +1: both trailing edges to the right');
  assert.ok(tip('elevator-right').y > rest.e.y + 0.2 && tip('elevator-left').y > rest.el.y + 0.2, 'elevator +1: trailing edges up');
  b.update({ instant: true, door: 1 }, 0);
  const door = box(g.getObjectByName('door'));
  assert.ok(door.max.x > GONDOLA.halfW + 0.7, `door open: out to x ${door.max.x.toFixed(2)}`);
  const duct = box(g.getObjectByName('duct'));   // (the first: the left one; check the right one by symmetry)
  const ductR = new THREE.Box3(new THREE.Vector3(-duct.max.x, duct.min.y, duct.min.z), new THREE.Vector3(-duct.min.x, duct.max.y, duct.max.z));
  assert.ok(!door.intersectsBox(ductR), `door swing clears the right duct (door z ${door.min.z.toFixed(2)}..${door.max.z.toFixed(2)}, duct ${ductR.min.z.toFixed(2)}..${ductR.max.z.toFixed(2)})`);
  assert.ok(ENGINE.prop <= ENGINE.duct - 0.04, `propeller tips ${((ENGINE.duct - ENGINE.prop) * 100).toFixed(0)} cm inside the duct`);
  assert.ok(ENGINE.x - ENGINE.duct - 0.1 > GONDOLA.halfW + 0.2, 'ducts clear of the gondola wall');
  assert.ok(FIN.tipR > radiusAtZ(FIN.tipZ0) + 2.5 && FIN.rootZ1 < TAIL_Z, 'fins stick out of the envelope, end before the tail');
});

test('walk API: board, walk, sit and stand; eyes ride with the blimp; walkers are JSON; people drawn as figures at high only', () => {
  const b = buildDarner();
  assert.deepEqual(b.seats().filter((s) => s.occupied).map((s) => s.id), ['pilot', 'p1', 'p2']);
  const me = b.addWalker('me'); assert.deepEqual(me.position, BOARDING_SPOT);
  assert.equal(b.addWalker('blocker', { position: BOARDING_SPOT }), null, 'the spot is taken');
  for (let i = 0; i < 40; i++) b.walk('me', { forward: 1 }, 0.1);   // yaw 270: toward the left wall
  const w = b.walkers.find((x) => x.id === 'me'); assert.ok(w.position[0] > -GONDOLA.inner && w.position[0] < -0.5, `stopped by the wall at x ${w.position[0].toFixed(2)}`);
  b.setWalkers(b.walkers.map((x) => (x.id === 'me' ? { ...x, position: [0.2, GONDOLA.floor, 0.4], yaw: 0 } : x)));
  assert.equal(b.sit('me'), 'p6'); assert.equal(b.walkers.find((x) => x.id === 'me').seat, 'p6');
  b.group.position.set(100, 50, -20); b.group.updateMatrixWorld(true);
  const m = b.eyeMatrix('me'), p = new THREE.Vector3().setFromMatrixPosition(m), seat = SEATS.find((s) => s.id === 'p6');
  assert.ok(Math.abs(p.x - (100 + seat.at[0])) < 1e-6 && Math.abs(p.y - (50 + seat.at[1] + WALKER.seatedEye - 0.45)) < 1e-6, `seated eye rides along: ${p.toArray().map((x) => x.toFixed(2))}`);
  const dir = new THREE.Vector3(0, 0, -1).transformDirection(m); assert.ok(dir.z < -0.99, 'looks toward the nose');
  assert.equal(b.stand('me'), true);
  const saved = JSON.stringify(b.walkers), c = buildDarner({ pilot: false, passengers: 0 });
  assert.deepEqual(c.walkers, []); c.setWalkers(JSON.parse(saved)); assert.deepEqual(c.walkers, JSON.parse(saved), 'a JSON round trip');
  const figs = () => c.levels.high.group.getObjectByName('people').children.filter(shown).length;
  assert.equal(figs(), 4); c.setViewer('me'); assert.equal(figs(), 3, 'the viewer is not drawn'); c.removeWalker('pilot'); assert.equal(figs(), 2);
  c.setPassengers(6); assert.equal(c.seats().filter((s) => s.role === 'passenger' && s.occupied).length, 6);
  c.setPilot(true); assert.equal(c.seats().find((s) => s.id === 'pilot').occupied, 'pilot');
});
