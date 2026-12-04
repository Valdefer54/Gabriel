import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPageContext } from './src/context.js';

// Feature: reference-page-handling, Property 6: Tutorial wins the tutorial/reference conflict; other conflicts stay analyzable
// Validates: Requirements 1.8, 1.9

const SEED = Number(process.env.SEED) || 0x5eed6;
const ITERATIONS = 200;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const int = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));

const NEUTRAL_SEGMENTS = ['colors', 'animals', 'cooking', 'space', 'music', 'garden', 'maps', 'history'];
const NEUTRAL_TITLES = ['Colors of the world', 'Notes on gardens', 'Space travel', 'Cooking basics', 'My trip'];
const PATH_WORDS = ['glossary', 'dictionary', 'encyclopedia', 'cheatsheet', 'definitions'];
const TITLE_WORDS = ['Glossary', 'A-Z', 'A to Z', 'Dictionary'];
const NON_ANALYZABLE_SCHEMAS = ['WebPage', 'Thing', 'CreativeWork'];

function baseSignals(rng) {
  const segs = Array.from({ length: int(rng, 0, 2) }, () => pick(rng, NEUTRAL_SEGMENTS));
  return {
    hostname: 'example.org',
    pathname: '/' + segs.join('/'),
    title: pick(rng, NEUTRAL_TITLES),
    schemaTypes: rng() < 0.5 ? [] : [pick(rng, NON_ANALYZABLE_SCHEMAS)],
    visibleTextLength: int(rng, 200, 2500),
    codeRatio: rng() * 0.05,
    definitionEntryCount: int(rng, 0, 7),
    internalLinkRatio: rng() * 0.39,
    publicationMetadata: false,
    hasSearchForm: false,
    hasCartOrPriceSignals: false,
    hasComposeOrInboxSignals: false,
    isKnownVideoHost: false
  };
}

// Strong signal builders per kind (see src/context.js).
const BUILDERS = {
  reference(rng, s) {
    const mode = int(rng, 0, 3);
    if (mode === 0) s.pathname = `${s.pathname.replace(/\/$/, '')}/${pick(rng, PATH_WORDS)}`;
    else if (mode === 1) s.title = `${pick(rng, TITLE_WORDS)}: ${s.title}`;
    else if (mode === 2) { s.definitionEntryCount = int(rng, 15, 400); s.internalLinkRatio = rng(); }
    else { s.definitionEntryCount = int(rng, 8, 14); s.internalLinkRatio = 0.4 + rng() * 0.6; }
  },
  tutorial(rng, s) {
    if (rng() < 0.5) s.codeRatio = 0.4 + rng() * 0.6;
    else s.schemaTypes = [...s.schemaTypes, 'HowTo'];
  },
  video(rng, s) { s.isKnownVideoHost = true; },
  'webmail-or-app'(rng, s) { s.hasComposeOrInboxSignals = true; },
  shopping(rng, s) { s.schemaTypes = [...s.schemaTypes, pick(rng, ['Product', 'Offer', 'ItemList'])]; },
  search(rng, s) {
    s.hasSearchForm = true;
    s.pathname = `${s.pathname.replace(/\/$/, '')}/search`;
  },
  'social-feed'(rng, s) {
    s.hostname = pick(rng, ['reddit.com', 'www.instagram.com', 'bsky.app']);
    s.visibleTextLength = int(rng, 200, 2500);
  }
};

const OTHERS = ['video', 'webmail-or-app', 'shopping', 'search', 'social-feed'];

function build(rng, kinds) {
  const s = baseSignals(rng);
  for (const k of kinds) BUILDERS[k](rng, s);
  return s;
}

function check(kinds, expected, signals, i) {
  const got = classifyPageContext(signals);
  assert.equal(got, expected, `seed=${SEED} iteration=${i} kinds=${kinds.join('+')} input=${JSON.stringify(signals)} got=${got}`);
}

test('Property 6: exactly {tutorial, reference} yields tutorial', () => {
  const rng = mulberry32(SEED);
  for (let i = 0; i < ITERATIONS; i++) {
    const kinds = ['tutorial', 'reference'];
    check(kinds, 'tutorial', build(rng, kinds), i);
  }
});

test('Property 6: exactly {reference, X} yields analyzable for every other X', () => {
  const rng = mulberry32(SEED + 1);
  for (let i = 0; i < ITERATIONS; i++) {
    const kinds = ['reference', pick(rng, OTHERS)];
    check(kinds, 'analyzable', build(rng, kinds), i);
  }
});

test('Property 6: three strong kinds yield analyzable', () => {
  const rng = mulberry32(SEED + 2);
  const all = ['tutorial', 'reference', ...OTHERS];
  for (let i = 0; i < ITERATIONS; i++) {
    const pool = all.slice();
    const kinds = [];
    while (kinds.length < 3) kinds.push(pool.splice(int(rng, 0, pool.length - 1), 1)[0]);
    check(kinds, 'analyzable', build(rng, kinds), i);
  }
});
