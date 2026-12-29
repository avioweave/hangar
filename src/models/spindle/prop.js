// prop.js - Spindle's propeller blur (ported with the model from the county simulator's prop-disc.js): a running
// propeller is not two solid blades but a faint, nearly transparent disc with a lighter arc where the painted tips
// pass. Below `solidBelow` rpm the solid blades show; above `discAbove` only the disc (the spinner always stays
// solid); in between they cross-fade. Numbers for a fixed-pitch trainer propeller: idle about 700 rpm, full throttle
// static about 2,400.
import * as THREE from 'three';

export const PROP_RPM = { idle: 700, max: 2400, solidBelow: 250, discAbove: 550 };
export const DISC_ALPHA = { body: 0.05, tip: 0.12 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };

/** { blades: 1..0 (solid blade opacity), disc: 0..1 (disc opacity) } for an rpm. */
export function propBlend(rpm) {
  const r = Math.max(0, +rpm || 0);
  const t = smooth((r - PROP_RPM.solidBelow) / (PROP_RPM.discAbove - PROP_RPM.solidBelow));
  const k = 1 - 0.25 * clamp((r - PROP_RPM.idle) / (PROP_RPM.max - PROP_RPM.idle), 0, 1);
  return { blades: 1 - t, disc: t * k };
}

const BODY = 0x1c1e20;
const RINGS = [[0.18, 0, 0], [0.23, 1, 0], [0.6, 1, 0], [0.88, 0.9, 0], [0.915, 1, 1], [0.955, 1, 1], [1.0, 0, 1]];   // [radius fraction, alpha, tip?]

/** The blur disc in the x-y plane (spins about z), vertex colors RGBA; tip rings in `tip` color. */
export function propDiscGeometry(radius = 0.95, segments = 48, tip = 0xd8c020) {
  const pos = [], col = [], idx = [], c = new THREE.Color();
  for (const [f, a, isTip] of RINGS) {
    c.setHex(isTip ? tip : BODY);
    for (let j = 0; j < segments; j++) {
      const ang = (j / segments) * Math.PI * 2;
      const streak = 1 + 0.3 * Math.sin(3 * ang + 1) + 0.18 * Math.sin(7 * ang + 2) + 0.1 * Math.sin(13 * ang + 0.5);
      pos.push(Math.cos(ang) * f * radius, Math.sin(ang) * f * radius, 0);
      col.push(c.r, c.g, c.b, a * (isTip ? DISC_ALPHA.tip : DISC_ALPHA.body * streak));
    }
  }
  for (let i = 0; i < RINGS.length - 1; i++) for (let j = 0; j < segments; j++) {
    const a = i * segments + j, b = i * segments + ((j + 1) % segments), cc = a + segments, d = b + segments;
    idx.push(a, b, cc, b, d, cc);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Recolor the disc's tip rings (a livery change). */
export function tintDiscTips(geo, tip) {
  const c = new THREE.Color(tip), col = geo.attributes.color, segs = col.count / RINGS.length;
  RINGS.forEach(([, , isTip], i) => { if (!isTip) return; for (let j = 0; j < segs; j++) { const k = i * segs + j; col.setXYZ(k, c.r, c.g, c.b); } });
  col.needsUpdate = true;
}
