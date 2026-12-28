// The demo's keyboard (demo/keys.js): every key does one thing, the legend lists them all, state changes are right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BINDINGS, LEGEND, VIEWS, actionFor, bindingFor, initialState, press, release, controlsFrom, FLAP_NOTCHES, LOD_CHOICES, BINDINGS_BY_MODEL, LEGENDS,
  VIEWS_BY_MODEL, MODEL_IDS, wingControlsFrom, AIM_STEP, LEGEND_GROUPS, LOOK_LABELS, ICE_NOTE,
} from '../demo/keys.js';
import { MODELS } from '../src/index.js';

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

const groupOf = (a) => (a.startsWith('view:') ? 'view' : a.startsWith('pan:') ? 'pan' : a.startsWith('zoom:') ? 'zoom' : a === 'trimCenter' ? 'trim'
  : a === 'lodAuto' ? 'lod' : a.startsWith('avionicsBus') ? 'avionicsBuses' : a.startsWith('palette:') ? 'palette' : a.startsWith('preset:') ? 'preset' : a);
test('the legend names every action group that has a key, for every model; no key is bound twice in a model', () => {
  assert.deepEqual(MODEL_IDS.filter((id) => MODELS[id]), Object.keys(MODELS), 'every registered model has keys');
  for (const id of MODEL_IDS) {
    const shown = new Set(LEGENDS[id].map((r) => r[2]));
    for (const b of BINDINGS_BY_MODEL[id]) assert.ok(shown.has(groupOf(b.action)), `${id}: ${b.action} missing from the legend`);
    assert.ok(LEGENDS[id].length <= LEGEND.length, `${id}: no more rows than Needle's (the side panel has no room)`);
    assert.equal(new Set(LEGENDS[id].map((r) => r[2])).size, LEGENDS[id].length, `${id}: a row in two groups`);
    assert.equal(LEGEND_GROUPS[id][0].id, 'look', `${id}: Look comes first`);
    const seen = new Set();
    for (const b of BINDINGS_BY_MODEL[id]) for (const k of b.codes || b.keys) for (const sh of b.shift === undefined ? [false, true] : [b.shift]) {
      const key = `${k}|${sh}`; assert.ok(!seen.has(key), `${id} ${key}`); seen.add(key);
    }
    assert.equal(VIEWS_BY_MODEL[id].length, 6);
    VIEWS_BY_MODEL[id].forEach((v, i) => assert.equal(actionFor('!', true, `Digit${i + 1}`, id), `view:${v}`));
  }
  assert.equal(BINDINGS, BINDINGS_BY_MODEL.needle); assert.equal(LEGEND, LEGENDS.needle);
});

test('Whorl keys: rotor, both kinds of doors, cyclic and pedals, searchlight aim and lamp', () => {
  let s = initialState('whorl');
  assert.equal(s.mode, 'sim'); assert.equal(s.lights.searchlight, false);
  s = press(s, ' '); assert.equal(s.engine, true);
  s = press(s, 'd'); assert.equal(s.doors, true); assert.equal(s.pilotDoors, false);
  s = press(s, 'D', true); assert.equal(s.pilotDoors, true);
  s = press(s, '4'); assert.equal(s.lights.searchlight, true);
  s = press(s, ']'); s = press(s, ']'); assert.equal(s.aimPan, 2 * AIM_STEP);
  s = press(s, '}'); assert.equal(s.aimTilt, 0.45);
  for (let i = 0; i < 30; i++) s = press(s, '['); assert.equal(s.aimPan, -1);
  s = press(s, 't'); assert.deepEqual([s.aimPan, s.aimTilt], [0, 0.35]);
  assert.equal(actionFor('g', false, '', 'whorl'), null, 'no gear on skids');
  s = press(s, 'ArrowRight'); assert.deepEqual(controlsFrom(s.held), { aileron: 1, elevator: 0, rudder: 0 });
  const C = { patterns: 7, second: 4, palettes: 16, presets: 6 };
  for (let i = 0; i < 7; i++) s = press(s, 'p', false, '', C); assert.equal(s.pattern, 0);
  s = press(s, 'y', false, '', C); assert.equal(s.preset, 0); const pat = s.pattern; s = press(s, 'k', false, '', C); assert.equal(s.preset, -1, 'a color set leaves the scheme'); assert.equal(s.pattern, pat, 'and keeps the pattern');
});

test('Bobbin keys: brakes and speed bar are held, E takes the paramotor off (and stops the engine)', () => {
  let s = initialState('bobbin');
  assert.equal(s.paramotor, true);
  s = press(s, ' '); assert.equal(s.engine, true);
  s = press(s, 'e'); assert.equal(s.paramotor, false); assert.equal(s.engine, false);
  s = press(s, 'ArrowLeft'); assert.deepEqual(wingControlsFrom(s.held), { brakes: { left: 1, right: 0 }, speedbar: 0 });
  s = release(s, 'ArrowLeft'); s = press(s, 'ArrowDown'); assert.deepEqual(wingControlsFrom(s.held).brakes, { left: 1, right: 1 });
  s = release(s, 'ArrowDown'); s = press(s, 'ArrowUp'); assert.equal(wingControlsFrom(s.held).speedbar, 1);
  assert.equal(actionFor('d', false, '', 'bobbin'), null);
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
  for (let i = 0; i < 16; i++) s = press(s, 'l');   // all sixteen color sets, back to the first
  assert.equal(s.palette, 0);
  // K then L comes back to the same colors, and neither touches the pattern
  const before = { ...s }; s = press(s, 'k'); assert.equal(s.palette, 15); assert.equal(s.pattern, before.pattern);
  s = press(s, 'l'); assert.equal(s.palette, before.palette); assert.equal(s.pattern, before.pattern); assert.equal(s.wingPattern, before.wingPattern);
  // Y steps the named schemes (pattern and colors together); Shift+Y goes back; a color key then leaves the scheme
  // from the scheme's own color set
  let y = press(initialState(), 'y'); assert.equal(y.preset, 0); y = press(y, 'y'); assert.equal(y.preset, 1);
  y = press(y, 'y', true); assert.equal(y.preset, 0);
  y = press(y, 'l', false, '', { presetPalette: () => 15 }); assert.equal(y.preset, -1); assert.equal(y.palette, 0);
  assert.deepEqual(LOD_CHOICES, ['auto', 'high', 'medium', 'low', 'far', 'dot']);
  s = press(s, 'v'); assert.equal(s.lod, 'high'); s = press(s, 'v'); s = press(s, 'v'); assert.equal(s.lod, 'low');
  s = press(s, 'v'); assert.equal(s.lod, 'far'); s = press(s, 'v'); assert.equal(s.lod, 'dot');
  s = press(s, '0'); assert.equal(s.lod, 'auto');
  s = press(s, 'ArrowRight'); s = press(s, 'ArrowDown'); s = press(s, 'z');
  assert.deepEqual(controlsFrom(s.held), { aileron: 1, elevator: 1, rudder: -1 });
  s = release(s, 'ArrowRight'); s = release(s, 'z');
  assert.deepEqual(controlsFrom(s.held), { aileron: 0, elevator: 1, rudder: 0 });
  const p = press(initialState(), 'ArrowLeft', true);
  assert.deepEqual(p.held, {}, 'Shift+arrow pans, it does not move the ailerons');
});

test('grouped key list: Look (Realistic / Show systems), Ice protection with hints and its note, Lights', () => {
  const g = Object.fromEntries(LEGEND_GROUPS.needle.map((x) => [x.id, x]));
  assert.deepEqual(LOOK_LABELS, { sim: 'Realistic', demo: 'Show systems' });
  assert.equal(g.look.hint, 'Show systems: heaters glow and control surfaces move farther so you can see them.');
  assert.deepEqual(g.ice.rows.map((r) => r[2]), ['pitotHeat', 'propHeat', 'deIce']);
  assert.deepEqual(g.ice.rows.map((r) => r[3]), ['heats the airspeed probe', 'heats the propeller blades', 'inflates rubber boots on wings and tail']);
  assert.equal(g.ice.note, ICE_NOTE); assert.match(ICE_NOTE, /Show systems/);
  assert.deepEqual(g.lights.rows.map((r) => r[2]), ['light:nav', 'light:strobe', 'light:beacon', 'light:landing', 'light:taxi', 'light:panel']);
  assert.ok(g.ice.open && g.lights.open && g.look.open);
  for (const id of ['whorl', 'bobbin']) { assert.equal(LEGEND_GROUPS[id][0].id, 'look'); assert.ok(LEGEND_GROUPS[id].some((x) => x.id === 'lights')); }
});

test('Darner keys (0.8.0): engines, take off, walk mode (arrows walk instead of flying), door, passengers, cabin light', async () => {
  const { blimpControlsFrom, walkInputFrom } = await import('../demo/keys.js');
  let s = initialState('darner');
  assert.equal(s.walk, false); assert.equal(s.door, false); assert.equal(s.crew, 2);
  s = press(s, ' '); assert.equal(s.engine, true);
  s = press(s, 'g'); assert.equal(s.ground, false); assert.equal(s.auto, true);
  s = press(s, 'ArrowUp'); assert.deepEqual(blimpControlsFrom(s.held), { rudder: 0, elevator: -1 });
  s = press(s, 'i'); assert.equal(s.walk, true); assert.deepEqual(s.held, {}, 'walk mode lets go of the held keys');
  s = press(s, 'ArrowUp'); s = press(s, 'x'); assert.deepEqual(walkInputFrom(s.held), { forward: 1, turn: 0, strafe: 1 });
  s = press(s, 'd'); assert.equal(s.door, true);
  for (let i = 0; i < 5; i++) s = press(s, 'c'); assert.equal(s.crew, 0, 'passengers 0..6 wrap');
  s = press(s, '6'); assert.equal(s.lights.cabin, true);
  assert.equal(actionFor('e', false, '', 'darner'), 'sit');
});
