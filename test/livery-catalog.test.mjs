// AvioWeave Liveries catalogs (Fleet v2 and the first batch): transforms (rotation before flips), palettes, URLs,
// search, the gallery's selection message, the same-origin base URL, and Needle's remapping for unusual layouts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import './helpers/fake-document.mjs';
import { readPng } from './helpers/png.mjs';
import {
  surfaceMatrix, applyMatrix, composeMatrix, invertMatrix, isIdentity, paletteColors, hasColorful, designFromRecord, designFromJson,
  resolveSurface, thumbnailUrl, filterCatalog, findDesign, catalogRecords, liveriesBase, loadLiveryCatalog, normSelection, recordTypes,
  recordVersion, liveryPaint, designRemap, remapLiveryUV, STANDARD_SURFACES, LIVERY_SURFACES, surfaceKeyOf, buildNeedle, MODELS,
  liveryTypeOf, modelForLiveryType, sourceUV, bodyIdRect, DEFAULT_LIVERIES_BASE,
} from '../src/index.js';

const FLEET = new URL('./fixtures/fleet/', import.meta.url);
const CATALOG_URL = new URL('catalog.json', FLEET).href;
const catalog = JSON.parse(readFileSync(new URL(CATALOG_URL)));
const c09 = catalog.find((r) => r.id === 'C09');
const near = (a, b, eps = 1e-9) => a.every((x, i) => Math.abs(x - b[i]) <= eps);

// An independent oracle for the README rule, written as the image operations themselves: rotate the stored image
// clockwise by `rot`, then flip it. Where does display (u, v) come from in the stored image? Walk it backwards.
function oracle(s, u, v) {
  if (s.flipU) u = 1 - u;
  if (s.flipV) v = 1 - v;
  for (let r = s.rotationDegrees || 0; r > 0; r -= 90) [u, v] = [v, 1 - u];   // undo one clockwise quarter turn
  return [u, v];
}

test('surfaceMatrix: flips, quarter turns and rotation-before-flips agree with the image-operation oracle', () => {
  const pts = [[0, 0], [1, 0], [0, 1], [0.25, 0.75], [0.9, 0.1]];
  for (const rotationDegrees of [0, 90, 180, 270]) for (const flipU of [false, true]) for (const flipV of [false, true]) {
    const s = { flipU, flipV, rotationDegrees }, m = surfaceMatrix(s);
    for (const [u, v] of pts) assert.ok(near(applyMatrix(m, u, v), oracle(s, u, v)), JSON.stringify({ s, u, v }));
  }
  // the blimp's horizontal fins (rotated 90 degrees) cannot be a flip: the source axes swap
  const fin = c09.surfaces['blimp.horizontalFin.left.top'];
  assert.equal(fin.rotationDegrees, 90);
  const m = surfaceMatrix(fin);
  assert.equal(m[0][0], 0); assert.equal(m[1][1], 0);
  assert.ok(near(applyMatrix(m, 0.2, 0.7), oracle(fin, 0.2, 0.7)));
  // a surface's own matrix wins; non-quarter turns are refused
  assert.deepEqual(surfaceMatrix({ matrix: [[0, 1, 0], [1, 0, 0]], flipU: true }), [[0, 1, 0], [1, 0, 0]]);
  assert.throws(() => surfaceMatrix({ rotationDegrees: 45 }), /quarter turn/);
  // compose / invert round trip
  const a = surfaceMatrix({ flipU: true, rotationDegrees: 90 }), inv = invertMatrix(a);
  assert.ok(isIdentity(composeMatrix(a, inv)) && isIdentity(composeMatrix(inv, a)));
});

test('surfaceMatrix matches the Fleet batch\'s own helper (surfaces.mjs) on every surface of every design, when the batch is here', { skip: !existsSync('/home/ai/files/private/incoming/fleet/AeroWeave-Fleet/surfaces.mjs') && 'Fleet batch not on this machine' }, async () => {
  const dir = '/home/ai/files/private/incoming/fleet/AeroWeave-Fleet/';
  const { resolveSurface: theirs } = await import(pathToFileURL(dir + 'surfaces.mjs').href);
  const all = JSON.parse(readFileSync(dir + 'catalog.json'));
  const base = pathToFileURL(dir + 'catalog.json').href;
  let n = 0;
  assert.equal(all.length, 90);
  for (const r of all) {
    assert.deepEqual(recordTypes(r), ['airplane', 'helicopter', 'paraglider', 'balloon', 'blimp']);
    assert.deepEqual(Object.fromEntries(Object.entries(r.types).map(([t, k]) => [t, k.length])), { airplane: 14, helicopter: 10, paraglider: 8, balloon: 4, blimp: 10 });
    for (const key of Object.keys(r.surfaces)) for (const pal of ['default', 'colorful']) {
      const t = theirs(r, key, base, pal), mine = resolveSurface(r, key, base, pal);
      assert.ok(t.matrix.every((row, i) => near(row, mine.matrix[i])), `${r.id} ${key}`);
      assert.equal(mine.texture, t.texture); assert.equal(mine.mask, t.mask); assert.equal(mine.wrapU, t.wrapU);
      assert.deepEqual(paletteColors(r, r.assets[r.surfaces[key].asset].paletteSource, pal), Object.fromEntries(Object.entries(t.colors).map(([k, c]) => [k, parseInt(c.slice(1), 16)])));
      n++;
    }
  }
  assert.ok(n > 8000, String(n));
});

test('palettes: key colors, colorful per aircraft type, custom over the key, first-batch fallback', () => {
  assert.deepEqual(paletteColors(c09, 'airplane', 'default'), { primary: 0xD71928, accent: 0x1548AC, base: 0xFFFFFF });
  const col = c09.aircraftPalettes.airplane.colorful;
  assert.deepEqual(paletteColors(c09, 'airplane', 'colorful'), { primary: parseInt(col.primary.slice(1), 16), accent: parseInt(col.accent.slice(1), 16), base: parseInt(col.base.slice(1), 16) });
  assert.notDeepEqual(paletteColors(c09, 'helicopter', 'colorful'), paletteColors(c09, 'airplane', 'colorful'));
  assert.deepEqual(paletteColors(c09, 'airplane', 'custom', { primary: '#00ff00', accent: 'nope' }), { primary: 0x00ff00, accent: 0x1548AC, base: 0xFFFFFF });
  assert.ok(hasColorful(c09));
  const v1 = JSON.parse(readFileSync(new URL('./fixtures/liveries/C02-Spearpoint/livery.json', import.meta.url)));
  assert.equal(recordVersion(v1), 1); assert.equal(recordVersion(c09), 2);
  assert.deepEqual(recordTypes(v1), ['airplane']);
  assert.deepEqual(paletteColors(v1, 'airplane', 'colorful'), paletteColors(v1, 'airplane', 'default'));
  assert.ok(!hasColorful(v1));
});

test('colorful PNGs are the shared mask times the colorful palette (the hangar can recolor instead of loading them)', () => {
  for (const r of catalog) {
    const d = designFromRecord(r, CATALOG_URL, { palette: 'colorful' });
    for (const a of ['wing', 'body', 'nose', 'fin']) {
      const m = readPng(new URL(d.maskUrls[a])), c = readPng(new URL(d.textureUrls[a]));
      assert.ok(d.textureUrls[a].endsWith(`${a}-colorful.png`));
      let checked = 0, off = 0;
      for (let y = 1; y < m.height; y += 3) for (let x = 1; x < m.width; x += 3) {
        const i = (y * m.width + x) * 3, px = [m.data[i], m.data[i + 1], m.data[i + 2]];
        if (Math.max(...px) < 254) continue;
        const want = liveryPaint(px.map((q) => q / 255), d.colors);
        const diff = Math.max(Math.abs(((want >> 16) & 255) - c.data[i]), Math.abs(((want >> 8) & 255) - c.data[i + 1]), Math.abs((want & 255) - c.data[i + 2]));
        checked++; if (diff > 6) off++;
      }
      assert.ok(checked > 50 && off <= checked * 0.02, `${r.id} ${a}: ${off}/${checked} off`);
    }
  }
});

test('designFromRecord: catalog entries resolve through their folder, livery.json through its own directory', () => {
  const d = designFromRecord(c09, CATALOG_URL, { type: 'airplane', palette: 'colorful' });
  assert.equal(d.version, 2); assert.equal(d.type, 'airplane'); assert.equal(d.palette, 'colorful');
  assert.deepEqual(Object.keys(d.maskUrls).sort(), ['body', 'fin', 'nose', 'wing']);
  assert.equal(d.maskUrls.wing, new URL('C09-Tailored-Tip/wing-mask.png', FLEET).href);
  assert.deepEqual(Object.keys(d.surfaces).sort(), [...LIVERY_SURFACES].sort());
  assert.ok(Object.values(d.wrap).every((w) => w === 'clamp'));
  const own = new URL('C09-Tailored-Tip/livery.json', FLEET).href;
  const e = designFromJson(JSON.parse(readFileSync(new URL(own))), own);
  assert.equal(e.maskUrls.fin, d.maskUrls.fin);
  assert.equal(e.textureUrls.fin, new URL('C09-Tailored-Tip/fin.png', FLEET).href);
  // other types list their own assets and wrap modes
  const balloon = designFromRecord(c09, CATALOG_URL, { type: 'balloon' });
  assert.deepEqual(Object.keys(balloon.maskUrls).sort(), ['basket', 'crown', 'gore', 'skirt']);
  assert.equal(balloon.wrap.gore, 'repeat'); assert.equal(balloon.wrap.crown, 'clamp');
  const blimp = designFromRecord(c09, CATALOG_URL, { type: 'blimp' });
  assert.ok(near(sourceUV(blimp, 'blimp.horizontalFin.left.top', 0.2, 0.7), oracle(c09.surfaces['blimp.horizontalFin.left.top'], 0.2, 0.7)));
  const v1 = JSON.parse(readFileSync(new URL('./fixtures/liveries/C02-Spearpoint/livery.json', import.meta.url)));
  assert.throws(() => designFromRecord(v1, 'http://x/', { type: 'helicopter' }), /no helicopter surfaces/);
  // body ID: the same rectangle on both sides in source space, as in the first batch
  assert.deepEqual(bodyIdRect(d, 'left').map((x) => +x.toFixed(3)), bodyIdRect(d, 'right').map((x) => +x.toFixed(3)));
});

test('thumbnails: the catalog\'s own when present, else the type\'s main color image in the palette', () => {
  assert.equal(thumbnailUrl(c09, CATALOG_URL, 'airplane'), new URL('C09-Tailored-Tip/body.png', FLEET).href);
  assert.equal(thumbnailUrl(c09, CATALOG_URL, 'airplane', 'colorful'), new URL('C09-Tailored-Tip/body-colorful.png', FLEET).href);
  assert.equal(thumbnailUrl(c09, CATALOG_URL, 'helicopter'), new URL('C09-Tailored-Tip/cabin.png', FLEET).href);
  assert.equal(thumbnailUrl({ ...c09, thumbnail: 'thumb.webp' }, CATALOG_URL), new URL('C09-Tailored-Tip/thumb.webp', FLEET).href);
  assert.equal(thumbnailUrl({ ...c09, thumbnails: { airplane: { default: 't/a.png', colorful: 't/a-c.png' } } }, CATALOG_URL, 'airplane', 'colorful'), new URL('C09-Tailored-Tip/t/a-c.png', FLEET).href);
});

test('search: by type and every word of id, name, collection, series or earlier motif', () => {
  assert.equal(filterCatalog(catalog, { type: 'airplane' }).length, 3);
  assert.deepEqual(filterCatalog(catalog, { type: 'airplane', query: 'monarch' }).map((r) => r.id), ['O37']);
  assert.deepEqual(filterCatalog(catalog, { query: 'c09' }).map((r) => r.id), ['C09']);
  assert.deepEqual(filterCatalog(catalog, { query: 'original' }).map((r) => r.id).sort(), ['O12', 'O37']);
  assert.equal(filterCatalog(catalog, { query: 'original zzz' }).length, 0);
  assert.equal(filterCatalog(catalog, { type: 'submarine' }).length, 0);
  assert.equal(findDesign(catalog, 'o37').name, 'Monarch');
  assert.equal(catalogRecords({ designs: catalog }).length, 3);
  assert.throws(() => catalogRecords({ nope: 1 }), /no designs/);
});

test('liveries base: same origin next to the hangar by default, ?liveries= or an option overrides', () => {
  assert.equal(DEFAULT_LIVERIES_BASE, '../avioweave-liveries/');
  assert.equal(liveriesBase('https://lewismoten.github.io/avioweave-hangar/'), 'https://lewismoten.github.io/avioweave-liveries/');
  assert.equal(liveriesBase('https://lewismoten.github.io/avioweave-hangar/index.html#whorl'), 'https://lewismoten.github.io/avioweave-liveries/');
  assert.equal(liveriesBase('https://lewismoten.github.io/avioweave-hangar/?liveries=https://kaylee.tail4cc93a.ts.net:8506/liveries'), 'https://kaylee.tail4cc93a.ts.net:8506/liveries/');
  assert.equal(liveriesBase('http://127.0.0.1:9/avioweave-hangar/?liveries=../x/catalog.json'), 'http://127.0.0.1:9/x/');
  assert.equal(liveriesBase('http://127.0.0.1:9/avioweave-hangar/?liveries=../nope', { option: '/lv/' }), 'http://127.0.0.1:9/lv/');
});

test('loadLiveryCatalog: reads catalog.json from the base; a missing site rejects', async () => {
  const fake = (status, body) => async (url) => ({ ok: status === 200, status, json: async () => body, url });
  const got = await loadLiveryCatalog('https://h/avioweave-liveries/', { fetch: fake(200, catalog) });
  assert.equal(got.url, 'https://h/avioweave-liveries/catalog.json'); assert.equal(got.designs.length, 3);
  await assert.rejects(loadLiveryCatalog('https://h/avioweave-liveries/', { fetch: fake(404, null) }), /HTTP 404/);
  await assert.rejects(loadLiveryCatalog('https://h/x/', { fetch: fake(200, []) }), /no designs/);
});

test('gallery selection message: palette names, custom colors, registration, junk refused', () => {
  assert.deepEqual(normSelection({ id: 'C02', type: 'airplane', palette: 'colorful', registration: 'nweave' }), { id: 'C02', type: 'airplane', palette: 'colorful', registration: 'NWEAVE' });
  assert.deepEqual(normSelection({ id: 'C02', palette: 'key' }), { id: 'C02', palette: 'default' });
  assert.deepEqual(normSelection({ id: 'O37', type: 'airplane', colors: { primary: '#00aa55', accent: '112233', base: 'bad' } }), { id: 'O37', type: 'airplane', palette: 'custom', colors: { primary: '#00AA55', accent: '#112233' } });
  assert.deepEqual(normSelection({ id: 'O37', palette: 'custom' }), { id: 'O37', palette: 'default' });
  assert.deepEqual(normSelection(JSON.stringify({ id: 'C09', type: 'helicopter' })), { id: 'C09', type: 'helicopter', palette: 'default' });
  assert.deepEqual(normSelection({ selection: { id: 'C09' } }), { id: 'C09', palette: 'default' });
  assert.deepEqual(normSelection({ id: null }), { off: true });
  for (const bad of [null, 7, '{', { id: '<script>' }, { id: '' }, { type: 'airplane' }]) assert.equal(normSelection(bad), null, JSON.stringify(bad));
  assert.equal(normSelection({ id: 'C09', type: 'spaceship' }).type, undefined);
});

test('models: Needle wears airplane liveries; Whorl and Bobbin have none yet', () => {
  assert.equal(liveryTypeOf('needle'), 'airplane');
  assert.equal(liveryTypeOf('whorl'), null); assert.equal(liveryTypeOf('bobbin'), null); assert.equal(liveryTypeOf('spindle'), null);
  assert.equal(modelForLiveryType('airplane'), 'needle'); assert.equal(modelForLiveryType('helicopter'), null); assert.equal(modelForLiveryType('balloon'), 'skein');
  assert.deepEqual(MODELS.needle.paint.livery.versions, [1, 2]);
  assert.deepEqual(Object.fromEntries(Object.entries(MODELS).map(([id, m]) => [id, m.aircraftType])), { needle: 'airplane', spindle: 'airplane', whorl: 'helicopter', bobbin: 'paraglider', tatting: null, skein: 'balloon', darner: 'blimp', doily: null });   // (0.10.0 Spindle is an airplane but wears none yet; 0.6.9: no weight-shift type; 0.7.0 Skein wears balloon designs)
});

test('stable entry: every model has the livery methods; Whorl and Bobbin refuse a design clearly, accept null', async () => {
  const d = designFromRecord(c09, CATALOG_URL);
  for (const id of ['whorl', 'bobbin', 'spindle']) {
    const m = MODELS[id].build({});
    assert.equal(m.wearsLiveries, false); assert.equal(m.liveryType, MODELS[id].aircraftType);
    assert.equal(m.setDesign(null), null);
    assert.throws(() => m.setDesign(d, {}), /doesn't wear (helicopter|paraglider|airplane) liveries yet/);
    await assert.rejects(m.applyDesign(d), /liveries yet/);
    assert.equal(m.setDesignColors({ primary: 0 }), null);
  }
  assert.equal(buildNeedle({ levels: ['low'] }).wearsLiveries, true);
});

test('Needle remap: standard layouts need none; a design with other flips or a rotation is remapped through its matrix', () => {
  for (const r of catalog) assert.equal(designRemap(designFromRecord(r, CATALOG_URL)), null, r.id);
  assert.equal(surfaceKeyOf('wing', -3, 5), 'wing.left.top'); assert.equal(surfaceKeyOf('stab', 1, 0), 'horizontalStabilizer.right.bottom');
  assert.equal(surfaceKeyOf('fin', 0.01, 2), 'fin.right');
  for (const k of LIVERY_SURFACES) assert.equal(STANDARD_SURFACES[k].flipU, c09.surfaces[k].flipU, k);
  // a made-up layout: the left fin stored rotated a quarter turn, the right wing top stored mirrored
  const odd = structuredClone(c09);
  odd.surfaces['fin.left'].rotationDegrees = 90;
  odd.surfaces['wing.right.top'].flipU = true;
  const d = designFromRecord(odd, CATALOG_URL);
  const remap = designRemap(d);
  assert.ok(remap && isIdentity(remap['fin.right'].m) && !isIdentity(remap['fin.left'].m));
  // Needle's source u on the right wing top runs root -> tip; with flipU the design's source runs tip -> root
  assert.ok(near(applyMatrix(remap['wing.right.top'].m, 0.2, 0.4), [0.8, 0.4]));
  // fin.left: display (u, v) = standard source (fin.left has no flips) -> design source = undo the quarter turn
  assert.ok(near(applyMatrix(remap['fin.left'].m, 0.2, 0.4), [0.4, 0.8]));
  const plane = buildNeedle({ levels: ['low'] });
  const snap = () => { const out = []; plane.levels.low.group.traverse((m) => { if (m.geometry?.attributes?.liveryUv) out.push(Array.from(m.geometry.attributes.liveryUv.array)); }); return out.flat(); };
  plane.setDesign(designFromRecord(c09, CATALOG_URL), { isTexture: true });
  const plain = snap();
  plane.setDesign(d, { isTexture: true });
  const moved = snap();
  assert.equal(plain.length, moved.length);
  assert.ok(moved.some((x, i) => Math.abs(x - plain[i]) > 1e-4), 'some UVs moved');
  plane.setDesign(designFromRecord(c09, CATALOG_URL, { palette: 'colorful' }), { isTexture: true });
  const back = snap();
  assert.ok(back.length === plain.length && back.every((x, i) => Math.abs(x - plain[i]) < 1e-6), 'back to the standard layout');
  assert.equal(plane.view.design.palette, 'colorful');
  plane.setDesignColors({ primary: '#00ff00' }, 'custom');
  assert.equal(plane.design.colors.primary, 0x00ff00); assert.equal(plane.view.design.palette, 'custom');
  assert.throws(() => plane.setDesign(designFromRecord(c09, CATALOG_URL, { type: 'helicopter' }), { isTexture: true }), /airplane liveries/);
});
