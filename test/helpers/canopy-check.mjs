import './fake-document.mjs';
import * as THREE from 'three';
import { buildNeedle } from '../../src/index.js';
import { canopyHalfWidth, CANOPY_FRONT, CANOPY_REAR } from '../../src/models/needle/canopy.js';

/**
 * Lowest clearance (m) between the sliding hood and the fuselage skin over the slide: every hood triangle is sampled
 * densely (corners, edge points, inner points) at `steps` points of the travel (shut excluded), and each sample is
 * dropped straight down onto the real skin mesh. Samples over the cabin opening (the skin is cut away there) don't
 * count. A negative value means part of the hood is inside the skin.
 */
export function canopyClearance(level = 'high', steps = 24, density = 3) {
  const p = buildNeedle({ levels: [level], level });
  const g = p.levels[level].group, hood = g.getObjectByName('canopy-hood'), fuse = g.getObjectByName('fuselage');
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), s = new THREE.Vector3();
  const overOpening = (x, z) => z > CANOPY_FRONT && z < CANOPY_REAR && Math.abs(x) < canopyHalfWidth(z) + 0.01;
  let worst = { d: 9 }, samples = 0;
  for (let k = 1; k <= steps; k++) {
    const t = k / steps;
    p.update({ canopy: t, instant: true }, 0);
    p.group.updateMatrixWorld(true);
    hood.traverse((m) => {
      if (!m.isMesh) return;
      const pa = m.geometry.attributes.position, idx = m.geometry.index;
      const tri = (i) => (idx ? idx.getX(i) : i), n = idx ? idx.count : pa.count;
      for (let i = 0; i + 2 < n; i += 3) {
        a.fromBufferAttribute(pa, tri(i)).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(pa, tri(i + 1)).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(pa, tri(i + 2)).applyMatrix4(m.matrixWorld);
        for (let u = 0; u <= density; u++) for (let v = 0; v <= density - u; v++) {
          const w = density - u - v;
          s.set(0, 0, 0).addScaledVector(a, u / density).addScaledVector(b, v / density).addScaledVector(c, w / density);
          if (overOpening(s.x, s.z)) continue;
          ray.set(new THREE.Vector3(s.x, s.y + 1, s.z), down);
          const hit = ray.intersectObject(fuse, false)[0];
          if (!hit) continue;
          samples++;
          const d = s.y - hit.point.y;
          if (d < worst.d) worst = { d, t, part: m.name, at: s.toArray().map((x) => +x.toFixed(3)) };
        }
      }
    });
  }
  return { ...worst, samples, steps };
}
if (process.argv[1]?.endsWith('canopy-check.mjs')) console.log(JSON.stringify(canopyClearance(process.argv[2] || 'high')));
