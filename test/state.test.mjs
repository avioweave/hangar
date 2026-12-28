// Needle's update(state) input: cleaned up and clamped, and the moving parts' travel. Pure logic, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normState, stepMotion, restMotion, approach, flashOn, flashesPerMinute, FLASH, bootInflation, BOOT_CYCLE, MODES, normMode, surfaceAngles, DEMO_SWING, LIMITS, RATES, LIGHT_NAMES } from '../src/models/needle/state.js';

test('defaults: gear down, everything off, centered, doors shut', () => {
  const n = normState();
  assert.deepEqual(n.gear, { nose: 1, left: 1, right: 1 });
  assert.equal(n.rpm, 0);
  assert.deepEqual(n.lights, { nav: false, beacon: false, strobe: false, taxi: false, landing: false, panel: false });
  assert.deepEqual(n.controls, { aileron: 0, elevator: 0, rudder: 0 });
  assert.equal(n.flaps, 0); assert.equal(n.trim, 0); assert.deepEqual(n.doors, { left: 0, right: 0 });
  assert.equal(n.cowlOpen, 0); assert.equal(n.cabinBright, 1); assert.equal(n.blink, false); assert.equal(n.propHeat, false);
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

test('flashing: real rates inside the 40-100 a minute rule; beacon 50, strobe double flash 60; steady when blink is off', () => {
  assert.equal(flashesPerMinute('beacon'), 50); assert.equal(flashesPerMinute('strobe'), 60);
  for (const k of ['beacon', 'strobe']) assert.ok(flashesPerMinute(k) >= 40 && flashesPerMinute(k) <= 100, k);
  // measure the period from the function itself: rising edges over 12 s, sampled every 5 ms
  const rises = (kind) => { const r = []; let was = false; for (let t = 0; t < 12; t += 0.005) { const on = flashOn(kind, t); if (on && !was) r.push(t); was = on; } return r; };
  const b = rises('beacon');
  assert.equal(b.length, 10);
  b.slice(1).forEach((t, i) => assert.ok(Math.abs(t - b[i] - 1.2) < 0.011, `beacon gap ${t - b[i]}`));
  const s = rises('strobe');
  assert.equal(s.length, 24);                                   // two flashes a second
  assert.ok(Math.abs(s[2] - s[0] - 1.0) < 0.011 && Math.abs(s[1] - s[0] - 0.13) < 0.011);
  assert.equal(flashOn('strobe', 0.6, false), true); assert.equal(flashOn('nav', 0.6), true);
  assert.equal(FLASH.beacon.flashes[0][1], 0.2);
});

test('de-ice boots: inflate for about two seconds, then rest, repeating every 6 s', () => {
  assert.equal(bootInflation(-1), 0); assert.equal(bootInflation(0), 0);
  assert.ok(bootInflation(0.2) > 0.3 && bootInflation(0.2) < 0.7);
  assert.equal(bootInflation(1), 1); assert.equal(bootInflation(1.9), 1);
  assert.equal(bootInflation(3), 0); assert.equal(bootInflation(5.9), 0);
  assert.equal(bootInflation(7), 1);                            // next cycle
  assert.equal(BOOT_CYCLE.period, 6);
});

test('modes: sim shows real angles; demo swings the trim tab and control surfaces further, never the flaps', () => {
  assert.deepEqual(MODES, ['sim', 'demo']);
  assert.equal(normMode('demo'), 'demo'); assert.equal(normMode('x'), 'sim'); assert.equal(normMode(), 'sim');
  const m = { ...restMotion(), aileron: 1, elevator: 0, rudder: -1, trim: 1, flaps: 1 };
  const sim = surfaceAngles(m, 'sim'), demo = surfaceAngles(m, 'demo');
  assert.equal(sim.tab, 20); assert.equal(sim.aileron, 18); assert.equal(sim.rudder, -25); assert.equal(sim.flaps, 30);
  assert.equal(sim.elevator, LIMITS.trimElevatorDeg);           // nose-up trim lifts the elevator a little
  assert.equal(demo.tab, 20 * DEMO_SWING); assert.equal(demo.aileron, 18 * DEMO_SWING); assert.equal(demo.flaps, 30);
  assert.equal(surfaceAngles({ ...m, elevator: 1 }, 'sim').elevator, 22);   // never past full travel
});

test('canopy: 0 shut .. 1 open, slides in about 2 s; the old doors field still opens it', () => {
  assert.equal(normState({}).canopy, 0);
  assert.equal(normState({ canopy: 1 }).canopy, 1);
  assert.equal(normState({ canopy: 7 }).canopy, 1);
  assert.equal(normState({ doors: 1 }).canopy, 1);
  assert.equal(normState({ doors: { left: 0.3, right: 0.6 } }).canopy, 0.6);
  let m = restMotion();
  m = stepMotion(m, normState({ canopy: 1 }), 1);
  assert.equal(m.canopy, 0.5);
  m = stepMotion(m, normState({ canopy: 1 }), 1.5);
  assert.equal(m.canopy, 1);
  assert.equal(RATES.canopy, 0.5);
});
