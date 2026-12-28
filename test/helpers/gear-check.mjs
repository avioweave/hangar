import './fake-document.mjs';
import * as THREE from 'three';
import { buildNeedle } from '../../src/index.js';
import { wingSurfaceY, wingLE, wingChord, DIHEDRAL } from '../../src/models/needle/shape.js';

export function gearUpCheck(level = 'high') {
  const p = buildNeedle({ levels: [level], level });
  p.update({ gear: { nose: 0, left: 0, right: 0 }, instant: true }, 0);
  p.group.updateMatrixWorld(true);
  const g = p.levels[level].group, out = {};
  for (const key of ['left', 'right']) {
    const parts = [g.getObjectByName(`wheel-${key}`), g.getObjectByName(`fairing-${key}`), g.getObjectByName(`gear-${key}`)].filter(Boolean);
    let worst = { below: -1, above: -1 }, n = 0;
    const v = new THREE.Vector3();
    for (const part of parts) part.traverse((m) => {
      if (!m.isMesh) return;
      const pa = m.geometry.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld);
        const s = Math.abs(v.x), x = (v.z - wingLE(s)) / wingChord(s);
        if (x < 0 || x > 1) { worst.below = Math.max(worst.below, 9); continue; }
        const lo = wingSurfaceY(s, x, false), hi = wingSurfaceY(s, x, true);
        worst.below = Math.max(worst.below, lo - v.y); worst.above = Math.max(worst.above, v.y - hi); n++;
      }
    });
    out[key] = { ...worst, n };
  }
  return out;
}
if (process.argv[1].endsWith('gear-check.mjs')) console.log(JSON.stringify({ high: gearUpCheck('high'), medium: gearUpCheck('medium'), low: gearUpCheck('low') }));
