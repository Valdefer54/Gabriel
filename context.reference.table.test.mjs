import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPageContext, PAGE_CONTEXT_KINDS, FRIENDLY_COMMENTS } from './src/context.js';

const RUNS = 300;
const SEED = 0x7a11e;
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, list) => list[Math.floor(r() * list.length)];
const HOSTS = ['', 'example.org', 'docs.python.org', 'en.wikipedia.org', 'www.amazon.com', 'www.youtube.com', 'x.com'];
const PATHS = ['', '/', '/search', '/wiki/Topic', '/cart', '/watch', '/docs/api'];

// Feature: reference-page-handling, Property 7: Friendly_Comment table stays complete and bounded for all nine kinds
test('Property 7: Friendly_Comment table stays complete and bounded for all nine kinds', () => {
  const r = rng(SEED);
  const nonAnalyzable = PAGE_CONTEXT_KINDS.filter(k => k !== 'analyzable');
  assert.equal(PAGE_CONTEXT_KINDS.length, 9);
  assert.deepEqual(Object.keys(FRIENDLY_COMMENTS).sort(), [...nonAnalyzable].sort());
  assert.equal(FRIENDLY_COMMENTS.analyzable, undefined);

  for (let i = 0; i < RUNS; i++) {
    const kind = pick(r, PAGE_CONTEXT_KINDS);
    const signals = {
      hostname: pick(r, HOSTS), pathname: pick(r, PATHS),
      hasSearchForm: r() < 0.5, hasCartOrPriceSignals: r() < 0.5,
      codeRatio: r(), visibleTextLength: Math.floor(r() * 8000),
      definitionEntryCount: Math.floor(r() * 40), internalLinkRatio: r(),
    };
    const result = classifyPageContext(signals);
    const ctx = `seed=${SEED} run=${i} kind=${kind} classified=${result}`;
    assert.ok(PAGE_CONTEXT_KINDS.includes(result), ctx);
    for (const k of [kind, result]) {
      if (k === 'analyzable') {
        assert.equal(FRIENDLY_COMMENTS[k], undefined, ctx);
      } else {
        assert.equal(Object.keys(FRIENDLY_COMMENTS).filter(x => x === k).length, 1, ctx);
        const c = FRIENDLY_COMMENTS[k];
        assert.equal(typeof c, 'string', ctx);
        assert.ok(c.length > 0 && c.length <= 120, ctx);
        assert.match(c, /^[\x20-\x7E]+$/, ctx);
      }
    }
  }
});
