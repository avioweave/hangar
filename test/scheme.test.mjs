// Paint schemes as text (src/common/scheme.js) and named schemes by name: Lewis's 'Charcoal & Gold' is the example.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import {
  MODELS, parseColorText, colorHex, schemeOf, schemeToString, schemeToJson, parseScheme, applyScheme, schemeToParam, schemeFromUrl,
  SchemeError, findPreset, LIVERY_PALETTES,
} from '../src/index.js';

const CG = { base: 0x2e3135, primary: 0xb9bec4, accent: 0xc9a227 };
const CG_TEXT = 'avioweave-scheme v1 whorl pattern=belly-band second=plain base=#2E3135 primary=#B9BEC4 accent=#C9A227 reg=N123AW';

test('every accepted color form reads as the same color', () => {
  for (const t of ['#2E3135', '#2e3135', '2E3135', '0x2E3135', 'rgb(46,49,53)', 'rgb( 46, 49, 53 )', '46,49,53', '46, 49, 53', '46 49 53', ' 46 49 53 ', 0x2e3135]) {
    assert.equal(parseColorText(t), 0x2e3135, String(t));
  }
  assert.equal(parseColorText('#abc'), 0xaabbcc);
  assert.equal(colorHex(0x2e3135), '#2E3135');
});

test('bad colors are refused (null), never guessed', () => {
  for (const t of ['', 'gold', '#2E313', '#2E31355', 'GGHHII', 'rgb(256,0,0)', '46,49', '46,49,53,1', 'rgb(46,49,53', '46;49;53', 'abc', null, undefined, {}, -1, 0x1000000, 1.5]) {
    assert.equal(parseColorText(t), null, String(t));
  }
});

test("'Charcoal & Gold' is a shared color set (K/L reach it) and a named scheme on every model", () => {
  const pal = LIVERY_PALETTES.find((p) => p.name === 'Charcoal & Gold');
  assert.deepEqual([pal.base, pal.primary, pal.accent], [CG.base, CG.primary, CG.accent]);
  for (const id of ['needle', 'whorl', 'bobbin']) assert.ok(findPreset(MODELS[id].paint, 'Charcoal & Gold'), id);
  assert.equal(findPreset(MODELS.whorl.paint, 'charcoal and gold').name, 'Charcoal & Gold');
  assert.equal(findPreset(MODELS.whorl.paint, 'private').name, 'Charcoal & Gold', 'the old name still finds it');
});

test("selecting 'Charcoal & Gold' on Whorl gives the belly band and exactly #2E3135 / #B9BEC4 / #C9A227", () => {
  const h = MODELS.whorl.build({ levels: ['low'] });
  const l = h.setPreset('Charcoal & Gold');
  assert.equal(l.pattern, 'belly-band');
  assert.deepEqual({ base: l.colors.base, primary: l.colors.primary, accent: l.colors.accent }, CG);
  assert.throws(() => h.setPreset('nope'), /no scheme named "nope"/);
});

test('scheme text: parse, apply, copy back gives the identical string, on all three models', () => {
  const s = parseScheme(CG_TEXT);
  assert.deepEqual(s, { version: 1, model: 'whorl', type: null, pattern: 'belly-band', second: 'plain', colors: CG, registration: 'N123AW' });
  for (const id of ['needle', 'whorl', 'bobbin']) {
    const m = MODELS[id].build({ levels: ['low'] });
    m.setPreset('Charcoal & Gold');
    const own = schemeToString(schemeOf(m));
    const m2 = MODELS[id].build({ levels: ['low'] });
    const r = applyScheme(m2, parseScheme(own));
    assert.deepEqual(r.skipped, [], id);
    assert.equal(schemeToString(schemeOf(m2)), own, `${id}: string -> apply -> copy`);
    // and as JSON
    const m3 = MODELS[id].build({ levels: ['low'] });
    applyScheme(m3, parseScheme(schemeToJson(schemeOf(m), MODELS[id].aircraftType)));
    assert.equal(schemeToString(schemeOf(m3)), own, `${id}: JSON round trip`);
  }
});

test("a scheme from another model applies the colors and says plainly what it couldn't", () => {
  const b = MODELS.bobbin.build({ levels: ['low'] });
  const r = applyScheme(b, parseScheme(CG_TEXT));
  assert.deepEqual({ base: b.livery.colors.base, primary: b.livery.colors.primary, accent: b.livery.colors.accent }, CG);
  assert.deepEqual(r.applied, ['colors', 'second'], 'Bobbin has a plain underside too');
  assert.equal(r.skipped.length, 2);
  assert.match(r.skipped.join(' | '), /no "belly-band" pattern/);
  assert.match(r.skipped.join(' | '), /wears no tail number/);
  const n = MODELS.needle.build({ levels: ['low'] });
  const rn = applyScheme(n, parseScheme(CG_TEXT.replace('N123AW', 'N1ABC')));
  assert.match(rn.skipped.join(' | '), /tail number "N1ABC" refused/, 'a mark in no registration format is refused, and said so');
});

test('the liveries gallery selection record (colors + registration) reads as a scheme', () => {
  const s = parseScheme(JSON.stringify({ id: 'C09', type: 'airplane', colors: { base: '#2E3135', primary: 'rgb(185,190,196)', accent: '201,162,39' }, registration: 'NAVIO' }));
  assert.deepEqual(s.colors, CG); assert.equal(s.type, 'airplane'); assert.equal(s.registration, 'NAVIO');
});

test('bad scheme text is refused with a short reason', () => {
  const bad = {
    '': /nothing to paste/, 'hello': /should start with/, 'avioweave-scheme': /missing version/, 'avioweave-scheme v2 whorl base=#000000 primary=#000000 accent=#000000': /newer/,
    'avioweave-scheme v1 whorl base=#000000 primary=#000000': /missing accent/, 'avioweave-scheme v1 whorl base=gold primary=#000000 accent=#000000': /isn't a color/,
    '{"colors":{"base":"#000000"}}': /primary color/, '{nope': /not valid JSON/, '{"format":"other"}': /unknown format/,
  };
  for (const [t, re] of Object.entries(bad)) assert.throws(() => parseScheme(t), (e) => e instanceof SchemeError && re.test(e.message), t);
});

test('share link: ?scheme= round-trips, and reads alongside other parameters and a hash', () => {
  const s = parseScheme(CG_TEXT), p = schemeToParam(s);
  assert.doesNotMatch(p, /[ #&?]/);
  assert.deepEqual(schemeFromUrl(`https://lewismoten.github.io/avioweave-hangar/?model=whorl&scheme=${p}#whorl`), s);
  assert.equal(schemeToString(schemeFromUrl(`?scheme=${p}`)), CG_TEXT);
  assert.equal(schemeFromUrl('https://x/?model=whorl'), null);
});
