import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPageContext, PAGE_CONTEXT_KINDS, FRIENDLY_COMMENTS } from './src/context.js';

const RUNS = 300;

// Small seeded PRNG so a failing input can be reproduced from the reported seed.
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

const HOSTS = ['', 'example.org', 'news.example.com', 'docs.python.org', 'www.google.com', 'www.amazon.com',
  'www.youtube.com', 'kick.com', 'x.com', 'www.reddit.com', 'mail.google.com', 'EXAMPLE.COM', 'a.b.c.d'];
const PATHS = ['', '/', '/search', '/docs/intro', '/cart', '/status/123', '/terms', '/a/b/c', '/watch', 'no-slash'];
const SCHEMAS = ['NewsArticle', 'HowTo', 'Product', 'VideoObject', 'WebPage', 'https://schema.org/Article', 'Person', ''];
const JUNK = [undefined, null, NaN, Infinity, -1, 0, 1, 'x', '', {}, [], [1, 2], true, false, () => 1, Symbol('s')];

function malformed(r) {
  const out = {};
  for (const k of ['hostname', 'pathname', 'title', 'schemaTypes', 'codeRatio', 'hasSearchForm',
    'hasCartOrPriceSignals', 'isKnownVideoHost', 'hasComposeOrInboxSignals', 'visibleTextLength',
    'definitionEntryCount', 'internalLinkRatio', 'publicationMetadata']) {
    if (r() < 0.7) out[k] = pick(r, JUNK);
  }
  if (r() < 0.3) out.schemaTypes = [pick(r, JUNK), pick(r, SCHEMAS)];
  if (r() < 0.2) out.publicationMetadata = { hasDoi: pick(r, JUNK), hasIssn: pick(r, JUNK), hasCitationMeta: pick(r, JUNK) };
  return out;
}

function wellFormed(r) {
  return {
    hostname: pick(r, HOSTS),
    pathname: pick(r, PATHS),
    title: pick(r, ['', 'Title', 'Terms of Service']),
    schemaTypes: Array.from({ length: Math.floor(r() * 3) }, () => pick(r, SCHEMAS)),
    codeRatio: r(),
    hasSearchForm: r() < 0.5,
    hasCartOrPriceSignals: r() < 0.5,
    isKnownVideoHost: r() < 0.3,
    hasComposeOrInboxSignals: r() < 0.3,
    visibleTextLength: Math.floor(r() * 8000),
    definitionEntryCount: Math.floor(r() * 40),
    internalLinkRatio: r(),
    publicationMetadata: pick(r, [undefined, null, {}, { hasDoi: true }, { hasIssn: true }, { hasDoi: false, hasIssn: false }])
  };
}

function describe(seed, i, input) {
  let shown;
  try { shown = JSON.stringify(input, (k, v) => (typeof v === 'function' || typeof v === 'symbol' || v === undefined || Number.isNaN(v) ? String(v) : v)); }
  catch { shown = String(input); }
  return `seed=${seed} iteration=${i} input=${shown}`;
}

// Feature: reference-page-handling, Property 1: Totality and closure over nine kinds
test('Property 1: classification is total and returns exactly one of the nine kinds', () => {
  const seed = 1301;
  const r = rng(seed);
  const odd = [undefined, null, 0, 'str', [], NaN, true];
  for (let i = 0; i < RUNS; i++) {
    const input = i < odd.length ? odd[i] : (r() < 0.5 ? malformed(r) : wellFormed(r));
    let kind;
    try { kind = classifyPageContext(input); }
    catch (e) { assert.fail(`threw ${e.message}; ${describe(seed, i, input)}`); }
    assert.equal(typeof kind, 'string', describe(seed, i, input));
    assert.equal(PAGE_CONTEXT_KINDS.filter(k => k === kind).length, 1, `kind=${kind}; ${describe(seed, i, input)}`);
    assert.equal(PAGE_CONTEXT_KINDS.length, 9);
    assert.equal(classifyPageContext(input), kind, `not deterministic; ${describe(seed, i, input)}`);
  }
});

test('Property 13: analyzable when no kind has a strong signal', () => {
  const seed = 1302;
  const r = rng(seed);
  for (let i = 0; i < RUNS; i++) {
    // Neutral host and path, no flags, enough text, little code, neutral schema.
    const input = {
      hostname: pick(r, ['example.org', 'blog.example.com', 'www.nytimes.com', 'news.example.net']),
      pathname: pick(r, ['/', '/a/b', '/2024/05/story', '/page']),
      title: 'Some page',
      schemaTypes: Array.from({ length: Math.floor(r() * 3) }, () => pick(r, ['WebPage', 'Person', 'Organization'])),
      codeRatio: r() * 0.09,
      hasSearchForm: false,
      hasCartOrPriceSignals: false,
      isKnownVideoHost: false,
      hasComposeOrInboxSignals: false,
      visibleTextLength: 20 + Math.floor(r() * 8000)
    };
    assert.equal(classifyPageContext(input), 'analyzable', describe(seed, i, input));
  }
});

test('Property 13: conflicting strong signals resolve to analyzable', () => {
  const seed = 1303;
  const r = rng(seed);
  for (let i = 0; i < RUNS; i++) {
    const input = {
      hostname: 'example.org', pathname: '/page', title: 't', schemaTypes: [],
      codeRatio: 0.4 + r() * 0.6,          // strong tutorial
      hasSearchForm: false, hasCartOrPriceSignals: false,
      isKnownVideoHost: true,              // strong video
      hasComposeOrInboxSignals: r() < 0.5,
      visibleTextLength: 20 + Math.floor(r() * 8000)
    };
    assert.equal(classifyPageContext(input), 'analyzable', describe(seed, i, input));
  }
});

test('Property 13: a single strong signal yields that kind', () => {
  const seed = 1304;
  const r = rng(seed);
  const base = () => ({
    hostname: 'example.org', pathname: '/page', title: 't', schemaTypes: [], codeRatio: 0,
    hasSearchForm: false, hasCartOrPriceSignals: false, isKnownVideoHost: false,
    hasComposeOrInboxSignals: false, visibleTextLength: 20 + Math.floor(r() * 8000)
  });
  const cases = [
    ['video', s => { s.isKnownVideoHost = true; }],
    ['webmail-or-app', s => { s.hasComposeOrInboxSignals = true; }],
    ['tutorial', s => { s.codeRatio = 0.4 + r() * 0.6; }],
    ['blank', s => { s.visibleTextLength = Math.floor(r() * 20); }]
  ];
  for (let i = 0; i < RUNS; i++) {
    const [expected, apply] = pick(r, cases);
    const input = base();
    apply(input);
    assert.equal(classifyPageContext(input), expected, describe(seed, i, input));
  }
});

// Feature: panel-session-cache-carousels, Property 14: Friendly_Comment lookup is deterministic and within the fixed table
test('Property 14: comment lookup is deterministic, in the table, non-empty, <=120 chars, English ASCII', () => {
  const seed = 1401;
  const r = rng(seed);
  const table = new Set(Object.values(FRIENDLY_COMMENTS));
  for (let i = 0; i < RUNS; i++) {
    const input = r() < 0.5 ? malformed(r) : wellFormed(r);
    const kind = classifyPageContext(input);
    const ctx = describe(seed, i, input);
    const first = FRIENDLY_COMMENTS[kind];
    const second = FRIENDLY_COMMENTS[classifyPageContext(input)];
    assert.equal(first, second, `not deterministic; ${ctx}`);
    if (kind === 'analyzable') {
      assert.equal(first, undefined, `analyzable must have no comment; ${ctx}`);
      continue;
    }
    assert.equal(typeof first, 'string', `kind=${kind}; ${ctx}`);
    assert.ok(table.has(first), `not in table; ${ctx}`);
    assert.ok(first.trim().length > 0, `empty; ${ctx}`);
    assert.ok(first.length <= 120, `too long (${first.length}); ${ctx}`);
    assert.match(first, /^[\x20-\x7E]+$/, `non-ASCII; ${ctx}`);
  }
});

test('Property 14: every non-analyzable kind has exactly one valid comment', () => {
  for (const kind of PAGE_CONTEXT_KINDS.filter(k => k !== 'analyzable')) {
    const c = FRIENDLY_COMMENTS[kind];
    assert.equal(typeof c, 'string', kind);
    assert.ok(c.length > 0 && c.length <= 120, kind);
    assert.match(c, /^[\x20-\x7E]+$/, kind);
    assert.equal((c.match(/[.!?]/g) || []).length >= 1, true, kind);
  }
  assert.deepEqual(Object.keys(FRIENDLY_COMMENTS).sort(), PAGE_CONTEXT_KINDS.filter(k => k !== 'analyzable').sort());
});
