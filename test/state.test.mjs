// Needle's update(state) input: cleaned up and clamped, and the moving parts' travel. Pure logic, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normState, stepMotion, restMotion, approach, flashOn, LIMITS, RATES, LIGHT_NAMES } from '../src/models/needle/state.js';

test('defaults: gear down, everything off, centered, doors shut', () => {
  const n = normState();
  assert.deepEqual(n.gear, { nose: 1, left: 1, right: 1 });
  assert.equal(n.rpm, 0);
  assert.deepEqual(n.lights, { nav: false, beacon: false, strobe: false, taxi: false, landing: false, panel: false });
  assert.deepEqual(n.controls, { aileron: 0, elevator: 0, rudder: 0 });
  assert.equal(n.flaps, 0); assert.equal(n.trim, 0); assert.deepEqual(n.doors, { left: 0, right: 0 });
  assert.equal(n.cowlOpen, 0); assert.equal(n.cabinBright, 1); assert.equal(n.blink, false);
  assert.deepEqual(LIGHT_NAMES, ['nav', 'beacon', 'strobe', 'taxi', 'landing', 'panel']);
});

test('everything is clamped to its range and junk never throws', () => {
  const n = normState({ gear: { nose: 2, left: -1, right: 0.5 }, rpm: -50, controls: { aileron: 5, elevator: -9, rudder: NaN }, flaps: 3, trim: -2, cowlOpen: 7, doors: { left: 4, right: -1 }, cabinBright: -3 });
  assert.deepEqual(n.gear, { nose: 1, left: 0, right: 0.5 });
  assert.equal(n.rpm, 0);
  assert.deepEqual(n.controls, { aileron: 1, elevator: -1, rudder: 0 });
  assert.equal(n.flaps, 1); assert.equal(n.trim, -1); assert.equal(n.cowlOpen, 1);
  assert.deepEqual(n.doors, { left: 1, right: 0 });
  assert.equal(n.cabinBright, 0);
  for (const junk of [null, 42, 'x', [], { gear: 'down', lights: 3, controls: null, doors: 'open' }]) assert.doesNotThrow(() => normState(junk));
  assert.equal(normState({ cowlOpen: true }).cowlOpen, 1);
});

test('doors: a number opens both, { cabin } works, { left, right } each', () => {
  assert.deepEqual(normState({ doors: 1 }).doors, { left: 1, right: 1 });
  assert.deepEqual(normState({ doors: true }).doors, { left: 1, right: 1 });
  assert.deepEqual(normState({ doors: { cabin: 0.5 } }).doors, { left: 0.5, right: 0.5 });
  assert.deepEqual(normState({ doors: { right: 1 } }).doors, { left: 0, right: 1 });
});

test('motion travels at its rate and never overshoots; instant jumps', () => {
  assert.equal(approach(0, 1, 2, 0.1), 0.2);
  assert.equal(approach(0.95, 1, 2, 0.1), 1);
  assert.equal(approach(0, 1, 2, -5), 0);                     // negative time does nothing
  const want = normState({ flaps: 1, cowlOpen: 1, controls: { aileron: 1 }, trim: -1, doors: 1 });
  let m = restMotion();
  m = stepMotion(m, want, 0.5);
  assert.ok(Math.abs(m.flaps - RATES.flaps * 0.5) < 1e-9);
  assert.equal(m.cowl, 1);                                     // 2 per second: done in half a second
  assert.equal(m.aileron, 1);
  assert.equal(m.trim, -0.75);
  assert.equal(m.doorLeft, 0.45);
  for (let i = 0; i < 100; i++) m = stepMotion(m, want, 0.1);
  assert.equal(m.flaps, 1); assert.equal(m.trim, -1); assert.equal(m.doorRight, 1);
  const j = stepMotion(restMotion(), normState({ flaps: 0.5, instant: true }), 0);
  assert.equal(j.flaps, 0.5);
  assert.equal(LIMITS.flapDeg, 30); assert.equal(LIMITS.trimTabDeg, 20);
});

test('flashing: beacon a quarter second each second, strobe a double flash; steady when blink is off', () => {
  assert.equal(flashOn('beacon', 0.1), true); assert.equal(flashOn('beacon', 0.5), false); assert.equal(flashOn('beacon', 3.1), true);
  assert.equal(flashOn('strobe', 0.03), true); assert.equal(flashOn('strobe', 0.1), false); assert.equal(flashOn('strobe', 0.19), true); assert.equal(flashOn('strobe', 0.6), false);
  assert.equal(flashOn('strobe', 0.6, false), true); assert.equal(flashOn('nav', 0.6), true);
});
