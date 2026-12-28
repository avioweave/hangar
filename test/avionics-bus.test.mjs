// 0.6.4: two avionics buses (Lewis's yoke has AVIONICS BUS 1 and BUS 2)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import { normState as normalizeState, avionicsBuses } from '../src/models/needle/state.js';
import { normWhorlState as whorlState } from '../src/models/whorl/state.js';
import { buildNeedle } from '../src/models/needle/needle.js';

test('avionics bus state: avionics true = both; each bus on its own; unset buses follow avionics', () => {
  const pick = (s) => { const n = normalizeState(s); return [n.avionics, n.avionicsBus1, n.avionicsBus2]; };
  assert.deepEqual(pick({}), [false, false, false]);
  assert.deepEqual(pick({ avionics: true }), [true, true, true]);
  assert.deepEqual(pick({ avionicsBus1: true }), [true, true, false]);
  assert.deepEqual(pick({ avionicsBus2: true }), [true, false, true]);
  assert.deepEqual(pick({ avionics: true, avionicsBus2: false }), [true, true, false]);
  assert.deepEqual(pick({ avionicsBus1: true, avionicsBus2: true }), [true, true, true]);
  assert.deepEqual(avionicsBuses({ avionics: false, avionicsBus1: 1 }), { avionics: true, avionicsBus1: true, avionicsBus2: false });
  const w = whorlState({ avionicsBus2: true }); assert.deepEqual([w.avionics, w.avionicsBus1, w.avionicsBus2], [true, false, true]);
});

test('Needle cabin: each bus lights its own half of the radio stack', () => {
  const p = buildNeedle({ levels: ['high'], level: 'high' }), g = p.levels.high.group;
  const b1 = g.getObjectByName('radio-stack-bus1'), b2 = g.getObjectByName('radio-stack-bus2');
  assert.ok(b1 && b2 && b1.position.y > b2.position.y, 'bus 1 is the upper stack');
  const ap = g.getObjectByName('autopilot-annunciator'); assert.ok(ap, 'autopilot annunciator');
  const look = (s) => { p.update({ ...s, instant: true }, 0); return [b1.material.emissive.getHex() !== 0, b2.material.emissive.getHex() !== 0, ap.material.color.getHex() === 0xffa020]; };
  assert.deepEqual(look({}), [false, false, false]);
  assert.deepEqual(look({ avionicsBus1: true }), [true, false, false]);
  assert.deepEqual(look({ avionicsBus2: true }), [false, true, true]);   // bus 2: lower stack and the autopilot
  assert.deepEqual(look({ avionics: true }), [true, true, true]);
});

test('demo keys: 7 = avionics bus 1, Shift+7 = bus 2, on Needle and Whorl', async () => {
  const { press, initialState } = await import('../demo/keys.js');
  for (const model of ['needle', 'whorl']) {
    let s = initialState(model); assert.equal(s.avionicsBus1, false); assert.equal(s.avionicsBus2, false);
    s = press(s, '7', false, 'Digit7'); assert.deepEqual([s.avionicsBus1, s.avionicsBus2], [true, false], model);
    s = press(s, '&', true, 'Digit7'); assert.deepEqual([s.avionicsBus1, s.avionicsBus2], [true, true], model);
    s = press(s, '7', false, 'Digit7'); assert.deepEqual([s.avionicsBus1, s.avionicsBus2], [false, true], model);
  }
});
