// Doily 0.9.4: the pilot shows through the dome. Live, the dome looked EMPTY from outside: the pilot sat on the cabin
// floor, 1.9 m under the dome's rim. Now the pilot sits on a raised flight deck in the dome. Checked with the real
// geometry: rays from the demo's 3/4 camera reach the pilot's head and antenna balls (nothing opaque in front, the
// glass aside), for the placeholder and for the Saucer Academy alien's measured sit pose (avioweave-people 0.1.0);
// the placeholder clears the console and deck; the deck pedestal is a walk solid; the pilot seat is reached by its
// ladder spot and you stand up on the cabin floor again. (The real alien's skinned clearance over the sit + idle loop
// is checked in test/browser-doily.mjs, where the GLB loads.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import * as THREE from 'three';
import { buildDoily } from '../src/index.js';
import { CABIN, DOME, DECK, PILOT_SEAT, CONSOLE, SEATS, inConsole, walkSpaceDef } from '../src/models/doily/shape.js';
import { makeSpace, newWalker, stepWalker, sit, stand } from '../src/common/walk/walk.js';

// the demo's views (demo/main.js VIEW_SPOTS.doily), target + orbit
const VIEWS = { quarter: { target: [0, 3.0, 0], az: -2.45, el: 0.22, dist: 30 }, dome: { target: [0, 5.0, 0], az: -2.4, el: 0.42, dist: 9.5 } };
const camAt = ({ target: [x, y, z], az, el, dist }) => new THREE.Vector3(x + dist * Math.cos(el) * Math.sin(az), y + dist * Math.sin(el), z + dist * Math.cos(el) * Math.cos(az));
// the Saucer Academy alien in its sit clip (measured from academy-alien-medium.glb, seat contact on the origin, +Z
// forward): head from the neck (0.27 m) to the top (0.74 m), about 0.2 m round, antenna balls at +-0.18, 0.82
export const ALIEN_SIT = {
  head: (() => { const p = []; for (let y = 0.34; y <= 0.72; y += 0.06) for (let x = -0.16; x <= 0.161; x += 0.08) p.push([x, y, 0.12]); return p; })(),
  antennae: [[0.182, 0.816, 0.007], [-0.182, 0.815, 0.014]],
};

function occluders(d) {
  const g = d.levels.high.group, list = []; g.updateMatrixWorld(true);
  const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  g.traverse((o) => {
    if (!o.isMesh || !shown(o) || o.userData.dot) return;
    const m = [].concat(o.material)[0];
    if (/dome-glass|^pilot|marquee/.test(o.name) || m.transparent || m.blending === THREE.AdditiveBlending) return;
    list.push(o);
  });
  return list;
}
/** How many of the points (world) a camera sees: nothing opaque between the camera and the point. */
function seen(cam, pts, list) {
  const rc = new THREE.Raycaster(); let n = 0;
  for (const p of pts) {
    const dir = p.clone().sub(cam), len = dir.length(); rc.set(cam, dir.normalize()); rc.far = len - 0.02;
    if (!rc.intersectObjects(list, false).length) n++;
  }
  return n;
}
const atSeat = (d, local) => local.map(([x, y, z]) => d.seatMount.localToWorld(new THREE.Vector3(-x, y, -z)));   // (a +Z-facing character turned to face the seat's -Z)

test('the pilot shows through the dome from the demo\'s 3/4 view: head and antenna balls, placeholder and Academy alien', () => {
  const d = buildDoily({ level: 'high', levels: ['high'] }); d.update({ instant: true }, 0);
  const list = occluders(d);
  for (const [name, v] of Object.entries(VIEWS)) {
    const cam = camAt(v);
    const head = seen(cam, atSeat(d, ALIEN_SIT.head), list), ant = seen(cam, atSeat(d, ALIEN_SIT.antennae), list);
    assert.ok(head >= ALIEN_SIT.head.length * 0.9, `${name}: Academy alien head points seen ${head}/${ALIEN_SIT.head.length}`);
    assert.equal(ant, 2, `${name}: both antenna balls seen`);
    // the placeholder's own head and antenna balls (its meshes, in place)
    const fig = d.levels.high.pilotFigure, pts = [];
    fig.traverse((o) => { if (o.isMesh && /pilot-(head|antenna-ball)/.test(o.name)) pts.push(o.getWorldPosition(new THREE.Vector3())); });
    assert.equal(seen(cam, pts, list), pts.length, `${name}: placeholder head and antenna balls seen`);
    console.log(`${name}: alien head ${head}/${ALIEN_SIT.head.length}, antennae ${ant}/2, placeholder ${pts.length}/${pts.length}`);
  }
});

test('head room in the dome: the alien\'s antennae and the placeholder stay under the glass; the deck is under the collar', () => {
  const d = buildDoily({ level: 'high', levels: ['high'] }); d.update({ instant: true }, 0);
  const c = new THREE.Vector3(0, DOME.centerY, 0), clear = (p) => DOME.sphereR - p.distanceTo(c);
  for (const p of atSeat(d, ALIEN_SIT.antennae)) assert.ok(clear(p) > 0.3, `antenna ball ${clear(p).toFixed(2)} m under the glass`);
  const b = new THREE.Box3().setFromObject(d.levels.high.pilotFigure);
  for (const x of [b.min.x, b.max.x]) for (const z of [b.min.z, b.max.z]) assert.ok(clear(new THREE.Vector3(x, b.max.y, z)) > 0.1, 'placeholder (its whole box) under the glass');
  assert.ok(Math.hypot(DECK.x, DECK.z) + DECK.r < CABIN.collarR - 0.1, 'deck inside the collar');
  assert.ok(DECK.y - DECK.thick - CABIN.floor >= 1.78, `walk under the deck edge: ${(DECK.y - DECK.thick - CABIN.floor).toFixed(2)} m`);
  assert.ok(Math.abs(SEATS[0].at[1] - (DECK.y + PILOT_SEAT.h)) < 1e-9);
});

test('placeholder pilot: nothing in the console, nothing through the deck, boots on or over the deck', () => {
  const d = buildDoily({ level: 'high', levels: ['high'] }); d.update({ instant: true }, 0);
  d.levels.high.group.updateMatrixWorld(true);
  const fig = d.levels.high.pilotFigure, saucer = d.levels.high.saucer, v = new THREE.Vector3(), inv = new THREE.Matrix4().copy(saucer.matrixWorld).invert();
  let inside = 0, below = 0, minY = Infinity, n = 0;
  fig.traverse((o) => {
    if (!o.isMesh) return; const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv); n++; if (inConsole(v.x, v.y, v.z)) inside++; if (v.y < DECK.y - 0.005) below++; minY = Math.min(minY, v.y); }
  });
  console.log(`placeholder: ${n} points, ${inside} in the console, ${below} under the deck, lowest ${(minY - DECK.y).toFixed(3)} m over the deck`);
  assert.equal(inside, 0); assert.equal(below, 0);
});

test('walk (0.12.0): the pedestal is a solid (its door open lets you in); the pilot seat is taken from the deck and you stand up on the deck', () => {
  const sp = makeSpace(walkSpaceDef({ ramp: 0, ground: true, engineDoor: 0 }));
  let w = newWalker('me', { position: [0.55, CABIN.floor, -2.7], yaw: 180 });
  for (let i = 0; i < 120; i++) w = stepWalker(sp, w, { forward: 1 }, 1 / 30);
  assert.ok(w.position[2] < DECK.z - DECK.column + 0.05 && w.position[2] > -2.6, `stopped by the pedestal at z ${w.position[2].toFixed(2)}`);
  const s0 = SEATS[0], r = sit(sp, [newWalker('p', { position: [s0.standAt[0], DECK.y, s0.standAt[1]] })], 'p');
  assert.equal(r.seat, 'pilot'); assert.ok(Math.abs(r.walkers[0].position[1] - s0.at[1]) < 1e-9);
  const u = stand(sp, r.walkers, 'p'); assert.ok(u.stood); assert.equal(u.walkers[0].position[1], DECK.y);
  assert.ok(CONSOLE.top < s0.at[1] + 0.25, 'the console stays below the pilot\'s chin');
});
