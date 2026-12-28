// Bobbin 0.6.8: the foot-launch cycle (takeoff / landing), the rig tests from the realism checklist, the paramotor's
// connected structure and the harness recline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import * as THREE from 'three';
import { buildBobbin } from '../src/models/bobbin/bobbin.js';
import { stepLaunch, launchPose, gaitFoot, gaitRate, LAUNCH } from '../src/common/ultralight/launch.js';
import { partDistance, partSamples } from '../src/common/ultralight/powerplant.js';

const LEVELS = ['high', 'medium', 'low'];
const DT = 1 / 60;

// ---- helpers
function segSeg(p1, q1, p2, q2) {   // closest distance between two segments
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r);
  let s, t;
  if (a <= 1e-12 && e <= 1e-12) return p1.distanceTo(p2);
  if (a <= 1e-12) { s = 0; t = Math.min(1, Math.max(0, f / e)); }
  else {
    const c = d1.dot(r);
    if (e <= 1e-12) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
    else {
      const b = d1.dot(d2), den = a * e - b * b;
      s = den !== 0 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    }
  }
  return p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t));
}
/** A limb capsule's world endpoints and radius (unit capsule stretched along y). */
function capsuleOf(m) {
  m.updateWorldMatrix(true, false);
  const r = m.geometry.parameters.radius, h = 0.5 + r;
  return { a: new THREE.Vector3(0, -h + r, 0).applyMatrix4(m.matrixWorld), b: new THREE.Vector3(0, h - r, 0).applyMatrix4(m.matrixWorld), r, name: m.name };
}
function lowestPoint(root, skip = () => false) {
  root.updateWorldMatrix(true, true);
  let min = Infinity, who = '';
  root.traverse((o) => {
    if (!o.isMesh || skip(o)) return;
    for (let p = o; p; p = p.parent) if (!p.visible) return;
    const pos = o.geometry.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); if (v.y < min) { min = v.y; who = o.name; } }
  });
  return { min, who };
}
const soleOf = (b, lv, side) => { const s = b.levels[lv].legs(); const rig = b.levels[lv].parts.rig; rig.updateWorldMatrix(true, false); return s.legs[side].ankle.clone().applyMatrix4(rig.matrixWorld).add(new THREE.Vector3(0, -0.075, 0)); };
const angle = (a, b) => Math.acos(Math.min(1, Math.max(-1, a.clone().normalize().dot(b.clone().normalize())))) * 180 / Math.PI;

test('launch timeline: 8 s each way, reversible half way, named phases, root-motion speed', () => {
  let s = { progress: 1, direction: 0 }, t = 0;
  while (s.progress > 0) { s = stepLaunch(s.progress, true, DT); t += DT; }
  assert.ok(Math.abs(t - LAUNCH.seconds) < 0.05, `landing ${t.toFixed(2)} s`);
  assert.ok(t >= 6 && t <= 10);
  assert.equal(launchPose(0).phase, 'ground'); assert.equal(launchPose(1).phase, 'flying'); assert.equal(launchPose(0, 0, true).phase, 'landed');
  assert.equal(launchPose(0.3, 1).phase, 'running'); assert.equal(launchPose(0.75, 1).phase, 'launching');
  assert.equal(launchPose(0.95, -1).phase, 'flying'); assert.equal(launchPose(0.72, -1).phase, 'flaring'); assert.equal(launchPose(0.4, -1).phase, 'landed');
  assert.equal(launchPose(0.3, 1).cycle, 0.3); assert.ok(Math.abs(launchPose(0.3, -1).cycle - 0.7) < 1e-9);
  // half way through a takeoff, asked to land: progress turns round without a jump
  s = { progress: 0.5, direction: 1 }; const a = stepLaunch(s.progress, true, DT);
  assert.ok(a.progress < 0.5 && 0.5 - a.progress < 0.003 && a.direction === -1);
  assert.equal(launchPose(0).speed, 0); assert.equal(launchPose(1).speed, LAUNCH.flySpeed);
  assert.ok(launchPose(0.7, -1).flare > 0.8 && launchPose(0.7, 1).flare === 0, 'a landing flares round the touchdown, a takeoff doesn\'t');
  // planted feet keep pace with the ground: z moves back at exactly the speed
  for (const v of [1, 4, 7]) { const f = gaitRate(v), z0 = gaitFoot(0.05).z, z1 = gaitFoot(0.05 + f * 0.01).z; assert.ok(Math.abs((z1 - z0) / 0.01 - v) < 1e-6, `gait ${v}`); }
});

test('stand: soles on the ground, torso near upright, wing laid out behind on the ground (every level)', () => {
  for (const lv of LEVELS) {
    const b = buildBobbin({ levels: [lv], level: lv });
    b.update({ onGround: true, instant: true }, 0);
    const L = b.levels[lv];
    for (const side of [-1, 1]) { const s = soleOf(b, lv, side); assert.ok(Math.abs(s.y) < 0.01, `${lv} sole ${side} at ${s.y.toFixed(3)}`); }
    const u = L.parts.upper; u.updateWorldMatrix(true, false);
    const torso = L.group.getObjectByName('pilot-torso'), c = capsuleOf(torso);
    assert.ok(angle(c.b.clone().sub(c.a), new THREE.Vector3(0, 1, 0)) < 6, `${lv} torso upright`);
    const canopy = L.parts.canopy, pos = canopy.geometry.attributes.position; canopy.updateWorldMatrix(true, false);
    let maxY = -Infinity, minZ = Infinity, minY = Infinity; const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(canopy.matrixWorld); maxY = Math.max(maxY, v.y); minY = Math.min(minY, v.y); minZ = Math.min(minZ, v.z); }
    assert.ok(minY >= -0.001 && maxY < 1.6 && minZ > 0.3, `${lv} wing on the ground behind: y ${minY.toFixed(2)}..${maxY.toFixed(2)}, z from ${minZ.toFixed(2)}`);
    assert.equal(b.view.launch.phase, 'ground');
  }
});

function cycle(b, lv, onGround, { from = null } = {}) {
  // run a whole takeoff or landing at 60 fps; root motion: the model moves forward (-z) by view.launch.speed
  const L = b.levels[lv], rig = L.parts.rig;
  let rootZ = 0, prev = null, prevLegs = null, frames = 0;
  const out = { worstPlant: 0, worstPlantH: 0, lowest: { min: Infinity }, worstJump: 0, minLineGap: Infinity, lineWho: '', flareMax: 0, plantedFrames: 0 };
  const caps = () => ['pilot-torso', 'pilot-thigh', 'pilot-shin', 'pilot-upper-arm', 'pilot-forearm'].flatMap((n) => { const r = []; L.group.traverse((o) => { if (o.isMesh && o.name === n && o.visible) r.push(capsuleOf(o)); }); return r; });
  do {
    b.update({ onGround, rpm: 2000 }, DT); frames++;
    rootZ -= b.view.launch.speed * DT;
    out.flareMax = Math.max(out.flareMax, b.view.launch.flare);
    const st = L.legs(); rig.updateWorldMatrix(true, false);
    for (const side of [-1, 1]) {
      const w = st.legs[side].ankle.clone().applyMatrix4(rig.matrixWorld); w.z += rootZ;
      if (prev && st.legs[side].planted && prev[side].planted) {
        out.plantedFrames++;
        out.worstPlant = Math.max(out.worstPlant, w.distanceTo(prev[side].w) / DT);
        out.worstPlantH = Math.max(out.worstPlantH, Math.abs(w.y - 0.075));
      }
      st.legs[side].w = w;
      if (prevLegs) {
        const th = st.legs[side].knee.clone().sub(st.legs[side].hip), sh = st.legs[side].ankle.clone().sub(st.legs[side].knee);
        out.worstJump = Math.max(out.worstJump, angle(th, prevLegs[side].th), angle(sh, prevLegs[side].sh));
      }
    }
    prevLegs = { '-1': { th: st.legs[-1].knee.clone().sub(st.legs[-1].hip), sh: st.legs[-1].ankle.clone().sub(st.legs[-1].knee) }, '1': { th: st.legs[1].knee.clone().sub(st.legs[1].hip), sh: st.legs[1].ankle.clone().sub(st.legs[1].knee) } };
    prev = st.legs;
    if (frames % 6 === 0) {
      const lo = lowestPoint(L.group, (o) => o.material?.depthWrite === false);
      if (lo.min < out.lowest.min) out.lowest = lo;
      // suspension lines never pass through the pilot (the brake line's last leg ends in the hand: it may touch the glove/forearm)
      const C = caps(), segs = L.parts.lineSegments().map(([a, c]) => [a.applyMatrix4(rig.matrixWorld), c.applyMatrix4(rig.matrixWorld)]);
      for (const [a, c] of segs) for (const cap of C) {
        const handEnd = (cap.name === 'pilot-forearm' || cap.name === 'pilot-upper-arm');
        if (handEnd) continue;
        const g = segSeg(a, c, cap.a, cap.b) - cap.r; if (g < out.minLineGap) { out.minLineGap = g; out.lineWho = cap.name; }
      }
    }
  } while (b.view.launch.direction !== 0 && frames < 2000);
  out.frames = frames;
  return out;
}

test('takeoff and landing at 60 fps (every level): feet planted still on the ground, nothing below it, no lines through the pilot, no joint jumps, end poses equal stand and fly', () => {
  for (const lv of LEVELS) {
    const b = buildBobbin({ levels: [lv], level: lv });
    b.update({ onGround: true, instant: true }, 0);
    const up = cycle(b, lv, false);
    assert.ok(up.frames >= 6 * 60 && up.frames <= 10 * 60 + 2, `${lv} takeoff ${up.frames} frames`);
    assert.ok(up.plantedFrames > 30, `${lv}: feet planted during the run (${up.plantedFrames} foot-frames)`);
    assert.ok(up.worstPlant < 0.02, `${lv} takeoff: a planted foot slid ${(up.worstPlant * 100).toFixed(2)} cm/s`);
    assert.ok(up.worstPlantH < 0.01, `${lv} takeoff: a planted foot ${(up.worstPlantH * 100).toFixed(2)} cm off the ground`);
    assert.ok(up.lowest.min >= -0.005, `${lv} takeoff: ${up.lowest.who} ${(up.lowest.min * 100).toFixed(1)} cm below the ground`);
    assert.ok(up.minLineGap > 0, `${lv} takeoff: a line ${(up.minLineGap * 100).toFixed(1)} cm into ${up.lineWho}`);
    assert.ok(up.worstJump <= 15, `${lv} takeoff: a leg turned ${up.worstJump.toFixed(1)} deg in one frame`);
    // flying now: the same pose as a model that never landed
    const ref = buildBobbin({ levels: [lv], level: lv }); ref.update({ rpm: 2000, instant: true }, 0);
    const mats = (x) => { const r = []; x.levels[lv].group.updateWorldMatrix(true, true); x.levels[lv].group.traverse((o) => { if (o.isMesh && o.name !== 'propeller' && !o.name.startsWith('prop')) r.push(o.matrixWorld.elements.map((e) => +e.toFixed(4)).join()); }); return r; };
    b.update({ onGround: false, rpm: 2000 }, 0); ref.update({ rpm: 2000 }, 0);
    assert.deepEqual(mats(b), mats(ref), `${lv}: after the takeoff the pose is the flying pose`);
    const down = cycle(b, lv, true);
    assert.ok(down.flareMax > 0.8, `${lv}: the landing flares`);
    assert.ok(down.worstPlant < 0.02 && down.worstPlantH < 0.01, `${lv} landing: planted feet ${(down.worstPlant * 100).toFixed(2)} cm/s, ${(down.worstPlantH * 100).toFixed(2)} cm up`);
    assert.ok(down.lowest.min >= -0.005, `${lv} landing: ${down.lowest.who} below the ground`);
    assert.ok(down.minLineGap > 0, `${lv} landing: a line into ${down.lineWho}`);
    assert.ok(down.worstJump <= 15, `${lv} landing: a leg turned ${down.worstJump.toFixed(1)} deg in one frame`);
    const st = buildBobbin({ levels: [lv], level: lv }); st.update({ onGround: true, rpm: 2000, instant: true }, 0);
    b.update({ onGround: true, rpm: 2000 }, 0);
    // (legs and body equal; the wing is laid out the same way)
    assert.deepEqual(mats(b), mats(st), `${lv}: after the landing the pose is the standing pose`);
    console.log(`  ${lv}: takeoff ${up.frames} frames, planted ${up.worstPlant.toFixed(4)} m/s, lowest ${up.lowest.min.toFixed(3)} m, line gap ${(up.minLineGap * 100).toFixed(1)} cm, joint step ${up.worstJump.toFixed(1)} deg; landing flare ${down.flareMax.toFixed(2)}, joint step ${down.worstJump.toFixed(1)} deg`);
  }
});

test('paramotor structure: every frame and cage part touches another (<= 2 mm) and it is one connected piece, every level', () => {
  for (const lv of LEVELS) {
    const b = buildBobbin({ levels: [lv], level: lv }), parts = b.levels[lv].parts.structure;
    const n = parts.length, adj = Array.from({ length: n }, () => new Set());
    const samples = parts.map((p) => partSamples(p, 0.003));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      let d = Infinity; for (const q of samples[i]) { d = Math.min(d, partDistance(parts[j], q) - parts[i].r); if (d <= 0.002) break; }
      if (d <= 0.002) { adj[i].add(j); adj[j].add(i); }
    }
    for (let i = 0; i < n; i++) assert.ok(adj[i].size > 0, `${lv}: ${parts[i].name} touches nothing`);
    const seen = new Set([0]), q = [0];
    while (q.length) { const i = q.pop(); for (const j of adj[i]) if (!seen.has(j)) { seen.add(j); q.push(j); } }
    assert.equal(seen.size, n, `${lv}: ${n - seen.size} parts not connected to the rest: ${parts.filter((_, i) => !seen.has(i)).map((p) => p.name).join(', ')}`);
    assert.ok(parts.some((p) => p.name === 'reduction-drive') && parts.some((p) => p.name === 'engine-mount'), 'reduction drive and engine mount');
  }
});

test('harness: reclined 10-25 degrees in flight, the torso clear of the back protector; the hand throttle follows the rpm', () => {
  const b = buildBobbin({ levels: ['high'], level: 'high' }), L = b.levels.high;
  b.update({ instant: true }, 0);
  const c = capsuleOf(L.group.getObjectByName('pilot-torso')), rec = angle(c.b.clone().sub(c.a), new THREE.Vector3(0, 1, 0));
  assert.ok(rec >= 10 && rec <= 25, `recline ${rec.toFixed(1)} deg`);
  const back = L.group.getObjectByName('harness-back'); back.updateWorldMatrix(true, false);
  const gp = back.geometry.parameters, inv = back.matrixWorld.clone().invert(), half = new THREE.Vector3(gp.width / 2, gp.height / 2, gp.depth / 2);
  for (let t = 0; t <= 1; t += 0.05) {
    const axis = c.a.clone().lerp(c.b, t), q = axis.clone().applyMatrix4(inv);
    const dx = Math.max(0, Math.abs(q.x) - half.x), dy = Math.max(0, Math.abs(q.y) - half.y), dz = Math.max(0, Math.abs(q.z) - half.z);
    assert.ok(Math.hypot(dx, dy, dz) >= c.r - 0.002, `torso into the back protector at ${t.toFixed(2)}: ${(Math.hypot(dx, dy, dz) * 100).toFixed(1)} cm from the axis, radius ${c.r}`);
  }
  const trig = L.group.getObjectByName('throttle-trigger');
  b.update({ rpm: 0, instant: true }, 0); const r0 = trig.rotation.x;
  b.update({ rpm: 2700, instant: true }, 0); const r1 = trig.rotation.x;
  assert.ok(Math.abs(r1 - r0) > 0.3, 'the trigger closes with the rpm');
  b.setParamotor(false); assert.equal(L.parts.throttle.visible, false);
});

test('seat back, side view (0.6.8, Lewis: "the back leans into the pilot"): the back protector reclines at least as far as the torso and stays behind it with a gap >= 0, at every recline and launch pose, every level', () => {
  for (const lv of ['high', 'medium', 'low']) {
    for (const paramotor of [true, false]) {
      const b = buildBobbin({ levels: [lv], level: lv, paramotor }), L = b.levels[lv], frame = b.group;
      const torso = L.group.getObjectByName('pilot-torso'), back = L.group.getObjectByName('harness-back');
      const poses = [];
      // flying with the speed bar and brakes (the glider pitches), then a landing and a takeoff step by step
      for (const sb of [0, 0.5, 1]) for (const br of [0, 1]) poses.push([`fly sb ${sb} brakes ${br}`, { speedbar: sb, brakes: br, instant: true }, 0]);
      const steps = [];
      b.update({ instant: true }, 0);
      for (let i = 0; i < 8 * 4; i++) steps.push([`landing ${i / 4} s`, { onGround: true }, 0.25]);
      for (let i = 0; i < 8 * 4; i++) steps.push([`takeoff ${i / 4} s`, { onGround: false }, 0.25]);
      let worst = Infinity, worstAt = '', minDiff = Infinity, diffAt = '';
      for (const [name, st, dt] of [...poses, ...steps]) {
        b.update(st, dt); frame.updateWorldMatrix(true, true);
        const inv = frame.matrixWorld.clone().invert();
        const c = capsuleOf(torso), tdir = c.b.clone().sub(c.a).transformDirection(inv);
        const bq = back.getWorldQuaternion(new THREE.Quaternion()), bup = new THREE.Vector3(0, 1, 0).applyQuaternion(bq).transformDirection(inv);
        // side view: recline = the angle back from vertical in the y-z plane of the glider (+z is behind)
        const rec = (v) => Math.atan2(v.z, v.y) * 180 / Math.PI, diff = rec(bup) - rec(tdir);
        if (diff < minDiff) { minDiff = diff; diffAt = name; }
        // gap: the torso capsule in front of the back's front face, along the whole board
        const gp = back.geometry.parameters, binv = back.matrixWorld.clone().invert();
        for (let t = 0; t <= 1; t += 0.05) {
          const q = c.a.clone().lerp(c.b, t).applyMatrix4(binv);
          if (Math.abs(q.y) > gp.height / 2 + c.r) continue;   // beside the board, not in front of it
          const gap = (-gp.depth / 2 - q.z) - c.r;
          if (gap < worst) { worst = gap; worstAt = `${name} t ${t.toFixed(2)}`; }
        }
      }
      // at least 5 degrees further back than the torso, so it reads as opening away (0.6.7 had them parallel, which
      // read as leaning in)
      assert.ok(minDiff >= 5, `${lv} motor ${paramotor}: the back reclines only ${minDiff.toFixed(1)} deg more than the torso at ${diffAt}`);
      assert.ok(worst >= 0, `${lv} motor ${paramotor}: torso ${(-worst * 100).toFixed(1)} cm into the back at ${worstAt}`);
      // and the pad stays in front of the paramotor's frame: no frame vertex inside the board
      if (paramotor) {
        const gp = back.geometry.parameters, binv = back.matrixWorld.clone().invert(), v = new THREE.Vector3();
        L.parts.motor.traverse((o) => {
          if (!o.isMesh || !o.visible || !/frame|arm|cage-mount/.test(o.name)) return;
          const p = o.geometry.attributes.position;
          for (let i = 0; i < p.count; i++) {
            v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(binv);
            assert.ok(!(Math.abs(v.x) < gp.width / 2 && Math.abs(v.y) < gp.height / 2 && Math.abs(v.z) < gp.depth / 2), `${lv}: ${o.name} inside the back pad`);
          }
        });
      }
    }
  }
});
