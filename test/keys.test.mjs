// The demo's keyboard (demo/keys.js): every key does one thing, the legend lists them all, state changes are right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BINDINGS, LEGEND, VIEWS, actionFor, bindingFor, initialState, press, release, controlsFrom, FLAP_NOTCHES, LOD_CHOICES } from '../demo/keys.js';

test('no key press is bound twice; B is the beacon only, 3 the strobes, M the mode', () => {
  const seen = new Set();
  for (const b of BINDINGS) for (const k of b.codes || b.keys) for (const sh of b.shift === undefined ? [false, true] : [b.shift]) {
    const id = `${k}|${sh}`; assert.ok(!seen.has(id), id); seen.add(id);
  }
  assert.equal(actionFor('b'), 'light:beacon'); assert.equal(actionFor('2'), 'light:beacon');
  assert.equal(actionFor('3'), 'light:strobe');
  assert.equal(actionFor('m'), 'mode'); assert.equal(actionFor('h'), 'propHeat'); assert.equal(actionFor('w'), 'wingPattern');
  assert.equal(actionFor('G'), 'gear');           // case does not matter
  assert.equal(actionFor('q'), null);
  assert.ok(!BINDINGS.some((b) => b.action === 'blink'), 'no flash-mode toggle any more');
});

test('camera keys: Shift+1..6 views, Shift+arrows pan (arrows alone fly), = and - zoom', () => {
  assert.deepEqual(VIEWS, ['nose', 'tail', 'wing', 'cabin', 'quarter', 'top']);
  VIEWS.forEach((v, i) => assert.equal(actionFor('!', true, `Digit${i + 1}`), `view:${v}`));
  assert.equal(actionFor('ArrowLeft', true), 'pan:left'); assert.equal(actionFor('ArrowLeft', false), 'aileron');
  assert.equal(actionFor('ArrowUp', true), 'pan:up'); assert.equal(actionFor('ArrowUp'), 'elevator');
  assert.equal(actionFor('='), 'zoom:in'); assert.equal(actionFor('-'), 'zoom:out');
  assert.ok(bindingFor('=').repeat && bindingFor('ArrowLeft', true).repeat);
  assert.equal(actionFor('1', false), 'light:nav');
});

test('the legend names every action group that has a key', () => {
  const shown = new Set(LEGEND.map((r) => r[2]));
  for (const b of BINDINGS) {
    const a = b.action, group = a.startsWith('view:') ? 'view' : a.startsWith('pan:') ? 'pan' : a.startsWith('zoom:') ? 'zoom' : a === 'trimCenter' ? 'trim' : a === 'lodAuto' ? 'lod' : a;
    assert.ok(shown.has(group), `${a} missing from the legend`);
  }
  assert.equal(LEGEND.length % 2, 0);   // two full columns
});

test('toggles, flaps notches, trim steps, mode', () => {
  let s = initialState();
  assert.equal(s.mode, 'sim');
  s = press(s, 'g'); assert.equal(s.gearDown, false);
  s = press(s, 'd'); assert.equal(s.doors, true);
  s = press(s, 'c'); assert.equal(s.cowl, true);
  s = press(s, ' '); assert.equal(s.engine, true);
  for (let i = 0; i < 5; i++) s = press(s, 'f');
  assert.equal(s.flapNotch, FLAP_NOTCHES);
  s = press(s, 'F', true); assert.equal(s.flapNotch, FLAP_NOTCHES - 1);
  s = press(s, ']'); s = press(s, ']'); s = press(s, '['); assert.equal(s.trim, 0.1);
  for (let i = 0; i < 20; i++) s = press(s, ']');
  assert.equal(s.trim, 1);
  s = press(s, 't'); assert.equal(s.trim, 0);
  for (const [k, l] of [['1', 'nav'], ['b', 'beacon'], ['3', 'strobe'], ['4', 'taxi'], ['5', 'landing'], ['6', 'panel']]) {
    const before = s.lights[l]; s = press(s, k); assert.equal(s.lights[l], !before, l);
  }
  const strobe = s.lights.strobe; s = press(s, 'b'); assert.equal(s.lights.strobe, strobe, 'B leaves the strobes alone');
  s = press(s, '9'); assert.equal(s.deIce, true);
  s = press(s, 'h'); assert.equal(s.propHeat, true);
  s = press(s, 'm'); assert.equal(s.mode, 'demo'); s = press(s, 'm'); assert.equal(s.mode, 'sim');
});

test('paint and level of detail cycle; held keys give stick positions', () => {
  let s = initialState();
  s = press(s, 'p'); assert.equal(s.pattern, 1);
  s = press(s, 'w'); assert.equal(s.wingPattern, 1);
  for (let i = 0; i < 14; i++) s = press(s, 'k');   // all fourteen color sets, back to the first
  assert.equal(s.palette, 0);
  assert.deepEqual(LOD_CHOICES, ['auto', 'high', 'medium', 'low']);
  s = press(s, 'v'); assert.equal(s.lod, 'high'); s = press(s, 'v'); s = press(s, 'v'); assert.equal(s.lod, 'low');
  s = press(s, '0'); assert.equal(s.lod, 'auto');
  s = press(s, 'ArrowRight'); s = press(s, 'ArrowDown'); s = press(s, 'z');
  assert.deepEqual(controlsFrom(s.held), { aileron: 1, elevator: 1, rudder: -1 });
  s = release(s, 'ArrowRight'); s = release(s, 'z');
  assert.deepEqual(controlsFrom(s.held), { aileron: 0, elevator: 1, rudder: 0 });
  const p = press(initialState(), 'ArrowLeft', true);
  assert.deepEqual(p.held, {}, 'Shift+arrow pans, it does not move the ailerons');
});
