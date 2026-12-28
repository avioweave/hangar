// The paint system every model shares (src/common/paint.js) and each model's paint declaration in the registry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MODELS, PAINT_ROLES, ROLE_KEY, roleColor, PALETTES, LIVERY_PALETTES, normColors, paintProblems, normModelLivery, stepList,
  SIDE_PATTERNS, sideBands, sidePaintAt, LIVERY_PATTERNS, WHORL_PAINT, WHORL_PRESETS, TIP_COLORS,
} from '../src/index.js';

test('three roles for every model: base, stripe (colors.primary) and accent; one shared list of color sets', () => {
  assert.deepEqual(PAINT_ROLES, ['base', 'stripe', 'accent']);
  assert.deepEqual(ROLE_KEY, { base: 'base', stripe: 'primary', accent: 'accent' });
  assert.equal(PALETTES, LIVERY_PALETTES);
  const c = PALETTES[2];
  assert.equal(roleColor(c, 'stripe'), c.primary);
  assert.deepEqual(normColors({ base: '#123456', stripe: 'rgb(1, 2, 3)' }), { base: 0x123456, primary: 0x010203, accent: PALETTES[0].accent });
});

test('every model in the registry declares its paint: parts per role, patterns, a second list, schemes, tail number', () => {
  for (const [id, m] of Object.entries(MODELS)) {
    assert.deepEqual(paintProblems(m.paint), [], id);
    for (const r of PAINT_ROLES) assert.ok(m.paint.roles[r].length >= 2, `${id} ${r}`);
    assert.ok(m.paint.patterns.length >= 4, `${id}: at least four patterns`);
    assert.ok(m.paint.presets[0].name, id);
  }
  assert.deepEqual(paintProblems({ roles: { base: ['x'] }, patterns: [], presets: [] }).length > 3, true);
  assert.deepEqual(MODELS.needle.paint.patterns, LIVERY_PATTERNS, 'Needle keeps its six body patterns');
  assert.equal(MODELS.needle.paint.presets[0].second, 'avioweave');
});

test('normModelLivery: unknown patterns fall back to the model default; second may be called wingPattern', () => {
  const l = normModelLivery(WHORL_PAINT, { pattern: 'nope', wingPattern: 'yellow-tips', colors: { base: 'navy' } });
  assert.equal(l.pattern, 'avioweave');
  assert.equal(l.second, 'yellow-tips');
  assert.equal(l.registration, 'NAVIO');
  assert.equal(l.colors.base, PALETTES[0].base, 'a CSS name needs a page; in node it falls back');
  const noReg = normModelLivery({ ...WHORL_PAINT, registration: false }, { registration: 'N0AB' });
  assert.equal(noReg.registration, null);
  assert.equal(normModelLivery(WHORL_PAINT, { registration: 'N1ABC' }).registration, 'NAVIO', 'not a registration format (two letters at most after the digits)');
  assert.equal(normModelLivery(WHORL_PAINT, { registration: 'N123' }).registration, 'N123', 'a real N-number format is accepted (0.6.2)');
  assert.equal(stepList(['a', 'b', 'c'], 'c'), 'a'); assert.equal(stepList(['a', 'b', 'c'], 'a', -1), 'c'); assert.equal(stepList(['a', 'b'], 'zz'), 'a');
});

test('side patterns: Needle\'s six plus checker-band and belly-band; each paints stripe and accent and leaves base', () => {
  assert.deepEqual(SIDE_PATTERNS.slice(0, 6), LIVERY_PATTERNS);
  for (const p of WHORL_PAINT.patterns) assert.ok(SIDE_PATTERNS.includes(p), p);
  for (const p of SIDE_PATTERNS) {
    const seen = new Set();
    for (let u = 0.02; u < 1; u += 0.02) for (let v = 0.02; v < 1; v += 0.02) seen.add(sidePaintAt(p, u, v));
    assert.deepEqual([...seen].sort(), ['accent', 'base', 'primary'], p);
    assert.ok(sideBands(p).length >= 2, p);
  }
  // the checker band alternates stripe and accent squares along the side
  const row = Array.from({ length: 6 }, (_, i) => sidePaintAt('checker-band', 0.06 + 0.88 * (i + 0.5) / 22, 0.43));
  assert.deepEqual(row, ['primary', 'accent', 'primary', 'accent', 'primary', 'accent']);
});

test('Whorl schemes are generic: AvioWeave, rescue, medical, police, news, Charcoal & Gold; no words painted on', () => {
  assert.deepEqual(WHORL_PRESETS.map((p) => p.name), ['AvioWeave', 'rescue', 'medical', 'police', 'news', 'Charcoal & Gold']);
  for (const p of WHORL_PRESETS) assert.deepEqual(Object.keys(p).filter((k) => k !== 'finish').sort(), ['colors', 'name', 'pattern', 'second'], p.name);   // (finish: optional, 0.6.3)
  assert.deepEqual(Object.keys(TIP_COLORS), WHORL_PAINT.second.patterns);
  // distinct looks: no two schemes share both pattern and base color
  assert.equal(new Set(WHORL_PRESETS.map((p) => p.pattern + p.colors.base)).size, WHORL_PRESETS.length);
});
