// 0.6.6 LOD pass: far and dot stages on every model, screen-size switching with hysteresis, colors unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import * as THREE from 'three';
import { MODELS } from '../src/index.js';
import { pickStage, screenDistance, clusterGeometry, STAGES } from '../src/common/lod-stages.js';

const IDS = ['needle', 'whorl', 'bobbin'];
const CAPS = { far: { triFrac: 0.85 }, dot: { triangles: 60, drawCalls: 1 } };

test('every model has five stages; far keeps under 85 % of low\'s triangles and no more draw calls; dot is one draw of at most 60 triangles', () => {
  for (const id of IDS) {
    const p = MODELS[id].build(), s = p.lodStats();
    assert.deepEqual(Object.keys(s), STAGES, id);
    assert.ok(s.far.triangles < s.low.triangles * CAPS.far.triFrac, `${id} far ${s.far.triangles} vs low ${s.low.triangles}`);
    assert.ok(s.far.drawCalls <= s.low.drawCalls, `${id} far draw calls`);
    assert.ok(s.dot.triangles <= 60 && s.dot.drawCalls === 1, `${id} dot (lights off): ${JSON.stringify(s.dot)}`);   // (0.6.7: a crude outline)
    for (let i = 1; i < STAGES.length; i++) assert.ok(s[STAGES[i]].distance > s[STAGES[i - 1]].distance, `${id}: distances grow`);
  }
});

test('far and dot share the low level\'s materials (colors can\'t drift) and restore it exactly', () => {
  for (const id of IDS) {
    const p = MODELS[id].build(), low = p.levels.low.group;
    const snap = () => { const r = []; low.traverse((o) => { if (o.isMesh && !o.userData.dot) r.push([o.name, o.geometry.uuid, o.material.uuid, o.visible]); }); return JSON.stringify(r); };
    p.setLevel('low'); const before = snap();
    const mats = new Set(); low.traverse((o) => o.isMesh && !o.userData.dot && mats.add(o.material.uuid));
    p.setLevel('far');
    low.traverse((o) => { if (o.isMesh && o.visible && !o.userData.dot) assert.ok(mats.has(o.material.uuid), `${id} far ${o.name}: own material`); });
    p.setLevel('dot'); p.setLevel('low');
    assert.equal(snap(), before, `${id}: low comes back unchanged`);
  }
});

test('the dot takes the low level\'s area-weighted mean color, measured again after a paint change', () => {
  const p = MODELS.needle.build(), low = p.levels.low.group;
  p.setLevel('dot'); const dot = low.getObjectByName('lod-dot');
  const skin = low.getObjectByName('wings-and-tail').material;
  const set = (hex) => { const was = skin.onBeforeRender; skin.color.setHex(hex); p.lodStages.refresh(); p.setLevel('low'); skin.color.setHex(hex); p.setLevel('dot'); };
  set(0x000000);   // (node can't read the paint pictures: change a material)
  const dark = dot.material.userData.mean.getHSL({}).l;
  set(0xffffff);
  const light = dot.material.userData.mean.getHSL({}).l;
  assert.ok(light > dark + 0.05, `dot lightness ${dark.toFixed(3)} -> ${light.toFixed(3)}`);
  assert.equal(dot.material.userData.mean.getHex(), p.lodStages.stagesCtl.meanColor().multiplyScalar(0.72).getHex());
  // the blob's vertex colors: an upward vertex takes the upward-facing surfaces' color
  assert.ok(dot.geometry.attributes.color.count === 180, 'one color per silhouette vertex');
});

test('screen-size switching: a narrower field of view or zoom keeps the nearer stage; hysteresis holds on a threshold', () => {
  const T = [{ stage: 'high', at: 0 }, { stage: 'medium', at: 25 }, { stage: 'low', at: 70 }, { stage: 'far', at: 200 }, { stage: 'dot', at: 800 }];
  const cam = (fov, zoom = 1) => Object.assign(new THREE.PerspectiveCamera(fov), { zoom });
  assert.equal(screenDistance(100, cam(50)), 100);
  assert.ok(Math.abs(screenDistance(100, cam(25)) - 100 * Math.tan(12.5 * Math.PI / 180) / Math.tan(25 * Math.PI / 180)) < 1e-9);
  assert.equal(screenDistance(100, cam(50, 2)), 50);
  assert.equal(pickStage(300, T, 'high'), 'far');
  assert.equal(pickStage(300 * 0.4, T, 'far'), 'low');
  // inside the band: stays where it was, either way
  assert.equal(pickStage(202, T, 'low'), 'low');
  assert.equal(pickStage(198, T, 'far'), 'far');
  assert.equal(pickStage(212, T, 'low'), 'far');
  assert.equal(pickStage(188, T, 'far'), 'low');
  // a camera creeping across 200 m and back flips once each way, not every frame
  let s = 'low', flips = 0;
  for (const d of [195, 199, 201, 203, 199, 205, 211, 207, 203, 199, 195, 191, 189, 193]) { const n = pickStage(d, T, s); if (n !== s) flips++; s = n; }
  assert.equal(flips, 2);
});

test('auto: the model switches by itself as the camera backs away (the renderer\'s update(camera))', () => {
  const p = MODELS.needle.build(), c = new THREE.PerspectiveCamera(50, 1.5, 0.1, 5000);
  p.setLevel('auto');
  const at = (d) => { c.position.set(0, 0, d); c.updateMatrixWorld(); p.group.updateMatrixWorld(); p.group.update(c); return p.level; };
  assert.deepEqual([5, 40, 120, 400, 1200, 400, 120, 40, 5].map(at), ['high', 'medium', 'low', 'far', 'dot', 'far', 'low', 'medium', 'high']);
  // the same distances through a 20-degree lens stay a step nearer
  c.fov = 20; c.updateProjectionMatrix(); assert.equal(at(400), 'low');
});

test('clustering keeps seams: vertices with different uv never merge', () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0.001, 1, 0, 0.001, 0, 1, 0.001], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0.1, 0, 0, 0.1, 1, 0, 0.9, 0, 1, 0.1], 2));
  g.setIndex([0, 1, 2, 3, 4, 5]);
  const out = clusterGeometry(g, 0.2);
  assert.equal(out.index.count, 6, 'both triangles kept with their own uvs');
});
