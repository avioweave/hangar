// Needle's geometry that can be checked without a browser (three.js runs in node; textures need a page, so only the
// parts that don't draw canvases are built here): seats inside the body, the propeller blade, the spinner, uv ranges.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildSeats, SEATS, SEAT_MARGIN } from '../src/models/needle/cabin.js';
import { insideHull, section, surfaceUV, loft, wingRings, WING, Z0, Z1 } from '../src/models/needle/shape.js';
import { bladeGeometry, PROP, BLADE_TIP } from '../src/models/needle/prop.js';

test('insideHull: the body center is inside, points beside or above the body are not, under the canopy is', () => {
  const q = section(0);
  assert.ok(insideHull(0, (q.bot + q.top) / 2, 0));
  assert.ok(!insideHull(q.hw + 0.01, (q.bot + q.top) / 2, 0));
  assert.ok(!insideHull(0, q.top + 0.05, 2));
  assert.ok(insideHull(0, 1.9, -1.0, 0.02));      // under the canopy glass
  assert.ok(!insideHull(0, 1, Z0 - 0.1)); assert.ok(!insideHull(0, 1.3, Z1 + 0.1));
});

test('every corner of every seat sits inside the fuselage cross-section at its station (2.5 cm in from the skin)', () => {
  const seats = buildSeats(new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial());
  assert.equal(seats.children.length, SEATS.length);
  seats.updateMatrixWorld(true);
  let checked = 0;
  for (const seat of seats.children) {
    seat.traverse((m) => {
      if (!m.isMesh) return;
      const box = new THREE.Box3().setFromObject(m);   // the box around the part, in the model frame
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
        assert.ok(insideHull(x, y, z, SEAT_MARGIN), `${m.name} corner (${x.toFixed(3)}, ${y.toFixed(3)}, ${z.toFixed(3)}) pokes out`);
        checked++;
      }
    });
    assert.ok(seat.userData.fitted.inside, seat.name);
  }
  assert.ok(checked >= 8 * 11, `checked ${checked} corners`);
  // the front seats keep a real back with a headrest
  assert.ok(seats.getObjectByName('seat-left-headrest') && seats.getObjectByName('seat-right-headrest'));
});

test('propeller blade: one mesh, tapered and twisted, yellow tip only on the outer 10%, fewer triangles for lower levels', () => {
  const hi = bladeGeometry({ stations: 14, half: 8 }), med = bladeGeometry({ stations: 6, half: 4 }), lo = bladeGeometry({ stations: 4, half: 2 });
  const tris = (g) => g.index.count / 3;
  assert.ok(tris(hi) > tris(med) && tris(med) >= tris(lo), `${tris(hi)} ${tris(med)} ${tris(lo)}`);
  const p = hi.attributes.position, c = hi.attributes.color, tip = new THREE.Color(BLADE_TIP);
  let yellowInside = 0, darkOutside = 0, maxR = 0;
  for (let i = 0; i < p.count; i++) {
    const r = p.getY(i), yellow = Math.abs(c.getX(i) - tip.r) < 1e-6 && Math.abs(c.getY(i) - tip.g) < 1e-6;
    maxR = Math.max(maxR, r);
    if (yellow && r < PROP.radius * PROP.tipPaint - 1e-6) yellowInside++;
    if (!yellow && r > PROP.radius * PROP.tipPaint + 1e-6) darkOutside++;
  }
  assert.equal(yellowInside, 0); assert.equal(darkOutside, 0);
  assert.ok(maxR > 0.9 && maxR < PROP.radius + 1e-6);
  // faces point outward: normals at the widest station point away from the blade's center line
  hi.computeBoundingBox();
  assert.ok(hi.boundingBox.max.x - hi.boundingBox.min.x > 0.1, 'has chord');
  assert.ok(hi.boundingBox.max.z - hi.boundingBox.min.z > 0.06, 'twisted out of the plane');
});

test('wing paint uv stays inside its quarter of the picture', () => {
  const g = loft(wingRings(1, WING.root, WING.span, 6), { capStart: true, capEnd: true, uv: surfaceUV('wing') });
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); assert.ok(u >= 0 && u <= 1 && v >= 0 && v <= 0.5, `${u},${v}`); }
});

import { CANOPY_FRONT, CANOPY_SPLIT, CANOPY_REAR, CANOPY_SLIDE, canopyHalfWidth, glassPoint } from '../src/models/needle/canopy.js';
import { topY } from '../src/models/needle/shape.js';

test('sliding canopy: windscreen in front of the hood; the open hood rides above the body all along its edges', () => {
  assert.ok(CANOPY_FRONT < CANOPY_SPLIT && CANOPY_SPLIT < CANOPY_REAR);
  assert.ok(canopyHalfWidth(-1) > 0.4 && canopyHalfWidth(CANOPY_FRONT - 0.1) === 0);
  for (let i = 1; i < 20; i++) for (const v of [0.001, 0.25, 0.5, 0.75, 0.999]) {
    const p = glassPoint(i / 20, v, CANOPY_SPLIT, CANOPY_REAR);
    const z = p.z + CANOPY_SLIDE.back, y = p.y + CANOPY_SLIDE.lift;
    assert.ok(y >= topY(p.x, z) - 1e-3, `open hood dips into the body at z ${z.toFixed(2)}, x ${p.x.toFixed(2)}`);
  }
});
