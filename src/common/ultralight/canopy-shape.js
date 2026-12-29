// canopy-shape.js (0.8.5) - the ram-air canopy's outline in numbers for any planform: the arc across the span, the
// planform, the airfoil, the cells, where the lines attach and where the risers end. Bobbin's paraglider canopy
// (src/models/bobbin/shape.js) and Tatting's powered-parachute canopy are two parameter sets of it; the planned
// skydiving canopy (small, slider, container) is a third.
//   P = { ARC: { A, B, y0, theta }, PLAN: { c0, taper, le0, sweep }, FOIL: { t0, t1, camber, lower }, CELLS,
//         HANG: { x, y, z }, RISER: { len, gap }, ROWS: { A, B, C, D }, MOUTH }
import * as THREE from 'three';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;

export function makeCanopyShape(P) {
  const { ARC, PLAN, FOIL, CELLS, HANG, RISER } = P;
  const chord = (s) => PLAN.c0 * Math.sqrt(Math.max(0.02, 1 - PLAN.taper * s * s));
  const leadingEdgeZ = (s) => PLAN.le0 + PLAN.sweep * s * s;
  const thickness = (s) => lerp(FOIL.t0, FOIL.t1, Math.abs(s));
  /** The arc point (the chord line's height) at span position s, and the outward direction there. */
  function arc(s) {
    const th = s * ARC.theta;
    const p = new THREE.Vector3(ARC.A * Math.sin(th), ARC.y0 + ARC.B * Math.cos(th), 0);
    const up = new THREE.Vector3(Math.sin(th) / ARC.A, Math.cos(th) / ARC.B, 0).normalize();
    return { p, up };
  }
  /** The airfoil at chord fraction x: height of the upper or lower surface, as a fraction of the chord. */
  function foilY(x, t, upper) {
    x = clamp(x);
    const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    const yc = FOIL.camber * 4 * x * (1 - x);
    return upper ? yc + yt : yc - FOIL.lower * yt;
  }
  /** Which cell a span position is in (0 .. CELLS-1) and how far across it (0..1). */
  function cellAt(s) {
    const k = (clamp(s, -1, 1) + 1) / 2 * CELLS, i = Math.min(CELLS - 1, Math.floor(k));
    return { cell: i, f: k - i };
  }
  /** A point on the skin: span s, chord fraction x, upper / lower; drop = trailing edge pulled down (m); bulge 0..1. */
  function canopyPoint(s, x, upper, { drop = 0, bulge = 1 } = {}) {
    const { p, up } = arc(s), c = chord(s), t = thickness(s);
    const { f } = cellAt(s);
    const puff = bulge * Math.sin(Math.PI * f) * (1 - 0.7 * x) * c * (upper ? 0.022 : -0.01);
    const bend = drop * Math.max(0, (x - 0.55) / 0.45) ** 1.6;
    const h = foilY(x, t, upper) * c + puff - bend;
    return new THREE.Vector3(p.x + up.x * h, p.y + up.y * h, leadingEdgeZ(s) + x * c);
  }
  const ribs = () => Array.from({ length: CELLS + 1 }, (_, i) => -1 + 2 * i / CELLS);
  /** Where the risers end and the lines begin, per side: { a: front riser top, r: rear riser top, hang }. */
  function riserTops(side, speedbar = 0) {
    const hang = new THREE.Vector3(side * HANG.x, HANG.y, HANG.z);
    const a = new THREE.Vector3(side * (HANG.x + 0.03), HANG.y + RISER.len - 0.12 * speedbar, HANG.z - RISER.gap / 2);
    const r = new THREE.Vector3(side * (HANG.x + 0.03), HANG.y + RISER.len, HANG.z + RISER.gap / 2);
    return { hang, a, r };
  }
  /** Projected span and flat area (m, m^2) of the planform (for specs and tests). */
  function size() { let area = 0; const n = 200; for (let i = 0; i < n; i++) { const s0 = -1 + 2 * i / n, s1 = s0 + 2 / n; area += (chord(s0) + chord(s1)) / 2 * arc(s1).p.distanceTo(arc(s0).p); } return { span: arc(1).p.x * 2, flatArea: area }; }
  return { P, chord, leadingEdgeZ, thickness, arc, foilY, cellAt, canopyPoint, ribs, riserTops, size };
}
