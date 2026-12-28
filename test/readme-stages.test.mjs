// The README's model table states each model's stages of detail and where they switch (Lewis, 0.7.0: it said "three
// levels" while the code built five). This keeps the two in step: every MODELS entry has a table row, and the row's
// stage count and switching distances match what the model's code actually builds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './helpers/fake-document.mjs';
import { MODELS } from '../src/index.js';

const README = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const WORDS = { 3: 'Three', 4: 'Four', 5: 'Five' };

test('README: no "three levels of detail" left, and the LOD section explains the five stages', () => {
  assert.ok(!/three levels of detail/i.test(README), 'an old "three levels of detail" line');
  assert.match(README, /Five stages of detail: three built levels \(high, medium, low\)/);
  assert.match(README, /only a few pixels/);
});

for (const [id, m] of Object.entries(MODELS)) test(`README row for ${id} matches its built stages and distances`, () => {
  const row = README.split('\n').find((l) => l.startsWith(`| \`${id}\` |`));
  assert.ok(row, `${id}: no row in the model table`);
  const model = m.build();
  const stats = model.lodStats(), stages = Object.keys(stats);
  const mm = row.match(/(\w+) stages of detail: ([^;|]+?)(?:; they switch at ([\d, and]+) m)?\./);
  assert.ok(mm, `${id}: the row doesn't state its stages of detail`);
  assert.equal(mm[1], WORDS[stages.length], `${id}: the row says ${mm[1]}, the code builds ${stages.length} (${stages.join(', ')})`);
  if (stages.includes('far')) assert.match(mm[2], /far silhouette and a dot/, `${id}: far and dot`);
  else assert.doesNotMatch(mm[2], /far|dot/, `${id}: the row claims far stages the code doesn't build`);
  const said = (mm[3] || '').match(/\d+/g)?.map(Number) || [];
  assert.deepEqual(said, stages.slice(1).map((s) => stats[s].distance), `${id}: switching distances`);
});
