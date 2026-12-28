import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './helpers/fake-document.mjs';
import { readPng } from './helpers/png.mjs';
import {
  designFromJson, sourceUV, atlasUV, LIVERY_ATLAS, LIVERY_SURFACES, liveryPaint, bodyIdRect, liverySpot, islandUV, NOSE_END,
  MODELS, buildNeedle,
} from '../src/index.js';
import { WING, wingLE, wingChord, wingY, STAB, ELEV, FIN, RUDDER, section, Z0, Z1 } from '../src/models/needle/shape.js';
import { marksPlacement } from '../src/models/needle/livery-uv.js';

const DIR = new URL('./fixtures/liveries/', import.meta.url);
// the first batch (v1) and Fleet (v2, test/fixtures/fleet): both must land on the same islands
const FIXTURES = ['C09-Tailored-Tip', 'C02-Spearpoint', 'O37-Monarch', '../fleet/C09-Tailored-Tip', '../fleet/O37-Monarch', '../fleet/O12-Greek-Key'];
const load = (f) => { const url = new URL(f + '/livery.json', DIR); return designFromJson(JSON.parse(readFileSync(url, 'utf8')), url.href); };
const png = (d, a, kind = 'mask') => readPng(new URL(kind === 'mask' ? d.maskUrls[a] : d.textureUrls[a]));

// a point on the physical edge of each surface, as Needle's islands see it: [x, y, z] in airplane coordinates
const S = WING.span, sw = 3.0, st = 0.9, sf = 0.65;
const EDGE_POINTS = {
  wing: (side) => ({
    tip: [side * (S - 0.001), wingY(S), wingLE(S) + 0.5 * wingChord(S)],
    root: [side * 0.3, wingY(0.3), wingLE(0.3) + 0.5 * wingChord(0.3)],
    leading: [side * sw, wingY(sw), wingLE(sw)],
    trailing: [side * sw, wingY(sw), wingLE(sw) + wingChord(sw)],
  }),
  horizontalStabilizer: (side) => ({
    tip: [side * (STAB.x0 + STAB.span), STAB.y, STAB.le(STAB.span) + 0.2],
    root: [side * 0.07, STAB.y, STAB.le(0.01) + 0.2],
    leading: [side * (STAB.x0 + st), STAB.y, STAB.le(st)],
    trailing: [side * (STAB.x0 + st), STAB.y, ELEV.le(st) + ELEV.chord(st)],
  }),
  body: (side) => { const z = 1.0, q = section(z); return { forward: [side * 0.5, 1.2, NOSE_END + 0.001], aft: [side * 0.05, 1.3, Z1], upper: [side * 0.1, q.top, z], lower: [side * 0.1, q.bot, z] }; },
  nose: (side) => { const z = -3.05, q = section(z); return { forward: [side * 0.2, 1.2, Z0 + 0.001], aft: [side * 0.5, 1.2, NOSE_END - 0.001], upper: [side * 0.1, q.top, z], lower: [side * 0.1, q.bot, z] }; },
  fin: (side) => ({
    forward: [side * 0.02, FIN.y + sf, FIN.le(sf)], aft: [side * 0.02, FIN.y + sf, RUDDER.le(sf) + RUDDER.chord(sf)],
    upper: [side * 0.02, FIN.y + FIN.span, FIN.le(FIN.span) + 0.2], lower: [side * 0.02, FIN.y + 0.001, FIN.le(0) + 0.3],
  }),
};
const KIND = { wing: 'surface', horizontalStabilizer: 'surface', fin: 'surface', body: 'skin', nose: 'skin' };

test('livery fixtures: designs read, every surface listed, Needle declares the livery option', () => {
  assert.ok(MODELS.needle.paint.livery && MODELS.needle.paint.livery.surfaces.length === 14);
  for (const f of FIXTURES) {
    const d = load(f);
    assert.deepEqual(Object.keys(d.surfaces).sort(), [...LIVERY_SURFACES].sort(), f);
    for (const k of ['primary', 'accent', 'base']) assert.equal(typeof d.colors[k], 'number');
    assert.ok(d.maskUrls.wing.endsWith('wing-mask.png'));
  }
});

test('orientation: every surface edge in livery.json (screenEdges + flips) lands on the same edge of Needle\'s islands', () => {
  for (const f of FIXTURES) {
    const d = load(f);
    for (const key of LIVERY_SURFACES) {
      const [part, a, b] = key.split('.'), side = a === 'left' ? -1 : 1, s = d.surfaces[key];
      const edges = s.screenEdges, pts = EDGE_POINTS[part](side);
      // display edges: screen left (u = 0), right (u = 1), top (v = 0), bottom (v = 1)
      const disp = [[0, 0.5, 0], [1, 0.5, 0], [0.5, 0, 1], [0.5, 1, 1]];
      edges.forEach((edge, i) => {
        const [du, dv, axis] = disp[i], want = sourceUV(d, key, du, dv)[axis];
        const p = pts[edge]; assert.ok(p, `${key}: no point for ${edge}`);
        const spot = liverySpot(KIND[part], ...p), got = axis ? spot.v : spot.u;
        const asset = part === 'horizontalStabilizer' ? 'wing' : part;
        assert.equal(spot.asset, asset, `${f} ${key} ${edge}: island ${spot.island}`);
        assert.ok(Math.abs(got - want) < 0.03, `${f} ${key} ${b || ''} ${edge}: source ${axis ? 'v' : 'u'} ${got.toFixed(3)} vs livery.json ${want}`);
      });
    }
  }
});

test('mask math: paint = r*primary + g*accent + b*base in linear color matches the designs\' own color images', () => {
  for (const f of FIXTURES) {
    const d = load(f);
    for (const a of ['wing', 'body', 'nose', 'fin']) {
      const m = png(d, a), c = png(d, a, 'color');
      let checked = 0, worst = 0, off = 0;
      for (let y = 2; y < m.height; y += 7) for (let x = 2; x < m.width; x += 7) {
        const i = (y * m.width + x) * 3, r = m.data[i], g = m.data[i + 1], b = m.data[i + 2];
        assert.ok(Math.abs(r + g + b - 255) <= 3, `${f} ${a}: channels sum ${r + g + b}`);
        if (Math.max(r, g, b) < 254) continue;   // solid pixels only (box-filtered edges average in sRGB)
        const want = liveryPaint([r / 255, g / 255, b / 255], d.colors), j = (y * c.width + x) * 3;
        const diff = Math.max(Math.abs(((want >> 16) & 255) - c.data[j]), Math.abs(((want >> 8) & 255) - c.data[j + 1]), Math.abs((want & 255) - c.data[j + 2]));
        worst = Math.max(worst, diff); checked++; if (diff > 4) off++;
      }
      // a few pixels next to shape edges differ (the fixtures were box-filtered from the full-size images)
      assert.ok(checked > 100 && off <= checked * 0.01 && worst <= 16, `${f} ${a}: ${checked} pixels, ${off} off, worst ${worst}`);
    }
  }
  // half primary, half base is a linear mix: brighter than the sRGB average
  const mid = liveryPaint([0.5, 0, 0.5], { primary: 0x000000, accent: 0, base: 0xffffff });
  assert.equal(mid & 255, 188);
});

test('C09 (tip cuffs): the primary red reaches both wingtips, top and bottom, and the fin tip; the body ID box is base', () => {
  const d = load('C09-Tailored-Tip'), wing = png(d, 'wing'), fin = png(d, 'fin'), body = png(d, 'body');
  const role = (img, u, v) => { const [r, g, b] = img.at(u, v); return r > 200 ? 'primary' : g > 200 ? 'accent' : b > 200 ? 'base' : 'mixed'; };
  for (const side of [-1, 1]) {
    const s = 4.85, spot = liverySpot('surface', side * s, wingY(s), wingLE(s) + 0.1 * wingChord(s));
    assert.equal(role(wing, spot.u, spot.v), 'primary', `wingtip ${side}`);
    const root = liverySpot('surface', side * 1.0, wingY(1), wingLE(1) + 0.5 * wingChord(1));
    assert.equal(role(wing, root.u, root.v), 'base', `wing root ${side}`);
    const ft = liverySpot('surface', side * 0.02, FIN.y + 1.25, FIN.le(1.25) + 0.1);
    assert.equal(ft.island, 'fin'); assert.equal(role(fin, ft.u, ft.v), 'primary', `fin tip ${side}`);
  }
  const r = bodyIdRect(d, 'left'), r2 = bodyIdRect(d, 'right');
  assert.deepEqual(r.map((x) => +x.toFixed(3)), r2.map((x) => +x.toFixed(3)), 'the same box on both sides in source space');
  assert.equal(role(body, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2), 'base');
  const m = marksPlacement(r);
  assert.ok(m.za >= NOSE_END + r[0] * (Z1 - NOSE_END) - 1e-9 && m.zb <= NOSE_END + r[2] * (Z1 - NOSE_END) + 1e-9, JSON.stringify(m));
});

test('atlas: the four assets never overlap and keep gutters; atlasUV stays inside each rectangle', () => {
  const R = ['wing', 'body', 'nose', 'fin', 'base'].map((k) => [k, LIVERY_ATLAS[k]]);
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
    const [, a] = R[i], [, b] = R[j];
    const apart = a.x + a.w + 16 <= b.x || b.x + b.w + 16 <= a.x || a.y + a.h + 16 <= b.y || b.y + b.h + 16 <= a.y;
    assert.ok(apart, `${R[i][0]} / ${R[j][0]}`);
  }
  const [u, v] = atlasUV('fin', 1.2, -0.5), f = LIVERY_ATLAS.fin;
  assert.ok(Math.abs(u - (f.x + f.w) / LIVERY_ATLAS.W) < 1e-9 && Math.abs(v - f.y / LIVERY_ATLAS.H) < 1e-9);
});

test('every level gets clean livery UVs (non-indexed, inside the atlas) and the registration moves into the body ID box', () => {
  const d = load('C09-Tailored-Tip');
  const plane = buildNeedle();
  const fakeAtlas = { isTexture: true };
  plane.setDesign(d, fakeAtlas);
  for (const k of plane.builtLevels) {
    let meshes = 0;
    plane.levels[k].group.traverse((m) => {
      if (!m.isMesh || !m.material.userData.livery) return;
      const uv = m.geometry.attributes.liveryUv; assert.ok(uv, `${k} ${m.name}`); assert.equal(m.geometry.index, null);
      for (let i = 0; i < uv.count; i++) assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1);
      meshes++;
    });
    assert.ok(meshes >= 3, `${k}: ${meshes}`);
  }
  assert.equal(plane.liveryUniforms.liveryOn.value, 1);
  assert.equal(plane.livery.colors.base, d.colors.base);
  const reg = []; plane.levels.high.group.traverse((m) => { if (m.name === 'registration') { m.geometry.computeBoundingBox(); reg.push(m.geometry.boundingBox); } });
  const r = bodyIdRect(d, 'left');
  for (const b of reg) {
    assert.ok(b.min.z >= NOSE_END + r[0] * (Z1 - NOSE_END) - 0.01 && b.max.z <= NOSE_END + r[2] * (Z1 - NOSE_END) + 0.01, `z ${b.min.z}..${b.max.z}`);
    const q = section((b.min.z + b.max.z) / 2), vTop = (q.top - b.max.y) / (q.top - q.bot), vBot = (q.top - b.min.y) / (q.top - q.bot);
    assert.ok(vTop >= r[1] - 0.05 && vBot <= r[3] + 0.05, `v ${vTop}..${vBot} in ${r}`);
  }
  plane.setDesign(null);
  assert.equal(plane.liveryUniforms.liveryOn.value, 0);
  assert.notEqual(plane.livery.colors.base, undefined);
  // islands at the seams: nose and body meet at the cowl's aft edge
  assert.equal(islandUV('nose', 0.5, 1.2, NOSE_END)[1], 1);
  assert.equal(islandUV('body', 0.5, 1.2, NOSE_END)[1], 0);
});
