// The AvioWeave Liveries registration slot interface (v1) as Needle uses it: slots, layout, contrast rule,
// backing modes, the text color override, and the tail number drawn from a design's slot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import { registrationSlots, layoutRegistration, chooseRegistrationStyle, contrastRatio, paintShares } from '../src/common/registration.js';
import { registrationLook } from '../src/models/needle/registration-look.js';
import { normLivery } from '../src/models/needle/livery.js';
import { designFromRecord } from '../src/common/livery-catalog.js';
import { normSelection } from '../src/common/livery-catalog.js';

const REC = { registration: { version: 1, backing: 'auto', textColor: 'auto', minContrast: 4.5, padding: 0.15, textHeight: 0.5, extra: 1, slots: { 'body.left': { rect: [0.46, 0.23, 0.81, 0.73] }, 'body.right': { rect: [0.19, 0.23, 0.54, 0.73] } } } };

test('slots: the registration block with defaults; bodyID as the fallback; unknown fields ignored', () => {
  const r = registrationSlots(REC);
  assert.deepEqual(r.slots['body.left'].rect, [0.46, 0.23, 0.81, 0.73]);
  assert.equal(r.backing, 'auto'); assert.equal(r.version, 1); assert.equal(r.extra, undefined);
  const f = registrationSlots({ bodyID: { left: [0.1, 0.2, 0.3, 0.4], right: [0.7, 0.2, 0.9, 0.4] } });
  assert.deepEqual(f.slots['body.right'].rect, [0.7, 0.2, 0.9, 0.4]); assert.equal(f.minContrast, 4.5); assert.equal(f.padding, 0.15);
  assert.equal(registrationSlots({ registration: { backing: 'bogus', slots: {} } }).backing, 'auto');
});

test('layout: letters textHeight of the slot, centered, shrunk to fit; the panel hugs the text (padding x letter height)', () => {
  const slot = { rect: [0.46, 0.23, 0.81, 0.73] };
  const l = layoutRegistration(slot, 'N47AW');
  assert.ok(Math.abs(l.letterHeightPx - 0.5 * 0.5 * 512) < 1e-9);
  assert.ok(Math.abs((l.text[0] + l.text[2]) / 2 - 0.635) < 1e-9 && Math.abs((l.text[1] + l.text[3]) / 2 - 0.48) < 1e-9);
  const pad = (l.panel[3] - l.panel[1] - (l.text[3] - l.text[1])) / 2 * 512;
  assert.ok(Math.abs(pad - 0.15 * l.letterHeightPx) < 1e-6, 'panel = text box + 15 % of the letter height');
  const long = layoutRegistration(slot, 'N12345-LONGER-TEXT');
  assert.ok((long.panel[2] - long.panel[0]) <= 0.35 + 1e-9, 'fits the slot width');
});

test('contrast rule: WCAG ratio; auto text color is the first scheme color reaching 4.5 against every paint under it', () => {
  assert.ok(Math.abs(contrastRatio('#000000', '#FFFFFF') - 21) < 1e-9);
  assert.ok(Math.abs(contrastRatio('#777777', '#777777') - 1) < 1e-9);
  const colors = { primary: '#D71928', accent: '#1548AC', base: '#FFFFFF' };
  const onBase = { primary: 0, accent: 0, base: 1, dominant: { primary: 0, accent: 0, base: 1 } };
  const s = chooseRegistrationStyle({ colors, shares: onBase });
  assert.equal(s.backing, 'none'); assert.equal(s.textColor, '#D71928'); assert.ok(s.contrast >= 4.5);
  // red and blue both under the letters: no scheme color reaches 4.5 on both, so near-black or white... or a panel
  const mixed = { dominant: { primary: 0.5, accent: 0.5, base: 0 } };
  const a = chooseRegistrationStyle({ colors, shares: mixed });
  assert.ok(a.contrast >= 4.5 || a.backing === 'panel', JSON.stringify(a));
  // yellow and black (Rickrack colorful) on yellow: #111111 reads; red does not
  const rr = chooseRegistrationStyle({ colors: { primary: '#E0241B', accent: '#111111', base: '#F7D117' }, shares: onBase });
  assert.equal(rr.textColor, '#111111'); assert.equal(rr.backing, 'none');
  // 'panel' always draws one, the text chosen against the base alone; 'none' never does, whatever the contrast
  const p = chooseRegistrationStyle({ colors, shares: mixed, backing: 'panel' });
  assert.equal(p.backing, 'panel'); assert.equal(p.panelColor, '#FFFFFF'); assert.equal(p.textColor, '#D71928');
  const gray = { primary: '#808080', accent: '#858585', base: '#7A7A7A' };
  const n = chooseRegistrationStyle({ colors: gray, shares: onBase, backing: 'none' });
  assert.equal(n.backing, 'none'); assert.ok(n.contrast < 4.5 || n.textColor === '#111111' || n.textColor === '#FFFFFF');
  const au = chooseRegistrationStyle({ colors: { primary: '#808080', accent: '#858585', base: '#8A8A8A' }, shares: { dominant: { primary: 0.5, accent: 0, base: 0.5 } }, minContrast: 7 });
  assert.equal(au.backing, 'panel', 'auto: under the target -> a panel');
  // the override is used as is, in every mode
  assert.equal(chooseRegistrationStyle({ colors, shares: onBase, textColor: '#00ff00' }).textColor, '#00FF00');
});

test('paint shares under the text box from a mask sampler', () => {
  const s = paintShares((u) => (u < 0.5 ? [255, 0, 0] : [0, 0, 255]), [0, 0, 1, 1]);
  assert.ok(Math.abs(s.primary - 0.5) < 0.02 && Math.abs(s.base - 0.5) < 0.02 && Math.abs(s.dominant.primary - 0.5) < 0.02);
});

test('Needle: the tail number goes in the design slot (source uv -> body stations), backing and color overrides apply', () => {
  const rec = { id: 'T1', version: 2, assets: { body: { mask: 'b.png', texture: 'b.png', clean: { mask: 'bc.png', texture: 'bc.png' } }, nose: { mask: 'n.png', texture: 'n.png' } }, types: { airplane: ['body.left', 'body.right', 'nose.left', 'nose.right'] },
    surfaces: { 'body.left': { asset: 'body' }, 'body.right': { asset: 'body', flipU: true }, 'nose.left': { asset: 'nose' }, 'nose.right': { asset: 'nose', flipU: true } },
    colors: { primary: '#D71928', accent: '#1548AC', base: '#FFFFFF' }, folder: 'liveries/T1', ...REC };
  const d = designFromRecord(rec, 'https://example.test/avioweave-liveries/catalog.json');
  assert.match(d.maskUrls.body, /bc\.png$/, 'the clean body by default');
  assert.match(designFromRecord(rec, 'https://example.test/avioweave-liveries/catalog.json', { body: 'original' }).maskUrls.body, /\/b\.png$/);
  assert.equal(d.registration.slots['body.right'].rect[0], 0.19);
  const livery = normLivery({ registration: 'N47AW', colors: d.colors });
  const look = registrationLook({ livery, design: d });
  assert.ok(look.place.za > -1 && look.place.zb < 3.9 && look.place.za < look.place.zb, JSON.stringify(look.place));
  assert.ok(look.place.v0 >= 0.23 && look.place.v1 <= 0.73, 'inside the slot, roof -> keel');
  assert.equal(look.text, 'N47AW');
  const forced = registrationLook({ livery: normLivery({ ...livery, backing: 'panel', textColor: '#123456' }), design: d });
  assert.equal(forced.style.backing, 'panel'); assert.equal(forced.style.textColor, '#123456');
});

test('selection message: backing, textColor and body pass through; unknown values are dropped', () => {
  const s = normSelection({ id: 'O46', palette: 'colorful', backing: 'panel', textColor: '#ff0000', body: 'original', extra: 1 });
  assert.equal(s.backing, 'panel'); assert.equal(s.textColor, '#FF0000'); assert.equal(s.body, 'original');
  const t = normSelection({ id: 'O46', backing: 'slab', textColor: 'red', body: 'dirty' });
  assert.ok(!('backing' in t) && !('textColor' in t) && !('body' in t));
});
