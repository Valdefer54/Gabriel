import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPageContext } from './src/context.js';

// Feature: reference-page-handling, Property 2: Single strong reference signal yields reference
// Validates: single strong reference signal (path word, title word, or structural signal) classifies as 'reference'.

const SEED = Number(process.env.SEED) || 0x5eed2;
const ITERATIONS = 300;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PATH_WORDS = ['glossary', 'dictionary', 'encyclopedia', 'wiki', 'cheatsheet', 'definitions'];
const TITLE_WORDS = ['Glossary', 'A-Z', 'A to Z', 'A-to-Z', 'AZ', 'Dictionary', 'glossary', 'dictionary'];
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

function withPathWord(rng, s) {
  const word = pick(rng, PATH_WORDS);
  const mode = int(rng, 0, 2);
  const base = s.pathname.replace(/\/$/, '');
  if (mode === 0) s.pathname = `${base}/${word}`;
  else if (mode === 1) s.pathname = `${base}/${word}/${pick(rng, NEUTRAL_SEGMENTS)}`;
  else s.pathname = `${base}/${pick(rng, NEUTRAL_SEGMENTS)}-${word}`;
  if (rng() < 0.5) s.pathname = s.pathname.toUpperCase();
  return s;
}

function withTitleWord(rng, s) {
  const word = pick(rng, TITLE_WORDS);
  const mode = int(rng, 0, 2);
  s.title = mode === 0 ? word : mode === 1 ? `${word}: ${s.title}` : `${s.title} | ${word}`;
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

function run(name, build) {
  test(name, () => {
    const rng = mulberry32(SEED);
    for (let i = 0; i < ITERATIONS; i++) {
      const signals = build(rng, baseSignals(rng));
      const got = classifyPageContext(signals);
      assert.equal(got, 'reference', `seed=${SEED} iteration=${i} input=${JSON.stringify(signals)} got=${got}`);
    }
  });
}

run('Property 2: strong path word alone yields reference', withPathWord);
run('Property 2: strong title word alone yields reference', withTitleWord);
run('Property 2: structural signal alone yields reference', withStructural);
run('Property 2: publicationMetadata with a strong word still yields reference', (rng, s) => {
  s.publicationMetadata = true;
  return rng() < 0.5 ? withPathWord(rng, s) : withTitleWord(rng, s);
});
