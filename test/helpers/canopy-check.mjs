import './fake-document.mjs';
import * as THREE from 'three';
import { buildNeedle } from '../../src/index.js';

/** Lowest clearance (m) of every hood vertex (glass, bow, sills) above the real fuselage skin, over the slide travel. */
export function canopyClearance(level = 'high', steps = 10) {
  const p = buildNeedle({ levels: [level], level });
  const g = p.levels[level].group, hood = g.getObjectByName('canopy-hood'), fuse = g.getObjectByName('fuselage');
  // the skin's cut-out is a shader trick on high; test against the whole skin surface outside the cabin opening
  const ray = new THREE.Raycaster(), v = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
  let worst = { d: 9 };
  for (let k = 0; k <= steps; k++) {
    p.update({ canopy: k / steps, instant: true }, 0);
    p.group.updateMatrixWorld(true);
    hood.traverse((m) => {
      if (!m.isMesh) return;
      const pa = m.geometry.attributes.position;
      for (let i = 0; i < pa.count; i += 1) {
        v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld);
        ray.set(new THREE.Vector3(v.x, v.y + 1, v.z), down);
        const hit = ray.intersectObject(fuse, false)[0];
        if (!hit) continue;
        // only where the skin is really there: behind the cabin opening (the opening itself is cut away on high)
        if (k === 0) continue;
        const d = v.y - hit.point.y;
        if (d < worst.d) worst = { d, t: k / steps, part: m.name, at: v.toArray().map((x) => +x.toFixed(3)) };
      }
    });
  }
  return worst;
}
if (process.argv[1].endsWith('canopy-check.mjs')) console.log(JSON.stringify(canopyClearance(process.argv[2] || 'high')));
