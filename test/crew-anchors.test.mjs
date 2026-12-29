// Crew anchors and the "no pilot" option (0.6.8): Bobbin can hide its pilot and keep the harness, lines, handles and
// speed bar in place; every crewed model has a seatMount where an app seats its own character.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import * as THREE from 'three';
import { MODELS } from '../src/index.js';

const PILOT = /^(pilot-|helmet$|visor$|glove$|boot$)/;
const wp = (o) => { o.updateWorldMatrix(true, false); return o.getWorldPosition(new THREE.Vector3()); };
const shownMeshes = (root, re) => { const out = []; root.traverse((o) => { if (o.isMesh && re.test(o.name)) { let v = true; for (let p = o; p; p = p.parent) if (!p.visible) v = false; if (v) out.push(o.name); } }); return out; };

for (const lv of ['high', 'medium', 'low']) {
  test(`Bobbin ${lv}: pilot: false hides every pilot mesh; harness, risers, speed bar and handles stay put; anchors are sane`, () => {
    for (const paramotor of [true, false]) {
      const on = MODELS.bobbin.build({ levels: [lv], level: lv, paramotor }), off = MODELS.bobbin.build({ levels: [lv], level: lv, paramotor, pilot: false });
      for (const b of [on, off]) b.update({ instant: true, controls: {} }, 0);
      const g0 = on.levels[lv].group, g1 = off.levels[lv].group;
      assert.ok(shownMeshes(g0, PILOT).length > 4, `${lv}: the pilot is drawn by default`);
      assert.deepEqual(shownMeshes(g1, PILOT), [], `${lv} paramotor ${paramotor}: pilot meshes still drawn`);
      assert.equal(off.view.pilot, false); assert.equal(off.pilot, false);
      // the rest is where it was: harness, risers, speed bar, brake handles
      for (const name of ['harness-back', 'speed-bar', 'riser', ...(lv === 'low' ? [] : ['brake-handle'])]) {
        const a = g0.getObjectByName(name), b = g1.getObjectByName(name);
        if (!a) continue;
        assert.ok(b && b.visible, `${lv}: ${name} kept`);
        assert.ok(wp(a).distanceTo(wp(b)) < 1e-6, `${lv}: ${name} moved without the pilot`);
      }
      // anchors: the hips over the seat, the handles up by the risers either side, the bar ahead of and below the seat
      const A = off.crewAnchors, s = wp(A.seatMount), hl = wp(A.handleLeft), hr = wp(A.handleRight), fb = wp(A.footBar);
      assert.ok(Math.abs(s.x) < 0.01 && s.y > 0.9 && s.y < 1.3, `seat ${s.toArray()}`);
      assert.ok(hl.x < -0.2 && hr.x > 0.2 && hl.y > s.y + 0.4 && hr.y > s.y + 0.4, `handles ${hl.toArray()} ${hr.toArray()}`);
      assert.ok(fb.z < s.z - 0.5 && fb.y < s.y, `foot bar ${fb.toArray()}`);
      // the seat frame: +y up the reclined back (leaning back 10-25 degrees), -z forward
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(A.seatMount.getWorldQuaternion(new THREE.Quaternion()));
      const rec = Math.atan2(up.z, up.y) * 180 / Math.PI; assert.ok(rec > 8 && rec < 26, `seat recline ${rec}`);
      // the anchors follow the controls: a pulled brake moves its handle down; the speed bar moves the foot bar
      off.update({ instant: true, brakes: { left: 1, right: 0 }, speedbar: 1 }, 0);
      // (the glider banks into the turn, so compare the two handles with each other)
      const before = hl.y - hr.y, after = wp(A.handleLeft).y - wp(A.handleRight).y;
      assert.ok(after < before - 0.3, `the left handle follows the left brake: ${before.toFixed(3)} -> ${after.toFixed(3)}`);
      assert.ok(wp(A.footBar).distanceTo(fb) > 0.1, 'the foot bar follows the speed bar');
      // and setPilot switches at run time
      off.setPilot(true); assert.ok(shownMeshes(g1, PILOT).length > 4); off.setPilot(false); assert.deepEqual(shownMeshes(g1, PILOT), []);
    }
  });
}

test('Needle, Spindle and Whorl: a seatMount at the pilot seat, on the cushion and inside the cabin; pilot is false', () => {
  for (const id of ['needle', 'spindle', 'whorl']) {
    const m = MODELS[id].build({ pilot: false }); m.update({ instant: true }, 0);
    const s = wp(m.seatMount);
    assert.equal(m.pilot, false); assert.equal(m.anchors.seatMount, m.seatMount); assert.equal(m.crewAnchors.seatMount, m.seatMount);
    // the cushion right under it: cast down from 30 cm above the mount, the first seat-ish surface is within 4 cm under it
    const ray = new THREE.Raycaster(s.clone().add(new THREE.Vector3(0, 0.3, 0)), new THREE.Vector3(0, -1, 0), 0, 0.5);
    const g = m.levels.high.group; g.updateWorldMatrix(true, true);
    const meshes = []; g.traverse((o) => { if (o.isMesh && !o.isSprite && !o.isInstancedMesh) meshes.push(o); });
    const hit = ray.intersectObjects(meshes, false).find((h) => h.object.visible && !/glass|canopy|window|hood|windscreen/i.test(h.object.name));
    assert.ok(hit, `${id}: something under the seat mount`);
    assert.ok(s.y - hit.point.y >= -0.005 && s.y - hit.point.y < 0.06, `${id}: mount ${(s.y - hit.point.y) * 100} cm over ${hit.object.name}`);
  }
});
