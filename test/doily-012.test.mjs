// Doily 0.12.0 (Lewis's review, release 2: the inside and boarding): the belly airstair, the spiral stair round the
// wide pedestal up to the railed deck, the engine room, the rooms round the ring, the portholes, the ceiling lights,
// the decor, the inside built only when the camera is inside, the cabin radio (silent placeholder, lazy loading), and
// a full walk: board by the airstair, climb to the deck, sit as pilot, enter every room, leave.
import './helpers/fake-document.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDoily } from '../src/index.js';
import { RAMP, CABIN, DECK, STAIR, STAIR_TOP, SEATS, ENGINE_DOOR, walkSpaceDef, rampFootZ, rampToModel, stairTread, aroundDeck, eyeLimit, lowerY, DOME } from '../src/models/doily/shape.js';
import { ROOMS, RING_ROOMS, ROOM_SPOTS, FURNITURE, PORTHOLES, CEILING_LIGHTS, RADIO_STATIONS, roomAt, furnitureSolids, stallCow, cleanDays, atAz } from '../src/models/doily/rooms.js';
import { DEFAULT_SOUVENIRS, cleanSouvenirs } from '../src/models/doily/souvenirs.js';
import { makeSpace, newWalker, stepWalker, standAt, sit, stand } from '../src/common/walk/walk.js';
import { createCabinRadio, HELD_CLIPS, playableClips, pickClip, playSeconds, shuffled, stationsOf } from '../demo/radio.js';
import { SOUVENIRS as REGIONAL } from '../demo/regional/souvenirs.js';

const deg = (r) => (r * 180) / Math.PI;
const spaceOf = (o = {}) => makeSpace(walkSpaceDef({ ramp: 0, ground: true, engineDoor: 1, extra: furnitureSolids(), ...o }));

test('airstair: about 32 degrees, thirteen even steps, long enough to walk down upright, folds flush', () => {
  assert.ok(deg(RAMP.angle) >= 30 && deg(RAMP.angle) <= 35, `angle ${deg(RAMP.angle).toFixed(1)}`);
  const sp = spaceOf({ ramp: 1 }), steps = sp.floors.filter((f) => f.id.startsWith('ramp')).sort((a, b) => b.y - a.y);
  assert.equal(steps.length, RAMP.steps);
  const ys = [CABIN.floor, ...steps.map((f) => f.y)];
  for (let k = 1; k < ys.length; k++) { const rise = ys[k - 1] - ys[k]; assert.ok(rise > 0.15 && rise < 0.2, `rise ${rise.toFixed(3)}`); }
  const going = (RAMP.length * Math.cos(RAMP.angle)) / RAMP.steps; assert.ok(going > 0.26 && going < 0.32, `going ${going.toFixed(3)}`);
  // the head clears the hull everywhere on the stair until it is up through the opening
  for (let a = rampFootZ(); a < RAMP.z0; a += 0.05) { const [x, z] = rampToModel(a), y = CABIN.floor - (RAMP.z1 - a) * Math.tan(RAMP.angle); assert.ok(y + 1.75 <= lowerY(Math.hypot(x, z)) + 0.02, `a ${a.toFixed(2)}: head ${(y + 1.75).toFixed(2)}`); }
  // shut: the treads lie flat and flush; open: they are level; handrails up on both sides
  const d = buildDoily({ level: 'high', levels: ['high'] }), L = d.levels.high;
  d.update({ ramp: 0, instant: true }, 0);
  const T = L.parts.rampTreadMesh, q = (i) => { const m = new (L.group.matrix.constructor)(); T.tim.getMatrixAt(i, m); return m.elements; };
  assert.ok(Math.abs(q(0)[5] - 1) < 1e-6, 'shut: treads flat in the panel');
  assert.ok(!L.parts.rampRailL.userData.rail.visible, 'shut: handrails down in their channels');
  d.update({ ramp: 1, instant: true }, 0);
  const tilt = L.parts.ramp.rotation.x; assert.ok(Math.abs(tilt + RAMP.angle) < 1e-6);
  assert.ok(L.parts.rampRailL.userData.rail.visible && L.parts.rampRailR.userData.rail.visible, 'open: both handrails up');
  assert.ok(L.parts.rampRailL.userData.posts.scale.y > 0.7, 'open: handrail about 0.76 m over the treads');
});

test('spiral stair: near-flat treads round the wide pedestal, inside the dome collar where it is high; deck rails open only at the stair top', () => {
  assert.ok(DECK.column >= 0.75, 'a much wider pedestal (was 0.4 m)');
  assert.ok(STAIR.rise <= 0.16, `rise ${STAIR.rise.toFixed(3)}`); assert.ok(STAIR.going >= 0.35, `going on the walking line ${STAIR.going.toFixed(2)}`);
  assert.ok(STAIR.r1 - STAIR.r0 >= 0.55, 'treads wide enough to walk');
  for (let k = 0; k < STAIR.n - 1; k++) {
    const t = stairTread(k); if (t.y + 1.75 < CABIN.ceiling) continue;
    for (const ph of [t.phi0, t.phi1]) { const [x, z] = aroundDeck(STAIR.r0 + 0.3, ph); assert.ok(Math.hypot(x, z) < CABIN.collarR, `tread ${k} under the dome opening`); }
  }
  const sp = spaceOf(), rails = sp.solids.filter((b) => b.id.startsWith('deck-rail'));
  assert.ok(rails.length > 30, 'rails round the deck');
  for (const b of rails) { const c = [(b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2], ph = Math.atan2(c[0] - DECK.x, c[1] - DECK.z); assert.ok(!(ph > STAIR_TOP.phi0 && ph < STAIR_TOP.phi1), 'no rail in the stair-top opening'); }
  // the eye limit keeps a standing camera under the glass on the deck and under the ceiling elsewhere
  assert.ok(eyeLimit(0, -0.7) < DOME.topY && eyeLimit(3, 0) < CABIN.ceiling);
});

// ---- the walk test: a grid planner on the cabin floor (the walk system decides where you can stand), the stair by
// waypoints round its walking line
function plan(sp, from, to, y = CABIN.floor, cell = 0.1) {
  const key = (i, j) => `${i},${j}`, ok = new Map(), free = (i, j) => { const k = key(i, j); if (!ok.has(k)) { const h = standAt(sp, i * cell, j * cell, y); ok.set(k, h !== null && h <= y + 0.3); } return ok.get(k); };
  const s = [Math.round(from[0] / cell), Math.round(from[1] / cell)], g = [Math.round(to[0] / cell), Math.round(to[1] / cell)];
  const prev = new Map([[key(...s), null]]), q = [s];
  while (q.length) {
    const [i, j] = q.shift(); if (i === g[0] && j === g[1]) break;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const n = [i + di, j + dj], k = key(...n); if (prev.has(k) || Math.abs(n[0]) > 40 || Math.abs(n[1]) > 40 || !free(...n)) continue;
      if (di && dj && (!free(i + di, j) || !free(i, j + dj))) continue;
      prev.set(k, [i, j]); q.push(n);
    }
  }
  if (!prev.has(key(...g))) return null;
  const path = []; for (let c = g; c; c = prev.get(key(...c))) path.unshift([c[0] * cell, c[1] * cell]);
  return path;
}
function goTo(sp, w, target, tol = 0.12) {
  for (let i = 0; i < 400; i++) {
    const dx = target[0] - w.position[0], dz = target[1] - w.position[2]; if (Math.hypot(dx, dz) < tol) return w;
    w = stepWalker(sp, { ...w, yaw: deg(Math.atan2(dx, -dz)) }, { forward: 1 }, 1 / 30);
  }
  return w;
}
function walkPath(sp, w, path) { for (const p of path) w = goTo(sp, w, p, 0.09); return w; }

test('walk: board by the airstair, climb to the deck, sit as pilot, enter every room (and the engine room), leave', () => {
  const visited = new Set(), log = [];
  let sp = spaceOf({ ramp: 1 });
  // on the ground at the stair's foot, up the airstair into the cabin
  const [fx, fz] = rampToModel(rampFootZ() - 0.5);
  let w = newWalker('me', { position: [fx, 0, fz], yaw: 90 });
  w = goTo(sp, w, [RAMP.z1 + 0.3, RAMP.zc - 0.4]);
  assert.equal(w.position[1], CABIN.floor, `up the airstair into the cabin: ${w.position.map((v) => v.toFixed(2))}`);
  log.push('boarded');
  sp = spaceOf({ ramp: 0 });   // close the airstair behind you (the hatch is floor again)
  // to the stair's low end, then up round its walking line onto the deck
  const r = (STAIR.r0 + STAIR.r1) / 2, low = aroundDeck(r + 0.1, STAIR.phi0 - 0.5);
  const path0 = plan(sp, [w.position[0], w.position[2]], low); assert.ok(path0, 'a way across the cabin to the stair');
  w = walkPath(sp, w, path0);
  for (let ph = STAIR.phi0; ph <= STAIR.phi1; ph += 0.12) w = goTo(sp, w, aroundDeck(r, ph), 0.1);
  assert.ok(w.position[1] > DECK.y - 0.2, `climbed the stair: ${w.position.map((v) => v.toFixed(2))}`);
  w = goTo(sp, w, aroundDeck(DECK.r - 0.4, (STAIR_TOP.phi0 + STAIR_TOP.phi1) / 2));
  assert.equal(w.position[1], DECK.y, `stepped onto the deck: ${w.position.map((v) => v.toFixed(2))}`);
  assert.equal(roomAt(w.position[0], w.position[2], w.position[1]), 'cockpit'); visited.add('cockpit');
  // sit as pilot, stand up again
  w = goTo(sp, w, SEATS[0].standAt);
  let s = sit(sp, [w], 'me', 'pilot'); assert.equal(s.seat, 'pilot', 'sat in the pilot seat'); log.push('sat as pilot');
  const u = stand(sp, s.walkers, 'me'); assert.ok(u.stood); w = u.walkers[0]; assert.equal(w.position[1], DECK.y);
  // back down the stair
  w = goTo(sp, w, aroundDeck(r, STAIR.phi1));
  for (let ph = STAIR.phi1; ph >= STAIR.phi0 - 0.25; ph -= 0.12) w = goTo(sp, w, aroundDeck(r, ph), 0.1);
  w = goTo(sp, w, aroundDeck(r + 0.2, STAIR.phi0 - 0.45));
  assert.equal(w.position[1], CABIN.floor, `down the stair: ${w.position.map((v) => v.toFixed(2))}`);
  // every room round the ring, and the engine room through its door
  for (const id of [...RING_ROOMS, 'boarding', 'souvenirs', 'engine']) {
    const path = plan(sp, [w.position[0], w.position[2]], ROOM_SPOTS[id]);
    assert.ok(path, `a way to ${id}`);
    w = walkPath(sp, w, path);
    const at = roomAt(w.position[0], w.position[2], w.position[1]);
    assert.equal(at, id, `in ${id}: at ${w.position.map((v) => v.toFixed(2))} (${at})`);
    visited.add(id);
  }
  // the engine room's door shut keeps you out
  const shut = spaceOf({ engineDoor: 0 });
  assert.equal(plan(shut, ROOM_SPOTS.souvenirs, ROOM_SPOTS.engine), null, 'door shut: no way into the engine room');
  // leave: open the airstair, walk to its top and down to the ground
  sp = spaceOf({ ramp: 1 });
  const top = [RAMP.z1 + 0.3, RAMP.zc - 0.4];
  w = walkPath(sp, w, plan(sp, [w.position[0], w.position[2]], top));
  w = goTo(sp, { ...w }, rampToModel(RAMP.z1 - 0.3)); w = goTo(sp, w, rampToModel(rampFootZ() - 0.6));
  assert.equal(w.position[1], 0, `back on the ground: ${w.position.map((v) => v.toFixed(2))}`);
  for (const id of [...RING_ROOMS, 'engine', 'cockpit']) assert.ok(visited.has(id), id);
  console.log(`walk: ${[...visited].join(', ')}`);
});

test('rooms and decor as data: every ring room, furniture inside the wall and off the airstair, portholes, ceiling lights', () => {
  for (const id of RING_ROOMS) assert.ok(ROOMS.find((x) => x.id === id), id);
  for (const f of FURNITURE) {
    const a = (f.az * Math.PI) / 180, ux = Math.cos(a), uz = Math.sin(a), ox = Math.sin(a), oz = -Math.cos(a), [cx, cz] = atAz(f.az, f.r);
    for (const sw of [-1, 1]) for (const sd of [-1, 1]) {
      const x = cx + ux * sw * f.w / 2 + ox * sd * f.d / 2, z = cz + uz * sw * f.w / 2 + oz * sd * f.d / 2;
      assert.ok(Math.hypot(x, z) < CABIN.r - 0.02, `${f.id} inside the wall (${Math.hypot(x, z).toFixed(2)})`);
    }
  }
  const kinds = new Set(FURNITURE.map((f) => f.kind));
  for (const k of ['fridge', 'bunk', 'stall', 'storageShelf', 'broom', 'daysSign', 'lostFound', 'complaintBox', 'shredder', 'tipJar', 'lectern', 'artifactShelf', 'souvenirShelf', 'radio']) assert.ok(kinds.has(k), k);
  const cb = FURNITURE.find((f) => f.id === 'complaints'), sh = FURNITURE.find((f) => f.id === 'shredder');
  assert.equal(cb.az, sh.az, 'the complaint box straight above the shredder'); assert.ok(cb.y0 >= sh.h);
  assert.ok(PORTHOLES.az.length >= 12, `${PORTHOLES.az.length} portholes`);
  assert.equal(CEILING_LIGHTS.az.length, 10);
  const c = stallCow(); assert.equal(roomAt(c.at[0], c.at[2]), 'bovine', 'the stall keeps the cow in the bovine research station');
  assert.equal(cleanDays(-4), 0); assert.equal(cleanDays(12.4), 12); assert.equal(cleanDays('x'), 0); assert.equal(cleanDays(5000), 999);
  assert.equal(RADIO_STATIONS.length, 4); assert.deepEqual(RADIO_STATIONS.map((s) => s.id), ['smooth-jazz', 'hold', 'lofi-hold', 'aerobics-80s']);
});

test('souvenirs: the library default names no real place; the demo\'s regional file is separate and swappable; no brands', () => {
  const real = /front royal|shenandoah|skyline|warren|virginia|linden|riverton|browntown|bentonville/i;
  for (const it of DEFAULT_SOUVENIRS.items) assert.ok(!real.test(it.caption), it.caption);
  assert.ok(REGIONAL.items.length >= 6 && REGIONAL.items.some((it) => real.test(it.caption)), 'the demo passes its county set');
  const c = cleanSouvenirs({ items: [{ kind: 'zeppelin', caption: 'x'.repeat(60) }] });
  assert.equal(c.items[0].kind, 'photo'); assert.ok(c.items[0].caption.length <= 28);
  assert.deepEqual(cleanSouvenirs(null).items.length, DEFAULT_SOUVENIRS.items.length);
});

test('the inside is built only when the camera goes in; outside stays within the budgets; inside counts', () => {
  const d = buildDoily({ level: 'high', levels: ['high'] }), L = d.levels.high;
  const count = () => { let t = 0, n = 0; L.group.traverse((o) => { let v = true; for (let p = o; p; p = p.parent) if (!p.visible) v = false; if (o.isMesh && v) { n++; const g = o.geometry; t += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.count || 1); } }); return { triangles: Math.round(t), drawCalls: n }; };
  assert.equal(L.interior, null, 'nothing built outside');
  const out = count();
  d.update({ inside: true }, 0);
  assert.ok(L.interior && L.interior.group.visible && d.view.inside, 'built and shown inside');
  const inn = count();
  const I = L.interior;
  for (const k of ['lunch', 'check-engine', 'stall', 'tips', 'lost', 'complaints', 'shredder', 'crop-designs', 'binder-spine', 'tag-sock', 'artifacts-title', 'souvenir-title', 'grille']) assert.ok(I.atlas.cells[k], `label ${k}`);
  for (const k of ['lunch', 'core', 'checkEngine', 'dice', 'radio', 'lamps']) assert.ok(I.parts[k], `part ${k}`);
  assert.equal(I.parts.lamps.length, 10, 'ten recessed ceiling lights');
  assert.ok(L.group.getObjectByName('bumper-sticker'), 'the bumper sticker on the engine room door');
  assert.ok(L.parts.insideShell.visible && !L.parts.plainWall.visible, 'the porthole wall, the stair and the pedestal show inside');
  d.update({ inside: false }, 0);
  assert.ok(!L.interior.group.visible && !L.parts.insideShell.visible, 'hidden again outside');
  assert.deepEqual(count(), out, 'outside counts come back exactly');
  console.log(`outside ${JSON.stringify(out)}  inside ${JSON.stringify(inn)}`);
  // the full saucer's outside budgets (lodStats, the placeholder pilot)
  const s = buildDoily().lodStats();
  assert.ok(s.high.triangles <= 36000 && s.high.drawCalls <= 100, `high ${JSON.stringify(s.high)}`);
  assert.ok(s.medium.triangles <= 12000 && s.medium.drawCalls <= 60, `medium ${JSON.stringify(s.medium)}`);
  assert.ok(s.low.triangles <= 6000 && s.low.drawCalls <= 40, `low ${JSON.stringify(s.low)}`);
  // the cabin lights switch, the engine door swings, the sign's number is set
  d.update({ inside: true, cabinLights: false, engineDoor: 1, daysSinceAbduction: 42, instant: true }, 0);
  assert.equal(d.view.cabinLights, false); assert.ok(L.parts.engineDoor.rotation.y !== L.parts.engineDoor.userData.base); assert.equal(d.view.daysSinceAbduction, 42);
  assert.ok(!L.parts.cabinLight.visible, 'the cabin light off');
  assert.ok(d.cowStallMount, 'a mount for the cow in the stall');
  assert.ok(d.addWalker('visitor'), 'a walker can be added at the boarding spot (with the furniture in)');
});

test('cabin radio: nothing loads until it is on AND you are inside; one track at a time; held clips never play; silent without a pack', async () => {
  const fetched = [], files = { 'radio.json': { credit: 'x', playback: { loopsPerTrack: 2, minTrackSeconds: 100, crossfadeSeconds: 1.5 }, stations: [{ id: 'hold', name: 'Hold', tracks: [{ id: 'a', title: 'A', file: 'stations/hold/a.m4a', duration: 30 }, { id: 'b', title: 'B', file: 'stations/hold/b.m4a', duration: 60 }], voiceClips: { manifest: 'clips.json', base: 'clips/', gapSeconds: [20, 45], duckDb: -6 } }] } };
  const fetchFn = async (u) => { fetched.push(u); const k = u.replace('pack/', ''); return files[k] || u.endsWith('.m4a') ? { ok: true, json: async () => files[k] || { clips: [] }, arrayBuffer: async () => new ArrayBuffer(8) } : { ok: false, status: 404 }; };
  const node = () => ({ connect() {}, disconnect() {}, gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} } });
  const audio = { state: 'running', currentTime: 0, destination: {}, createGain: node, createBufferSource: () => ({ ...node(), start() {}, stop() {} }), decodeAudioData: async () => ({ duration: 30 }) };
  const radio = createCabinRadio({ base: 'pack/', fetchFn, audio });
  assert.equal(fetched.length, 0, 'nothing on page load');
  await radio.next(); assert.equal(fetched.length, 0, 'on but outside: nothing');
  await radio.setInside(true); await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(fetched.filter((u) => u.endsWith('.m4a')).length, 1, 'one track at a time');
  assert.ok(fetched.includes('pack/radio.json'));
  assert.ok(radio.status().on && radio.status().playing);
  await radio.setInside(false); assert.equal(radio.status().on, false, 'outside: it stops');
  radio.off();
  // pure parts
  assert.deepEqual(playableClips([{ id: 'w1-01', file: 'a' }, ...HELD_CLIPS.map((id) => ({ id, file: id }))]).map((c) => c.id), ['w1-01']);
  assert.deepEqual(HELD_CLIPS, ['w3-06', 'w6-11', 'w6-12', 'w6-16']);
  const cl = [{ id: 1 }, { id: 2 }]; for (let i = 0; i < 20; i++) assert.notEqual(pickClip(cl, cl[0]), cl[0]);
  assert.equal(playSeconds({ duration: 30 }, { loopsPerTrack: 2, minTrackSeconds: 100 }), 120);
  assert.equal(shuffled([1, 2, 3]).length, 3); assert.equal(stationsOf(null).length, 4);
  // no pack: silent, the dial says so
  const silent = createCabinRadio({ base: 'none/', fetchFn: async () => ({ ok: false, status: 404 }), audio });
  await silent.setInside(true); await silent.next();
  assert.ok(silent.status().on && silent.status().silent && !silent.status().playing);
});
