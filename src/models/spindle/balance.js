// balance.js - Spindle's mass and balance: a simple build-up of component masses and their positions, the center of
// gravity in % of the mean aerodynamic chord and in inches aft of the firewall, the tip-back angle over the main wheels
// and the share of weight on the nose wheel. Pure math, node tested. The masses are generic estimates for a light
// four-seat fixed-gear high-wing single, not data for any real airplane.
import { mac, Z_WB, GEAR, GROUND_Y, SEATS } from './shape.js';

export const OCCUPANT_KG = 77;            // FAA standard adult (AC 120-27F, 170 lb summer weight)
export const FUEL = { fullKg: 145, minKg: 25, z: -1.56, y: 2.3 };   // about 200 L of avgas in the two wing tanks
export const M_PER_IN = 0.0254;
/** Inches aft of the firewall (the datum Ground School uses) for a model station z. */
export const armIn = (z) => (z - Z_WB) / M_PER_IN;

/** Fixed components: [name, kg, z, y]. */
export function components() {
  const m = mac();
  return [
    ['propeller and spinner', 15, -3.7, 1.3],
    ['engine (dry, with accessories)', 140, -3.2, 1.3],
    ['engine mount, cowl, oil', 28, -2.85, 1.3],
    ['fuselage structure, doors and interior', 150, -1.1, 1.5],
    ['wing structure', 118, m.le + 0.4 * m.len, 2.3],
    ['lift struts', 12, -1.55, 1.7],
    ['tail surfaces', 26, 3.65, 1.95],
    ['main gear legs and wheels', 42, GEAR.mainZ, 0.45],
    ['nose gear', 20, GEAR.noseZ + 0.05, 0.6],
    ['avionics, battery and systems', 40, -2.45, 1.55],
  ];
}
/** Center of gravity for occupants 1..4 (pilot, front passenger, two in the back) and fuel 'full' | 'min'. */
export function cg({ occupants = 1, fuel = 'full' } = {}) {
  const items = components().map(([, kg, z, y]) => ({ kg, z, y }));
  const seats = [SEATS.pilot, SEATS.copilot, SEATS.rearLeft, SEATS.rearRight];
  for (let i = 0; i < occupants; i++) items.push({ kg: OCCUPANT_KG, z: seats[i].at[2] - 0.05, y: seats[i].at[1] + 0.25 });
  items.push({ kg: fuel === 'full' ? FUEL.fullKg : FUEL.minKg, z: FUEL.z, y: FUEL.y });
  const kg = items.reduce((a, b) => a + b.kg, 0), z = items.reduce((a, b) => a + b.kg * b.z, 0) / kg, y = items.reduce((a, b) => a + b.kg * b.y, 0) / kg;
  const m = mac();
  return { kg, z, y, pctMAC: 100 * (z - m.le) / m.len, armIn: armIn(z) };
}
/** The four standard loadings with tip-back angle and nose-wheel share. */
export function balanceReport() {
  const out = [];
  for (const occupants of [1, 4]) for (const fuel of ['full', 'min']) {
    const c = cg({ occupants, fuel });
    out.push({ occupants, fuel, kg: Math.round(c.kg), pctMAC: +c.pctMAC.toFixed(1), armIn: +c.armIn.toFixed(1),
      tipBackDeg: +(Math.atan2(GEAR.mainZ - c.z, c.y - GROUND_Y) * 180 / Math.PI).toFixed(1), noseShare: +(100 * (GEAR.mainZ - c.z) / (GEAR.mainZ - GEAR.noseZ)).toFixed(1) });
  }
  return out;
}
