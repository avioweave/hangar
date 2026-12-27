// Needle's paint contract (src/models/needle/livery.js): pure logic, no browser needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIVERY_PATTERNS, LIVERY_PALETTES, DEFAULT_LIVERY, normLivery, marksColor, luminance, partColors, patternBands, paintAt, drawPaint, PAINT_W, PAINT_H } from '../src/models/needle/livery.js';

test('livery contract: five pattern names, six palettes, default stripes + red and navy, NAVIO', () => {
  assert.deepEqual(LIVERY_PATTERNS, ['stripes', 'swoosh', 'two-tone', 'ribbon', 'chevron']);
  assert.deepEqual(LIVERY_PALETTES.map((p) => [p.name, p.base, p.primary, p.accent]), [
    ['red and navy', 0xf2f2ee, 0x9c0d12, 0x1d2a58], ['blue and gold', 0xf4f4ef, 0x1d3c78, 0xc9a227],
    ['teal and ochre', 0xf5f7f4, 0x176b72, 0xd0a446], ['brown and harvest gold', 0xf3ead2, 0x6e3a1c, 0xd9a22b],
    ['green and copper', 0xeeeae0, 0x2f5c3c, 0xb06a30], ['charcoal and orange', 0xf0f0ee, 0x363b42, 0xe0702a],
  ]);
  assert.deepEqual(normLivery({}), { registration: 'NAVIO', pattern: 'stripes', colors: { base: 0xf2f2ee, primary: 0x9c0d12, accent: 0x1d2a58 } });
  assert.equal(normLivery({ pattern: 'toString' }).pattern, 'stripes');      // unknown names fall back
  // made up on purpose: a real US mark has a digit 1-9 right after the N, so the default can never be a real airplane
  assert.match(DEFAULT_LIVERY.registration, /^N/);
  assert.doesNotMatch(DEFAULT_LIVERY.registration, /^N[1-9]/);
  assert.equal(PAINT_W, 1024); assert.equal(PAINT_H, 256);
});

test('registration marks contrast with the base of every palette (luminance difference > 0.45)', () => {
  for (const p of LIVERY_PALETTES) {
    const m = marksColor(p);
    assert.ok(luminance(p.base) - luminance(m) > 0.45, `${p.name}: ${m.toString(16)}`);
    assert.ok([p.primary, p.accent, 0x1d2a58].includes(m));
  }
  assert.equal(marksColor({ base: 0x202020, primary: 0x303030, accent: 0x404040 }), 0x1d2a58);   // nothing contrasts: fallback
});

test('part colors: tips, elevator, rudder primary; swoosh fin; swoosh/two-tone spinner', () => {
  const c = LIVERY_PALETTES[1];
  for (const pattern of LIVERY_PATTERNS) {
    const pc = partColors({ pattern, colors: c });
    assert.equal(pc.wingtips, c.primary); assert.equal(pc.elevator, c.primary); assert.equal(pc.rudder, c.primary);
    assert.equal(pc.fin, pattern === 'swoosh' ? c.primary : c.base, pattern);
    assert.equal(pc.spinner, pattern === 'swoosh' || pattern === 'two-tone' ? c.primary : null, pattern);
  }
});

test('every pattern paints primary and accent somewhere and leaves base showing', () => {
  for (const pattern of LIVERY_PATTERNS) {
    const seen = new Set();
    for (let u = 0.01; u < 1; u += 0.02) for (let v = 0.01; v < 1; v += 0.02) seen.add(paintAt(pattern, u, v));
    assert.deepEqual([...seen].sort(), ['accent', 'base', 'primary'], pattern);
    assert.ok(patternBands(pattern).every((b) => b.outline.every(([u, v]) => Number.isFinite(u) && Number.isFinite(v))));
  }
  assert.equal(paintAt('two-tone', 0.5, 0.2), 'primary');                 // lower body
  assert.equal(paintAt('two-tone', 0.5, 0.8), 'base');
});

test('drawPaint draws the bands in canvas space (x = u * 1024, y = (1 - v) * 256)', () => {
  const calls = [];
  const g = new Proxy({}, { get: (_, k) => (k in g2 ? g2[k] : (...a) => calls.push([k, ...a])), set: (_, k, v) => { calls.push(['set ' + k, v]); return true; } });
  const g2 = {};
  drawPaint(g, { pattern: 'stripes' });
  assert.deepEqual(calls[0], ['set fillStyle', '#f2f2ee']);
  assert.deepEqual(calls[1], ['fillRect', 0, 0, 1024, 256]);
  const moves = calls.filter(([k]) => k === 'moveTo' || k === 'lineTo');
  assert.ok(moves.every(([, x, y]) => x >= 0 && x <= 1024 && y >= 0 && y <= 256));
  assert.ok(calls.some(([k, v]) => k === 'set fillStyle' && v === '#9c0d12'));
});

import { parseColor, cleanRegistration, isMadeUpRegistration, normRegistration, DEFAULT_REGISTRATION } from '../src/models/needle/livery.js';

test('registration rule: N, then a letter or 0 (never a real US mark); anything else falls back to NAVIO', () => {
  assert.equal(DEFAULT_REGISTRATION, 'NAVIO');
  for (const ok of ['NAVIO', 'N0WRN', 'NWEAVE', 'NA', 'N0']) assert.ok(isMadeUpRegistration(ok), ok);
  for (const bad of ['N12345', 'N1', 'N9ZZ', 'GABCD', 'ABC', 'N', '', 'NTOOLONG', 'navio']) assert.ok(!isMadeUpRegistration(bad), bad);
  assert.equal(cleanRegistration(' n-av io! '), 'NAVIO');
  assert.equal(cleanRegistration('nweaver'), 'NWEAVE');            // six characters at most
  assert.equal(normRegistration('n0 abc'), 'N0ABC');
  assert.equal(normRegistration('N456XY'), 'NAVIO');               // could be real: refused
  assert.equal(normRegistration(undefined), 'NAVIO');
  assert.equal(normLivery({ registration: 'nweave' }).registration, 'NWEAVE');
  assert.equal(normLivery({ registration: 'N123AB' }).registration, 'NAVIO');
});

test('parseColor: numbers, #rrggbb, #rgb, 0xRRGGBB, rgb(); unknown -> fallback', () => {
  assert.equal(parseColor(0x9c0d12), 0x9c0d12);
  assert.equal(parseColor('#9C0D12'), 0x9c0d12);
  assert.equal(parseColor('9c0d12'), 0x9c0d12);
  assert.equal(parseColor('0x1d2a58'), 0x1d2a58);
  assert.equal(parseColor('#fa0'), 0xffaa00);
  assert.equal(parseColor('rgb(156, 13, 18)'), 0x9c0d12);
  assert.equal(parseColor('rgb(156 13 18 / 50%)'), 0x9c0d12);
  assert.equal(parseColor('rgb(300, 0, 0)', 7), 7);
  assert.equal(parseColor(-1, 7), 7); assert.equal(parseColor(0x1000000, 7), 7); assert.equal(parseColor(1.5, 7), 7);
  assert.equal(parseColor('navy', 7), 7);                           // names need a browser; node has no page
  assert.equal(parseColor(null, 7), 7); assert.equal(parseColor({}, 7), 7);
  const l = normLivery({ colors: { base: '#ffffff', primary: 'rgb(0,128,0)', accent: 'nonsense' } });
  assert.deepEqual(l.colors, { base: 0xffffff, primary: 0x008000, accent: 0x1d2a58 });   // bad accent -> default
});
