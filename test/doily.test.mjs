// Doily 0.9.0: the made-up flying saucer. Sizes people fit in, the state math (hover, trim, legs, tilt, cloak flicker,
// demo flight), the glyph and light-pattern tables Ground School shares, the walk space (boarding up the ramp, the
// hatch, seats, head room under the hull), the geometry (pads on the ground, the ramp reaching it, legs clear of the
// ramp), the effects switching, an outside pilot at the seat mount, and the crop-circle, cow and blurry-photo helpers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import * as THREE from 'three';
import {
  MODELS, buildDoily, GLYPHS, GLYPH_LETTERS, GLYPH_DIGITS, glyphFor, glyphsFor, cleanGlyphText, toSaucerNumber, fromSaucerNumber, glyphPath, glyphSvg,
  LIGHT_PATTERNS, lightFrame, distressOn, DISTRESS_PERIOD, CROP_PATTERNS, cropAt, cropReveal, cropNight, buildCropCircle, buildCow, blurPixels, paintProblems,
} from '../src/index.js';
import { HULL, CABIN, DOME, RAMP, LEGS, SEATS, BOTTOM_Y, lowerY, upperY, walkSpaceDef, rampSurfaceY, rampFootZ, rampToModel, padBottom } from '../src/models/doily/shape.js';
import { normDoilyState, restDoily, stepDoily, bodyPose, cloakLevel, stepSaucerFlight, restSaucerFlight, tiltOf, hoverPhase, HOVER } from '../src/models/doily/state.js';
import { hullPaintAt, HULL_PATTERNS } from '../src/models/doily/paint.js';
import { makeSpace, newWalker, stepWalker, sit, WALKER } from '../src/common/walk/walk.js';

const box = (o) => { o.updateWorldMatrix(true, true); return new THREE.Box3().setFromObject(o); };
const settle = (d, s, secs = 12) => { for (let t = 0; t < secs; t += 0.1) d.update(s, 0.1); return d.view; };

test('sizes: 11 m across, a cabin you can stand in, inside the hull; people walk under the middle', () => {
  assert.equal(HULL.radius * 2, 11);
  assert.ok(CABIN.height >= 1.95, 'stand-up head room');
  assert.ok(upperY(CABIN.r) - CABIN.ceiling >= 0.03, `ceiling under the top: ${(upperY(CABIN.r) - CABIN.ceiling).toFixed(3)} m`);
  assert.ok(lowerY(CABIN.r) < CABIN.floor, 'floor above the underside at the wall');
  assert.ok(BOTTOM_Y - WALKER.height >= 0.2, `head room under the middle ${(BOTTOM_Y - WALKER.height).toFixed(2)} m`);
  assert.ok(DOME.topY > 5.5 && DOME.topY < 6.6, `height ${DOME.topY.toFixed(2)} m`);
});

test('state: never throws, clamps; hover lifts 2.2 m and trim moves it 1 m; folding the legs floats it up; tilt leans into travel', () => {
  for (const bad of [null, 7, 'x', { hover: 'q', trim: 9, lights: 5, move: { x: 9, z: 9 }, disguise: 3 }]) assert.doesNotThrow(() => normDoilyState(bad));
  const n = normDoilyState({ trim: 9, move: { x: 1, z: 1 }, lights: 'distress', glyphText: 'hi there 89!' });
  assert.equal(n.trim, 1); assert.ok(Math.abs(Math.hypot(n.move.x, n.move.z) - 1) < 1e-9); assert.equal(n.lights.pattern, 'distress'); assert.equal(n.glyphText, 'HI THERE !');
  assert.equal(normDoilyState({ lights: { on: false } }).lights.pattern, 'off');
  const at = (s) => { let m = restDoily(); m = stepDoily(m, normDoilyState({ ...s, instant: true }), 0); return m; };
  assert.equal(bodyPose(at({})).lift, 0);
  assert.ok(Math.abs(bodyPose(at({ hover: 1 })).lift - HOVER.height) < 1e-9);
  assert.ok(Math.abs(bodyPose(at({ hover: 1, trim: 1 })).lift - bodyPose(at({ hover: 1, trim: -1 })).lift - 2 * HOVER.trim) < 1e-9);
  assert.ok(Math.abs(bodyPose(at({ legs: 0 })).lift - padBottom(0)) < 1e-9 && padBottom(0) > 1.4, 'legs up on the ground: it floats on anti-gravity at pad height');
  assert.ok(bodyPose(at({ disguise: 'balloon' })).lift >= 7, 'the balloon floats well up');
  const fwd = at({ move: { z: -1 } });   // traveling to the front (-z): the front dips
  const p = new THREE.Vector3(0, 0, -5).applyEuler(new THREE.Euler(fwd.tiltX * Math.PI / 180, 0, fwd.tiltZ * Math.PI / 180));
  assert.ok(p.y < -0.9, `front dips ${p.y.toFixed(2)} m`);
  const right = at({ move: { x: 1 } }), q = new THREE.Vector3(5, 0, 0).applyEuler(new THREE.Euler(right.tiltX * Math.PI / 180, 0, right.tiltZ * Math.PI / 180));
  assert.ok(q.y < -0.9, `right side dips ${q.y.toFixed(2)} m`);
  // easing takes time; the rim band spins
  let m = restDoily(); const nn = normDoilyState({ hover: 1, ringSpin: 1 });
  m = stepDoily(m, nn, 0.5); assert.ok(m.hover > 0 && m.hover < 0.5);
  for (let i = 0; i < 40; i++) m = stepDoily(m, nn, 0.1);
  assert.equal(m.hover, 1); assert.ok(m.ring > 0); assert.equal(hoverPhase(m, true), 'hovering'); assert.equal(hoverPhase(restDoily(), false), 'on the pad');
});

test('cloak: steady without a failure; with one it flickers between mostly hidden and visible, and glitches', () => {
  for (let t = 0; t < 2; t += 0.05) assert.deepEqual(cloakLevel(1, false, t), { level: 1, glitch: 0, slice: 0 });
  assert.equal(cloakLevel(0, true, 1).level, 0);
  const lv = []; let g = 0;
  for (let t = 0; t < 4; t += 0.02) { const c = cloakLevel(1, true, t); lv.push(c.level); g = Math.max(g, c.glitch); }
  assert.ok(Math.min(...lv) < 0.6 && Math.max(...lv) === 1, `flicker range ${Math.min(...lv).toFixed(2)}..${Math.max(...lv)}`);
  assert.ok(lv.filter((x) => x < 0.99).length > lv.length * 0.15, 'drops out often enough to see');
  assert.ok(g > 0.5);
});

test('demo flight: moves only while airborne, eases, and the tilt follows the velocity', () => {
  let s = restSaucerFlight();
  s = stepSaucerFlight(s, { z: -1 }, 1, false); assert.deepEqual([s.x, s.z], [0, 0]);
  for (let i = 0; i < 40; i++) s = stepSaucerFlight(s, { z: -1 }, 0.1, true);
  assert.ok(s.z < -10 && s.vz < -5, JSON.stringify(s)); assert.ok(tiltOf(s).z < -0.8);
});

test('glyphs: 26 distinct letters, 8 petal digits (base 8), marks; numbers convert both ways; SVG paths for every glyph', () => {
  assert.equal(GLYPH_LETTERS.length, 26); assert.equal(GLYPH_DIGITS.length, 8);
  const sig = new Set(GLYPH_LETTERS.map((g) => JSON.stringify(g.strokes))); assert.equal(sig.size, 26, 'every letter looks different');
  assert.equal(new Set(GLYPHS.map((g) => g.char)).size, GLYPHS.length, 'no character twice');
  GLYPH_DIGITS.forEach((d, v) => assert.equal(d.strokes.filter((s) => s.type === 'petal').length, v));
  assert.equal(new Set(GLYPH_LETTERS.map((g) => g.name)).size, 26, 'each letter has its own spoken name');
  assert.equal(toSaucerNumber(12), '14'); assert.equal(fromSaucerNumber('14'), 12); assert.equal(toSaucerNumber(0), '0');
  for (let n = 0; n < 600; n += 7) assert.equal(fromSaucerNumber(toSaucerNumber(n)), n);
  assert.throws(() => fromSaucerNumber('19')); assert.throws(() => toSaucerNumber(-1));
  assert.equal(glyphFor('a').char, 'A'); assert.equal(glyphFor('9'), null);
  assert.equal(cleanGlyphText('  take   me to your leader?  '), 'TAKE ME TO YOUR LEADER?');
  assert.equal(glyphsFor('PAD 14').length, 6);
  for (const g of GLYPHS) if (g.char !== ' ') assert.ok(glyphPath(g).length > 10, g.char);
  assert.match(glyphSvg('HELLO'), /^<svg[^>]+aria-label="HELLO">(<path [^>]+\/>){5}<\/svg>$/);
});

test('light patterns: six, each with a meaning, each looking different on the rim; distress is three short, three long, three short', () => {
  assert.deepEqual(LIGHT_PATTERNS.map((p) => p.id), ['chase', 'pulse', 'all-on', 'greeting', 'peace', 'distress']);
  for (const p of LIGHT_PATTERNS) assert.ok(p.name && p.meaning.length > 30 && p.colors.length, p.id);
  const sigOf = (id) => JSON.stringify([0, 0.37, 0.9, 1.6, 2.2, 3.1].map((t) => lightFrame(id, t, 16).map((x) => [x.color, Math.round(x.level * 20)])));
  const sigs = LIGHT_PATTERNS.map((p) => sigOf(p.id));
  assert.equal(new Set(sigs).size, sigs.length, 'every pattern differs');
  assert.ok(lightFrame('off', 1).every((x) => x.level === 0)); assert.equal(lightFrame('chase', 0, 16).length, 16);
  // count the distress flashes and their lengths
  const runs = []; let on = false, start = 0;
  for (let t = 0; t <= DISTRESS_PERIOD; t += 0.01) { const o = distressOn(t); if (o && !on) start = t; if (!o && on) runs.push(+(t - start).toFixed(2)); on = o; }
  assert.equal(runs.length, 9); assert.deepEqual(runs.map((r) => (r > 0.4 ? 'L' : 'S')).join(''), 'SSSLLLSSS');
});

test('paint: registry entry, shared paint declaration, hull patterns differ, Classic silver and Retro teal presets', () => {
  assert.equal(MODELS.doily.kind, 'saucer'); assert.equal(MODELS.doily.walkable, true); assert.equal(MODELS.doily.madeUp, true);
  assert.deepEqual(paintProblems(MODELS.doily.paint), []);
  assert.ok(MODELS.doily.paint.presets.some((p) => p.name === 'Classic silver') && MODELS.doily.paint.presets.some((p) => p.name === 'Retro teal'));
  const pic = (pat) => { let s = ''; for (let v = 0.01; v < 1; v += 0.04) for (let u = 0; u < 1; u += 0.05) s += hullPaintAt(pat, u, v)[0]; return s; };
  assert.equal(new Set(HULL_PATTERNS.map(pic)).size, HULL_PATTERNS.length);
});

test('walk space: board from under the saucer up the ramp into the cabin; shut, the hatch is floor and the way is closed', () => {
  const W = (ramp) => makeSpace(walkSpaceDef({ ramp, ground: true }));
  // ramp open: start on the ground at its foot, walk up it (0.11.0: the ramp runs along +x at z = RAMP.zc: yaw 90)
  const [fx, fz] = rampToModel(rampFootZ() - 0.4);
  let w = newWalker('me', { position: [fx, 0, fz], yaw: 90 });
  const sp = W(1);
  for (let i = 0; i < 200; i++) w = stepWalker(sp, w, { forward: 1 }, 1 / 30);
  assert.ok(w.position[1] > 1.5, `climbed the ramp: ${w.position.map((x) => x.toFixed(2))}`);
  w = stepWalker(sp, { ...w, yaw: 0 }, { forward: 1 }, 1);   // step off the top toward the front of the cabin
  assert.equal(w.position[1], CABIN.floor, `stepped off the top into the cabin: ${w.position.map((x) => x.toFixed(2))}`);
  // ramp shut: the same walk from the ground never gets in
  let g = newWalker('g', { position: [fx, 0, fz], yaw: 90 }); const shut = W(0);
  for (let i = 0; i < 300; i++) g = stepWalker(shut, g, { forward: 1 }, 1 / 30);
  assert.equal(g.position[1], 0, 'still on the ground');
  // shut: you can stand on the hatch inside
  let h = newWalker('h', { position: [1.6, CABIN.floor, RAMP.zc - 1.0], yaw: 180 });   // (0.12.0: beside the spiral stair)
  for (let i = 0; i < 40; i++) h = stepWalker(shut, h, { forward: 1 }, 1 / 30);
  h = stepWalker(shut, { ...h, yaw: 90 }, { forward: 1 }, 0.6);
  assert.ok(h.position[2] > RAMP.zc - RAMP.halfW + 0.2 && h.position[0] > RAMP.z0 + 0.2 && h.position[1] === CABIN.floor, `walked onto the shut hatch ${h.position.map((x) => x.toFixed(2))}`);
  // seats: five, the pilot at the console; sitting works from each seat's stand-up spot
  assert.equal(SEATS.length, 5); assert.equal(SEATS[0].role, 'pilot');
  for (const s of SEATS) { const r = sit(shut, [newWalker('x', { position: [s.standAt[0], CABIN.floor, s.standAt[1]] })], 'x'); assert.equal(r.seat, s.id, s.id); }
});

test('head room: walking up the ramp, the head stays under the hull until it is through the hatch', () => {
  for (let a = rampFootZ(); a <= RAMP.z1; a += 0.05) {
    const y = rampSurfaceY(a), head = y + WALKER.height, [x, z] = rampToModel(a);
    if (a < RAMP.z0) assert.ok(head <= lowerY(Math.hypot(x, z)) - 0.01, `a ${a.toFixed(2)}: head ${head.toFixed(2)} vs hull ${lowerY(Math.hypot(x, z)).toFixed(2)}`);
    else assert.ok(head <= CABIN.ceiling, `a ${a.toFixed(2)} in the hatch`);
  }
  assert.ok(Math.abs(rampSurfaceY(rampFootZ())) < 1e-9);
});

test('geometry: pads on the ground with the legs down and tucked up when folded; the open ramp reaches the ground clear of the legs', () => {
  const d = buildDoily({ level: 'high', levels: ['high'] }), g = d.levels.high.group;
  settle(d, { legs: 1 }, 1);
  // (0.11.0: the legs are instanced meshes: one box per instance)
  const padBoxes = () => { const m = g.getObjectByName('leg-pad'), out = []; g.updateWorldMatrix(true, true); m.geometry.computeBoundingBox(); for (let i = 0; i < m.count; i++) { const t = new THREE.Matrix4(); m.getMatrixAt(i, t); out.push(m.geometry.boundingBox.clone().applyMatrix4(t.premultiply(m.matrixWorld))); } return out; };
  const pads = padBoxes();
  assert.equal(pads.length, 3); for (const b of pads) assert.ok(Math.abs(b.min.y) < 0.01, `pad on the ground ${b.min.y.toFixed(3)}`);
  settle(d, { legs: 0, hover: 0 }, 6);
  const up = padBoxes();
  for (const b of up) assert.ok(b.min.y >= -0.01, 'folded: the saucer floats at pad height, nothing below the ground');
  const body = d.view.body.y; for (const b of up) assert.ok(b.min.y - body > 1.4, 'pads tucked up under the hull');
  settle(d, { legs: 1, ramp: 1 }, 6);
  const ext = box(g.getObjectByName('ramp-extension')), panel = box(g.getObjectByName('ramp-panel'));
  assert.ok(ext.min.y > -0.06 && ext.min.y < 0.08, `ramp tip at the ground: ${ext.min.y.toFixed(3)}`);
  for (const b of pads) assert.ok(!b.intersectsBox(panel) && !b.intersectsBox(ext), 'ramp clear of the legs');
  settle(d, { ramp: 0 }, 6);
  const shut = box(g.getObjectByName('ramp-panel')); assert.ok(shut.max.y <= CABIN.floor + 0.002 && shut.max.y > CABIN.floor - 0.06, 'shut: the panel sits just under the floor');   // (0.12.0: its treads lie flat in it, flush)
});

test('effects switch: beam, cloak (fades every saucer material), entry heat and trail, balloon disguise, light pods', () => {
  for (const lv of ['high', 'low']) {
    const d = buildDoily({ level: lv, levels: [lv] }), L = d.levels[lv];
    settle(d, {}, 1);
    assert.equal(L.parts.beam.visible, false); assert.equal(L.group.getObjectByName('entry-heat').visible, false);
    settle(d, { hover: 1, beam: 1 }, 6); assert.ok(L.parts.beam.visible && L.parts.beam.children[0].scale.y > 3, `${lv} beam reaches the ground`);
    settle(d, { cloak: 1 }, 4); assert.ok(L.materials.hull.opacity < 0.05 && L.materials.hull.transparent, `${lv} cloaked`);
    settle(d, { cloak: 0, entryHeat: 1 }, 4); assert.ok(L.materials.hull.opacity === 1 && L.group.getObjectByName('entry-heat').visible && L.group.getObjectByName('plasma-trail').visible);
    settle(d, { disguise: 'balloon' }, 5); assert.ok(L.group.getObjectByName('balloon-disguise').visible && !L.saucer.visible, `${lv} balloon`);
    const before = L.parts.podLenses.geometry.attributes.color.array.slice();
    settle(d, { lights: 'distress' }, 0.3); const after = L.parts.podLenses.geometry.attributes.color.array;
    assert.ok(after.some((v, i) => Math.abs(v - before[i]) > 0.05), `${lv} pods change with the pattern`);
  }
});

test('crew: a placeholder alien pilot by default; pilot: false hides it; an outside character sits at the seat mount', () => {
  const d = buildDoily({ level: 'high', levels: ['high'] });
  const fig = d.levels.high.pilotFigure; assert.ok(fig && fig.visible, 'placeholder pilot shown');
  d.setPilot(false); assert.equal(fig.visible, false); d.setPilot(true); assert.equal(fig.visible, true);
  const mine = new THREE.Group(); mine.name = 'my-alien';
  const e = buildDoily({ level: 'high', levels: ['high'], pilot: mine }); e.update({ instant: true }, 0);
  assert.equal(e.pilotObject, mine); assert.ok(mine.visible);
  const a = new THREE.Vector3(), b = new THREE.Vector3(); mine.getWorldPosition(a); e.seatMount.getWorldPosition(b);
  assert.ok(a.distanceTo(b) < 1e-6, 'the character sits exactly at seatMount');
  assert.deepEqual(Object.keys(e.seatMounts), ['pilot', 'g1', 'g2', 'g3', 'g4']);
  e.setGuests(3); assert.equal(e.seats().filter((s) => s.occupied).length, 4);
});

test('five stages; the dot is one draw of at most 60 triangles; far draws fewer triangles than low', () => {
  const d = buildDoily(); d.update({ instant: true }, 0);
  const s = d.lodStats();
  assert.deepEqual(Object.keys(s), ['high', 'medium', 'low', 'far', 'dot']);
  assert.ok(s.dot.triangles <= 60, JSON.stringify(s.dot)); assert.ok(s.far.triangles < s.low.triangles);
  assert.ok(s.high.triangles > s.medium.triangles && s.medium.triangles > s.low.triangles);
});

test('crop circles: flattened where the spec says, revealed by the sweep, an overnight timing, a decal mesh', () => {
  const r = CROP_PATTERNS.rings;
  assert.ok(cropAt(r, 0, 0) && cropAt(r, 5, 0) && !cropAt(r, 3.5, 0));
  assert.ok(cropReveal(r, 5, 0.2, 0.25) && !cropReveal(r, -5, 0, 0.25), 'a quarter turn shows only the first quarter');
  for (const [id, p] of Object.entries(CROP_PATTERNS)) { const n = cropNight(p); assert.ok(n.area > 20 && n.minutes > 20 && n.fits, `${id} ${JSON.stringify(n)}`); }
  assert.equal(cropNight(r, { crew: 1, rate: 0.2 }).fits, false, 'one slow helper does not finish by dawn');
  const m = buildCropCircle(CROP_PATTERNS.doily, { size: 64, progress: 0 });
  const lit = () => { const a = m.material.map.image.data; let n = 0; for (let i = 3; i < a.length; i += 4) if (a[i]) n++; return n; };
  assert.equal(lit(), 0); m.userData.setProgress(1); assert.ok(lit() > 200);
});

test('cow and blurry photo helpers', () => {
  const cow = buildCow(); assert.ok(cow.group.getObjectByName('cow-bell') && cow.group.getObjectByName('cow-smile'));
  cow.setFloat(1, 2); assert.equal(cow.float, 1); assert.ok(cow.body.rotation.y !== 0);
  const w = 64, h = 48, img = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, v = (x >> 2) % 2 ? 240 : 10; img[i] = img[i + 1] = img[i + 2] = v; img[i + 3] = 255; }
  const varOf = (d) => { let s = 0, s2 = 0, n = 0; for (let i = 0; i < d.length; i += 4) { s += d[i]; s2 += d[i] * d[i]; n++; } return s2 / n - (s / n) ** 2; };
  const a = blurPixels(img.slice(), w, h, { grain: 0 }), b = blurPixels(img.slice(), w, h), c = blurPixels(img.slice(), w, h);
  assert.ok(varOf(a) < varOf(img) * 0.25, 'defocus and shake blur the stripes');
  assert.deepEqual(b, c, 'the same seed gives the same photo'); assert.notDeepEqual(a, b, 'grain adds noise');
});
