import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPageContext } from './src/context.js';

// Feature: reference-page-handling, Property 5: Publication metadata overrides reference unless a strong word is present
// Validates: publicationMetadata === true classifies as 'analyzable' when no strong reference word is in path or title;
// adding a strong word flips the result back to 'reference'.

const SEED = Number(process.env.SEED) || 0x5eed5;
const ITERATIONS = 300;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STRONG_PATH_WORDS = ['glossary', 'dictionary', 'encyclopedia', 'wiki', 'cheatsheet', 'definitions'];
const STRONG_TITLE_WORDS = ['Glossary', 'A-Z', 'A to Z', 'A-to-Z', 'Dictionary', 'dictionary'];
const WEAK_PATH_WORDS = ['reference', 'guide', 'guides', 'faq'];
const WEAK_TITLE_WORDS = ['terms', 'Terms'];
const NEUTRAL_SEGMENTS = ['colors', 'animals', 'cooking', 'space', 'music', 'garden', 'maps', 'history', 'ui-elements'];
const NEUTRAL_TITLES = ['Colors of the world', 'Notes on gardens', 'Space travel', 'Cooking basics', 'My trip'];

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const int = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));

function baseSignals(rng) {
  const segs = Array.from({ length: int(rng, 0, 2) }, () => pick(rng, NEUTRAL_SEGMENTS));
  return {
    hostname: 'example.org',
    pathname: '/' + segs.join('/'),
    title: pick(rng, NEUTRAL_TITLES),
    schemaTypes: [],
    visibleTextLength: int(rng, 200, 4000),
    codeRatio: rng() * 0.05,
    definitionEntryCount: int(rng, 0, 7),
    internalLinkRatio: rng() * 0.39,
    publicationMetadata: true,
    hasSearchForm: false,
    hasCartOrPriceSignals: false,
    hasComposeOrInboxSignals: false,
    isKnownVideoHost: false
  };
}

function addPath(rng, s, word) {
  const base = s.pathname.replace(/\/$/, '');
  const mode = int(rng, 0, 2);
  if (mode === 0) s.pathname = `${base}/${word}`;
  else if (mode === 1) s.pathname = `${base}/${word}/${pick(rng, NEUTRAL_SEGMENTS)}`;
  else s.pathname = `${base}/${pick(rng, NEUTRAL_SEGMENTS)}-${word}`;
  if (rng() < 0.5) s.pathname = s.pathname.toUpperCase();
}

function addTitle(rng, s, word) {
  const mode = int(rng, 0, 2);
  s.title = mode === 0 ? word : mode === 1 ? `${word}: ${s.title}` : `${s.title} | ${word}`;
}

function addStructural(rng, s) {
  if (rng() < 0.5) {
    s.definitionEntryCount = int(rng, 15, 400);
    s.internalLinkRatio = rng();
  } else {
    s.definitionEntryCount = int(rng, 8, 14);
    s.internalLinkRatio = 0.4 + rng() * 0.6;
  }
}

// Random mix of weak words and structural signals (any subset, including none).
function addWeakAndStructural(rng, s) {
  if (rng() < 0.6) addPath(rng, s, pick(rng, WEAK_PATH_WORDS));
  if (rng() < 0.6) addTitle(rng, s, pick(rng, WEAK_TITLE_WORDS));
  if (rng() < 0.6) addStructural(rng, s);
}

function addStrong(rng, s) {
  const mode = int(rng, 0, 2);
  if (mode === 0 || mode === 2) addPath(rng, s, pick(rng, STRONG_PATH_WORDS));
  if (mode === 1 || mode === 2) addTitle(rng, s, pick(rng, STRONG_TITLE_WORDS));
}

function run(name, build, expected) {
  test(name, () => {
    const rng = mulberry32(SEED);
    for (let i = 0; i < ITERATIONS; i++) {
      const signals = build(rng, baseSignals(rng));
      const got = classifyPageContext(signals);
      assert.equal(got, expected, `seed=${SEED} iteration=${i} input=${JSON.stringify(signals)} got=${got}`);
    }
  });
}

run('Property 5: publication metadata with weak words and structural signals yields analyzable', (rng, s) => {
  addWeakAndStructural(rng, s);
  return s;
}, 'analyzable');

run('Property 5: publication metadata with structural signal always yields analyzable', (rng, s) => {
  addStructural(rng, s);
  addWeakAndStructural(rng, s);
  return s;
}, 'analyzable');

run('Property 5: adding a strong word flips publication-metadata page to reference', (rng, s) => {
  addWeakAndStructural(rng, s);
  addStrong(rng, s);
  return s;
}, 'reference');

test('Property 5: same input flips from analyzable to reference only when the strong word is added', () => {
  const rng = mulberry32(SEED);
  for (let i = 0; i < ITERATIONS; i++) {
    const s = baseSignals(rng);
    addWeakAndStructural(rng, s);
    const before = classifyPageContext(s);
    assert.equal(before, 'analyzable', `seed=${SEED} iteration=${i} input=${JSON.stringify(s)} got=${before}`);
    const t = { ...s };
    addStrong(rng, t);
    const after = classifyPageContext(t);
    assert.equal(after, 'reference', `seed=${SEED} iteration=${i} input=${JSON.stringify(t)} got=${after}`);
  }
});
