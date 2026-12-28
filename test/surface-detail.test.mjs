// Needle 0.6.3 surface detail: the generated maps (seams where PANEL says, continuous across uv borders, metal only
// where metal is), finishes, the scheme field, and the on / off switch restoring the materials exactly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import { buildNeedle } from '../src/models/needle/needle.js';
import { detailMaps, texel, PANEL, WING_PANEL, fuselageUV, wingUV, stabUV, finUV, FINISHES, normFinish, PART_FINISH, environmentTexture } from '../src/models/needle/surface-detail.js';
import { section, Z0, Z1, WING } from '../src/models/needle/shape.js';
import { schemeOf, schemeToString, parseScheme, schemeToJson } from '../src/common/scheme.js';
import { normSelection } from '../src/common/livery-catalog.js';

const maps = detailMaps(), F = maps.fuselage, S = maps.surface;
const fz = (z, v) => texel(F, ...fuselageUV(z, v));
// the darkest cavity within +-2 px of a point (a seam is about 3 px wide)
const darkest = (set, u, v) => { let m = 1; for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) m = Math.min(m, texel(set, u + dx / set.W, v + dy / set.H).cavity); return m; };

test('seams sit at the documented panel positions (cavity < 0.9 on the line, untouched paint 6 cm away)', () => {
  const U = (z) => fuselageUV(z, 0)[0];
  for (const v of [0.15, 0.45, 0.8]) {
    assert.ok(darkest(F, U(PANEL.firewall), v) < 0.9, `firewall seam at v ${v}`);
    for (const z of PANEL.buttLines) assert.ok(darkest(F, U(z), v) < 0.9, `butt line ${z} at v ${v}`);
  }
  assert.ok(darkest(F, U(-3.2), PANEL.cowlSplit.v) < 0.9, 'cowl split line');
  assert.ok(darkest(F, U(1.5), PANEL.lapLine.v) < 0.95, 'lap line');
  for (const z of [0.95, 1.75, 2.7]) { const t = fz(z, 0.6); assert.equal(t.cavity, 1, `plain skin at ${z}`); assert.ok(Math.abs(t.roughness - 0.5) < 0.01); }
  // wing: rib lines top and bottom, spar line, root seam
  for (const upper of [true, false]) {
    for (const s of WING_PANEL.ribLines) assert.ok(darkest(S, ...wingUV(s, 0.35, upper)) < 0.9, `rib ${s} ${upper ? 'top' : 'bottom'}`);
    assert.ok(darkest(S, ...wingUV(3.0, WING_PANEL.sparLine, upper)) < 0.95, 'spar line');
    assert.ok(darkest(S, ...wingUV(WING_PANEL.rootSeam, 0.5, upper)) < 0.9, 'root seam');
    assert.equal(texel(S, ...wingUV(2.1, 0.55, upper)).cavity, 1, 'plain wing skin');
  }
  assert.ok(darkest(S, ...stabUV(WING_PANEL.stabRib, 0.3)) < 0.9, 'stabilizer joint');
  assert.ok(darkest(S, ...finUV(WING_PANEL.finRib, 0.3)) < 0.9, 'fin joint');
});

test('no seam breaks at a uv border: fuselage lines reach the roof and keel (where both sides meet); wing ribs reach the leading edge on top and bottom', () => {
  const U = (z) => fuselageUV(z, 0)[0];
  for (const z of [PANEL.firewall, ...PANEL.buttLines]) for (const v of [0.003, 0.997]) assert.ok(darkest(F, U(z), v) < 0.92, `line ${z} at v ${v}`);
  for (const s of WING_PANEL.ribLines) {
    const top = darkest(S, ...wingUV(s, 0.004, true)), bottom = darkest(S, ...wingUV(s, 0.004, false));
    assert.ok(top < 0.92 && bottom < 0.92 && Math.abs(top - bottom) < 0.06, `rib ${s} meets at the leading edge: ${top} / ${bottom}`);
  }
  // the root seam runs the whole chord on both faces
  for (const c of [0.01, 0.99]) for (const up of [true, false]) assert.ok(darkest(S, ...wingUV(WING_PANEL.rootSeam, c, up)) < 0.92);
});

test('metalness: 0 on every paint region, 1 only on the listed bare-metal features', () => {
  // listed: cowl fasteners, oil door fasteners, antenna plates, static port, fuel cap rim
  const U = (z) => fuselageUV(z, 0)[0];
  assert.equal(fz(0.9, 0.99).metal, 1, 'top antenna plate');
  assert.equal(fz(1.4, 0.012).metal, 1, 'belly antenna plate');
  assert.equal(fz(PANEL.staticPort.z, PANEL.staticPort.v + 0.004).metal, 1, 'static port ring');
  { const f = WING_PANEL.fuelCap, [u, v] = wingUV(f.s, f.c, true); assert.equal(texel(S, u + f.r * 0.86 / (2 * WING.span), v).metal, 1, 'fuel cap rim'); }
  let fast = 0; for (let z = PANEL.cowlSplit.z0 + 0.06; z < PANEL.cowlSplit.z1 - 0.03; z += PANEL.cowlFasteners) fast += texel(F, U(z), PANEL.cowlSplit.v + 0.012).metal > 0.9 ? 1 : 0;
  assert.ok(fast >= 5, `cowl fasteners bare metal: ${fast}`);
  // every metal texel lies in a listed feature
  const inFeature = (z, v) => (Math.abs(v - PANEL.cowlSplit.v - 0.012) < 0.02 && z < PANEL.firewall) || Math.abs(z - (PANEL.firewall - 0.02)) < 0.012 || (z > PANEL.oilDoor.z0 && z < PANEL.oilDoor.z1 && v > PANEL.oilDoor.v1 - 0.04)
    || (z > 0.79 && z < 1.03 && v > 0.95) || (z > 1.32 && z < 1.48 && v < 0.05) || Math.hypot((z - PANEL.staticPort.z), (v - PANEL.staticPort.v) * 0.5) < 0.02;
  let bad = 0, total = 0;
  for (let y = 0; y < F.H; y += 2) for (let x = 0; x < F.W; x += 2) {
    const m = F.data[(y * F.W + x) * 4 + 2]; if (m < 26) continue;
    total++; const z = Z0 + (x + 0.5) / F.W * (Z1 - Z0), v = (y + 0.5) / F.H; if (!inFeature(z, v)) bad++;
  }
  assert.ok(total > 50 && bad === 0, `${bad} of ${total} metal texels outside the listed features`);
  // paint regions sampled on a grid away from features: metal 0
  for (let z = -2.6; z < 3.6; z += 0.37) for (const v of [0.1, 0.3, 0.6, 0.85]) if (!inFeature(z, v)) assert.equal(fz(z, v).metal, 0, `paint at ${z.toFixed(2)}, ${v}`);
  for (const s of [1.0, 2.0, 3.0, 4.2]) for (const c of [0.15, 0.5, 0.85]) for (const up of [true, false]) if (!(up && Math.abs(s - WING_PANEL.fuelCap.s) < 0.1)) assert.equal(texel(S, ...wingUV(s, c, up)).metal, 0);
});

test('finishes: gloss default; metallic slots; part finishes; the walkway and step are rough', () => {
  assert.deepEqual(normFinish({ primary: 'METALLIC', accent: 'chrome' }), { base: 'gloss', primary: 'metallic', accent: 'gloss' });
  assert.ok(FINISHES.gloss.roughness < FINISHES.satin.roughness && FINISHES.satin.roughness < FINISHES.matte.roughness);
  assert.equal(FINISHES.gloss.metalness, 0); assert.ok(FINISHES.metallic.metalness > 0.5);
  assert.equal(PART_FINISH.metal.metalness, 1);
  const w = WING_PANEL.walkway; assert.ok(texel(S, ...wingUV((w.s0 + w.s1) / 2, (w.c0 + w.c1) / 2, true)).roughness > 0.85, 'walkway');
  assert.ok(fz((PANEL.step.z0 + PANEL.step.z1) / 2, (PANEL.step.v0 + PANEL.step.v1) / 2).roughness > 0.8, 'step');
  assert.ok(environmentTexture().image.width === 256, 'built-in environment');
});

test('scheme: finish is an optional field (only non-gloss written); v1 readers that skip it still read the rest', () => {
  const p = buildNeedle({ levels: ['low'], level: 'low' }); p.setPreset('Charcoal & Gold');
  const s = schemeOf({ model: 'needle', livery: p.livery, paint: { registration: true } });
  assert.deepEqual(s.finish, { primary: 'metallic', accent: 'metallic' });
  const text = schemeToString(s);
  assert.match(text, / primary-finish=metallic accent-finish=metallic$/);
  assert.deepEqual(parseScheme(text).finish, { primary: 'metallic', accent: 'metallic' });
  assert.deepEqual(parseScheme(schemeToJson(s)).finish, { primary: 'metallic', accent: 'metallic' });
  assert.equal(parseScheme(text.replace('metallic', 'chrome')).finish.primary, undefined, 'unknown finish: ignored');
  assert.deepEqual(normSelection({ id: 'O46', finish: { primary: 'metallic', base: 'x' } }).finish, { primary: 'metallic' });
});

test('surface detail switch: on by default, no extra draw calls, off restores every material exactly', () => {
  const p = buildNeedle(); assert.equal(p.surfaceDetail, true);
  const on = p.lodStats();
  const snap = () => { const out = []; for (const lv of Object.values(p.levels)) lv.group.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial) out.push([o.name, m.roughness, m.metalness, m.envMap ? 1 : 0, m.envMapIntensity]); }); return JSON.stringify(out); };
  const before = (() => { const q = buildNeedle({ surfaceDetail: false }); const out = []; for (const lv of Object.values(q.levels)) lv.group.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial) out.push([o.name, m.roughness, m.metalness, m.envMap ? 1 : 0, m.envMapIntensity]); }); return JSON.stringify(out); })();
  p.setSurfaceDetail(false); assert.equal(snap(), before, 'off = never on');
  assert.deepEqual(p.lodStats(), on, 'same draw calls and triangles on and off');
  p.setSurfaceDetail(true);
  assert.equal(p.levels.high.materials.metal.metalness, 1); assert.ok(p.levels.high.materials.skin.envMap);
  p.setSurfaceDetail(false); assert.equal(snap(), before, 'on -> off restores');
});
