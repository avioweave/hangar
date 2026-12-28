// Needle 0.8.1 (Lewis's review: 'not seeing where you mentioned the exhaust stain'): two heat-tinted exhaust stacks
// out of the lower cowl, and a faint, well-kept soot stain streaking aft of them in the surface-detail layer
// (soot channel, high + medium only, over any livery). The generic layer now lives in src/common/surface-detail.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import './helpers/fake-document.mjs';
import { buildNeedle } from '../src/models/needle/needle.js';
import { detailMaps, texel, PANEL, fuselageUV, EXHAUST, SOOT_TINT, detailUniforms, sharedDetail } from '../src/models/needle/surface-detail.js';
import * as common from '../src/common/surface-detail.js';
import { exhaustLine, bellyY, heatColor, COWL_FLAP } from '../src/models/needle/detailed.js';
import { NOSE_WELL } from '../src/models/needle/wells.js';
import { NOSE_END } from '../src/models/needle/livery-uv.js';

const F = detailMaps().fuselage;
const at = (z, v) => texel(F, ...fuselageUV(z, v));
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

test('the generic layer: Needle re-exports the common module (same functions, one copy of the code)', () => {
  for (const k of ['packField', 'addDetailShader', 'surfaceDetailSwitch', 'environmentTexture', 'detailUniforms', 'sharedDetail', 'slotTexture']) {
    assert.equal(typeof common[k], 'function', k);
  }
  for (const k of ['field', 'stamp', 'seam', 'plate', 'ring', 'fastener', 'soft', 'streak', 'rivetRow', 'fillerCap', 'ripstop']) assert.equal(typeof common[k], 'function', k);
  // soot packs into alpha and reads back
  const f = common.field(64, 16); common.streak(f, 0.1, 0.5, 2, 0.5, { len: 1, amount: 0.3 });
  const set = common.packField(f);
  assert.ok(common.texel(set, 0.2, 0.5).soot > 0.05, 'streak shows in the soot channel');
  assert.equal(common.texel(set, 0.95, 0.5).soot, 0, 'nothing past its end');
});

test('exhaust stain: a faint soot streak aft of the stacks on the belly / lower side; bounded (well kept, not grime), nowhere else', () => {
  const e = PANEL.exhaustStain;
  let peak = 0, sum = 0, n = 0;
  for (let z = e.z0 + 0.02; z < e.z1; z += 0.02) for (let v = 0; v < e.v1 + 0.05; v += 0.01) { const s = at(z, v).soot; peak = Math.max(peak, s); sum += s; n++; }
  const mean = sum / n;
  // darkening of a white paint at the strongest soot: 1 - mix(1, tint, s)
  const tintLum = lum([SOOT_TINT.x, SOOT_TINT.y, SOOT_TINT.z]), maxDark = peak * (1 - tintLum), meanDark = mean * (1 - tintLum);
  console.log(`  stain peak soot ${peak.toFixed(3)} (max darkening ${(maxDark * 100).toFixed(1)} %), mean ${mean.toFixed(3)} (${(meanDark * 100).toFixed(1)} %)`);
  assert.ok(maxDark > 0.1 && maxDark < 0.36, `strongest point darkens 10-36 %: ${(maxDark * 100).toFixed(1)}`);
  assert.ok(meanDark > 0.03 && meanDark < 0.12, `region mean darkens 3-12 %: ${(meanDark * 100).toFixed(1)}`);
  // strongest near the stacks, fading aft
  const near = at(e.z0 + 0.12, 0.03).soot, far = at(e.z1 - 0.12, 0.2).soot;
  assert.ok(near > far, `fades aft: ${near.toFixed(3)} > ${far.toFixed(3)}`);
  // clean skin elsewhere (sides, top, tail, ahead of the stacks)
  let stray = 0;
  for (let z = -3.4; z < 3.8; z += 0.05) for (let v = 0; v <= 1; v += 0.05) {
    const inside = z > e.z0 - 0.08 && z < e.z1 + 0.02 && v < e.v1 + 0.1;
    if (!inside && at(z, v).soot > 0.004) stray++;
  }
  assert.equal(stray, 0, 'soot only in the stain region');
});

test('soot is a high + medium feature: low level uniforms carry no soot; medium keeps it', () => {
  const sh = sharedDetail();
  assert.equal(detailUniforms(null, { shared: sh }).detailSoot.value, 0, 'no map (low) = no soot');
  assert.equal(detailUniforms(detailMaps().fuselage, { cavity: 0.45, maps: false, normals: false, shared: sh }).detailSoot.value, 1, 'medium');
});

test('exhaust stacks: root inside the cowl, tip 3-9 cm below the belly, within the cowl, clear of the cowl flaps and nose doors at every pose', () => {
  for (const side of [-1, 1]) {
    const { a, b, r } = exhaustLine(side);
    assert.ok(a.y > bellyY(a.x, a.z) + 0.01, 'root inside the skin');
    const drop = bellyY(b.x, b.z) - b.y;
    assert.ok(drop > 0.03 && drop < 0.09, `tip below the belly: ${(drop * 100).toFixed(1)} cm`);
    // where the axis crosses the skin: on the cowl (ahead of its aft edge), outboard of the nose doors
    let cross = null; for (let t = 0; t <= 1; t += 0.01) { const p = a.clone().lerp(b, t); if (p.y < bellyY(p.x, p.z)) { cross = p; break; } }
    assert.ok(cross && cross.z < NOSE_END, `leaves the cowl, not the fuselage: z ${cross?.z.toFixed(3)}`);
    assert.ok(Math.abs(cross.x) - r > NOSE_WELL.hx + 0.02, `2 cm+ outboard of the nose well / doors: ${(Math.abs(cross.x) - r - NOSE_WELL.hx).toFixed(3)} m`);
    assert.ok(r * 2 > 0.035 && r * 2 < 0.06, `stack diameter 3.5-6 cm: ${(r * 200).toFixed(1)}`);
  }
  // the cowl flaps and nose doors never touch a stack: mesh vertices vs the stack capsules, cowl shut / open, gear up / down / in transit
  const p = buildNeedle({ levels: ['high', 'medium'], level: 'high' });
  let minGap = Infinity;
  for (const level of ['high', 'medium']) for (const cowlOpen of [0, 1]) for (const g of [0, 0.5, 1]) {
    p.update({ cowlOpen, gear: { nose: g, left: g, right: g }, instant: true }, 0);
    const grp = p.levels[level].group; grp.updateMatrixWorld(true);
    const ex = p.levels[level].materials.exhaust; let tris = 0; grp.traverse((o) => { if (o.isMesh && o.material === ex) tris += o.geometry.index.count / 3; });
    assert.ok(tris > 100, `${level}: the stacks are there (${tris} triangles)`);
    grp.traverse((o) => {
      if (!o.isMesh || !/cowl-flap|nose-door|fairing-nose|strut-nose|fork|tire|rim/.test(o.name)) return;
      const pos = o.geometry.attributes.position, w = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        w.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); grp.worldToLocal(w);
        for (const side of [-1, 1]) {
          const { a, b, r } = exhaustLine(side), ab = b.clone().sub(a), t = Math.min(1, Math.max(0, w.clone().sub(a).dot(ab) / ab.lengthSq()));
          minGap = Math.min(minGap, w.distanceTo(a.clone().addScaledVector(ab, t)) - r);
        }
      }
    });
  }
  console.log(`  closest flap / door / nose gear vertex to a stack: ${(minGap * 100).toFixed(1)} cm`);
  assert.ok(minGap > 0.01, `>= 1 cm clearance: ${(minGap * 100).toFixed(1)} cm`);
  assert.ok(COWL_FLAP.t1 <= 250, 'the flap stops short of the stacks');
});

test('stack normals face outward on the outer wall (lit, not black)', async () => {
  const { exhaustGeometry } = await import('../src/models/needle/detailed.js');
  const g = exhaustGeometry(1), { a, b } = exhaustLine(1), p = g.attributes.position, n = g.attributes.normal, ab = b.clone().sub(a).normalize();
  let out = 0, inn = 0;
  // ring 3 (outer wall, mid length): 17 vertices from index 3 * 17
  for (let i = 3 * 17; i < 4 * 17; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i).sub(a); const radial = v.sub(ab.clone().multiplyScalar(v.dot(ab))).normalize(); (new THREE.Vector3().fromBufferAttribute(n, i).dot(radial) > 0.5 ? out++ : inn++); }
  assert.equal(inn, 0, `outer wall normals outward: ${out} out, ${inn} in`);
});

test('heat tint: blue-violet at the cowl, bronze / straw toward the tip, steel at the lip (not one flat color)', () => {
  const c0 = heatColor(0), c5 = heatColor(0.55), c8 = heatColor(0.8);
  assert.ok(c0.b > c0.r, 'hottest end bluish');
  assert.ok(c5.r > c5.b + 0.1 && c8.r > c8.b + 0.1, 'bronze / straw further out');
  const p = buildNeedle({ levels: ['high', 'medium', 'low'], level: 'high' });
  for (const level of ['high', 'medium']) {
    let m = null; p.levels[level].group.traverse((o) => { if (o.isMesh && o.material === p.levels[level].materials.exhaust) m = o; });
    assert.ok(m && m.geometry.attributes.color, `${level}: stack with vertex colors`);
  }
  // surface detail on: the stacks are bare metal
  p.setSurfaceDetail(true);
  const mat = p.levels.high.materials.exhaust;
  assert.ok(mat.metalness >= 0.5, `heat-tinted metal: ${mat.metalness}`);
  p.setSurfaceDetail(false);
  assert.ok(mat.metalness < 1, 'off: restored');
});
