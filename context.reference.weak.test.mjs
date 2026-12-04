import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPageContext } from './src/context.js';

// Feature: reference-page-handling, Property 3: Weak reference word requires a structural signal
// Validates: Requirements 1.5, 1.7

const SEED = Number(process.env.SEED) || 0x5eed3;
const ITERATIONS = 300;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WEAK_PATH_WORDS = ['reference', 'guide', 'guides', 'faq'];
const NEUTRAL_SEGMENTS = ['colors', 'animals', 'cooking', 'space', 'music', 'garden', 'maps', 'history', 'ui-elements'];
const NEUTRAL_TITLES = ['Colors of the world', 'Notes on gardens', 'Space travel', 'Cooking basics', 'My trip'];
const WEAK_TITLE_FORMS = [(t) => `Terms ${t}`, (t) => `${t} terms`, (t) => `Key terms: ${t}`, (t) => `${t} | TERMS`];

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const int = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));

function baseSignals(rng) {
  const segs = Array.from({ length: int(rng, 0, 2) }, () => pick(rng, NEUTRAL_SEGMENTS));
  return {
    hostname: 'example.org',
    pathname: '/' + segs.join('/'),
    title: pick(rng, NEUTRAL_TITLES),
    schemaTypes: [],
    visibleTextLength: int(rng, 200, 2500),
    codeRatio: rng() * 0.05,
    definitionEntryCount: 0,
    internalLinkRatio: 0,
    publicationMetadata: false,
    hasSearchForm: false,
    hasCartOrPriceSignals: false,
    hasComposeOrInboxSignals: false,
    isKnownVideoHost: false
  };
}

// Exactly one weak word, in path or in title.
function withWeakWord(rng, s) {
  if (rng() < 0.5) {
    const word = pick(rng, WEAK_PATH_WORDS);
    const base = s.pathname.replace(/\/$/, '');
    s.pathname = rng() < 0.5 ? `${base}/${word}` : `${base}/${word}/${pick(rng, NEUTRAL_SEGMENTS)}`;
    if (rng() < 0.5) s.pathname = s.pathname.toUpperCase();
  } else {
    s.title = pick(rng, WEAK_TITLE_FORMS)(s.title);
  }
  return s;
}

function withStructural(rng, s) {
  if (rng() < 0.5) {
    s.definitionEntryCount = int(rng, 15, 400);
    s.internalLinkRatio = rng();
  } else {
    s.definitionEntryCount = int(rng, 8, 14);
    s.internalLinkRatio = 0.4 + rng() * 0.6;
  }
  return s;
}

function withoutStructural(rng, s) {
  const mode = int(rng, 0, 2);
  if (mode === 0) {
    s.definitionEntryCount = int(rng, 0, 7);
    s.internalLinkRatio = rng() * 0.39;
  } else if (mode === 1) {
    s.definitionEntryCount = int(rng, 8, 14);
    s.internalLinkRatio = rng() * 0.39;
  } else {
    s.definitionEntryCount = int(rng, 0, 7);
    s.internalLinkRatio = 0.4 + rng() * 0.6;
  }
  return s;
}

function run(name, structural, expected) {
  test(name, () => {
    const rng = mulberry32(SEED);
    for (let i = 0; i < ITERATIONS; i++) {
      const signals = structural(rng, withWeakWord(rng, baseSignals(rng)));
      const got = classifyPageContext(signals);
      assert.equal(got, expected, `seed=${SEED} iteration=${i} input=${JSON.stringify(signals)} got=${got}`);
    }
  });
}

run('Property 3: weak word with a structural signal yields reference', withStructural, 'reference');
run('Property 3: weak word without a structural signal yields analyzable', withoutStructural, 'analyzable');
