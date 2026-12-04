import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPageContext } from './src/context.js';

// Feature: reference-page-handling, Property 4: Analyzable overrides dominate reference signals
// Validates: Requirements 2.1, 2.2, 2.3

const SEED = Number(process.env.SEED) || 0x5eed4;
const ITERATIONS = 300;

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

const STRONG_PATH = ['glossary', 'dictionary', 'encyclopedia', 'wiki', 'cheatsheet', 'definitions'];
const WEAK_PATH = ['reference', 'guide', 'guides', 'faq'];
const STRONG_TITLE = ['Glossary', 'A-Z', 'A to Z', 'Dictionary'];
const NEUTRAL = ['colors', 'animals', 'cooking', 'space', 'music', 'garden'];
const NEUTRAL_TITLES = ['Colors of the world', 'Notes on gardens', 'Space travel', 'My trip'];
const SCHEMAS = ['NewsArticle', 'ReportageNewsArticle', 'AnalysisNewsArticle', 'OpinionNewsArticle',
  'LiveBlogPosting', 'Article', 'BlogPosting', 'https://schema.org/NewsArticle', 'http://schema.org/LiveBlogPosting'];
const LEGAL_WORDS = ['terms', 'tos', 'terminos', 'condiciones', 'legal', 'privacy', 'contract', 'agreement', 'contrato'];
const X_HOSTS = ['x.com', 'twitter.com', 'www.x.com', 'mobile.twitter.com'];

function baseSignals(rng) {
  return {
    hostname: 'example.org',
    pathname: '/' + pick(rng, NEUTRAL),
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

// Each override applies after reference path words are in place so the override path segment stays intact.
function applyOverride(rng, s, kind) {
  if (kind === 'schema') {
    s.schemaTypes = [pick(rng, SCHEMAS)];
    if (rng() < 0.5) s.schemaTypes.unshift('WebPage');
  } else if (kind === 'path') {
    const word = pick(rng, LEGAL_WORDS);
    const seg = rng() < 0.5 ? word : `${word}-${pick(rng, NEUTRAL)}`;
    s.pathname = `/${seg}${s.pathname === '/' ? '' : s.pathname}`;
    if (rng() < 0.5) s.pathname = s.pathname.toUpperCase();
  } else {
    s.hostname = pick(rng, X_HOSTS);
    s.pathname = `${s.pathname === '/' ? '' : s.pathname}/${pick(rng, NEUTRAL)}/status/${int(rng, 1, 999999999999)}`;
  }
  return s;
}

function applyReferenceSignals(rng, s) {
  const any = [rng() < 0.6, rng() < 0.6, rng() < 0.5, rng() < 0.5];
  if (!any.some(Boolean)) any[int(rng, 0, 3)] = true;
  const [strongPath, strongTitle, weak, structural] = any;
  if (strongPath) s.pathname = `${s.pathname.replace(/\/$/, '')}/${pick(rng, STRONG_PATH)}`;
  if (strongTitle) s.title = `${pick(rng, STRONG_TITLE)}: ${s.title}`;
  if (weak) {
    if (rng() < 0.5) s.pathname = `${s.pathname.replace(/\/$/, '')}/${pick(rng, WEAK_PATH)}`;
    else s.title = `${s.title} terms`;
  }
  if (structural) {
    if (rng() < 0.5) { s.definitionEntryCount = int(rng, 15, 400); s.internalLinkRatio = rng(); }
    else { s.definitionEntryCount = int(rng, 8, 14); s.internalLinkRatio = 0.4 + rng() * 0.6; }
  }
  return s;
}

function run(name, kind) {
  test(name, () => {
    const rng = mulberry32(SEED);
    for (let i = 0; i < ITERATIONS; i++) {
      const effective = kind === 'any' ? pick(rng, ['schema', 'path', 'x-status']) : kind;
      const signals = applyOverride(rng, applyReferenceSignals(rng, baseSignals(rng)), effective);
      if (rng() < 0.3) signals.publicationMetadata = true;
      const got = classifyPageContext(signals);
      assert.equal(got, 'analyzable', `seed=${SEED} iteration=${i} override=${effective} input=${JSON.stringify(signals)} got=${got}`);
    }
  });
}

run('Property 4: article/live-blog schema dominates reference signals', 'schema');
run('Property 4: terms/privacy/legal/contract path dominates reference signals', 'path');
run('Property 4: X/Twitter status page dominates reference signals', 'x-status');
run('Property 4: any analyzable override dominates any reference signal combination', 'any');
