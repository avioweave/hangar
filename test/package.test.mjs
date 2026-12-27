// The package itself: version in step, what it ships, the model registry, no build step needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');

test('package.json version and the exported VERSION are the same', () => {
  const m = /export const VERSION = '([^']+)'/.exec(index);
  assert.ok(m, 'VERSION export');
  assert.equal(m[1], pkg.version);
  assert.equal(pkg.name, '@lewismoten/avioweave-hangar');
  assert.equal(pkg.license, 'MIT');
  assert.equal(pkg.type, 'module');
  assert.ok(pkg.peerDependencies.three, 'three is a peer dependency');
  assert.ok(!pkg.dependencies, 'no runtime dependencies');
});

test('the package ships src/ (plain ES modules), the README and the license', () => {
  assert.deepEqual(pkg.files, ['src/', 'README.md', 'LICENSE']);
  assert.equal(pkg.exports['.'], './src/index.js');
  for (const f of ['src/index.js', 'src/models/needle/needle.js', 'README.md', 'LICENSE']) assert.ok(existsSync(new URL('../' + f, import.meta.url)), f);
  assert.match(readFileSync(new URL('../LICENSE', import.meta.url), 'utf8'), /MIT License[\s\S]*Lewis Moten/);
});

test('registry: MODELS.needle is an airplane built by buildNeedle; buildRetractablePlane is the same function', () => {
  assert.match(index, /needle: \{\s*name: 'Needle',\s*kind: 'airplane',[\s\S]*?build: buildNeedle/);
  assert.match(index, /export const buildRetractablePlane = buildNeedle;/);
});
