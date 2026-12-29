// surface-detail.js - Spindle's close-up surface layer on the shared machinery (src/common/surface-detail.js): skin
// joints round the body (kept off the door openings, which wear the same paint uv), the belly and side lap joints,
// flush rivet rows (raised only at the tail-cone splices), the oil-check door on the cowling, a baggage door outline
// behind the left rear window, and a faint, well-kept exhaust stain on the lower right cowl.
//   body map: the paint uv (shape.js paintU / paintV: u nose -> tail, v keel -> top of the local section), 4096 x 512.
import { PZ0, PZ1, section, Z_WB, DOOR_Z0, Z_DR, A_RT } from './shape.js';
import { field, seam, plate, fastener, streak, rivetRow, soft, packField, clamp } from '../../common/surface-detail.js';

const LEN = PZ1 - PZ0;
const heightAt = (z) => { const q = section(z); return q.top - q.bot; };
const DOOR = { z0: DOOR_Z0(A_RT) - 0.03, z1: Z_DR + 0.03 };

export const BODY_PANEL = Object.freeze({
  rings: [-3.2, Z_WB, 0.25, 1.2, 2.3, 3.4],           // cowl split, firewall, aft cabin, tail-cone joints
  lowerLap: { v: 0.07, z0: -2.6, z1: 2.3 },
  sideLap: { v: 0.52, z0: 0.25, z1: 3.4 },
  baggage: { z0: 0.32, z1: 0.82, v0: 0.18, v1: 0.5 },
  oilDoor: { z0: -3.1, z1: -2.8, v0: 0.82, v1: 0.95 },
  splices: [2.3, 3.4],
  stain: { z0: -2.72, v: 0.12 },
});
const inDoor = (z, v) => z > DOOR.z0 && z < DOOR.z1 && v > 0.1;

export function bodyField(W = 4096, H = 512) {
  const F = field(W, H), U = (z) => (z - PZ0) / LEN, P = BODY_PANEL;
  for (const z of P.rings) seam(F, [U(z), 0.01], [U(z), 0.99], LEN, heightAt(z), 0.85);
  const hline = (v, z0, z1) => {
    const n = Math.max(1, Math.ceil((z1 - z0) / 0.2));
    for (let k = 0; k < n; k++) { const a = z0 + (z1 - z0) * k / n, b = z0 + (z1 - z0) * (k + 1) / n; if (inDoor((a + b) / 2, v)) continue; seam(F, [U(a), v], [U(b), v], LEN, heightAt((a + b) / 2), 0.7); }
  };
  hline(P.lowerLap.v, P.lowerLap.z0, P.lowerLap.z1);
  hline(P.sideLap.v, P.sideLap.z0, P.sideLap.z1);
  for (const z of [0.25, 1.2]) for (const dz of [-0.015, 0.015]) rivetRow(F, [U(z + dz), 0.04], [U(z + dz), 0.96], LEN, heightAt(z), { pitch: 0.045 });
  for (const z of P.splices) for (const dz of [-0.018, 0.018]) rivetRow(F, [U(z + dz), 0.02], [U(z + dz), 0.98], LEN, heightAt(z), { pitch: 0.032, raised: true, r: 0.003 });
  rivetRow(F, [U(P.sideLap.z0), P.sideLap.v + 0.012], [U(P.sideLap.z1), P.sideLap.v + 0.012], LEN, heightAt(1.5), { pitch: 0.045 });
  { const b = P.baggage, zc = (b.z0 + b.z1) / 2, h = heightAt(zc);
    plate(F, U(zc), (b.v0 + b.v1) / 2, (b.z1 - b.z0) / 2, (b.v1 - b.v0) / 2 * h, 0.02, LEN, h);
    fastener(F, U(b.z1 - 0.03), (b.v0 + b.v1) / 2, LEN, h, { r: 0.009, metal: true }); }
  { const b = P.oilDoor, zc = (b.z0 + b.z1) / 2, h = heightAt(zc);
    plate(F, U(zc), (b.v0 + b.v1) / 2, (b.z1 - b.z0) / 2, (b.v1 - b.v0) / 2 * h, 0.012, LEN, h);
    for (const dz of [-1, 1]) fastener(F, U(zc + dz * 0.12), (b.v0 + b.v1) / 2, LEN, h, { metal: true }); }
  // a faint exhaust streak along the lower cowl behind the stack, fading under the cabin
  streak(F, U(P.stain.z0), P.stain.v, LEN, heightAt(-2.4), { len: 1.1, w0: 0.05, w1: 0.12, drift: 0.02, amount: 0.38, lanes: 3, rough: 0.03, seed: 5, fade: 0.9 });
  soft(F, U(-1.2), 0.02, LEN, heightAt(-1.2), 1.0, (px, py) => clamp(1 - Math.abs(py) / 0.05) * clamp(1 - Math.abs(px) / 1.0), { dark: 0.03, rough: 0.05 });
  return F;
}

let cache = null;
/** The shared map set { body } (made once, the first time a Spindle is built). */
export function spindleDetailMaps() {
  if (!cache) cache = { body: packField(bodyField()) };
  return cache;
}
export const SPINDLE_FINISH = Object.freeze({
  strut: { roughness: 0.4, metalness: 0.0 },      // painted lift struts and gear legs
  steel: 'steel',
  exhaust: 'heat',
  blade: { roughness: 0.45, metalness: 0.3, env: 1.5 },
});
