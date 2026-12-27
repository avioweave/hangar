// The demo's keyboard (demo/keys.js): every key in the legend does something, and the state changes are right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEYS, actionFor, initialState, press, release, controlsFrom, FLAP_NOTCHES, LOD_CHOICES } from '../demo/keys.js';

test('every key maps to one action and no key is used twice', () => {
  const seen = new Set();
  for (const r of KEYS) for (const k of r.keys) { assert.ok(!seen.has(k), k); seen.add(k); assert.equal(actionFor(k), r.action); }
  assert.equal(actionFor('G'), 'gear');           // case does not matter
  assert.equal(actionFor('q'), null);
  for (const a of ['engine', 'gear', 'doors', 'cowl', 'flaps', 'trim', 'pattern', 'palette', 'registration', 'lod']) assert.ok(KEYS.some((r) => r.action === a), a);
});

test('toggles, flaps notches, trim steps', () => {
  let s = initialState();
  s = press(s, 'g'); assert.equal(s.gearDown, false);
  s = press(s, 'd'); assert.equal(s.doors, true);
  s = press(s, 'c'); assert.equal(s.cowl, true);
  s = press(s, ' '); assert.equal(s.engine, true);
  for (let i = 0; i < 5; i++) s = press(s, 'f');
  assert.equal(s.flapNotch, FLAP_NOTCHES);
  s = press(s, 'f', true); assert.equal(s.flapNotch, FLAP_NOTCHES - 1);
  s = press(s, ']'); s = press(s, ']'); s = press(s, '['); assert.equal(s.trim, 0.1);
  for (let i = 0; i < 20; i++) s = press(s, ']');
  assert.equal(s.trim, 1);
  s = press(s, 't'); assert.equal(s.trim, 0);
  for (const [k, l] of [['1', 'nav'], ['2', 'beacon'], ['3', 'strobe'], ['4', 'taxi'], ['5', 'landing'], ['6', 'panel']]) {
    const before = s.lights[l]; s = press(s, k); assert.equal(s.lights[l], !before, l);
  }
  s = press(s, '9'); assert.equal(s.deIce, true);
});

test('paint and level of detail cycle; held keys give stick positions', () => {
  let s = initialState();
  s = press(s, 'p'); assert.equal(s.pattern, 1);
  for (let i = 0; i < 6; i++) s = press(s, 'k');
  assert.equal(s.palette, 0);
  assert.deepEqual(LOD_CHOICES, ['auto', 'high', 'medium', 'low']);
  s = press(s, 'v'); assert.equal(s.lod, 'high'); s = press(s, 'v'); s = press(s, 'v'); assert.equal(s.lod, 'low');
  s = press(s, '0'); assert.equal(s.lod, 'auto');
  s = press(s, 'ArrowRight'); s = press(s, 'ArrowDown'); s = press(s, 'z');
  assert.deepEqual(controlsFrom(s.held), { aileron: 1, elevator: 1, rudder: -1 });
  s = release(s, 'ArrowRight'); s = release(s, 'z');
  assert.deepEqual(controlsFrom(s.held), { aileron: 0, elevator: 1, rudder: 0 });
  assert.notEqual(press(initialState(), 'q'), null);
});
