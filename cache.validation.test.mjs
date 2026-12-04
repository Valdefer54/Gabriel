import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEntry, isValidEntry, CATEGORIES, SECTION_NAMES } from './src/cache.js';

// Feature: panel-session-cache-carousels, Property 3: Shape validation accepts exactly well-formed entries

const ITERATIONS = 200;

// Small deterministic PRNG (mulberry32) so failures are reproducible.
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

const int = (r, max) => Math.floor(r() * max);
const pick = (r, list) => list[int(r, list.length)];
const str = r => Array.from({ length: int(r, 12) }, () => String.fromCharCode(32 + int(r, 95))).join('');
const evidence = r => Array.from({ length: int(r, 4) }, () => ({ quote: str(r), page: r() < 0.3 ? null : int(r, 50) }));

function randomEntry(r) {
  const findings = Array.from({ length: int(r, 4) }, () => ({
    ...(r() < 0.7 && { category: pick(r, CATEGORIES) }),
    title: str(r), detail: str(r), question: str(r), evidence: evidence(r)
  }));
  const turns = Array.from({ length: int(r, 4) }, () => ({ question: str(r), answer: str(r), evidence: evidence(r) }));
  return makeEntry({
    windowId: int(r, 1000), tabId: int(r, 1000), findings, turns,
    detected: pick(r, ['article', 'post', 'thread', str(r)]),
    fingerprint: str(r),
    url: 'https://example.com/' + str(r).replace(/[^a-z]/gi, ''),
    viewState: {
      selectedSection: pick(r, SECTION_NAMES),
      positions: { Biases: 1 + int(r, 5), Fallacies: 1 + int(r, 5), 'Other points': 1 + int(r, 5) },
      draftQuestion: str(r)
    },
    storedAt: Date.now() + int(r, 100000)
  });
}

const clone = value => structuredClone(value);
const WRONG_VALUES = [null, undefined, 'x', 1.5, NaN, {}, [], true, -1.5];

// Each corruption returns a mutated clone that must be invalid, or null when not applicable.
function corruptions(entry, r) {
  const wrongFor = original => {
    const candidates = WRONG_VALUES.filter(v => typeof v !== typeof original || Array.isArray(v) !== Array.isArray(original));
    return pick(r, candidates);
  };
  const list = [];
  for (const field of Object.keys(entry)) {
    list.push([`remove ${field}`, e => { delete e[field]; }]);
    list.push([`wrong type ${field}`, e => { e[field] = wrongFor(e[field]); }]);
  }
  list.push(['extra field', e => { e.password = 'x'; }]);
  list.push(['version mismatch', e => { e.version = entry.version + 1; }]);
  list.push(['non-integer windowId', e => { e.windowId = 1.5; }]);
  list.push(['non-finite storedAt', e => { e.storedAt = Infinity; }]);
  list.push(['non-object entry', () => pick(r, [null, 'str', 5, [], undefined])]);
  for (const key of ['selectedSection', 'draftQuestion', 'positions']) {
    list.push([`viewState.${key} removed`, e => { delete e.viewState[key]; }]);
  }
  list.push(['section outside set', e => { e.viewState.selectedSection = 'Unknown'; }]);
  for (const name of SECTION_NAMES) {
    list.push([`position ${name} removed`, e => { delete e.viewState.positions[name]; }]);
    list.push([`position ${name} below 1`, e => { e.viewState.positions[name] = pick(r, [0, -3]); }]);
    list.push([`position ${name} non-integer`, e => { e.viewState.positions[name] = pick(r, [1.5, '2', null]); }]);
  }
  if (entry.findings.length) {
    const i = int(r, entry.findings.length);
    for (const key of ['title', 'detail', 'question', 'evidence']) {
      list.push([`finding[${i}].${key} removed`, e => { delete e.findings[i][key]; }]);
      list.push([`finding[${i}].${key} wrong type`, e => { e.findings[i][key] = wrongFor(e.findings[i][key]); }]);
    }
    list.push([`finding[${i}].category outside set`, e => { e.findings[i].category = pick(r, ['Not a category', 'possible bias', '', 7, null]); }]);
    if (entry.findings[i].evidence.length) {
      list.push([`finding[${i}].evidence[0].quote removed`, e => { delete e.findings[i].evidence[0].quote; }]);
      list.push([`finding[${i}].evidence[0].page wrong`, e => { e.findings[i].evidence[0].page = pick(r, ['3', 1.5, undefined, {}]); }]);
    }
    list.push([`finding[${i}] not an object`, e => { e.findings[i] = pick(r, [null, 'x', 3, []]); }]);
  }
  if (entry.turns.length) {
    const i = int(r, entry.turns.length);
    for (const key of ['question', 'answer', 'evidence']) {
      list.push([`turn[${i}].${key} removed`, e => { delete e.turns[i][key]; }]);
      list.push([`turn[${i}].${key} wrong type`, e => { e.turns[i][key] = wrongFor(e.turns[i][key]); }]);
    }
    if (entry.turns[i].evidence.length) {
      list.push([`turn[${i}].evidence[0].page wrong`, e => { e.turns[i].evidence[0].page = pick(r, ['3', 1.5, undefined]); }]);
    }
  }
  return list;
}

const show = value => JSON.stringify(value, (k, v) => (typeof v === 'number' && !Number.isFinite(v)) ? String(v) : v === undefined ? '__undefined__' : v);

test('Property 3: every makeEntry result with valid inputs is accepted', () => {
  const r = rng(0xC0FFEE);
  for (let i = 0; i < ITERATIONS; i++) {
    const entry = randomEntry(r);
    assert.equal(isValidEntry(entry), true, `iteration ${i}: valid entry rejected: ${show(entry)}`);
    assert.equal(isValidEntry(clone(entry)), true, `iteration ${i}: JSON-cloned entry rejected`);
  }
});

test('Property 3: every corrupted entry is rejected', () => {
  const r = rng(0xBADC0DE);
  for (let i = 0; i < ITERATIONS; i++) {
    const entry = randomEntry(r);
    const options = corruptions(entry, r);
    const [label, mutate] = pick(r, options);
    const copy = clone(entry);
    const result = mutate(copy);
    const candidate = label === 'non-object entry' ? result : copy;
    assert.equal(isValidEntry(candidate), false,
      `iteration ${i}: corruption "${label}" accepted. Input: ${show(candidate)}`);
  }
});

test('Property 3: every category in the closed set is accepted, and strings outside it are rejected', () => {
  const r = rng(42);
  for (let i = 0; i < ITERATIONS; i++) {
    const entry = randomEntry(r);
    if (!entry.findings.length) entry.findings.push({ title: 'a', detail: 'b', question: 'c', evidence: [] });
    const finding = entry.findings[int(r, entry.findings.length)];
    finding.category = pick(r, CATEGORIES);
    assert.equal(isValidEntry(entry), true, `iteration ${i}: closed-set category rejected: ${finding.category}`);
    const outside = str(r) + '~';
    finding.category = outside;
    assert.equal(isValidEntry(entry), false, `iteration ${i}: category outside set accepted: ${outside}`);
  }
});
