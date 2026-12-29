// The README's model gallery (0.9.0): every built model in MODELS has its picture in docs/models/<id>.png (made from
// the real model by scripts/model-images.mjs), a small PNG of 640 x 400, shown in the README and linked to the demo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import './helpers/fake-document.mjs';
import { MODELS } from '../src/index.js';

const README = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
for (const id of Object.keys(MODELS)) test(`model picture for ${id}: docs/models/${id}.png, 640 x 400, in the README`, () => {
  const f = new URL(`../docs/models/${id}.png`, import.meta.url);
  assert.ok(existsSync(f), `${id}: no docs/models/${id}.png (run scripts/model-images.mjs)`);
  const b = readFileSync(f);
  assert.equal(b.toString('ascii', 1, 4), 'PNG');
  assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [640, 400]);
  assert.ok(b.length > 5000 && b.length < 200000, `${id}: ${b.length} bytes`);
  // the card's words come from MODELS: the name and a short one-line type (0.10.1)
  assert.ok(typeof MODELS[id].type === 'string' && MODELS[id].type.length > 3 && MODELS[id].type.length <= 34, `${id}: MODELS.${id}.type '${MODELS[id].type}' (short, one line, fits the card)`);
  assert.ok(README.includes(`(docs/models/${id}.png)](https://lewismoten.github.io/avioweave-hangar/${id === 'needle' ? '' : '#' + id})`), `${id}: README gallery entry`);
});
