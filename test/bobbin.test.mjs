// Bobbin, the paraglider: state rules, canopy paint patterns and shape (pure), and the built levels (three.js in
// node with a stand-in document): lines, brakes, speed bar, paramotor, levels of detail, paint roles.
import './helpers/fake-document.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  normBobbinState, restBobbin, stepBobbin, attitude, brakeDrop, propBlur, BOBBIN_LIMITS, BOBBIN_PAINT, BOBBIN_PRESETS, CANOPY_PATTERNS, CELLS,
  canopyPaintAt, drawCanopy, buildBobbin, MODELS, paintProblems,
} from '../src/index.js';
import { chord, arc, canopyPoint, riserTops, ribs, cellAt, loopAt, ARC } from '../src/models/bobbin/shape.js';
import { riserTops as RT } from '../src/models/bobbin/shape.js';

const close = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test('state: defaults (paramotor fitted), clamping, a number pulls both brakes, junk never throws', () => {
  const n = normBobbinState();
  assert.deepEqual(n.brakes, { left: 0, right: 0 }); assert.equal(n.speedbar, 0); assert.equal(n.paramotor, true); assert.equal(n.rpm, 0);
  assert.deepEqual(normBobbinState({ brakes: 0.5 }).brakes, { left: 0.5, right: 0.5 });
  assert.equal(normBobbinState({ rpm: 99999 }).rpm, BOBBIN_LIMITS.maxRpm);
  assert.equal(normBobbinState({ paramotor: false }).paramotor, false);
  for (const junk of [null, 3, 'x', { brakes: 'hard', lights: 4, rpm: NaN }]) assert.doesNotThrow(() => normBobbinState(junk));
});

test('controls: brakes travel fast, the speed bar a little slower; right brake banks right, both flare, bar dives', () => {
  let m = stepBobbin(restBobbin(), normBobbinState({ brakes: { right: 1 }, speedbar: 1 }), 0.2);
  assert.ok(close(m.right, 0.5) && close(m.speedbar, 0.24) && m.left === 0);
  m = { left: 0, right: 1, speedbar: 0 };
  assert.equal(attitude(m).bank, 12); assert.equal(attitude(m, 'demo').bank, 18);
  assert.equal(attitude({ left: 1, right: 1, speedbar: 0 }).pitch, 4);
  assert.equal(attitude({ left: 0, right: 0, speedbar: 1 }).pitch, -5);
  // brakes pull the outer trailing edge down; the middle hardly moves
  assert.ok(brakeDrop(m, 0.9) > 0.5 && brakeDrop(m, 0.05) === 0 && brakeDrop(m, -0.9) === 0);
  assert.equal(propBlur(0), 0); assert.equal(propBlur(2500), 1);
});

test('canopy paint: every pattern uses all three roles; alternating alternates; underside plain or reversed', () => {
  assert.equal(CELLS, 48);
  for (const p of CANOPY_PATTERNS) {
    const seen = new Set();
    for (let c = 0; c < CELLS; c++) for (let x = 0.01; x < 1; x += 0.05) seen.add(canopyPaintAt(p, c, x));
    assert.deepEqual([...seen].sort(), ['accent', 'base', 'primary'], p);
  }
  assert.deepEqual([10, 11, 12, 13].map((c) => canopyPaintAt('alternating', c, 0.5)), ['base', 'primary', 'base', 'primary']);
  assert.equal(canopyPaintAt('alternating', 11, 0.5, false, 'plain'), 'base');
  assert.equal(canopyPaintAt('alternating', 11, 0.5, false, 'reversed'), 'base');
  assert.equal(canopyPaintAt('alternating', 10, 0.5, false, 'reversed'), 'primary');
  assert.equal(canopyPaintAt('tips', 0, 0.5), 'primary'); assert.equal(canopyPaintAt('tips', 24, 0.5), 'base');
  assert.deepEqual(BOBBIN_PRESETS.map((p) => p.name), ['AvioWeave', 'sunrise', 'high-vis', 'cross-country', 'forest', 'Charcoal & Gold']);
  assert.deepEqual(paintProblems(BOBBIN_PAINT), []);
  assert.equal(BOBBIN_PAINT.registration, false);
  assert.ok(BOBBIN_PAINT.roles.stripe.includes('harness') && BOBBIN_PAINT.roles.accent.includes('paramotor cage'));
});

test('drawCanopy paints every cell, with dark cell mouths at the front of the lower surface', () => {
  const fills = [];
  const g = { fillStyle: '', fillRect(x, y, w, h) { fills.push([this.fillStyle, x, y, w, h]); } };
  drawCanopy(g, { pattern: 'alternating', second: 'matching', colors: { base: 0xffffff, primary: 0xff0000, accent: 0x0000ff } });
  const colors = new Set(fills.map((f) => f[0]));
  for (const c of ['#ffffff', '#ff0000', '#0000ff', '#14161a']) assert.ok(colors.has(c), c);
  const mouths = fills.filter((f) => f[0] === '#14161a');
  assert.equal(mouths.length, CELLS, 'one mouth per cell');
  assert.ok(mouths.every((f) => f[2] >= 255 && f[2] <= 257), 'mouths start at the leading edge (v = 0.5)');
});

test('shape: an arched, tapered wing about 9.4 m across, the lines start on the risers', () => {
  assert.ok(chord(0) > 2.6 && chord(1) < 1.1);
  assert.ok(arc(0).p.y - arc(1).p.y > 3.5, 'the tips curve well down');
  assert.ok(close(arc(1).p.x * 2, 2 * ARC.A * Math.sin(ARC.theta)) && arc(1).p.x * 2 > 9 && arc(1).p.x * 2 < 10);
  const up = canopyPoint(0, 0.3, true), lo = canopyPoint(0, 0.3, false);
  assert.ok(up.y > lo.y + 0.2);
  const te = canopyPoint(0.8, 1, true), teBraked = canopyPoint(0.8, 1, true, { drop: 0.5 }), le = canopyPoint(0.8, 0.1, true), leBraked = canopyPoint(0.8, 0.1, true, { drop: 0.5 });
  assert.ok(te.distanceTo(teBraked) > 0.45 && le.distanceTo(leBraked) < 1e-9, 'brakes bend only the back of the wing');
  assert.equal(ribs().length, CELLS + 1); assert.deepEqual(cellAt(0), { cell: 24, f: 0 });
  assert.deepEqual(loopAt(0), { x: 1, upper: true }); assert.ok(close(loopAt(0.5).x, 0));
  assert.ok(riserTops(1, 1).a.y < RT(1, 0).a.y - 0.1, 'the speed bar shortens the front risers');
});

test('built: three levels, fewer triangles each step down; lines from the canopy to the risers on every level', () => {
  const b = buildBobbin({ level: 'high' });
  assert.equal(MODELS.bobbin.build, buildBobbin);
  const s = b.lodStats();
  assert.ok(s.high.triangles > s.medium.triangles && s.medium.triangles > s.low.triangles && s.low.triangles < 1600, JSON.stringify(s));
  const n = b.builtLevels.map((lv) => b.levels[lv].lineCount());
  assert.ok(n[0] > n[1] && n[1] > n[2] && n[2] >= 8, n.join());
  for (const lv of b.builtLevels) for (const name of ['canopy', 'lines', 'paramotor', 'propeller', 'speed-bar', 'helmet']) assert.ok(b.levels[lv].group.getObjectByName(name), `${lv} ${name}`);
  // every main line ends on a riser top (front or rear) or a cascade junction; the lowest points are the riser tops
  const P = b.levels.high.parts.lines.geometry.attributes.position, T = riserTops(1, 0);
  let onRiser = 0;
  for (let i = 0; i < b.levels.high.lineCount() * 2; i++) { const v = new THREE.Vector3().fromBufferAttribute(P, i); if (v.distanceTo(T.a) < 1e-6 || v.distanceTo(T.r) < 1e-6) onRiser++; }
  assert.ok(onRiser >= 8, `${onRiser} line ends on the right risers`);
});

test('built: brakes bend one side of the trailing edge, the propeller turns at the rpm, the paramotor comes off', () => {
  const b = buildBobbin({ level: 'high' }), H = b.levels.high;
  const box = (side) => { const g = H.parts.canopy.geometry, p = g.attributes.position, uv = g.attributes.uv; let m = Infinity; for (let i = 0; i < p.count; i++) if (side * p.getX(i) > 3 && (uv.getY(i) < 0.02)) m = Math.min(m, p.getY(i)); return m; };
  const before = { l: box(-1), r: box(1) };
  b.update({ brakes: { left: 1 }, instant: true }, 0);
  const after = { l: box(-1), r: box(1) };
  assert.ok(before.l - after.l > 0.1 && close(before.r, after.r, 1e-6), JSON.stringify({ before, after }));
  assert.equal(b.view.bankDeg, -12); assert.ok(b.view.trailingEdgeDrop.left > 0.5);
  b.update({ rpm: 2400, instant: true }, 0);
  const a0 = H.parts.prop.rotation.z; b.update({ rpm: 2400 }, 0.01);
  const d = ((a0 - H.parts.prop.rotation.z) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  assert.ok(close(d, 2400 / 60 * Math.PI * 2 * 0.01, 1e-9), `${d}`);
  assert.ok(H.parts.disc.visible && b.view.propDisc === 1);
  b.setParamotor(false);
  assert.equal(b.view.paramotor, false); assert.equal(b.view.rpm, 0, 'no motor, no propeller');
  assert.ok(!H.parts.motor.visible && H.group.getObjectByName('harness-pod').visible && H.parts.free.visible);
  b.setParamotor(true); assert.ok(H.parts.motor.visible && !H.group.getObjectByName('harness-pod').visible);
});

test('built: Sim (default) lines are dark with orange brakes; Demo colors each line group; paint roles take the colors', () => {
  const b = buildBobbin({ colors: { base: 0x112233, primary: 0x445566, accent: 0x778899 } }), H = b.levels.high;
  assert.equal(b.mode, 'sim');
  const col = () => { const c = H.parts.lines.geometry.attributes.color, kinds = H.parts.lineKinds(), out = {}; kinds.forEach((k, i) => { out[k] = new THREE.Color(c.getX(i * 2), c.getY(i * 2), c.getZ(i * 2)).getHex(); }); return out; };
  const sim = col();
  assert.equal(sim.A, sim.D); assert.equal(sim.brake, 0xd9822b);
  b.setMode('demo'); const demo = col();
  assert.equal(new Set([demo.A, demo.B, demo.C, demo.D, demo.brake]).size, 5);
  b.setMode('sim');
  const parts = b.paintParts();
  assert.ok(parts.stripe.some((n) => n.startsWith('harness')) && parts.accent.some((n) => n.startsWith('cage-hoop')) && parts.base.includes('canopy'), JSON.stringify(parts));
  assert.equal(H.materials.harness.color.getHex(), 0x445566); assert.equal(H.materials.cage.color.getHex(), 0x778899); assert.equal(H.materials.helmet.color.getHex(), 0x112233);
  assert.equal(b.livery.registration, null);
});
