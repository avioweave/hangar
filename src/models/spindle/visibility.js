// visibility.js - which of Spindle's outside lights a viewer can see, and how strongly: each light shines only into
// its real coverage (14 CFR 23.1385-23.1401: red left and green right nav lights forward through 110 degrees to their
// own side, the white tail light 140 degrees aft, the strobes and beacon all round), and the airframe hides a light
// behind the wing, the body or the tail. Pure math over a simple proxy of the airframe (shape.js), node tested; the
// halos (common/halo.js) scale by it every frame.
import { WING, wingAt, camber2412, thick, stabAt, STAB, FIN, RUDDER, insideBody, Z_WB } from './shape.js';
import { coverageOf, makeLightVisibility } from '../../common/light-visibility.js';

export const LIGHT_COVERAGE = {
  navLeft: { type: 'nav', side: -1, to: 110 }, navRight: { type: 'nav', side: 1, to: 110 },
  tail: { type: 'aft', half: 70 },
  strobeLeft: { type: 'wide', side: -1 }, strobeRight: { type: 'wide', side: 1 },
  beacon: { type: 'all' },
  landing: { type: 'cone', half: 22 }, taxi: { type: 'cone', half: 40 },
};
export const coverage = (name, d) => coverageOf(LIGHT_COVERAGE[name], d);

/** The cabin (where the eye is in a cockpit view): inside the body between the firewall and the rear bench. */
export function inCabin(p) { return p.z > Z_WB + 0.1 && p.z < 0.1 && p.y > 1.0 && p.y < 2.24 && Math.abs(p.x) < 0.55; }
/** Window band of the cabin: seen through, so it does not hide a light. */
const inWindows = (p) => p.z > Z_WB && p.z < 0.6 && p.y > 1.72 && p.y < 2.2;

/** Solid parts of the airframe proxy (cabin glass counts as clear). */
export function solidAt(p) {
  if (insideBody(p.x, p.y, p.z, 0.01) && !inCabin(p) && !inWindows(p)) return 'fuselage';
  const s = Math.abs(p.x);
  if (s <= WING.tip) {
    const w = wingAt(s), f = (p.z - w.zLE) / w.chord;
    if (f > 0 && f < 1) { const c = camber2412(f) * w.chord, t = thick(0.12, f) * w.chord; if (p.y > w.y + c - t && p.y < w.y + c + t) return 'wing'; }
  }
  if (s <= STAB.half) {
    const st = stabAt(s), f = (p.z - st.zLE) / st.chord;
    if (f > 0 && f < 1 && Math.abs(p.y - STAB.y) < thick(0.1, f) * st.chord) return 'stabilizer';
  }
  if (p.y >= FIN[0].x && p.y <= FIN[2].x) {
    const k = (p.y - FIN[0].x) / (FIN[2].x - FIN[0].x);
    const le = FIN[0].zLE + (FIN[2].zLE - FIN[0].zLE) * k, te = RUDDER.bottom.zLE + RUDDER.bottom.chord + (RUDDER.top.zLE + RUDDER.top.chord - RUDDER.bottom.zLE - RUDDER.bottom.chord) * k;
    const f = (p.z - le) / (te - le);
    if (f > 0 && f < 1 && Math.abs(p.x) < thick(0.11, f) * (te - le)) return 'fin';
  }
  return null;
}
const VIS = makeLightVisibility({ coverage: LIGHT_COVERAGE, solidAt, inCabin });
export const blocker = VIS.blocker;
/** { k (0..1), cockpit, why }: how much of a light's halo the viewer sees. */
export const lightVisibility = VIS.lightVisibility;
