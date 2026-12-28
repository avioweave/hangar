// The walk system (0.8.0, src/common/walk/walk.js): floors, box collision, doors, seats, several walkers and JSON.
// Uses Darner's gondola as the space (src/models/darner/shape.js walkSpaceDef) plus a tiny made-up room.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSpace, setDoor, setFlag, newWalker, stepWalker, standAt, sit, stand, seatList, eyeOf, fromJSON, WALKER, floorAt } from '../src/common/walk/walk.js';
import { walkSpaceDef, GONDOLA, SEATS } from '../src/models/darner/shape.js';

const room = () => makeSpace({
  floors: [{ id: 'in', min: [-2, -2], max: [2, 2], y: 0 }, { id: 'hall', min: [2, -0.5], max: [5, 0.5], y: 0, requires: ['door:d'] }],
  doors: [{ id: 'd', min: [1.95, 0, -0.5], max: [2.05, 2, 0.5], open: 0 }],
  solids: [{ id: 'table', min: [-0.5, 0, -0.5], max: [0.5, 0.8, 0.5] }, { id: 'rug', min: [-2, 0, 1.5], max: [2, 0.02, 2] }],
  seats: [{ id: 'a', role: 'passenger', at: [-1.5, 0.45, -1.5], yaw: 0, standAt: [-1.0, -1.5] }, { id: 'b', role: 'pilot', at: [1.5, 0.45, -1.5], yaw: 0, standAt: [1.0, -1.5] }],
});
const walkFor = (space, w, input, seconds, others = [], dt = 1 / 30) => { for (let t = 0; t < seconds; t += dt) w = stepWalker(space, w, input, dt, others); return w; };

test('walls (the floor edge) stop a walker, and it slides along them', () => {
  const s = room();
  let w = newWalker('me', { position: [-1, 0, 0], yaw: 270 });   // facing -x
  w = walkFor(s, w, { forward: 1 }, 3);
  assert.ok(Math.abs(w.position[0] - (-2 + WALKER.radius)) < 0.05, `stopped at the wall: x ${w.position[0].toFixed(3)}`);
  const slid = walkFor(s, newWalker('me', { position: [-1.5, 0, 0.9], yaw: 315 }), { forward: 1 }, 2);
  assert.ok(slid.position[0] < -1.7 && slid.position[2] < 0.6, `slides along the wall: ${slid.position.map((x) => x.toFixed(2))}`);
});

test('boxes stop you; low ones (under a step) do not; a huge time step cannot jump a wall', () => {
  const s = room();
  const w = walkFor(s, newWalker('me', { position: [0, 0, -1.6], yaw: 180 }), { forward: 1 }, 2);   // toward +z, the table in the way
  assert.ok(w.position[2] <= -0.5 - WALKER.radius + 0.02, `table stops: z ${w.position[2].toFixed(3)}`);
  const rug = walkFor(s, newWalker('me', { position: [1.2, 0, 1.0], yaw: 180 }), { forward: 1 }, 0.5);
  assert.ok(rug.position[2] > 1.5, 'walks over the rug (2 cm)');
  const jump = stepWalker(s, newWalker('me', { position: [1.5, 0, -1.2] }), { forward: 0, strafe: 1 }, 10);
  assert.ok(jump.position[0] <= 2 - WALKER.radius + 1e-6, `no tunnelling: x ${jump.position[0]}`);
});

test('a shut door blocks; an open one lets you through to the floor behind it', () => {
  let s = room();
  const go = (sp) => walkFor(sp, newWalker('me', { position: [1.2, 0, 0], yaw: 90 }), { forward: 1 }, 3);
  assert.ok(go(s).position[0] < 2, 'shut');
  assert.ok(go(setDoor(s, 'd', 0.5)).position[0] < 2, 'half open is still in the way');
  assert.ok(go(setDoor(s, 'd', 1)).position[0] > 3, 'open: out in the hall');
});

test('seats: nearest free seat within reach, refused when far or taken, stand back up at the seat\'s spot; seatList shows who sits where', () => {
  const s = room();
  let ws = [newWalker('me', { position: [-1.0, 0, -1.3] }), newWalker('you', { position: [1.0, 0, -1.3] })];
  let r = sit(s, ws, 'me'); assert.equal(r.seat, 'a'); ws = r.walkers;
  const me = ws.find((w) => w.id === 'me'); assert.deepEqual(me.position, [-1.5, 0.45, -1.5]); assert.equal(me.seat, 'a');
  assert.equal(sit(s, ws, 'you', 'a').seat, null, 'taken');
  assert.deepEqual(seatList(s, ws).map((x) => [x.id, x.occupied]), [['a', 'me'], ['b', null]]);
  const far = sit(s, [newWalker('x', { position: [0, 0, 1.2] })], 'x'); assert.equal(far.seat, null, 'out of reach');
  // seated: turning works, walking doesn't
  const seated = stepWalker(s, me, { forward: 1, turn: 1 }, 1); assert.deepEqual(seated.position, me.position); assert.ok(seated.yaw > 90);
  r = stand(s, ws, 'me'); assert.equal(r.stood, true); assert.deepEqual(r.walkers.find((w) => w.id === 'me').position, [-1.0, 0, -1.5]);
  assert.equal(eyeOf(me).position[1], 0.45 + WALKER.seatedEye - 0.45); assert.equal(eyeOf(newWalker('q')).position[1], WALKER.eye);
});

test('several walkers: people block each other (no overlap), seated ones are inside their seat', () => {
  const s = room(), other = newWalker('o', { position: [0, 0, 1.0] });
  const w = walkFor(s, newWalker('me', { position: [-1.5, 0, 1.0], yaw: 90 }), { forward: 1 }, 3, [other]);
  assert.ok(Math.hypot(w.position[0] - 0, w.position[2] - 1.0) >= 2 * WALKER.radius - 1e-6, `kept apart: ${w.position}`);
  assert.equal(standAt(s, 0, 1.0, 0, [other], 'me'), null); assert.equal(standAt(s, 0, 1.0, 0, [other], 'o'), 0, 'you never block yourself');
});

test('walkers and spaces are plain JSON: a round trip changes nothing; garbage throws', () => {
  const w = { ...newWalker('me', { position: [1, 2, 3], yaw: 45, pitch: -10 }), seat: 'p1' };
  assert.deepEqual(fromJSON(JSON.stringify(w)), w);
  assert.deepEqual(makeSpace(JSON.parse(JSON.stringify(room()))), room());
  for (const bad of ['{}', '[]', 'null', '{"id": 3}']) assert.throws(() => fromJSON(bad));
  assert.doesNotThrow(() => makeSpace({ floors: 'x', solids: [null, 3], doors: [{}], seats: [{ role: 'boss' }] }));
  const w0 = newWalker('me'); stepWalker(room(), w0, { forward: 1 }, 1); assert.deepEqual(w0.position, [0, 0, 0], 'the old walker is untouched');
});

test('Darner\'s gondola: walk from the door aisle to the panel, sit in every seat, leave by the door only when parked with it open', () => {
  let s = makeSpace(walkSpaceDef({ door: 0, ground: true }));
  const start = [0, GONDOLA.floor, 2.0];
  // forward up the aisle: stopped by the panel / crew seats, not by the walls
  const fwd = walkFor(s, newWalker('me', { position: start, yaw: 0 }), { forward: 1 }, 8);
  assert.ok(fwd.position[2] < -2.3 && Math.abs(fwd.position[0]) < 0.1, `up the aisle to ${fwd.position.map((x) => x.toFixed(2))}`);
  for (const seat of SEATS) {
    const at = [seat.standAt[0], GONDOLA.floor, seat.standAt[1]];
    assert.notEqual(standAt(s, at[0], at[2], at[1], [], 'me'), null, `${seat.id}: its stand-up spot is free floor`);
    assert.equal(sit(s, [newWalker('me', { position: at })], 'me').seat, seat.id, `${seat.id}: sits`);
  }
  const out = (sp) => walkFor(sp, newWalker('me', { position: start, yaw: 90 }), { forward: 1 }, 4);
  assert.ok(out(s).position[0] < GONDOLA.inner, 'door shut: stays in');
  s = setDoor(s, 'main', 1);
  const o = out(s);
  assert.ok(o.position[0] > GONDOLA.halfW + 0.6 && o.position[1] === 0, `door open, parked: out on the ground ${o.position.map((x) => x.toFixed(2))}`);
  assert.ok(out(setFlag(s, 'ground', false)).position[0] < GONDOLA.halfW + 0.1, 'flying: the door opens on air, nobody steps out');
  assert.equal(floorAt(setFlag(s, 'ground', false), 3, 2), null);
  // back in from the ground: up the step and through the door
  const back = walkFor(s, newWalker('me', { position: [2.6, 0, 2.05], yaw: 270 }), { forward: 1 }, 4);
  assert.ok(back.position[0] < GONDOLA.inner && back.position[1] === GONDOLA.floor, `back aboard ${back.position.map((x) => x.toFixed(2))}`);
});
