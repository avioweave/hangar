import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-document.mjs';
import { gearUpCheck } from './helpers/gear-check.mjs';
import { canopyClearance } from './helpers/canopy-check.mjs';
import { railPoints, CANOPY_SLIDE, CANOPY_REAR, hoodOffset } from '../src/models/needle/canopy.js';
import { fixture } from '../src/models/needle/lights.js';
import { buildNeedle } from '../src/index.js';

test('gear up: every main wheel, hubcap and fairing vertex sits between the wing skins (nothing pokes through)', () => {
  for (const level of ['high', 'medium', 'low']) {
    const r = gearUpCheck(level);
    for (const side of ['left', 'right']) {
      assert.ok(r[side].n > 20, `${level} ${side}: checked ${r[side].n} points`);
      assert.ok(r[side].below <= 0 && r[side].above <= 0, `${level} ${side}: ${JSON.stringify(r[side])}`);
    }
  }
});

test('canopy: the hood (glass, bow, sills) stays above the fuselage skin over the whole slide', () => {
  for (const level of ['high', 'medium', 'low']) {
    const w = canopyClearance(level, 10);
    assert.ok(w.d > 0.005, `${level}: ${JSON.stringify(w)}`);
  }
  assert.ok(hoodOffset(0.2).y >= CANOPY_SLIDE.lift * 0.99 && hoodOffset(0.2).z < CANOPY_SLIDE.back * 0.2, 'lifts before it rolls back');
});

test('canopy rails end just past where the open hood reaches', () => {
  const [, right] = railPoints(12), end = right[right.length - 1].z;
  assert.ok(end < CANOPY_REAR + CANOPY_SLIDE.back, `rail end ${end}`);
  assert.ok(end > CANOPY_REAR + CANOPY_SLIDE.back - 0.35, `rail end ${end}`);
});

test('wheels: hubcaps no wider than the tire, centered on the axle; the nose wheel has a fork, no block', () => {
  const p = buildNeedle({ levels: ['high'], level: 'high' }), g = p.levels.high.group;
  for (const name of ['wheel-nose', 'wheel-left', 'wheel-right']) {
    const w = g.getObjectByName(name), tire = w.getObjectByName('tire');
    tire.geometry.computeBoundingBox();
    const tb = tire.geometry.boundingBox, caps = [];
    w.traverse((m) => { if (m.name === 'hubcap' || m.name === 'rim') { m.geometry.computeBoundingBox(); caps.push(m.geometry.boundingBox); } });
    assert.ok(caps.length >= 3, name);
    for (const b of caps) {
      assert.ok(b.min.x >= tb.min.x - 1e-6 && b.max.x <= tb.max.x + 1e-6, `${name}: cap ${b.min.x}..${b.max.x} vs tire ${tb.min.x}..${tb.max.x}`);
      assert.ok(Math.abs((b.min.y + b.max.y) / 2) < 1e-6 && Math.abs((b.min.z + b.max.z) / 2) < 1e-6, `${name}: centered`);
    }
  }
  const names = []; g.traverse((o) => names.push(o.name));
  assert.ok(names.filter((n) => n === 'fork-leg').length === 2 && names.includes('fork-crown'));
  g.traverse((m) => { if (m.isMesh && m.geometry.type === 'BoxGeometry') assert.ok(!/nose|strut|fork/.test(m.parent?.name + m.name), `box ${m.name}`); });
});

test('lights are fixtures: nav teardrops, strobe lens units, a low beacon dome, covered landing and taxi lights', () => {
  assert.ok(fixture('nav').cover && fixture('nav').lamp);
  assert.ok(fixture('strobe').cover && fixture('strobe').base);
  const b = fixture('beacon'); b.lamp.computeBoundingBox();
  const bb = b.lamp.boundingBox; assert.ok(bb.max.y - bb.min.y <= 0.04 && bb.max.z - bb.min.z <= 0.06, 'beacon lens is a small low teardrop');
  for (const k of ['landing', 'taxi']) assert.ok(fixture(k).cover && fixture(k).reflector, k);
  for (const level of ['high', 'medium', 'low']) {
    const p = buildNeedle({ levels: [level], level }), names = new Set(); p.levels[level].group.traverse((o) => names.add(o.name));
    if (level === 'low') assert.ok(names.has('light-fixtures'), 'low bakes the fixtures');
    else for (const n of ['navLeft-cover', 'strobeLeft-cover', 'beacon-base', 'landing-cover', 'taxi-cover', 'tail-cover']) assert.ok(names.has(n), `${level}: ${n}`);
  }
});
