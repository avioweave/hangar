// crop.js - crop-circle helper (made-up fun for the crop-circles course): a pattern spec of rings, arcs, circles,
// paths and spokes in meters; where the crop is flattened; the area and how long a night it takes; a flat decal mesh
// that a demo or course lays on the ground, revealed by a sweep as the beam goes round. The math is pure; the decal
// uses three.js DataTexture (no canvas), so node can build it too.
//
//   spec = {
//     name, extent: 12,                                   // half size of the square it fits in (m)
//     rings:   [{ r, w }],                                 // a ring of radius r, w wide
//     arcs:    [{ r, w, from, to }],                       // part of a ring, degrees (0 = +x, 90 = +z)
//     circles: [{ x, z, r }],                              // filled discs
//     paths:   [{ from: [x, z], to: [x, z], w }],          // straight flattened paths
//     spokes:  [{ n, r0, r1, w, turn }],                   // n straight spokes from r0 to r1, turned `turn` degrees
//   }
import * as THREE from 'three';

export const CROP_PATTERNS = Object.freeze({
  rings: { name: 'Three rings', extent: 11, circles: [{ x: 0, z: 0, r: 2.2 }], rings: [{ r: 5, w: 0.7 }, { r: 8, w: 0.5 }, { r: 10.2, w: 0.35 }] },
  doily: {
    name: 'Doily', extent: 11, circles: [{ x: 0, z: 0, r: 1.6 }, ...Array.from({ length: 8 }, (_, k) => ({ x: Math.cos((k * Math.PI) / 4) * 8.6, z: Math.sin((k * Math.PI) / 4) * 8.6, r: 1.2 }))],
    rings: [{ r: 4, w: 0.5 }, { r: 6.4, w: 0.35 }], spokes: [{ n: 8, r0: 1.6, r1: 7.4, w: 0.35, turn: 0 }],
    arcs: Array.from({ length: 8 }, (_, k) => ({ r: 2.6, w: 0.3, from: k * 45 + 8, to: k * 45 + 37 })),
  },
  triplet: { name: 'Triplet', extent: 12, circles: [{ x: -7, z: 0, r: 2.4 }, { x: 0, z: 0, r: 3.2 }, { x: 7, z: 0, r: 2.4 }], paths: [{ from: [-9.5, 0], to: [9.5, 0], w: 0.5 }], rings: [{ r: 4.4, w: 0.35 }] },
  galaxy: { name: 'Galaxy', extent: 11, circles: [{ x: 0, z: 0, r: 1.8 }], arcs: [{ r: 3.4, w: 0.6, from: 0, to: 140 }, { r: 3.4, w: 0.6, from: 180, to: 320 }, { r: 6, w: 0.5, from: 60, to: 230 }, { r: 6, w: 0.5, from: 240, to: 410 }, { r: 8.6, w: 0.4, from: 120, to: 300 }, { r: 8.6, w: 0.4, from: 300, to: 480 }] },
});
export const CROP_PATTERN_IDS = Object.keys(CROP_PATTERNS);

const DEG = Math.PI / 180;
const inArc = (deg, from, to) => { const span = to - from; const d = (((deg - from) % 360) + 360) % 360; return span >= 360 || d <= span; };
/** Is the crop flattened at (x, z) (meters from the center)? */
export function cropAt(spec, x, z) {
  const r = Math.hypot(x, z), deg = ((Math.atan2(z, x) / DEG) + 360) % 360;
  for (const c of spec.circles || []) if (Math.hypot(x - c.x, z - c.z) <= c.r) return true;
  for (const g of spec.rings || []) if (Math.abs(r - g.r) <= g.w / 2) return true;
  for (const a of spec.arcs || []) if (Math.abs(r - a.r) <= a.w / 2 && inArc(deg, a.from, a.to)) return true;
  for (const p of spec.paths || []) {
    const [ax, az] = p.from, [bx, bz] = p.to, dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    if (Math.hypot(x - ax - t * dx, z - az - t * dz) <= p.w / 2) return true;
  }
  for (const s of spec.spokes || []) {
    if (r < s.r0 || r > s.r1) continue;
    for (let k = 0; k < s.n; k++) {
      const a = (s.turn || 0) * DEG + (k * 2 * Math.PI) / s.n, ux = Math.cos(a), uz = Math.sin(a);
      if (x * ux + z * uz > 0 && Math.abs(-x * uz + z * ux) <= s.w / 2) return true;
    }
  }
  return false;
}
/** The sweep: flattened AND already swept (progress 0..1 of a turn, starting at +x, going toward +z). */
export function cropReveal(spec, x, z, progress = 1) {
  if (progress <= 0) return false;
  const deg = ((Math.atan2(z, x) / DEG) + 360) % 360;
  return deg <= progress * 360 && cropAt(spec, x, z);
}
/** The flattened area in m^2 (sampled on a `step` m grid). */
export function cropArea(spec, step = 0.1) {
  let n = 0; const e = spec.extent || 12;
  for (let x = -e + step / 2; x < e; x += step) for (let z = -e + step / 2; z < e; z += step) if (cropAt(spec, x, z)) n++;
  return n * step * step;
}
/**
 * Overnight timing (the course's planning sum): minutes to flatten it with `crew` helpers each flattening `rate` m^2
 * a minute, plus 20 minutes to lay it out; `fits` says whether it is done between dusk and dawn (`nightHours`).
 */
export function cropNight(spec, { crew = 3, rate = 4, nightHours = 7 } = {}) {
  const area = cropArea(spec), minutes = Math.round(20 + area / Math.max(0.1, crew * rate));
  return { area: Math.round(area), minutes, fits: minutes <= nightHours * 60 };
}

/** A square RGBA picture of the pattern: flattened stalks in straw tones with a swirl lay; standing crop clear. */
export function cropPixels(spec, size = 256, progress = 1) {
  const e = spec.extent || 12, data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    // (row 0 is v = 0, which the flat-laid plane puts at +z)
    const x = ((i + 0.5) / size * 2 - 1) * e, z = (1 - (j + 0.5) / size * 2) * e, k = (j * size + i) * 4;
    if (!cropReveal(spec, x, z, progress)) continue;
    const a = Math.atan2(z, x), r = Math.hypot(x, z), lay = 0.82 + 0.18 * Math.sin(a * 9 + r * 2.2);   // stalks laid round in a swirl
    data[k] = Math.round(222 * lay); data[k + 1] = Math.round(196 * lay); data[k + 2] = Math.round(120 * lay); data[k + 3] = 235;
  }
  return data;
}
/**
 * A flat decal (a Mesh lying on y = 0.02) of the pattern, `extent` m each way. mesh.userData.setProgress(p) redraws
 * the sweep (0..1); mesh.userData.spec is the spec.
 */
export function buildCropCircle(spec = CROP_PATTERNS.rings, { size = 256, progress = 1 } = {}) {
  const e = spec.extent || 12;
  const tex = new THREE.DataTexture(cropPixels(spec, size, progress), size, size, THREE.RGBAFormat);
  Object.assign(tex, { colorSpace: THREE.SRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const geo = new THREE.PlaneGeometry(2 * e, 2 * e); geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'crop-circle'; mesh.position.y = 0.02; mesh.renderOrder = 1;
  let shown = progress;
  mesh.userData.spec = spec;
  mesh.userData.setProgress = (p) => {
    p = Math.max(0, Math.min(1, p)); if (Math.abs(p - shown) < 0.004 && p !== 1) return shown;
    tex.image.data.set(cropPixels(spec, size, p)); tex.needsUpdate = true; shown = p; return shown;
  };
  return mesh;
}
