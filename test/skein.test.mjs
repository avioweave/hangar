// Skein 0.7.0 (look 0.9.1): the hot-air balloon. Real-world sizes, the flight model and sightseeing autopilot, gores that repeat
// a Fleet balloon livery once each, the rigging joined up, people inside the basket, the burner, vents and lights,
// LOD caps and the no-pilot option.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import * as THREE from 'three';
import { MODELS } from '../src/index.js';
import { buildSkein } from '../src/models/skein/skein.js';
import { ENVELOPE, BASKET, BURNER, MOUTH_Y, TOP_Y, TANK, TANK_SPOTS, PEOPLE_SPOTS, PERSON_R, floorBox, envelopeVolume, envelopePoint, profileAt } from '../src/models/skein/shape.js';
import { PARACHUTE, TURN_VENT } from '../src/models/skein/build.js';
import { trianglesOf, overlappingTriangles } from './helpers/tri-overlap.mjs';
import { normSkeinState, stepFlight, restFlight, sightseeing, pilotBalloon, flightPhase, FLIGHT } from '../src/models/skein/state.js';
import { envelopePaintAt } from '../src/models/skein/paint.js';
import { paintProblems } from '../src/common/paint.js';
import { atlasFor } from '../src/common/livery-design.js';

const LEVELS = ['high', 'medium', 'low'];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };

test('sizes match a common 90,000 cubic-foot sport balloon', () => {
  const vol = envelopeVolume();
  assert.ok(vol >= 2300 && vol <= 2800, `volume ${vol.toFixed(0)} m3`);
  assert.ok(ENVELOPE.height >= 18 && ENVELOPE.height <= 21, 'envelope height');
  assert.ok(ENVELOPE.maxR * 2 >= 15 && ENVELOPE.maxR * 2 <= 18, 'envelope width');
  assert.ok(BASKET.w >= 1.2 && BASKET.w <= 1.6 && BASKET.d >= 0.9 && BASKET.d <= 1.3 && BASKET.h >= 1.0 && BASKET.h <= 1.2, 'basket');
  // (0.9.1, real baskets for pilot + 3: about 1.35-1.55 x 1.16 m, 1.12 m deep inside; the burner handle about 1.9 m
  // over the floor)
  assert.ok(BASKET.top - BASKET.floor >= 1.08 && BASKET.top - BASKET.floor <= 1.16, `inner depth ${(BASKET.top - BASKET.floor).toFixed(2)} m`);
  assert.ok(BURNER.y - 0.045 - BASKET.floor >= 1.8 && BURNER.y - 0.045 - BASKET.floor <= 2.1, 'the blast valve grips about 1.9-2 m over the floor');
  assert.ok(BURNER.y - BASKET.top >= 0.8 && BURNER.y - BASKET.top <= 1.6, 'the burner above the heads, under the mouth');
  assert.ok(MOUTH_Y - BURNER.y >= 2.5, 'the mouth well above the burner');
  const b = buildSkein(); assert.equal(b.specs.volume, Math.round(vol));
});

test('state and flight model: never throws; the burner climbs (at most 5 m/s), the vent descends, the ground stops it; sightseeing climbs gently, holds, turns slowly and lands', () => {
  for (const bad of [null, 3, 'x', { burner: 'q', vent: -4, turn: 9, crew: 99 }]) assert.doesNotThrow(() => normSkeinState(bad));
  assert.equal(normSkeinState({ crew: 99 }).crew, 3);
  let s = restFlight(), maxVs = 0;
  for (let i = 0; i < 600; i++) { s = stepFlight(s, { burner: 1 }, 0.1); maxVs = Math.max(maxVs, s.vs); }
  assert.ok(s.altitude > 50 && maxVs <= FLIGHT.maxVs + 1e-9, `climbed to ${s.altitude.toFixed(0)} m, ${maxVs.toFixed(2)} m/s`);
  const top = s.altitude; for (let i = 0; i < 300; i++) s = stepFlight(s, { vent: 1 }, 0.1);
  assert.ok(s.altitude < top && s.vs < 0, 'the vent brings it down');
  for (let i = 0; i < 3000; i++) s = stepFlight(s, { vent: 1 }, 0.1);
  assert.equal(s.altitude, 0, 'stopped by the ground');
  // sightseeing to 60 m: gentle (under 1.5 m/s), there within 4 minutes, then holds within 8 m; yaw turns slowly
  s = restFlight(); let t = 0, fast = 0, yaw0 = s.yaw;
  for (; t < 240; t += 0.1) { s = stepFlight(s, sightseeing(s, 60, t), 0.1); fast = Math.max(fast, Math.abs(s.vs)); }
  assert.ok(Math.abs(s.altitude - 60) < 8 && fast < 1.6, `at ${s.altitude.toFixed(1)} m, fastest ${fast.toFixed(2)} m/s`);
  let lo = Infinity, hi = -Infinity; for (let k = 0; k < 1200; k++, t += 0.1) { s = stepFlight(s, sightseeing(s, 60, t), 0.1); lo = Math.min(lo, s.altitude); hi = Math.max(hi, s.altitude); }
  assert.ok(lo > 52 && hi < 68, `holds ${lo.toFixed(1)}..${hi.toFixed(1)} m`);
  assert.notEqual(s.yaw, yaw0, 'turns'); assert.equal(flightPhase(s, 60, true), 'cruising');
  for (let k = 0; k < 6000 && s.altitude > 0; k++, t += 0.1) s = stepFlight(s, sightseeing(s, 0, t), 0.1);
  assert.equal(s.altitude, 0, 'sightseeing to 0 lands'); assert.equal(flightPhase(s, 0, true), 'landed'); assert.equal(flightPhase(restFlight(), 0, false), 'ground');
});

test('paint: valid, wears a registration and the Fleet balloon type', () => {
  assert.deepEqual(paintProblems(MODELS.skein.paint), []);
  assert.equal(MODELS.skein.paint.registration, true);
  assert.equal(MODELS.skein.aircraftType, 'balloon'); assert.equal(MODELS.skein.paint.livery.type, 'balloon');
  assert.equal(envelopePaintAt('stripes', 1, 0.5, 0.5), 'primary'); assert.equal(envelopePaintAt('stripes', 2, 0.5, 0.5), 'base');
  assert.equal(envelopePaintAt('avioweave', 0, 0.5, 0.05, 'plain'), 'base');
});

test('every level builds; fewer triangles each step; draw-call caps; far under 85 % of low; dot one draw of at most 60', () => {
  const b = buildSkein(); b.update({ instant: true, burner: 1 }, 0);
  const s = b.lodStats();
  assert.deepEqual(Object.keys(s), ['high', 'medium', 'low', 'far', 'dot']);
  assert.ok(s.high.triangles > s.medium.triangles && s.medium.triangles > s.low.triangles, JSON.stringify(s));
  assert.ok(s.high.triangles <= 26000 && s.high.drawCalls <= 80, `high ${JSON.stringify(s.high)}`);
  assert.ok(s.medium.drawCalls <= 45 && s.low.drawCalls <= 30 && s.low.triangles <= 1600, JSON.stringify(s));
  assert.ok(s.far.triangles < 0.85 * s.low.triangles && s.far.drawCalls <= s.low.drawCalls, `far ${JSON.stringify(s.far)}`);
  assert.ok(s.dot.triangles <= 60 && s.dot.drawCalls === 1, `dot ${JSON.stringify(s.dot)}`);
});

test('a Fleet gore maps once onto every gore (the same livery uv at every gore), clamped crown -> mouth; crown and skirt inside their atlas rects', () => {
  const L = atlasFor('balloon');
  for (const lv of LEVELS) for (const gores of [12, 16, 24]) {
    const b = buildSkein({ levels: [lv], level: lv, gores }), env = b.levels[lv].group.getObjectByName('envelope');
    const g = env ? env.geometry : null;
    if (!g) { assert.equal(lv !== 'high', true); continue; }   // (merged at medium and low: checked through the high level)
    const luv = g.attributes.liveryUv, per = luv.count / gores, ref = [];
    for (let i = 0; i < per; i++) ref.push([luv.getX(i), luv.getY(i)]);
    for (let k = 1; k < gores; k++) for (let i = 0; i < per; i++) assert.ok(Math.abs(luv.getX(k * per + i) - ref[i][0]) < 1e-6 && Math.abs(luv.getY(k * per + i) - ref[i][1]) < 1e-6, `${lv} ${gores}: gore ${k} differs`);
    const gx = ref.map((r) => r[0]), gy = ref.map((r) => r[1]), R = L.gore;
    assert.ok(Math.abs(Math.min(...gx) - R.x / L.W) < 1e-6 && Math.abs(Math.max(...gx) - (R.x + R.w) / L.W) < 1e-6, 'one full gore width');
    assert.ok(Math.abs(Math.min(...gy) - R.y / L.H) < 1e-6 && Math.abs(Math.max(...gy) - (R.y + R.h) / L.H) < 1e-6, 'V 0 at the crown .. 1 at the mouth');
  }
});

test('rigging: every cable runs from the mouth to the burner frame; the uprights join the basket rim to the frame; the burner hangs under the mouth', () => {
  for (const lv of LEVELS) {
    const b = buildSkein({ levels: [lv], level: lv }), g = b.levels[lv].group, cables = g.getObjectByName('cables');
    const p = cables.geometry.attributes.position, f = BURNER.frame / 2, r0 = profileAt(0).r;
    for (let i = 0; i < p.count; i += 2) {
      const top = V().fromBufferAttribute(p, i), bot = V().fromBufferAttribute(p, i + 1);
      assert.ok(Math.abs(top.y - MOUTH_Y) < 1e-6 && Math.abs(Math.hypot(top.x, top.z) - r0) < 0.05, 'cable top on the mouth ring');
      assert.ok(Math.abs(Math.abs(bot.x) - f) < 1e-6 && Math.abs(Math.abs(bot.z) - f) < 1e-6 && bot.y > BURNER.y && bot.y < BURNER.y + 0.4, 'cable foot on a frame corner');
    }
    const ups = []; g.traverse((o) => { if (o.isMesh && o.name === 'upright') ups.push(o); });
    if (lv === 'high') assert.equal(ups.length, 4);
  }
});

test('people stand or sit inside the basket walls, below the burner, at every crew size; pilot: false hides the pilot and keeps the basket; seatMount on the basket floor', () => {
  const b = buildSkein({ levels: ['high'], level: 'high' }), g = b.levels.high.group;
  for (const pose of ['standing', 'seated']) for (const crew of [0, 1, 2, 3]) {
    b.update({ crew, pose, instant: true }, 0); g.updateWorldMatrix(true, true);
    const ppl = b.levels.high.people.filter((q) => shown(q));
    assert.equal(ppl.length, crew + 1, `${pose} ${crew}: pilot and passengers`);
    for (const q of ppl) {
      const box = new THREE.Box3().setFromObject(q);
      assert.ok(box.min.x > -BASKET.w / 2 + 0.03 && box.max.x < BASKET.w / 2 - 0.03 && box.min.z > -BASKET.d / 2 + 0.03 && box.max.z < BASKET.d / 2 - 0.03, `${pose} ${crew}: ${q.name} outside the walls ${JSON.stringify(box)}`);
      assert.ok(box.max.y < BURNER.y - 0.2 && box.min.y >= BASKET.floor - 0.001, `${pose}: ${q.name} height`);
    }
  }
  // people don't overlap each other or the propane cylinders (round figures: torso radius PERSON_R; cylinders with covers)
  for (let i = 0; i < PEOPLE_SPOTS.length; i++) {
    for (let j = i + 1; j < PEOPLE_SPOTS.length; j++) assert.ok(Math.hypot(PEOPLE_SPOTS[i][0] - PEOPLE_SPOTS[j][0], PEOPLE_SPOTS[i][1] - PEOPLE_SPOTS[j][1]) >= 2 * PERSON_R, `people ${i} and ${j} overlap`);
    for (const [x, z] of TANK_SPOTS) assert.ok(Math.hypot(PEOPLE_SPOTS[i][0] - x, PEOPLE_SPOTS[i][1] - z) >= PERSON_R + TANK.r + TANK.cover, `person ${i} in a cylinder`);
  }
  const nb = buildSkein({ pilot: false, crew: 0, levels: ['high'], level: 'high' }); nb.update({ instant: true }, 0);
  assert.equal(nb.levels.high.people.filter((q) => shown(q)).length, 0);
  assert.ok(Math.abs(nb.seatMount.getWorldPosition(V()).y - BASKET.floor) < 1e-6);
  assert.ok(shown(nb.levels.high.group.getObjectByName('basket-walls')));
  nb.setPilot(true); assert.equal(nb.levels.high.people.filter((q) => shown(q)).length, 1);
});

test('burner, vents and lights: flames grow with the burner, the envelope glows, pilot lights go out, the parachute lifts, a turning vent opens, the strobe flashes', () => {
  const b = buildSkein({ levels: ['high'], level: 'high' }), L = b.levels.high;
  b.update({ burner: 0, instant: true }, 0); assert.ok(!L.flames[0].visible);
  b.update({ burner: 1, instant: true }, 0); assert.ok(L.flames[0].visible && L.flames[0].scale.y > 2, 'flame up to ~2.6 m');
  assert.ok(b.view.glow > 0.9);
  b.update({ pilotLight: false, instant: true }, 0); let pl = 0; L.group.traverse((o) => { if (o.name === 'pilot-light' && o.visible) pl++; }); assert.equal(pl, 0);
  b.update({ vent: 1, instant: true }, 0); assert.ok(profileAt(1).y - L.parts.vent.position.y > 0.9, 'parachute drawn down');
  b.update({ turn: 1, instant: true }, 0); assert.ok(L.parts.turnVents[1].open > 0.9 && L.parts.turnVents[1].flap.visible && !L.parts.turnVents[0].flap.visible, 'right turning vent open');
  let on = 0, off = 0; for (let i = 0; i < 120; i++) { b.update({ lights: { strobe: true }, blink: true }, 1 / 30); b.view.lit.strobe ? on++ : off++; }
  assert.ok(on > 0 && off > on);
  b.update({ yaw: 90, instant: true }, 0); assert.ok(Math.abs(b.lod.rotation.y + Math.PI / 2) < 1e-9, 'yaw turns the whole balloon');
});

test('the envelope stays above the mouth and inside its width; the registration reads on two opposite sides', () => {
  const p = V();
  for (let t = 0; t <= 1; t += 0.05) { envelopePoint(3, 0.5, t, 16, p); assert.ok(p.y >= MOUTH_Y - 1e-9 && p.y <= TOP_Y + 1e-9 && Math.hypot(p.x, p.z) <= ENVELOPE.maxR * 1.03); }
  const b = buildSkein({ registration: 'N47AW', levels: ['high'], level: 'high' }); b.update({ instant: true }, 0);
  const marks = []; b.levels.high.group.traverse((o) => { if (o.name === 'registration') marks.push(o); });
  assert.equal(marks.length, 2); assert.ok(marks.every((m) => m.visible));
  const c = marks.map((m) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox.getCenter(V()); });
  assert.ok(c[0].x * c[1].x + c[0].z * c[1].z < 0, 'opposite sides');
});

// 0.8.2: Lewis: 'pressing down to open the parachute vent just fires off the burner', and during a G descent 'Space
// doesn't affect descent and down does not increase descent'. The vent spills heat (sink faster), the burner heats
// (climb / arrest a sink), and either one hands control back from the autopilot.
const fly = (sim, ap, keys, secs, dt = 0.1, log) => {
  let t = ap.t || 0, burned = 0;
  for (let i = 0; i < secs / dt; i++, t += dt) {
    const p = pilotBalloon(sim, { ...ap, t }, keys); ap.auto = p.auto; if (p.input.burner > 0) burned += dt;
    sim = stepFlight(sim, p.input, dt); if (log && i % Math.round(1 / dt) === 0) log.push(sim.vs);
  }
  return { sim, burned, auto: ap.auto };
};
const cruiseAt60 = () => fly(restFlight(), { auto: true, target: 60 }, {}, 300).sim;
test('controls (0.8.2): the vent held for 10 s sinks faster every second and never fires the burner; it takes over from the autopilot', () => {
  const s0 = cruiseAt60(), log = [];
  const r = fly(s0, { auto: true, target: 60 }, { vent: 1 }, 10, 0.1, log);
  assert.equal(r.burned, 0, 'the burner never fires while the vent is pulled');
  assert.equal(r.auto, false, 'manual control');
  for (let i = 2; i < log.length; i++) assert.ok(log[i] < log[i - 1], `vs keeps falling: ${log.map((v) => v.toFixed(2)).join(' ')}`);
  assert.ok(r.sim.vs < s0.vs - 2 && r.sim.vs < -2, `vent 10 s: ${s0.vs.toFixed(2)} -> ${r.sim.vs.toFixed(2)} m/s`);
  console.log(`# vent 10 s from cruise: vs ${s0.vs.toFixed(2)} -> ${r.sim.vs.toFixed(2)} m/s (burner ${r.burned} s)`);
});
test('controls (0.8.2): during a G descent the burner arrests the sink and climbs; the vent sinks faster than the autopilot alone', () => {
  const d = fly(cruiseAt60(), { auto: true, target: 0 }, {}, 25).sim;
  assert.ok(d.vs < -0.5, `G descent: ${d.vs.toFixed(2)} m/s`);
  const burn = fly(d, { auto: true, target: 0 }, { burner: 1 }, 10), alone = fly(d, { auto: true, target: 0 }, {}, 10), vent = fly(d, { auto: true, target: 0 }, { vent: 1 }, 10);
  assert.equal(burn.auto, false, 'Space takes over from the autopilot');
  assert.ok(burn.sim.vs > d.vs + 2 && burn.sim.vs > 0, `burner 10 s in a descent: ${d.vs.toFixed(2)} -> ${burn.sim.vs.toFixed(2)} m/s`);
  assert.ok(vent.sim.vs < alone.sim.vs - 1.5, `vent ${vent.sim.vs.toFixed(2)} vs autopilot alone ${alone.sim.vs.toFixed(2)} m/s`);
  assert.equal(alone.auto, true, 'no key: the autopilot keeps flying');
  assert.equal(flightPhase(burn.sim, 0, true), 'climbing', 'the readout says climbing, not descending');
  console.log(`# G descent ${d.vs.toFixed(2)} m/s; +burner 10 s ${burn.sim.vs.toFixed(2)}; +vent 10 s ${vent.sim.vs.toFixed(2)}; autopilot alone ${alone.sim.vs.toFixed(2)}`);
  // the turning vents only yaw: the autopilot stays on
  assert.equal(pilotBalloon(d, { auto: true, target: 0 }, { turn: 1 }).auto, true);
});

// 0.9.1: Lewis's look review. Real sizes (20 US gallon cylinders, a 4-person basket), the floor inside the walls with
// nothing overlapping, a floor seen from below, lights to scale with no glow sprites, per-part PBR, the parachute vent
// opening a ring, turning-vent flaps, the optional basket door and no sand ballast.
const levelOf = (lv, o = {}) => { const b = buildSkein({ levels: [lv], level: lv, ...o }); b.update({ instant: true }, 0); b.levels[lv].group.updateWorldMatrix(true, true); return b; };
const named = (g, re) => { const out = []; g.traverse((o) => { if (o.isMesh && re.test(o.name)) out.push(o); }); return out; };
test('basket floor: inset inside the walls on every level, 0 triangles overlapping the walls (also with the door)', () => {
  const fb = floorBox();
  assert.ok(fb.max[0] <= BASKET.w / 2 - BASKET.wall - 0.002 && fb.max[2] <= BASKET.d / 2 - BASKET.wall - 0.002, `floor inset ${JSON.stringify(fb)}`);
  for (const [lv, o] of [['high', {}], ['medium', {}], ['low', {}], ['high', { basketDoor: true }]]) {
    const g = levelOf(lv, o).levels[lv].group, floor = trianglesOf(named(g, /^basket-floor$/)), walls = trianglesOf(named(g, /^basket-(walls|wickerIn)$/));
    assert.ok(floor.length >= 12 && walls.length > 40, `${lv}: ${floor.length} floor / ${walls.length} wall triangles`);
    const bad = overlappingTriangles(floor, walls);
    assert.equal(bad, 0, `${lv} ${JSON.stringify(o)}: ${bad} floor triangles touch or cross the walls`);
  }
});
test('from below: rays straight up under the basket all hit its floor or skids first (the floor exists from below)', () => {
  const g = levelOf('high').levels.high.group, ray = new THREE.Raycaster(), solid = named(g, /^basket-|^merged-skid|^basket-skid/);
  let hit = 0, total = 0, floorHits = 0;
  for (let x = -0.6; x <= 0.6; x += 0.1) for (let z = -0.45; z <= 0.45; z += 0.1) {
    ray.set(V(x, -1, z), V(0, 1, 0)); const h = ray.intersectObjects(solid, false)[0]; total++;
    if (h && h.point.y <= BASKET.floor + 1e-6) hit++; if (h && h.object.name === 'basket-floor') floorHits++;
  }
  assert.equal(hit, total, `${hit}/${total} rays hit the basket bottom`); assert.ok(floorHits > total / 2, `${floorHits} hit the floor's underside`);
  console.log(`# from below: ${hit}/${total} rays hit the basket bottom, ${floorHits} the floor`);
});
test('propane cylinders: 20 US gallon size (about 30 cm x 78 cm), on the floor, inside the walls, each with a valve, gauge and a hose to the burner', () => {
  const g = levelOf('high').levels.high.group, tanks = named(g, /fuel-tank/), hoses = named(g, /^fuel-hose$/);
  const box = new THREE.Box3().setFromObject(tanks[0]), size = box.getSize(V());
  // (merged: four cylinders in one mesh; measure one from the shape constants and the merged extent)
  assert.ok(TANK.r * 2 >= 0.29 && TANK.r * 2 <= 0.32 && TANK.h >= 0.74 && TANK.h <= 0.82, 'cylinder size');
  assert.ok(Math.abs(box.min.y - BASKET.floor) < 1e-6 && Math.abs(size.y - TANK.h) < 0.002, `on the floor, ${size.y.toFixed(3)} m tall`);
  assert.ok(box.max.x <= BASKET.w / 2 - BASKET.wall && box.max.z <= BASKET.d / 2 - BASKET.wall, 'inside the walls');
  assert.equal(hoses.length, 4);
  for (const [i, h] of hoses.entries()) {
    const p = h.geometry.attributes.position, a = V().fromBufferAttribute(p, 0), b = V().fromBufferAttribute(p, p.count - 1), [x, z] = TANK_SPOTS[i];
    assert.ok(Math.hypot(a.x - x, a.z - z) < 0.1 && Math.abs(a.y - (BASKET.floor + TANK.h + 0.05)) < 0.03, `hose ${i} starts at its valve`);
    assert.ok(Math.abs(Math.abs(b.x) - BURNER.x) < 0.03 && Math.abs(b.y - BURNER.y) < 0.03, `hose ${i} ends at a burner`);
  }
  console.log(`# cylinders ${(TANK.r * 2 * 100).toFixed(1)} cm x ${(TANK.h * 100).toFixed(0)} cm (measured ${(size.y * 100).toFixed(1)} cm tall)`);
});
test('lights to scale, no glow sprites; per-part PBR; no sand ballast', () => {
  for (const lv of LEVELS) { let sprites = 0; levelOf(lv).levels[lv].group.traverse((o) => { if (o.isSprite) sprites++; }); assert.equal(sprites, 0, `${lv}: no glow sprites`); }
  const L = levelOf('high').levels.high, s = new THREE.Box3().setFromObject(L.parts.strobe).getSize(V()), pk = new THREE.Box3().setFromObject(L.parts.pack).getSize(V());
  assert.ok(Math.max(s.x, s.z) <= 0.04, `strobe lens ${(s.x * 100).toFixed(1)} cm`); assert.ok(Math.max(pk.x, pk.y, pk.z) <= 0.2, 'instrument pack');
  const M = L.materials;
  assert.ok(M.envelope.isMeshPhysicalMaterial && M.envelope.metalness === 0 && M.envelope.sheen > 0 && M.envelope.normalMap && M.envelope.roughnessMap, 'rip-stop nylon');
  const off = { ...M.envelope }; L.setDetail(false); assert.ok(M.envelope.roughness >= 0.5 && M.envelope.roughness <= 0.6 && !M.envelope.normalMap, 'flat nylon roughness 0.5-0.6'); L.setDetail(true); assert.ok(M.envelope.normalMap === off.normalMap);
  assert.ok(M.envelope.normalMap.repeat.x === 16, 'one fabric tile per gore');
  for (const k of ['steel', 'coil', 'alu', 'brass']) assert.ok(M[k].metalness === 1 && M[k].envMap, `${k} is metal`);
  for (const k of ['basket', 'rim', 'leather', 'rope', 'skirt', 'cover', 'hose']) assert.equal(M[k].metalness, 0, `${k} is not metal`);
  assert.ok(M.basket.normalMap && M.basket.roughnessMap && M.basket.map, 'wicker maps');
  let sand = 0; L.group.traverse((o) => { if (/sand|ballast/i.test(o.name)) sand++; }); assert.equal(sand, 0, 'modern balloons carry no sand');
});
test('parachute vent: at rest wider than the hole (sealed); pulled, its edge comes inside the vent ring and drops, opening a ring', () => {
  const b = levelOf('high'), L = b.levels.high, ventTop = profileAt(1).y;
  assert.ok(PARACHUTE.r > ENVELOPE.ventR + 0.2, 'overlaps the vent hole at rest');
  b.update({ vent: 1, instant: true }, 0);
  const s = L.parts.vent.scale.x, edge = PARACHUTE.r * s;
  assert.ok(edge < ENVELOPE.ventR - 0.1, `open: edge ${edge.toFixed(2)} m inside the ${ENVELOPE.ventR} m hole`);
  assert.ok(ventTop - L.parts.vent.position.y > 1, `drawn down ${(ventTop - L.parts.vent.position.y).toFixed(2)} m`);
  console.log(`# parachute open: edge ${edge.toFixed(2)} m (hole ${ENVELOPE.ventR} m), down ${(ventTop - L.parts.vent.position.y).toFixed(2)} m`);
  // turning vent: the flap stands out from the envelope
  b.update({ vent: 0, turn: -1, instant: true }, 0);
  const v = L.parts.turnVents[0], p = v.flap.geometry.attributes.position, P = v.P[4], N = v.N[4], free = V().fromBufferAttribute(p, 8);
  const out = free.clone().sub(P).dot(N);
  assert.ok(out > TURN_VENT.w * 0.8, `left flap ${out.toFixed(2)} m out`);
  b.update({ turn: 0, instant: true }, 0); assert.ok(!v.flap.visible && !v.slot.visible, 'shut: nothing shows');
  console.log(`# turning vent flap ${out.toFixed(2)} m out`);
});
test('basketDoor: off by default (toe holes only); on adds a framed door with hinges and a latch', () => {
  const plain = levelOf('high'), door = levelOf('high', { basketDoor: true });
  const tags = (b) => new Set(b.levels.high.parts.boxes.map((x) => x.tag));
  assert.ok(tags(plain).has('toe-hole') && !tags(plain).has('door'));
  assert.ok(tags(door).has('door') && tags(door).has('door-hinge') && tags(door).has('door-latch'));
  assert.equal(plain.basketDoor, false); assert.equal(door.basketDoor, true);
});
