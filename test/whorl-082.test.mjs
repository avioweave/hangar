// Whorl 0.8.3 (Lewis's review: 'could benefit from PBR with seams, rivets, metal bits, gas cap, exhaust areas'): the
// shared surface layer on Whorl. Seams and access panels where BODY_PANEL / COWL_PANEL say, rivets (flush on the
// cabin, raised at the boom splices), fuel filler caps with a placard, heat-tinted exhaust and a faint stain on its
// side only, metal finishes, hinge barrels on the pilot doors' axes, levels (medium = faint cavity only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import './helpers/fake-document.mjs';
import { buildWhorl } from '../src/models/whorl/whorl.js';
import { whorlDetailMaps, bodyField, BODY_PANEL, COWL_PANEL, bodyUV, cowlV } from '../src/models/whorl/surface-detail.js';
import { texel, SOOT_TINT } from '../src/common/surface-detail.js';
import { PILOT_DOOR, CABIN_DOOR } from '../src/models/whorl/shape.js';

const { body: B, cowl: C } = whorlDetailMaps();
const darkest = (set, u, v, r = 2) => { let m = 1; for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) m = Math.min(m, texel(set, u + dx / set.W, v + dy / set.H).cavity); return m; };
const at = (z, v) => texel(B, ...bodyUV(z, v));

test('body seams at the documented stations (cavity < 0.92), none across the door openings (the doors wear the same uv)', () => {
  for (const z of BODY_PANEL.rings) for (const v of [0.3, 0.6]) assert.ok(darkest(B, ...bodyUV(z, v)) < 0.92, `ring ${z} at v ${v}`);
  // inside a door's outline: no seam or rivet anywhere (sampled every 2 cm)
  let marks = 0;
  for (const D of [PILOT_DOOR, CABIN_DOOR]) for (let z = D.z0 + 0.04; z < D.z1 - 0.04; z += 0.02) for (let v = D.v0 + 0.04; v < D.v1 - 0.04; v += 0.02) if (at(z, v).cavity < 0.985) marks++;
  assert.equal(marks, 0, 'clean doors');
  // the lower lap joint and the side lap
  assert.ok(darkest(B, ...bodyUV(-2.0, BODY_PANEL.lowerLap.v)) < 0.92, 'lower lap');
  assert.ok(darkest(B, ...bodyUV(1.4, BODY_PANEL.sideLap.v)) < 0.92, 'side lap');
});

test('rivets: rows on the boom every 4 cm, raised at the splices, flush (barely there) on the cabin', () => {
  const F = bodyField(), U = (z) => bodyUV(z, 0)[0];
  const hAt = (z, v) => { const x = Math.min(F.W - 1, Math.floor(U(z) * F.W)), y = Math.min(F.H - 1, Math.floor(v * F.H)); let m = -1; for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) m = Math.max(m, F.h[(y + dy) * F.W + x + dx]); return m; };
  // the boom's longitudinal row: count rivet heads along 1 m
  const v = BODY_PANEL.boomRivets.v[0]; let heads = 0, prev = false;
  for (let z = 3.6; z < 4.6; z += 0.002) { const on = hAt(z, v) > 0.05; if (on && !prev) heads++; prev = on; }
  assert.ok(heads >= 20 && heads <= 30, `about 25 heads per meter on the boom: ${heads}`);
  const peak = (z, v0, v1) => { let m = 0; for (let v = v0; v < v1; v += 0.002) m = Math.max(m, hAt(z, v)); return m; };
  const splice = peak(BODY_PANEL.spliceRivets[1] + 0.018, 0.4, 0.6), flush = peak(0.75 + 0.015, 0.25, 0.35);
  assert.ok(splice > flush * 2 && flush > 0 && flush < 0.25, `splice rivets raised (${splice.toFixed(2)}), cabin rivets flush (${flush.toFixed(2)})`);
});

test('fuel filler cap: a bare metal rim with a placard plate beside it, both sides (main and auxiliary tank)', () => {
  const f = BODY_PANEL.fuelCap, p = BODY_PANEL.placard;
  const rim = texel(B, ...bodyUV(f.z + f.r * 0.85, f.v));
  assert.equal(rim.metal, 1, 'metal rim');
  const F = bodyField(), U = bodyUV(f.z + p.du, f.v)[0], x = Math.floor(U * F.W), y = Math.floor((f.v + p.dv / 1.1) * F.H);
  assert.ok(F.h[y * F.W + x] > 0.05, 'placard raised a little');
  assert.equal(at(f.z + p.du, f.v).metal, 0, 'placard is painted, not metal');
});

test('cowling: access doors with metal quarter-turn fasteners; the exhaust stain on the right (exhaust) side only, faint and bounded', () => {
  const e = COWL_PANEL.exhaust, v = cowlV(e.a), s = COWL_PANEL.stain;
  let peak = 0, sum = 0, n = 0;
  for (let t = s.t0; t < s.t1; t += 0.01) for (let dv = -0.04; dv <= 0.04; dv += 0.005) { const k = texel(C, t, v + dv).soot; peak = Math.max(peak, k); sum += k; n++; }
  const tint = 0.2126 * SOOT_TINT.x + 0.7152 * SOOT_TINT.y + 0.0722 * SOOT_TINT.z;
  console.log(`  cowl stain peak ${(peak * (1 - tint) * 100).toFixed(1)} % darker, mean ${(sum / n * (1 - tint) * 100).toFixed(1)} %`);
  assert.ok(peak * (1 - tint) > 0.1 && peak * (1 - tint) < 0.36, 'peak 10-36 %');
  // mirrored spot on the left: clean
  let left = 0; for (let t = s.t0; t < s.t1; t += 0.01) left = Math.max(left, texel(C, t, 1 - v).soot);
  assert.equal(left, 0, 'no stain on the left side');
  // fasteners
  let metal = 0; for (let t = 0.4; t < 0.74; t += 0.002) for (let vv = 0.2; vv < 0.8; vv += 0.002) if (texel(C, t, vv).metal > 0.9) metal++;
  assert.ok(metal > 40, `fastener heads metal: ${metal} texels`);
});

test('levels: high gets every map; medium a faint cavity only (no normals, no roughness maps, no soot); low none', () => {
  const h = buildWhorl();
  const U = (lv) => h.levels[lv].surfaceDetail.uniforms[0];
  assert.equal(U('high').detailMaps.value, 1); assert.equal(U('high').detailNormals.value, 1); assert.equal(U('high').detailSoot.value, 1); assert.equal(U('high').detailCavity.value, 1);
  assert.equal(U('medium').detailMaps.value, 0); assert.equal(U('medium').detailNormals.value, 0); assert.equal(U('medium').detailSoot.value, 0);
  assert.ok(U('medium').detailCavity.value > 0.2 && U('medium').detailCavity.value < 0.6, 'faint cavity');
  assert.equal(U('low').detailCavity.value, 0, 'low: no map');
});

test('metal parts take bare-metal values while on, every material restored exactly when off', () => {
  const snap = (h) => { const out = []; for (const lv of Object.values(h.levels)) lv.group.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial) out.push([o.name, m.type, m.roughness, m.metalness, m.envMap ? 1 : 0]); }); return JSON.stringify(out); };
  const before = snap(buildWhorl({ surfaceDetail: false }));
  const h = buildWhorl();
  assert.equal(h.surfaceDetail, true, 'default on');
  const M = h.levels.high.materials;
  assert.ok(M.metal.metalness >= 0.85, 'rotor head steel'); assert.ok(M.steel.metalness >= 0.85, 'swashplate');
  assert.ok(M.skid.metalness >= 0.5 && M.chrome.metalness >= 0.9 && M.exhaust.metalness >= 0.5, 'skids, handles, exhaust');
  let coat = 0; h.levels.high.group.traverse((o) => { if (o.isMesh && o.name === 'fuselage' && o.material.isMeshPhysicalMaterial) coat++; });
  assert.equal(coat, 1, 'gloss paint: clear-coated body');
  h.setSurfaceDetail(false); assert.equal(snap(h), before, 'off restores everything');
});

test('pilot door hinges sit on the door\'s turning axis (no clipping at any swing), the exhaust is heat-tinted', () => {
  const h = buildWhorl({ levels: ['high'] }), g = h.levels.high.group;
  const hinges = [], pivots = {};
  g.traverse((o) => { if (o.name === 'door-hinge') hinges.push(o); if (/^pilot-door-(left|right)$/.test(o.name)) pivots[o.name] = o; });
  assert.equal(hinges.length, 4, 'two per pilot door');
  for (const m of hinges) {
    m.geometry.computeBoundingBox(); const c = m.geometry.boundingBox.getCenter(new THREE.Vector3());
    const p = c.x < 0 ? pivots['pilot-door-left'] : pivots['pilot-door-right'];
    const off = Math.hypot(c.x - p.position.x, c.z - p.position.z);
    assert.ok(off < 0.001, `hinge on the axis: ${(off * 1000).toFixed(2)} mm`);
  }
  let ex = null; g.traverse((o) => { if (o.name === 'exhaust') ex = o; });
  { const b = new THREE.Box3().setFromObject(ex); assert.ok(b.min.y > 2.0 && b.min.z > 0.7 && b.max.z < 1.5 && b.max.x > 0, `exhaust stands on the cowling's right side: ${b.min.toArray().map((x) => x.toFixed(2))} .. ${b.max.toArray().map((x) => x.toFixed(2))}`); }
  const col = ex.geometry.attributes.color; let blue = 0, bronze = 0;
  for (let i = 0; i < col.count; i++) { const r = col.getX(i), b = col.getZ(i); if (b > r + 0.1) blue++; if (r > b + 0.15) bronze++; }
  assert.ok(blue > 5 && bronze > 5, `heat tint: ${blue} bluish, ${bronze} bronze / straw vertices`);
});
