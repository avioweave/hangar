// Needle's paint contract (src/models/needle/livery.js): pure logic, no browser needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIVERY_PATTERNS, LIVERY_PALETTES, LIVERY_PRESETS, DEFAULT_LIVERY, normLivery, marksColor, luminance, partColors, patternBands, paintAt, drawPaint, PAINT_W, PAINT_H } from '../src/models/needle/livery.js';

test('livery contract: six patterns (avioweave first); the original six palettes kept, in order, among sixteen; default AvioWeave, NAVIO', () => {
  assert.deepEqual(LIVERY_PATTERNS, ['avioweave', 'stripes', 'swoosh', 'two-tone', 'ribbon', 'chevron']);
  const original = [
    ['red and navy', 0xf2f2ee, 0x9c0d12, 0x1d2a58], ['blue and gold', 0xf4f4ef, 0x1d3c78, 0xc9a227],
    ['teal and ochre', 0xf5f7f4, 0x176b72, 0xd0a446], ['brown and harvest gold', 0xf3ead2, 0x6e3a1c, 0xd9a22b],
    ['green and copper', 0xeeeae0, 0x2f5c3c, 0xb06a30], ['charcoal and orange', 0xf0f0ee, 0x363b42, 0xe0702a],
  ];
  assert.equal(LIVERY_PALETTES.length, 16);
  assert.deepEqual(LIVERY_PALETTES.filter((_, i) => i % 2 === 0).slice(1, 7).map((p) => [p.name, p.base, p.primary, p.accent]), original);
  assert.equal(LIVERY_PALETTES[0].name, 'AvioWeave');
  assert.deepEqual(normLivery({}), { fairing: 'auto', spinner: 'auto', finish: { base: 'gloss', primary: 'gloss', accent: 'gloss' }, backing: 'default', textColor: 'auto', registration: 'NAVIO', pattern: 'avioweave', wingPattern: 'avioweave', colors: { base: 0xf5f7fa, primary: 0x14295e, accent: 0x35b6ec } });
  assert.equal(normLivery({ pattern: 'toString' }).pattern, 'avioweave');      // unknown names fall back
  assert.equal(normLivery({ wingPattern: 'nope' }).wingPattern, 'avioweave');
  assert.deepEqual(LIVERY_PRESETS.map((p) => [p.name, p.pattern, p.wingPattern, p.colors.name]), [['AvioWeave', 'avioweave', 'avioweave', 'AvioWeave'], ['classic red and navy', 'stripes', 'classic', 'red and navy'], ['Charcoal & Gold', 'stripes', 'tip-bands', 'Charcoal & Gold']]);
  // made up on purpose: a real US mark has a digit 1-9 right after the N, so the default can never be a real airplane
  assert.match(DEFAULT_LIVERY.registration, /^N/);
  assert.doesNotMatch(DEFAULT_LIVERY.registration, /^N[1-9]/);
  assert.equal(PAINT_W, 1024); assert.equal(PAINT_H, 256);
});

test('color sets: stepping through them alternates light and colored bases, with at least five different bases', () => {
  LIVERY_PALETTES.forEach((p, i) => {
    if (i % 2 === 0) assert.ok(luminance(p.base) > 0.85, `${p.name} should be a light base`);
    else assert.ok(luminance(p.base) < 0.8, `${p.name} should be a colored base`);
  });
  const hues = new Set(LIVERY_PALETTES.filter((_, i) => i % 2).map((p) => p.base));
  assert.ok(hues.size >= 5);
  // no two neighbors (including the wrap from last to first) are both light
  for (let i = 0; i < LIVERY_PALETTES.length; i++) {
    const a = LIVERY_PALETTES[i], b = LIVERY_PALETTES[(i + 1) % LIVERY_PALETTES.length];
    assert.ok(!(luminance(a.base) > 0.85 && luminance(b.base) > 0.85), `${a.name} -> ${b.name}`);
  }
});

test('registration marks contrast with the base of every palette (dark marks on light bases, light on dark)', () => {
  for (const p of LIVERY_PALETTES) {
    const m = marksColor(p);
    assert.ok(Math.abs(luminance(p.base) - luminance(m)) > 0.45, `${p.name}: ${m.toString(16)}`);
    assert.ok([p.primary, p.accent, 0x1d2a58, 0xf2f2ee].includes(m));
  }
  assert.equal(marksColor({ base: 0xf0f0f0, primary: 0xe0e0e0, accent: 0xd0d0d0 }), 0x1d2a58);   // nothing contrasts: navy
  assert.equal(marksColor({ base: 0x202020, primary: 0x303030, accent: 0x404040 }), 0xf2f2ee);   // dark base: off-white
});

test('part colors: tips, elevator, rudder primary; swoosh fin; swoosh/two-tone spinner; avioweave white spinner and tips', () => {
  const c = LIVERY_PALETTES[1];
  for (const pattern of LIVERY_PATTERNS) {
    const pc = partColors({ pattern, colors: c });
    assert.equal(pc.wingtips, c.primary); assert.equal(pc.elevator, c.primary); assert.equal(pc.rudder, c.primary);
    assert.equal(pc.fin, pattern === 'swoosh' ? c.primary : c.base, pattern);
    assert.equal(pc.spinner, pattern === 'swoosh' || pattern === 'two-tone' ? c.primary : pattern === 'avioweave' ? c.base : null, pattern);
    assert.equal(pc.propTip, pattern === 'avioweave' ? 0xf4f4f0 : 0xffd640, pattern);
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
  assert.deepEqual(calls[0], ['set fillStyle', '#f5f7fa']);
  assert.deepEqual(calls[1], ['fillRect', 0, 0, 1024, 256]);
  const moves = calls.filter(([k]) => k === 'moveTo' || k === 'lineTo');
  assert.ok(moves.every(([, x, y]) => x >= 0 && x <= 1024 && y >= 0 && y <= 256));
  assert.ok(calls.some(([k, v]) => k === 'set fillStyle' && v === '#14295e'));
});

import { parseColor, cleanRegistration, isMadeUpRegistration, isRealRegistration, isValidRegistration, normRegistration, DEFAULT_REGISTRATION } from '../src/models/needle/livery.js';

test('registration rule: made-up N marks (the default NAVIO) and real formats; anything else falls back to NAVIO', () => {
  assert.equal(DEFAULT_REGISTRATION, 'NAVIO');
  for (const ok of ['NAVIO', 'N0WRN', 'NWEAVE', 'NA', 'N0']) assert.ok(isMadeUpRegistration(ok) && isValidRegistration(ok), ok);
  // FAA N-numbers: N + 1-5 characters, first digit 1-9, up to two letters only at the end, no I or O
  for (const ok of ['N47AW', 'N1', 'N12345', 'N1234Z', 'N123AB', 'N9ZZ', 'N456XY', 'N10']) assert.ok(isRealRegistration(ok), ok);
  for (const bad of ['N123456', 'N0123', 'N12A3', 'N1ABC', 'N12I', 'N1O', 'N47AWX', 'N']) assert.ok(!isRealRegistration(bad), bad);
  // other countries: prefix, dash, 1-5 letters or digits
  for (const ok of ['C-GABC', 'C-FXYZ', 'G-ABCD', 'D-EABC', 'VH-ABC', 'F-GHIJ', 'JA-01']) assert.ok(isRealRegistration(ok), ok);
  for (const bad of ['N-AVIO', 'GABCD', 'ABC', '-ABC', 'G-', 'ABC-DEF', 'G-ABCDEF', '', 'navio']) assert.ok(!isValidRegistration(bad), bad);
  assert.equal(cleanRegistration(' n-av io! '), 'N-AVIO');         // the dash is kept now (G-ABCD) ...
  assert.equal(normRegistration(' n-av io! '), 'NAVIO');           // ... and N-AVIO is no format: the default
  assert.equal(cleanRegistration('g abcd'), 'GABCD');
  assert.equal(cleanRegistration('g--abcd!'), 'G-ABCD');
  assert.equal(normRegistration('n0 abc'), 'N0ABC');
  assert.equal(normRegistration('n47aw'), 'N47AW');                // a real N-number: kept (was refused before 0.6.2)
  assert.equal(normRegistration('c-gabc'), 'C-GABC');
  assert.equal(normRegistration('N47AWX'), 'NAVIO');
  assert.equal(normRegistration(undefined), 'NAVIO');
  assert.equal(normLivery({ registration: 'nweave' }).registration, 'NWEAVE');
  assert.equal(normLivery({ registration: 'N123AB' }).registration, 'N123AB');
  assert.equal(normLivery({ registration: 'D-EABC' }).registration, 'D-EABC');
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
  assert.deepEqual(l.colors, { base: 0xffffff, primary: 0x008000, accent: 0x35b6ec });   // bad accent -> default
});

import { WING_PATTERNS, SURFACE_W, SURFACE_H, SURFACE_REGIONS, drawSurfacePaint } from '../src/models/needle/livery.js';

test('wing and tail paint: seven patterns, each draws inside the 1024 x 512 picture and differs from classic', () => {
  assert.deepEqual(WING_PATTERNS, ['avioweave', 'classic', 'tip-bands', 'stripes', 'two-tone', 'checker', 'sunburst']);
  assert.equal(SURFACE_W, 1024); assert.equal(SURFACE_H, 512);
  assert.deepEqual(Object.keys(SURFACE_REGIONS), ['wingTop', 'wingBottom', 'tail', 'fin']);
  const record = (wingPattern) => {
    const calls = [], g = new Proxy({}, { get: (_, k) => (...a) => calls.push([k, ...a]), set: (_, k, v) => { calls.push(['set ' + k, v]); return true; } });
    drawSurfacePaint(g, { wingPattern, colors: LIVERY_PALETTES[2] });
    return calls;
  };
  const classic = JSON.stringify(record('classic'));
  for (const wp of WING_PATTERNS) {
    const calls = record(wp);
    for (const [k, x, y, w, h] of calls) if (k === 'fillRect') assert.ok(x >= -0.01 && y >= -0.01 && x + w <= 1024.01 && y + h <= 512.01, `${wp}: ${x},${y},${w},${h}`);
    if (wp !== 'classic') assert.notEqual(JSON.stringify(calls), classic, wp);
    // every pattern uses the primary color somewhere
    assert.ok(calls.some(([k, v]) => k === 'set fillStyle' && v === '#9c0d12'), wp);
  }
});
