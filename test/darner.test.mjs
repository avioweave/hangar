// Darner: the blimp (0.8.0; rebuilt as smooth lofted meshes in 0.9.2). Real-world sizes of the light passenger blimp
// class, the envelope a smooth body of revolution, the lofted gondola (thick walls, glass only in its openings, the
// floor inside the walls), the flight model and cruise autopilot with vectored thrust, paint and Fleet blimp liveries,
// the five LOD stages with the inside only at high detail, controls and door moving the right way, clearances (fins
// and the tail bumper over the ground, propellers in their ducts at every swivel angle, the door past the duct), the
// nose lines, and the model's walk API (walkers, seats, eyes, people drawn).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import * as THREE from 'three';
import { MODELS, liveryTypeOf, modelForLiveryType } from '../src/index.js';
import { buildDarner, BOARDING_SPOT } from '../src/models/darner/darner.js';
import { ENVELOPE, GONDOLA, ENGINE, FIN, SEATS, TAIL_Z, SIDE_ROWS, envelopeVolume, radiusAt, radiusAtZ, envelopeBottom, gondolaRing, gondolaSection, gondolaStations, openingAt, walkSpaceDef, seatBox, NOSE_LINES, catenary } from '../src/models/darner/shape.js';
import { normDarnerState, stepFlight, restFlight, cruise, flightPhase, FLIGHT, LIMITS } from '../src/models/darner/state.js';
import { envelopePaintAt, ENVELOPE_PATTERNS } from '../src/models/darner/paint.js';
import { paintProblems } from '../src/common/paint.js';
import { atlasFor } from '../src/common/livery-design.js';
import { WALKER } from '../src/common/walk/walk.js';
import { trianglesOf, overlappingTriangles } from './helpers/tri-overlap.mjs';

const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
const box = (o) => { o.updateWorldMatrix(true, true); return new THREE.Box3().setFromObject(o); };
const high = (opts = {}) => { const b = buildDarner({ levels: ['high'], level: 'high', ...opts }); b.update({ instant: true }, 0); return b; };

test('sizes match a light passenger blimp; the gondola hangs under the envelope; fins and the tail bumper clear the ground', () => {
  const v = envelopeVolume();
  assert.ok(v >= 3800 && v <= 4400, `volume ${v.toFixed(0)} m3`);
  assert.equal(ENVELOPE.length, 52); assert.ok(ENVELOPE.radius * 2 >= 12 && ENVELOPE.radius * 2 <= 14);
  assert.ok(ENVELOPE.length / (ENVELOPE.radius * 2) >= 3.8 && ENVELOPE.length / (ENVELOPE.radius * 2) <= 4.6, 'fineness ratio of a real blimp (about 4 to 4.5)');
  assert.ok(GONDOLA.ceiling - GONDOLA.floor >= 1.95, 'stand-up headroom');
  const gl = GONDOLA.rear - GONDOLA.front, gw = GONDOLA.halfW * 2;
  assert.ok(gl >= 6.5 && gl <= 8 && gw >= 2 && gw <= 2.5, `gondola ${gl.toFixed(1)} x ${gw.toFixed(1)} m (the class: about 7 x 2.3 m)`);
  for (let z = GONDOLA.front; z <= GONDOLA.rear; z += 0.2) assert.ok(envelopeBottom(z) - GONDOLA.roof >= 0.15 && envelopeBottom(z) - GONDOLA.roof < 0.6, `gondola roof under the envelope at z ${z.toFixed(1)}`);
  const b = high(), g = b.levels.high.group;
  const fin = box(g.getObjectByName('fin-bottom'));
  assert.ok(fin.min.y >= 1.5, `bottom fin ${fin.min.y.toFixed(2)} m over the ground`);
  const wheel = box(g.getObjectByName('wheel')); assert.ok(Math.abs(wheel.min.y) < 0.01, 'the wheel stands on y = 0');
  const bumper = box(g.getObjectByName('tail-bumper')); assert.ok(bumper.min.y > 1 && bumper.min.y < fin.min.y + 0.01, `tail bumper lowest on the tail, ${bumper.min.y.toFixed(2)} m up`);
  assert.equal(b.specs.seats, 8); assert.equal(b.specs.volume, Math.round(v));
});

test('envelope: a smooth body of revolution - blunt nose, widest about 40 % back, a long taper, no kinks', () => {
  let maxT = 0, maxR = 0;
  for (let t = 0; t <= 1; t += 0.001) if (radiusAt(t) > maxR) { maxR = radiusAt(t); maxT = t; }
  assert.ok(maxT >= 0.35 && maxT <= 0.45, `widest at ${(maxT * 100).toFixed(0)} %`);
  assert.ok(radiusAt(0.05) > 0.5 * maxR, `blunt nose: ${(radiusAt(0.05) / maxR * 100).toFixed(0)} % of the radius 5 % back`);
  assert.ok(radiusAt(0.9) < 0.45 * maxR && radiusAt(0.9) > 0.1 * maxR, 'tapering tail');
  const h = 0.002; let worst = 0;
  for (let t = 0.08; t < 0.97; t += h) worst = Math.max(worst, Math.abs(radiusAt(t + h) - 2 * radiusAt(t) + radiusAt(t - h)) / (h * ENVELOPE.length) ** 2);
  assert.ok(worst < 0.1, `curvature ${worst.toFixed(3)} 1/m`);
  const env = high().levels.high.group.getObjectByName('envelope'), p = env.geometry.attributes.position;
  let off = 0; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getY(i) - ENVELOPE.axisY); off = Math.max(off, Math.abs(r - radiusAtZ(p.getZ(i)))); }
  assert.ok(off < 1e-4, `mesh on the profile (${off})`);
  assert.ok(env.material.isMeshPhysicalMaterial && env.material.metalness === 0 && env.material.normalMap, 'coated fabric PBR with seam normals');
});

test('state and flight model: never throws; cruise climbs (at most 4 m/s) to 80 m, holds, circles, lands and stops', () => {
  for (const bad of [null, 3, 'x', { rpm: 'q', rudder: 9, door: -2, vector: 400 }]) assert.doesNotThrow(() => normDarnerState(bad));
  assert.equal(normDarnerState({ rudder: 9 }).rudder, 1); assert.equal(normDarnerState({ vector: 400 }).vector, LIMITS.vectorMax);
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

test('vectored thrust: swiveled down the props lift the blimp off with no airspeed; level, they push it forward', () => {
  let up = restFlight(), fwd = restFlight();
  for (let k = 0; k < 100; k++) { up = stepFlight(up, { rpm: 1, vector: 90 }, 0.1); fwd = stepFlight(fwd, { rpm: 1, vector: 0 }, 0.1); }
  assert.ok(up.altitude > 5 && up.speed < 0.5, `vector 90: up ${up.altitude.toFixed(1)} m at ${up.speed.toFixed(2)} m/s`);
  assert.ok(fwd.speed > 2.5 && fwd.altitude < 0.5, `vector 0: ${fwd.speed.toFixed(1)} m/s, stays down`);
  assert.ok(cruise(restFlight(), 80).vector > 0, 'the takeoff swivels the props up');
});

test('paint: valid; every pattern uses the base color and at least one other; Fleet blimp liveries mapped', () => {
  assert.deepEqual(paintProblems(MODELS.darner.paint), []);
  assert.equal(MODELS.darner.kind, 'blimp'); assert.equal(MODELS.darner.walkable, true);
  for (const p of ENVELOPE_PATTERNS) {
    const seen = new Set(); for (let u = 0; u < 1; u += 0.02) for (let v = 0; v < 1; v += 0.02) seen.add(envelopePaintAt(p, u, v));
    assert.ok(seen.has('base') && seen.size >= 2, `${p}: ${[...seen]}`);
  }
  assert.equal(liveryTypeOf('darner'), 'blimp'); assert.equal(modelForLiveryType('blimp'), 'darner');
  const b = high(); assert.equal(b.wearsLiveries, true); assert.equal(b.liveryType, 'blimp');
  assert.throws(() => b.setDesign({ type: 'balloon' }, {}), /blimp liveries/);
});

test('livery uv: the envelope picture on each side (U nose -> tail, V top -> bottom), the gondola and fins inside their atlas rects', () => {
  const L = atlasFor('blimp'), g = high().levels.high.group, inRect = (luv, R) => {
    for (let i = 0; i < luv.count; i++) { const x = luv.getX(i) * L.W, y = luv.getY(i) * L.H; if (x < R.x - 1e-3 || x > R.x + R.w + 1e-3 || y < R.y - 1e-3 || y > R.y + R.h + 1e-3) return false; }
    return true;
  };
  const env = g.getObjectByName('envelope').geometry, p = env.attributes.position, luv = env.attributes.liveryUv, R = L.envelope;
  assert.ok(inRect(luv, R), 'envelope in its rect');
  for (let i = 0; i < p.count; i += 37) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), u = (luv.getX(i) * L.W - R.x) / R.w, v = (luv.getY(i) * L.H - R.y) / R.h;
    assert.ok(Math.abs(u - (z - ENVELOPE.noseZ) / ENVELOPE.length) < 1e-4, 'U nose -> tail');
    if (Math.hypot(x, y - ENVELOPE.axisY) < 0.05) continue;   // (the very tips)
    const a = Math.atan2(Math.abs(x), y - ENVELOPE.axisY); assert.ok(Math.abs(v - a / Math.PI) < 0.02, `V top -> bottom at angle ${a.toFixed(2)}: ${v.toFixed(3)}`);
  }
  for (const [name, rect] of [['gondola-skin', L.gondola], ['gondola-lower', L.gondola]]) assert.ok(inRect(g.getObjectByName(name).geometry.attributes.liveryUv, rect), `${name} in the gondola rect`);
  for (const f of ['top', 'right', 'bottom', 'left']) g.getObjectByName(`fin-${f}`).traverse((m) => { if (m.isMesh && m.geometry.attributes.liveryUv) assert.ok(inRect(m.geometry.attributes.liveryUv, L.blimpFin), `${f} ${m.name} in the fin rect`); });
});

test('five stages: fewer triangles each step, draw-call caps, far under 85 % of low, the dot one draw of at most 60; the inside only at high', () => {
  const b = buildDarner(); b.update({ instant: true, rpm: 1 }, 0);
  const s = b.lodStats();
  assert.deepEqual(Object.keys(s), ['high', 'medium', 'low', 'far', 'dot']);
  assert.ok(s.high.triangles > s.medium.triangles && s.medium.triangles > s.low.triangles, JSON.stringify(s));
  assert.ok(s.high.triangles <= 30000 && s.high.drawCalls <= 100, `high ${JSON.stringify(s.high)}`);
  assert.ok(s.medium.drawCalls <= 70 && s.low.drawCalls <= 36 && s.low.triangles <= 3000, JSON.stringify(s));
  assert.ok(s.far.triangles < 0.85 * s.low.triangles && s.far.drawCalls <= s.low.drawCalls, `far ${JSON.stringify(s.far)}`);
  assert.ok(s.dot.triangles <= 60 && s.dot.drawCalls === 1, `dot ${JSON.stringify(s.dot)}`);
  for (const lv of ['high', 'medium', 'low']) {
    const g = b.levels[lv].group, inside = ['gondola-seat', 'gondola-panel', 'gondola-cabinet', 'elevator-wheel'].filter((n) => g.getObjectByName(n));
    if (lv === 'high') assert.equal(inside.length, 4, 'high has the inside'); else assert.deepEqual(inside, [], `${lv}: no inside`);
    const people = g.getObjectByName('people'); assert.equal(people.children.filter(shown).length, lv === 'high' ? 3 : 0, `${lv}: pilot + 2 passengers drawn at high only`);
  }
});

test('gondola: a lofted shell at least 5 cm thick, glass only in its openings at mid-wall, the floor inside the walls (0 overlapping triangles)', () => {
  for (const z of gondolaStations()) {
    const o = gondolaRing(z, 0), n = gondolaRing(z, GONDOLA.wall), so = gondolaSection(z, 0);
    if (so.w < 0.3) continue;   // (the very tips of the bow and stern)
    for (let j = 0; j < o.length; j++) { const d = Math.hypot(o[j][0] - n[j][0], o[j][1] - n[j][1]); assert.ok(d >= GONDOLA.wall - 0.012, `wall ${d.toFixed(3)} m at z ${z.toFixed(2)} point ${j}`); }
  }
  const g = high().levels.high.group, glass = g.getObjectByName('gondola-glass').geometry.attributes.position;
  for (let i = 0; i < glass.count; i++) {
    const x = glass.getX(i), y = glass.getY(i), z = glass.getZ(i), sec = gondolaSection(z, GONDOLA.wall / 2);
    assert.ok(y >= Math.min(GONDOLA.windscreen.sill, GONDOLA.sill) - 1e-6 && y <= GONDOLA.head + 1e-6, `pane vertex at y ${y.toFixed(2)} in a window band`);
    if (sec.w > 0.3 && y > sec.yb + sec.rc + 0.01 && y < sec.yt - sec.rc - 0.01) assert.ok(Math.abs(Math.abs(x) - sec.w) < 0.012 || Math.abs(x) < sec.w, `pane inside the wall: x ${x.toFixed(3)} vs ${sec.w.toFixed(3)} at z ${z.toFixed(2)}`);
  }
  assert.equal(openingAt(-1.4, -1.3, 'left', SIDE_ROWS.indexOf(GONDOLA.sill)), 'window');
  assert.equal(openingAt(-1.4, -1.3, 'left', 0), null, 'below the sill: skin');
  assert.equal(openingAt(2.0, 2.1, 'right', 0), 'door'); assert.equal(openingAt(2.0, 2.1, 'left', SIDE_ROWS.indexOf(GONDOLA.sill)), 'window', 'the left side has the aft window');
  assert.equal(openingAt(-3.5, -3.4, 'right', SIDE_ROWS.indexOf(GONDOLA.windscreen.sill)), 'windscreen');
  const floor = trianglesOf([g.getObjectByName('gondola-floor')]), outer = trianglesOf(['gondola-skin', 'gondola-lower'].map((n) => g.getObjectByName(n)));
  assert.equal(overlappingTriangles(floor, outer), 0, 'cabin floor inside the outer skin');
  const sp = walkSpaceDef(), cabin = sp.floors.find((f) => f.id === 'cabin');
  for (const [x, z] of [[cabin.min[0], cabin.min[1]], [cabin.max[0], cabin.max[1]], [cabin.min[0], cabin.max[1]], [cabin.max[0], cabin.min[1]]]) {
    const sec = gondolaSection(z, GONDOLA.wall); assert.ok(Math.abs(x) <= sec.w + 1e-9, `walk floor corner ${x.toFixed(2)}, ${z.toFixed(2)} inside the inner skin (${sec.w.toFixed(2)})`);
  }
  for (const s of SEATS) {
    const sb = seatBox(s);
    for (const z of [sb.min[2], sb.max[2]]) { const sec = gondolaSection(z, GONDOLA.wall); assert.ok(sb.min[0] >= -sec.w && sb.max[0] <= sec.w, `${s.id} inside at z ${z.toFixed(2)}`); }
    const sa = s.standAt; assert.ok(Math.abs(sa[0]) + WALKER.radius <= GONDOLA.inner, `${s.id}: stand spot in the cabin`);
  }
  const d = sp.doors[0]; assert.ok(Math.abs(d.min[2] - GONDOLA.door.z0) < 1e-9 && Math.abs(d.max[2] - GONDOLA.door.z1) < 1e-9 && d.max[1] === GONDOLA.door.top, 'the walk door matches the door opening');
  assert.ok(GONDOLA.door.top - GONDOLA.floor >= 1.85, 'door at least 1.85 m tall');
});

test('controls move the right way; the door swings out past the duct; propellers turn inside their ducts at every swivel angle', () => {
  const b = high(), g = b.levels.high.group;
  const tip = (name) => { const o = g.getObjectByName(name); o.updateWorldMatrix(true, true); const bb = new THREE.Box3().setFromObject(o); return bb.getCenter(new THREE.Vector3()); };
  b.update({ instant: true }, 0); const rest = { r: tip('rudder-top'), e: tip('elevator-right'), el: tip('elevator-left'), rb: tip('rudder-bottom') };
  b.update({ instant: true, rudder: 1, elevator: 1 }, 0);
  assert.ok(tip('rudder-top').x > rest.r.x + 0.2 && tip('rudder-bottom').x > rest.rb.x + 0.2, 'rudder +1: both trailing edges to the right');
  assert.ok(tip('elevator-right').y > rest.e.y + 0.2 && tip('elevator-left').y > rest.el.y + 0.2, 'elevator +1: trailing edges up');
  b.update({ instant: true, door: 1 }, 0);
  const door = box(g.getObjectByName('door'));
  assert.ok(door.max.x > GONDOLA.halfW + 0.7, `door open: out to x ${door.max.x.toFixed(2)}`);
  assert.ok(ENGINE.prop <= ENGINE.duct - 0.04, `propeller tips ${((ENGINE.duct - ENGINE.prop) * 100).toFixed(0)} cm inside the duct`);
  for (const vector of [LIMITS.vectorMin, 0, 45, LIMITS.vectorMax]) {
    b.update({ instant: true, door: 1, vector }, 0);
    const right = box(g.getObjectByName('engine-right')), d2 = box(g.getObjectByName('door'));
    assert.ok(!d2.intersectsBox(right), `vector ${vector}: the open door clears the right engine (door z ${d2.min.z.toFixed(2)}..${d2.max.z.toFixed(2)}, engine ${right.min.z.toFixed(2)}..${right.max.z.toFixed(2)})`);
    const duct = box(g.getObjectByName('engine-right').getObjectByName('duct'));
    assert.ok(duct.min.x > GONDOLA.halfW + 0.1, `vector ${vector}: duct ${(duct.min.x - GONDOLA.halfW).toFixed(2)} m off the gondola wall`);
    assert.ok(duct.min.y > 0.4, `vector ${vector}: duct clear of the ground (${duct.min.y.toFixed(2)} m)`);
    const prop = g.getObjectByName('engine-right').getObjectByName('propeller'), axis = new THREE.Vector3(0, 0, 1).transformDirection(prop.matrixWorld);
    const turned = axis.angleTo(new THREE.Vector3(0, 0, 1)) * 180 / Math.PI;
    assert.ok(Math.abs(turned - Math.abs(vector)) < 0.5, `vector ${vector}: the thrust axis turns ${turned.toFixed(1)} degrees`);
  }
  assert.ok(FIN.tipR > radiusAtZ(FIN.tipZ0) + 2.5 && FIN.rootZ1 < TAIL_Z, 'fins stick out of the envelope, end before the tail');
});

test('fins are thin airfoils (at most 5 % thick); nose lines hang clear of the ground and can be stowed; close-up maps toggle', () => {
  const b = high(), g = b.levels.high.group;
  const fin = g.getObjectByName('fin-top').getObjectByName('fin'), fb = box(fin), chord = FIN.rootZ1 - FIN.rootZ0;
  assert.ok(fb.max.x - fb.min.x <= 0.05 * chord + 0.02, `top fin ${(fb.max.x - fb.min.x).toFixed(2)} m thick for a ${chord.toFixed(1)} m root chord`);
  for (const n of NOSE_LINES) { const c = catenary(n.from, n.to, n.sag, 32); assert.ok(Math.min(...c.map((p) => p[1])) >= 0.2, 'nose line ends above the ground'); }
  const lines = g.getObjectByName('nose-lines'); assert.ok(shown(lines));
  b.setNoseLines(false); assert.equal(shown(lines), false, 'stowed');
  b.setNoseLines(true); b.update({ instant: true, noseLines: false }, 0); assert.equal(shown(lines), false, 'update({ noseLines: false })');
  assert.equal(buildDarner({ levels: ['high'], level: 'high', noseLines: false }).levels.high.group.getObjectByName('nose-lines'), undefined, 'build option');
  b.setSurfaceDetail(false); assert.equal(b.levels.high.materials.envelope.normalMap, null); b.setSurfaceDetail(true); assert.ok(b.levels.high.materials.envelope.normalMap);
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
