// Tatting 0.6.9: the weight-shift trike and hang glider. Real-world sizes, closed meshes, a connected frame,
// propeller clearance, the pilot's reach to the control bar and foot bar, the seat back, the hang glider's foot
// launch (the realism checklist's rig tests), lights, LOD caps and the no-pilot option.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import * as THREE from 'three';
import { MODELS } from '../src/index.js';
import { buildTatting } from '../src/models/tatting/tatting.js';
import { WING, CART, ENGINE, WHEEL, wingArea, noseAngle, chordAt } from '../src/models/tatting/shape.js';
import { normTattingState, VARIANTS } from '../src/models/tatting/state.js';
import { sailPaintAt, TATTING_PRESETS } from '../src/models/tatting/paint.js';
import { partDistance } from '../src/common/ultralight/powerplant.js';
import { paintProblems } from '../src/common/paint.js';

const LEVELS = ['high', 'medium', 'low'];
const DT = 1 / 60;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---- helpers
function segSeg(p1, q1, p2, q2) {
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r);
  let s, t;
  if (a <= 1e-12 && e <= 1e-12) return p1.distanceTo(p2);
  if (a <= 1e-12) { s = 0; t = Math.min(1, Math.max(0, f / e)); } else {
    const c = d1.dot(r);
    if (e <= 1e-12) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else {
      const b = d1.dot(d2), den = a * e - b * b;
      s = den !== 0 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    }
  }
  return p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t));
}
function capsuleOf(m) {
  m.updateWorldMatrix(true, false);
  const r = m.geometry.parameters.radius, h = 0.5 + r;
  return { a: V(0, -h + r, 0).applyMatrix4(m.matrixWorld), b: V(0, h - r, 0).applyMatrix4(m.matrixWorld), r, name: m.name };
}
const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
function pilotCaps(L) {
  const out = [];
  L.group.traverse((o) => { if (o.isMesh && /^pilot-(torso|thigh|shin|upper-arm|forearm)$/.test(o.name) && shown(o)) out.push(capsuleOf(o)); });
  const h = L.group.getObjectByName('helmet'); if (h && shown(h)) { h.updateWorldMatrix(true, false); const c = V().setFromMatrixPosition(h.matrixWorld); out.push({ a: c, b: c, r: 0.13, name: 'helmet' }); }
  return out;
}
/** Structure tubes in world space: { a, b, r, name }. */
function tubes(L) {
  L.group.updateWorldMatrix(true, true);
  return L.parts.structure.map((s) => ({ name: s.name, r: s.r, a: s.a.clone().applyMatrix4(s.parent.matrixWorld), b: s.b.clone().applyMatrix4(s.parent.matrixWorld) }));
}
function lowestPoint(root) {
  root.updateWorldMatrix(true, true);
  let min = Infinity, who = '';
  root.traverse((o) => {
    if (!o.isMesh || !shown(o) || o.material?.depthWrite === false) return;
    const pos = o.geometry.attributes.position, v = V();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); if (v.y < min) { min = v.y; who = o.name; } }
  });
  return { min, who };
}
const angle = (a, b) => Math.acos(Math.min(1, Math.max(-1, a.clone().normalize().dot(b.clone().normalize())))) * 180 / Math.PI;
const wp = (o) => { o.updateWorldMatrix(true, false); return o.getWorldPosition(V()); };

test('sizes match real single-seat trikes and hang gliders', () => {
  assert.ok(WING.halfSpan * 2 >= 9 && WING.halfSpan * 2 <= 10, `span ${WING.halfSpan * 2}`);
  assert.ok(wingArea() >= 14 && wingArea() <= 16, `area ${wingArea()}`);
  assert.ok(noseAngle() >= 120 && noseAngle() <= 132, `nose angle ${noseAngle()}`);
  assert.ok(ENGINE.propR * 2 >= 1.5 && ENGINE.propR * 2 <= 1.75, `prop ${ENGINE.propR * 2} m`);
  assert.ok(CART.main.x * 2 >= 1.4 && CART.main.x * 2 <= 1.8, 'wheel track');
  assert.ok(CART.main.z - CART.nose.z >= 1.4 && CART.main.z - CART.nose.z <= 2, 'wheelbase');
  assert.ok(CART.hang.y >= 2.1 && CART.hang.y <= 2.6, 'hang point height');
  assert.ok(chordAt(0) > chordAt(1) * 2.5, 'a delta: the root chord far longer than the tip');
  const t = buildTatting(); assert.deepEqual(t.specs, { span: 9.6, area: 15.6, noseAngle: 126.9, propDiameter: 1.64 });
});

test('state: never throws, clamps, picks the variant', () => {
  for (const bad of [null, 7, 'x', { bar: 'q', rpm: -5, steer: 9 }]) assert.doesNotThrow(() => normTattingState(bad));
  const n = normTattingState({ bar: { pitch: 3, roll: -3 }, steer: 2, rpm: 1e6, variant: 'blimp' });
  assert.deepEqual([n.bar.pitch, n.bar.roll, n.steer, n.variant], [1, -1, 1, 'trike']);
  assert.ok(n.rpm <= 6500);
  assert.deepEqual(VARIANTS, ['trike', 'hangglider', 'cart', 'ppc']);
  const t = buildTatting(); for (const v of VARIANTS) { t.update({ variant: v, instant: true }, 0); assert.equal(t.view.variant, v); assert.equal(t.variant, v); }
  assert.doesNotThrow(() => JSON.stringify(t.view));
});

test('paint: a valid declaration with a generic goose scheme', () => {
  assert.deepEqual(paintProblems(MODELS.tatting.paint), []);
  assert.ok(TATTING_PRESETS.some((p) => p.name === 'goose'));
  assert.equal(sailPaintAt('goose', 0.95, 0.8), 'primary', 'dark outer trailing tips');
  assert.equal(sailPaintAt('goose', 0, 0.6), 'base');
  assert.equal(sailPaintAt('avioweave', 0.2, 0.05), 'primary', 'leading edge band');
  assert.equal(sailPaintAt('avioweave', 0.2, 0.05, false, 'plain'), 'base');
});

for (const variant of ['trike', 'hangglider', 'cart']) test(`${variant}: every level builds; fewer triangles each step; draw-call caps; far under 85 % of low; dot one draw of at most 60`, () => {
  const t = buildTatting({ variant }); t.update({ instant: true, rpm: 3000 }, 0);
  const s = t.lodStats();
  assert.deepEqual(Object.keys(s), ['high', 'medium', 'low', 'far', 'dot']);
  assert.ok(s.high.triangles > s.medium.triangles && s.medium.triangles > s.low.triangles, JSON.stringify(s));
  assert.ok(s.high.triangles <= 26000 && s.high.drawCalls <= 90, `high ${JSON.stringify(s.high)}`);
  assert.ok(s.medium.triangles <= 8000 && s.medium.drawCalls <= 50, `medium ${JSON.stringify(s.medium)}`);
  assert.ok(s.low.triangles <= 1800 && s.low.drawCalls <= 36, `low ${JSON.stringify(s.low)}`);
  assert.ok(s.far.triangles < 0.85 * s.low.triangles && s.far.drawCalls <= s.low.drawCalls, `far ${JSON.stringify(s.far)}`);
  assert.ok(s.dot.triangles <= 60 && s.dot.drawCalls === 1, `dot ${JSON.stringify(s.dot)}`);
});

test('the sail is a closed surface on every level (no open edges)', () => {
  for (const lv of LEVELS) {
    const t = buildTatting({ levels: [lv], level: lv }), g = t.levels[lv].parts.sail.geometry;
    const p = g.attributes.position, key = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1e5)).join();
    const edges = new Map(), ix = g.index.array;
    for (let f = 0; f < ix.length; f += 3) for (let k = 0; k < 3; k++) {
      const a = key(ix[f + k]), b = key(ix[f + (k + 1) % 3]); if (a === b) continue;
      const e = a < b ? a + '|' + b : b + '|' + a; edges.set(e, (edges.get(e) || 0) + 1);
    }
    const open = [...edges.values()].filter((n) => n !== 2).length;
    assert.equal(open, 0, `${lv}: ${open} open or non-manifold edges`);
  }
});

test('trike frame: every tube touches another (<= 2 mm) and the cart, wing and engine are one connected piece, every level', () => {
  for (const lv of LEVELS) {
    const t = buildTatting({ levels: [lv], level: lv }); t.update({ instant: true }, 0);
    const L = t.levels[lv]; L.group.updateWorldMatrix(true, true);
    const parts = tubes(L).map((s) => ({ kind: 'segment', ...s }));
    for (const e of L.parts.engine) parts.push({ ...e, a: e.a?.clone().applyMatrix4(L.parts.rig.matrixWorld), b: e.b?.clone().applyMatrix4(L.parts.rig.matrixWorld), c: e.c?.clone().applyMatrix4(L.parts.rig.matrixWorld) });
    const near = (p, q) => {
      if (p.kind === 'box' || q.kind === 'box') { const [bx, o] = p.kind === 'box' ? [p, q] : [q, p];
        if (o.kind === 'box') return ['x', 'y', 'z'].every((k) => Math.abs(bx.c[k] - o.c[k]) <= bx.half[k] + o.half[k] + 0.002); const pts = [0, 0.25, 0.5, 0.75, 1].map((k) => o.a.clone().lerp(o.b, k)); return pts.some((x) => partDistance(bx, x) - o.r <= 0.002); }
      return segSeg(p.a, p.b, q.a, q.b) - p.r - q.r <= 0.002;
    };
    const n = parts.length, adj = parts.map(() => []);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (near(parts[i], parts[j])) { adj[i].push(j); adj[j].push(i); }
    const seen = new Set([0]), q = [0];
    while (q.length) { const i = q.pop(); for (const j of adj[i]) if (!seen.has(j)) { seen.add(j); q.push(j); } }
    assert.equal(seen.size, n, `${lv}: not connected: ${parts.filter((_, i) => !seen.has(i)).map((p) => p.name).join(', ')}`);
    for (const w of L.parts.wheels) assert.ok(parts.some((p) => p.kind === 'segment' && /axle/.test(p.name) && segSeg(p.a, p.b, w.at.clone().applyMatrix4(w.parent.matrixWorld), w.at.clone().applyMatrix4(w.parent.matrixWorld)) < 0.1), `${lv}: ${w.name} on an axle`);
  }
});

test('trike propeller: 5 cm or more from every tube, wire, wheel, the ground and the pilot at 36 blade angles, at the control bar\'s extremes, every level', () => {
  for (const lv of LEVELS) {
    const t = buildTatting({ levels: [lv], level: lv }), L = t.levels[lv];
    let worst = Infinity, who = '';
    for (const bar of [{ pitch: 0, roll: 0 }, { pitch: 1, roll: 0 }, { pitch: -1, roll: 0 }, { pitch: 1, roll: 1 }, { pitch: -1, roll: -1 }]) {
      t.update({ bar, instant: true, onGround: true }, 0);
      L.group.updateWorldMatrix(true, true);
      const T = tubes(L).filter((s) => !/prop-hub|gearbox/.test(s.name)), C = pilotCaps(L);
      const wg = L.parts.wires.geometry.attributes.position, wires = [];
      for (let i = 0; i < wg.count; i += 2) wires.push([V().fromBufferAttribute(wg, i).applyMatrix4(L.parts.wires.matrixWorld), V().fromBufferAttribute(wg, i + 1).applyMatrix4(L.parts.wires.matrixWorld)]);
      const hub = V(0, ENGINE.at.y, ENGINE.propZ - 0.02).applyMatrix4(L.parts.rig.matrixWorld);
      for (let k = 0; k < 36; k++) {
        const a = k / 36 * Math.PI * 2, tip = V(Math.cos(a) * ENGINE.propR, ENGINE.at.y + Math.sin(a) * ENGINE.propR, ENGINE.propZ - 0.02).applyMatrix4(L.parts.rig.matrixWorld);
        const root = hub.clone().lerp(tip, 0.12);
        const chk = (d, name) => { if (d < worst) { worst = d; who = name; } };
        for (const s of T) chk(segSeg(root, tip, s.a, s.b) - s.r - 0.012, s.name);
        for (const c of C) chk(segSeg(root, tip, c.a, c.b) - c.r, c.name);
        for (const [p, q] of wires) chk(segSeg(root, tip, p, q) - 0.003, 'wire');
        for (const w of L.parts.wheels) { const c = w.at.clone().applyMatrix4(w.parent.matrixWorld); chk(segSeg(root, tip, c, c) - WHEEL.r, w.name); }
        chk(tip.y, 'ground');
      }
    }
    assert.ok(worst >= 0.05, `${lv}: a blade comes ${(worst * 100).toFixed(1)} cm from the ${who}`);
    console.log(`  ${lv}: propeller clearance ${(worst * 100).toFixed(1)} cm (${who})`);
  }
});

test('trike pilot: hands on the grips and feet on the foot bar at every bar and steering extreme; nothing of him passes through a tube; the seat back reclines behind him', () => {
  for (const lv of LEVELS) {
    const t = buildTatting({ levels: [lv], level: lv }), L = t.levels[lv];
    for (const bar of [{ pitch: 0, roll: 0 }, { pitch: 1, roll: 0 }, { pitch: -1, roll: 0 }, { pitch: 0, roll: 1 }, { pitch: 1, roll: -1 }, { pitch: -1, roll: 1 }]) for (const steer of [-1, 0, 1]) {
      t.update({ bar, steer, instant: true }, 0); L.group.updateWorldMatrix(true, true);
      const gloves = []; L.group.traverse((o) => { if (o.name === 'glove') gloves.push(wp(o)); });
      for (const h of [t.crewAnchors.handleLeft, t.crewAnchors.handleRight]) { const g = wp(h); const d = Math.min(...gloves.map((x) => x.distanceTo(g))); assert.ok(d < 0.06, `${lv} ${JSON.stringify(bar)}: a hand ${(d * 100).toFixed(1)} cm from its grip`); }
      const st = L.legs(), fb = wp(t.crewAnchors.footBar);
      for (const sd of [-1, 1]) { const a = st.legs[sd].ankle.clone().applyMatrix4(L.parts.rig.matrixWorld); const d = a.distanceTo(fb); assert.ok(d < 0.3 && a.y - fb.y > 0.05 && a.y - fb.y < 0.14, `${lv} steer ${steer}: foot ${sd} ${(d * 100).toFixed(1)} cm from the foot bar, ${((a.y - fb.y) * 100).toFixed(1)} cm above`); }
      const T = tubes(L).filter((s) => !/upright|base-bar|grip|foot-bar/.test(s.name)), C = pilotCaps(L).filter((c) => !/arm/.test(c.name));
      for (const c of C) for (const s of T) { const g = segSeg(c.a, c.b, s.a, s.b) - c.r - s.r; assert.ok(g >= 0, `${lv} ${JSON.stringify(bar)} steer ${steer}: ${c.name} ${(-g * 100).toFixed(1)} cm into the ${s.name}`); }
      // arms clear the uprights (they hold the base bar)
      for (const c of pilotCaps(L).filter((x) => x.name === 'pilot-upper-arm')) for (const s of tubes(L).filter((x) => x.name === 'upright')) assert.ok(segSeg(c.a, c.b, s.a, s.b) - c.r - s.r >= 0, `${lv}: an arm through an upright`);
    }
    // seat back: at least 5 degrees further back than the torso and behind it
    t.update({ instant: true }, 0); L.group.updateWorldMatrix(true, true);
    const torso = capsuleOf(L.group.getObjectByName('pilot-torso')), back = L.group.getObjectByName('seat-back');
    const up = V(0, 1, 0).applyQuaternion(back.getWorldQuaternion(new THREE.Quaternion())), rec = (v) => Math.atan2(v.z, v.y) * 180 / Math.PI;
    assert.ok(rec(up) - rec(torso.b.clone().sub(torso.a)) >= 5, `${lv}: seat back ${rec(up).toFixed(1)} vs torso ${rec(torso.b.clone().sub(torso.a)).toFixed(1)} deg`);
    const binv = back.matrixWorld.clone().invert(), gp = back.geometry.parameters;
    for (let k = 0; k <= 20; k++) { const q = torso.a.clone().lerp(torso.b, k / 20).applyMatrix4(binv); if (Math.abs(q.y) > gp.height / 2) continue; assert.ok(-gp.depth / 2 - q.z - torso.r >= 0, `${lv}: the torso ${((q.z + gp.depth / 2 + torso.r) * 100).toFixed(1)} cm into the seat back`); }
  }
});

test('trike: wheels on the ground, nothing below it; flying it climbs 2 m and banks with the bar; the nose wheel steers', () => {
  const t = buildTatting({ levels: ['high'], level: 'high' }), L = t.levels.high;
  t.update({ instant: true }, 0);
  const lo = lowestPoint(L.group); assert.ok(Math.abs(lo.min) < 0.005, `lowest ${lo.min} (${lo.who})`);
  assert.equal(t.view.launch.phase, 'ground');
  t.update({ onGround: false, instant: true, bar: { roll: 1 } }, 0);
  assert.ok(lowestPoint(L.group).min > 1.5 && t.view.bankDeg > 20 && t.view.launch.phase === 'flying', `${t.view.bankDeg}`);
  t.update({ onGround: true, instant: true, steer: 1 }, 0);
  assert.ok(Math.abs(L.parts.steer.rotation.y) > 0.3, 'nose wheel turned');
});

test('lights: one white strobe (14 CFR 103) that flashes; red and green wingtip LEDs only when asked; no strobe-less variant', () => {
  for (const v of VARIANTS) {
    const t = buildTatting({ variant: v, levels: ['high'], level: 'high' }), lamps = t.levels.high.lamps;
    assert.equal(lamps.strobe.color, 0xffffff);
    assert.ok(!Object.keys(lamps).some((k) => /landing|taxi|beacon/.test(k)), 'no airplane lights');
    let on = 0, off = 0;
    for (let i = 0; i < 120; i++) { t.update({ lights: { strobe: true }, blink: true }, 1 / 30); t.view.lit.strobe ? on++ : off++; }
    assert.ok(on > 0 && off > on, `strobe flashes (${on} on, ${off} off)`);
    if (v !== 'cart') { t.update({ lights: { nav: true } }, 0); assert.ok(lamps.navLeft.glow.visible && lamps.navRight.glow.visible); assert.equal(lamps.navLeft.color, 0xff2a1f); }
  }
});

test('pilot: false hides the pilot and keeps the seat, bar and foot bar; anchors are where a character goes (trike and hang glider)', () => {
  const PILOT = /^(pilot-|helmet$|visor$|glove$|boot$)/;
  for (const variant of ['trike', 'hangglider']) {
    const t = buildTatting({ variant, pilot: false, levels: ['high'], level: 'high' }); t.update({ instant: true }, 0);
    const g = t.levels.high.group, vis = []; g.traverse((o) => { if (o.isMesh && PILOT.test(o.name) && shown(o)) vis.push(o.name); });
    assert.deepEqual(vis, [], `${variant}: pilot meshes drawn`);
    const A = t.crewAnchors, s = wp(A.seatMount), hl = wp(A.handleLeft), hr = wp(A.handleRight);
    assert.ok(hl.x < -0.2 && hr.x > 0.2 && hl.z < s.z, `${variant}: grips ahead of the hips`);
    if (variant === 'trike') { assert.ok(Math.abs(s.y - 0.68) < 0.02, `seat ${s.y}`); assert.ok(wp(A.footBar).z < s.z - 0.8); assert.ok(g.getObjectByName('seat-back') && shown(g.getObjectByName('seat-back'))); }
    t.setPilot(true); const n = []; g.traverse((o) => { if (o.isMesh && PILOT.test(o.name) && shown(o)) n.push(o); }); assert.ok(n.length > 8);
  }
});

function hgCycle(t, lv, onGround) {
  const L = t.levels[lv], rig = L.parts.rig;
  let rootZ = 0, prev = null, prevLegs = null, frames = 0;
  const out = { worstPlant: 0, worstPlantH: 0, lowest: { min: Infinity }, worstJump: 0, minGap: Infinity, who: '', flareMax: 0, plantedFrames: 0, phases: [] };
  do {
    t.update({ onGround }, DT); frames++;
    const lv2 = t.view.launch; if (out.phases[out.phases.length - 1] !== lv2.phase) out.phases.push(lv2.phase);
    rootZ -= lv2.speed * DT; out.flareMax = Math.max(out.flareMax, lv2.flare);
    const st = L.legs(); rig.updateWorldMatrix(true, false);
    for (const sd of [-1, 1]) {
      const w = st.legs[sd].ankle.clone().applyMatrix4(rig.matrixWorld); w.z += rootZ;
      if (prev && st.legs[sd].planted && prev[sd].planted) { out.plantedFrames++; out.worstPlant = Math.max(out.worstPlant, w.distanceTo(prev[sd].w) / DT); out.worstPlantH = Math.max(out.worstPlantH, Math.abs(w.y - 0.075)); }
      st.legs[sd].w = w;
      if (prevLegs) out.worstJump = Math.max(out.worstJump, angle(st.legs[sd].knee.clone().sub(st.legs[sd].hip), prevLegs[sd].th), angle(st.legs[sd].ankle.clone().sub(st.legs[sd].knee), prevLegs[sd].sh));
    }
    prevLegs = Object.fromEntries([-1, 1].map((sd) => [sd, { th: st.legs[sd].knee.clone().sub(st.legs[sd].hip), sh: st.legs[sd].ankle.clone().sub(st.legs[sd].knee) }]));
    prev = st.legs;
    if (frames % 6 === 0) {
      const lo = lowestPoint(L.group); if (lo.min < out.lowest.min) out.lowest = lo;
      // the flying wires and the control frame never pass through the pilot (his hands hold the frame)
      L.group.updateWorldMatrix(true, true);
      const C = pilotCaps(L).filter((c) => !/arm/.test(c.name));
      const wg = L.parts.wires.geometry.attributes.position, segs = [];
      for (let i = 0; i < wg.count - 2; i += 2) segs.push({ a: V().fromBufferAttribute(wg, i).applyMatrix4(L.parts.wires.matrixWorld), b: V().fromBufferAttribute(wg, i + 1).applyMatrix4(L.parts.wires.matrixWorld), r: 0.002, name: 'wire' });
      for (const s of tubes(L)) if (/upright|base-bar|keel/.test(s.name)) segs.push(s);
      for (const s of segs) for (const c of C) { const g = segSeg(s.a, s.b, c.a, c.b) - c.r - s.r; if (g < out.minGap) { out.minGap = g; out.who = `${s.name} / ${c.name}`; } }
    }
  } while (t.view.launch.direction !== 0 && frames < 2000);
  out.frames = frames;
  return out;
}

test('hang glider foot launch at 60 fps (every level): 6-10 s each way, feet planted still, nothing below the ground, no wire or tube through the pilot, no joint jumps, end poses equal standing and flying', () => {
  for (const lv of LEVELS) {
    const mk = () => buildTatting({ variant: 'hangglider', levels: [lv], level: lv });
    const t = mk(); t.update({ onGround: true, instant: true }, 0);
    assert.equal(t.view.launch.phase, 'ground');
    const up = hgCycle(t, lv, false);
    assert.ok(up.frames >= 6 * 60 && up.frames <= 10 * 60 + 2, `${lv} takeoff ${up.frames} frames`);
    assert.deepEqual(up.phases, ['ground', 'running', 'launching', 'flying']);
    assert.ok(up.plantedFrames > 30, `${lv}: planted feet during the run`);
    assert.ok(up.worstPlant < 0.02 && up.worstPlantH < 0.01, `${lv} takeoff: planted feet ${(up.worstPlant * 100).toFixed(2)} cm/s, ${(up.worstPlantH * 100).toFixed(2)} cm up`);
    assert.ok(up.lowest.min >= -0.005, `${lv} takeoff: ${up.lowest.who} ${(up.lowest.min * 100).toFixed(1)} cm below the ground`);
    assert.ok(up.minGap >= 0, `${lv} takeoff: ${up.who} overlap ${(-up.minGap * 100).toFixed(1)} cm`);
    assert.ok(up.worstJump <= 15, `${lv} takeoff: a leg turned ${up.worstJump.toFixed(1)} deg in a frame`);
    const mats = (x) => { const r = []; x.levels[lv].group.updateWorldMatrix(true, true); x.levels[lv].group.traverse((o) => { if (o.isMesh) r.push(o.name + o.matrixWorld.elements.map((e) => +e.toFixed(4)).join()); }); return r; };
    const fly = mk(); fly.update({ instant: true }, 0); t.update({ onGround: false }, 0); fly.update({}, 0);
    assert.deepEqual(mats(t), mats(fly), `${lv}: after the takeoff the pose is the flying pose`);
    const down = hgCycle(t, lv, true);
    assert.deepEqual(down.phases, ['flying', 'flaring', 'landed']);
    assert.ok(down.flareMax > 0.8, 'the landing flares');
    assert.ok(down.worstPlant < 0.02 && down.worstPlantH < 0.01 && down.lowest.min >= -0.005 && down.minGap >= 0 && down.worstJump <= 15, `${lv} landing: ${JSON.stringify({ p: down.worstPlant, h: down.worstPlantH, lo: down.lowest, gap: down.minGap, who: down.who, j: down.worstJump })}`);
    const st = mk(); st.update({ onGround: true, instant: true }, 0); t.update({ onGround: true }, 0); st.update({ onGround: true }, 0);
    assert.deepEqual(mats(t), mats(st), `${lv}: after the landing the pose is the standing pose`);
    console.log(`  ${lv}: takeoff ${up.frames} frames, planted ${up.worstPlant.toFixed(4)} m/s, lowest ${up.lowest.min.toFixed(3)} m, gap ${(up.minGap * 100).toFixed(1)} cm (${up.who}), joint step ${up.worstJump.toFixed(1)} deg; landing flare ${down.flareMax.toFixed(2)}`);
  }
});

test('hang glider in flight: prone under the keel, hands on the base bar grips, head clear of the bar at every bar position', () => {
  for (const lv of LEVELS) {
    const t = buildTatting({ variant: 'hangglider', levels: [lv], level: lv }), L = t.levels[lv];
    for (const bar of [{ pitch: 0, roll: 0 }, { pitch: 1, roll: 0 }, { pitch: -1, roll: 0 }, { pitch: 0, roll: 1 }, { pitch: -1, roll: -1 }]) {
      t.update({ bar, instant: true }, 0); L.group.updateWorldMatrix(true, true);
      const torso = capsuleOf(L.group.getObjectByName('pilot-torso'));
      assert.ok(angle(torso.b.clone().sub(torso.a), V(0, 0, -1)) < 15, `${lv}: prone (torso ${angle(torso.b.clone().sub(torso.a), V(0, 0, -1)).toFixed(1)} deg from level)`);
      const gloves = []; L.group.traverse((o) => { if (o.name === 'glove') gloves.push(wp(o)); });
      for (const h of [t.crewAnchors.handleLeft, t.crewAnchors.handleRight]) { const d = Math.min(...gloves.map((x) => x.distanceTo(wp(h)))); assert.ok(d < 0.06, `${lv} ${JSON.stringify(bar)}: a hand ${(d * 100).toFixed(1)} cm from its grip`); }
      const head = pilotCaps(L).find((c) => c.name === 'helmet'), bb = tubes(L).find((s) => s.name === 'base-bar');
      assert.ok(segSeg(head.a, head.b, bb.a, bb.b) - head.r - bb.r > 0.03, `${lv}: head on the base bar`);
      assert.ok(t.levels[lv].parts.pod === null || t.levels[lv].parts.pod.visible, 'zipped into the pod');
    }
  }
});
