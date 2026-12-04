// Feature: landing-realistic-lab, Property 4: Runtime verification ignores the authored `valid` flag
// Validates: Requirements 4.7
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const sandbox = { window: {} };
vm.createContext(sandbox);
for (const file of ['quote-verifier.js', 'fixtures.js', 'panel.js', 'simulator.js']) {
  vm.runInContext(readFileSync(join(here, file), 'utf8'), sandbox, { filename: file });
}
const G = sandbox.window.Gabriel;
const plain = (v) => JSON.parse(JSON.stringify(v));

// Small seeded PRNG (mulberry32).
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('Property 4: flipping authored valid/reason never changes runAnalysis', () => {
  const fixtures = G.fixtures;
  assert.ok(fixtures.length > 0);
  const rand = rng(20240604);
  for (let i = 0; i < 150; i++) {
    const original = fixtures[Math.floor(rand() * fixtures.length)];
    const copy = plain(original);
    for (const f of copy.findings || []) {
      for (const e of f.evidence || []) {
        e.valid = !e.valid;
        const r = rand();
        if (r < 0.33) delete e.reason;
        else if (r < 0.66) e.reason = 'altered ' + Math.floor(rand() * 1e6);
      }
    }
    const a = plain(G.simulator.runAnalysis(original));
    const b = plain(G.simulator.runAnalysis(copy));
    assert.deepEqual(b.findings.map((f) => f.id), a.findings.map((f) => f.id));
    assert.deepEqual(b.log, a.log);
  }
});
