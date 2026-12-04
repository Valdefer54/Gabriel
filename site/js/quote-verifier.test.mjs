// Property tests for site/js/quote-verifier.js (no dependencies).
// Run: node --test site/js/quote-verifier.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.join(here, 'quote-verifier.js'), 'utf8');
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'quote-verifier.js' });
const qv = sandbox.window.Gabriel.quoteVerifier;

const ITERATIONS = 300;

// Deterministic PRNG (mulberry32) so a failure is reproducible.
function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const int = (rng, n) => Math.floor(rng() * n);
const pick = (rng, arr) => arr[int(rng, arr.length)];

const WORDS = [
  'the', 'report', 'did', 'not', 'find', 'revenue', 'grew', 'by', '12', '3.5', '2024', '40%',
  'Gabriel', 'no', 'increase', 'año', 'niños', 'sí', 'cuarenta', 'Ünïcode', 'x', 'a1', '_id',
  '"quoted"', 'end.', '(maybe)', 'cost', '$1,200', 'never', 'always', '日本語'
];
const WS = [' ', '  ', '\t', '\n', ' \n ', '\r\n', '\u00a0', '\u2003'];

function genSource(rng) {
  const n = 1 + int(rng, 25);
  let s = rng() < 0.2 ? pick(rng, WS) : '';
  for (let i = 0; i < n; i++) {
    s += pick(rng, WORDS);
    if (i < n - 1) s += pick(rng, WS);
  }
  if (rng() < 0.2) s += pick(rng, WS);
  return s;
}

// Mixture: raw random string, slice of the source (often verifies), or a
// word-fragment slice (often rejected by the boundary rule).
function genQuote(rng, source) {
  const r = rng();
  if (r < 0.15) {
    let q = '';
    const len = int(rng, 12);
    const chars = 'ab1 9\t\n.,%é';
    for (let i = 0; i < len; i++) q += chars[int(rng, chars.length)];
    return q;
  }
  const s = qv.normalize(source);
  if (s.length === 0) return '';
  if (rng() < 0.6) {
    // Whole-token slice: usually verifies.
    const toks = s.split(' ');
    const a = int(rng, toks.length);
    const b = a + 1 + int(rng, Math.min(4, toks.length - a));
    return toks.slice(a, b).join(' ');
  }
  const start = int(rng, s.length);
  const end = start + 1 + int(rng, Math.min(30, s.length - start));
  return s.slice(start, end);
}

function forAll(name, body) {
  test(name, () => {
    const rng = makeRng(0x6ab71e1);
    for (let i = 0; i < ITERATIONS; i++) {
      const source = genSource(rng);
      const quote = genQuote(rng, source);
      body({ rng, source, quote, i });
    }
  });
}

function describeCase(c, extra) {
  return `iteration ${c.i}, source=${JSON.stringify(c.source)}, quote=${JSON.stringify(c.quote)}${extra ? ', ' + extra : ''}`;
}

// Guard against vacuous runs: each property must see verified cases.
function countVerified(minimum) {
  const rng = makeRng(0x6ab71e1);
  let n = 0;
  for (let i = 0; i < ITERATIONS; i++) {
    const source = genSource(rng);
    const quote = genQuote(rng, source);
    if (qv.verify(quote, source).result === 'verified') n++;
  }
  return n >= minimum ? null : `only ${n} verified cases of ${ITERATIONS}`;
}

test('generator produces enough verified cases to be meaningful', () => {
  assert.equal(countVerified(50), null);
});

// Feature: gabriel-landing-page, Property 1: Accepted quotations are contiguous substrings after whitespace collapsing
// Validates: Requirements 7.8
forAll('Property 1: verified quotation is a contiguous substring of the normalized source', (c) => {
  const res = qv.verify(c.quote, c.source);
  if (res.result === 'verified') {
    assert.ok(
      qv.normalize(c.source).includes(qv.normalize(c.quote)),
      describeCase(c)
    );
  }
});

// Feature: gabriel-landing-page, Property 2: Verification is idempotent
// Validates: Requirements 7.9
forAll('Property 2: verifying twice yields the same result and reason', (c) => {
  const first = qv.verify(c.quote, c.source);
  const second = qv.verify(c.quote, c.source);
  assert.deepEqual(second, first, describeCase(c));
});

// Feature: gabriel-landing-page, Property 3: Appending a digit can flip acceptance only when the text does not contain the extended string
// Validates: Requirements 7.10
// Q is trimmed here so that normalize(Q) + d equals normalize(Q + d); trailing
// whitespace in Q would put the digit after a space, a different string.
forAll('Property 3: appending a digit to a verified quotation rejects unless the source contains the extension', (c) => {
  const q = c.quote.trim();
  if (qv.verify(q, c.source).result !== 'verified') return;
  const s = qv.normalize(c.source);
  for (let d = 0; d <= 9; d++) {
    if (s.includes(qv.normalize(q) + d)) continue;
    const res = qv.verify(q + d, c.source);
    assert.equal(res.result, 'rejected', describeCase(c, `digit=${d}`));
  }
});

// Feature: gabriel-landing-page, Property 4: Verification result does not depend on incidental whitespace in the quotation
// Validates: Requirements 7.2, 7.8
forAll('Property 4: changing whitespace runs inside a verified quotation keeps it verified', (c) => {
  if (qv.verify(c.quote, c.source).result !== 'verified') return;
  // Replace every whitespace run with a different non-empty run and pad the edges.
  const varied =
    (c.rng() < 0.5 ? pick(c.rng, WS) : '') +
    c.quote.replace(/\s+/gu, () => pick(c.rng, WS) + (c.rng() < 0.5 ? pick(c.rng, WS) : '')) +
    (c.rng() < 0.5 ? pick(c.rng, WS) : '');
  const res = qv.verify(varied, c.source);
  assert.equal(res.result, 'verified', describeCase(c, `varied=${JSON.stringify(varied)}`));
});
