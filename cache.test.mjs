import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  cacheKey, originPath, makeEntry, fingerprint, isValidEntry, withEvictedOldest
} from './src/cache.js';

const finding = (overrides = {}) => ({
  category: 'Possible bias',
  title: 'Loaded wording',
  detail: 'The text uses charged words.',
  question: 'Which words are charged?',
  evidence: [{ quote: 'No se cobra $1.500.', page: 2, extra: 'dropped' }],
  ...overrides
});

const entryFor = (windowId, tabId, storedAt) => makeEntry({
  windowId, tabId, findings: [finding()], detected: 'auto',
  fingerprint: 'abc', url: 'https://example.com/a', storedAt
});

test('cacheKey joins window and tab identifiers', () => {
  assert.equal(cacheKey(3, 42), 'w3:t42');
  assert.notEqual(cacheKey(1, 23), cacheKey(12, 3));
});

test('originPath keeps origin and path, drops query and fragment', () => {
  assert.equal(originPath('https://example.com/news/a?utm=1&x=2#section'), 'https://example.com/news/a');
  assert.equal(originPath('https://example.com:8080/p?q=1'), 'https://example.com:8080/p');
  assert.equal(originPath('https://example.com'), 'https://example.com/');
});

test('originPath returns an empty string for invalid URLs', () => {
  assert.equal(originPath('not a url'), '');
  assert.equal(originPath(undefined), '');
});

test('makeEntry builds a valid entry with only the allowed fields', () => {
  const entry = makeEntry({
    windowId: 1, tabId: 2, detected: 'contrato', fingerprint: 'abc',
    url: 'https://example.com/a?x=1#y', storedAt: 1000,
    findings: [finding()],
    turns: [{ question: 'Why?', answer: 'Because.', evidence: [{ quote: 'q', page: null, extra: 1 }] }]
  });
  assert.deepEqual(Object.keys(entry).sort(), [
    'detected', 'findings', 'fingerprint', 'originPath', 'storedAt', 'tabId', 'turns', 'version', 'viewState', 'windowId'
  ]);
  assert.equal(entry.originPath, 'https://example.com/a');
  assert.deepEqual(entry.findings[0].evidence, [{ quote: 'No se cobra $1.500.', page: 2 }]);
  assert.deepEqual(entry.turns[0].evidence, [{ quote: 'q', page: null }]);
  assert.deepEqual(entry.viewState, {
    selectedSection: 'Biases',
    positions: { Biases: 1, Fallacies: 1, 'Other points': 1 },
    draftQuestion: ''
  });
  assert.equal(isValidEntry(entry), true);
});

test('makeEntry does not carry page text or credential fields', () => {
  const entry = makeEntry({
    windowId: 1, tabId: 2, detected: 'auto', fingerprint: 'abc', url: 'https://example.com/',
    findings: [finding({ pageText: 'full page', apiKey: 'secret', token: 't' })],
    pages: [{ page: null, text: 'full page' }], text: 'full page', apiKey: 'secret', password: 'pw'
  });
  const json = JSON.stringify(entry);
  for (const word of ['full page', 'secret', 'apiKey', 'password', 'token', 'pageText']) {
    assert.equal(json.includes(word), false, word);
  }
  assert.equal(isValidEntry({ ...entry, apiKey: 'secret' }), false);
});

test('makeEntry omits category when a finding has none', () => {
  const entry = makeEntry({
    windowId: 1, tabId: 2, detected: 'auto', fingerprint: 'abc', url: 'https://example.com/',
    findings: [finding({ category: undefined })]
  });
  assert.equal('category' in entry.findings[0], false);
  assert.equal(isValidEntry(entry), true);
});

test('fingerprint is equal for equal text and path', async () => {
  const a = await fingerprint('No se cobra $1.500.', 'https://example.com/a');
  const b = await fingerprint('No se cobra $1.500.', 'https://example.com/a');
  assert.equal(a, b);
  assert.match(a, /^[0-9a-f]{64}$/);
});

test('fingerprint differs when one character differs', async () => {
  const base = await fingerprint('No se cobra $1.500.', 'https://example.com/a');
  assert.notEqual(base, await fingerprint('No se cobra $1.501.', 'https://example.com/a'));
  assert.notEqual(base, await fingerprint('Se cobra $1.500.', 'https://example.com/a'));
  assert.notEqual(base, await fingerprint('No se cobra $1.500.', 'https://example.com/b'));
});

test('withEvictedOldest removes only the oldest entry of the given window', () => {
  const oldestW1 = entryFor(1, 10, 100);
  const store = {
    [cacheKey(1, 10)]: oldestW1,
    [cacheKey(1, 11)]: entryFor(1, 11, 200),
    [cacheKey(2, 20)]: entryFor(2, 20, 50)
  };
  const next = withEvictedOldest(store, 1);
  assert.deepEqual(Object.keys(next).sort(), [cacheKey(1, 11), cacheKey(2, 20)]);
  assert.equal(Object.values(next).includes(oldestW1), false);
  assert.equal(Object.keys(store).length, 3, 'input is not mutated');
});

test('withEvictedOldest works on arrays and leaves other windows alone', () => {
  const list = [entryFor(1, 10, 300), entryFor(2, 20, 1), entryFor(1, 11, 100)];
  const next = withEvictedOldest(list, 1);
  assert.deepEqual(next.map(e => e.tabId), [10, 20]);
});

test('withEvictedOldest returns the store unchanged when the window has no entries', () => {
  const store = { [cacheKey(2, 20)]: entryFor(2, 20, 50) };
  assert.deepEqual(withEvictedOldest(store, 1), store);
});

// The quota rule (Requirement 2.9) lives in panel.js; this mirrors it using the pure helper.
async function writeWithQuotaRetry(storage, key, entry, windowId) {
  try {
    await storage.set(key, entry);
    return 'stored';
  } catch {
    await storage.replaceAll(withEvictedOldest(storage.all(), windowId));
    try {
      await storage.set(key, entry);
      return 'stored-after-eviction';
    } catch {
      return 'keep-on-screen';
    }
  }
}

function fakeStorage(store, failures) {
  let remaining = failures;
  return {
    all: () => store.data,
    replaceAll: async next => { store.data = next; },
    set: async (key, entry) => {
      if (remaining > 0) { remaining -= 1; throw new Error('QUOTA_BYTES quota exceeded'); }
      store.data = { ...store.data, [key]: entry };
    }
  };
}

test('quota failure evicts the oldest entry of the window and retries once', async () => {
  const store = { data: { [cacheKey(1, 10)]: entryFor(1, 10, 100), [cacheKey(1, 11)]: entryFor(1, 11, 200) } };
  const fresh = entryFor(1, 12, 300);
  const result = await writeWithQuotaRetry(fakeStorage(store, 1), cacheKey(1, 12), fresh, 1);
  assert.equal(result, 'stored-after-eviction');
  assert.deepEqual(Object.keys(store.data).sort(), [cacheKey(1, 11), cacheKey(1, 12)]);
});

test('a second quota failure keeps the on-screen results', async () => {
  const store = { data: { [cacheKey(1, 10)]: entryFor(1, 10, 100) } };
  const result = await writeWithQuotaRetry(fakeStorage(store, 2), cacheKey(1, 12), entryFor(1, 12, 300), 1);
  assert.equal(result, 'keep-on-screen');
  assert.equal(cacheKey(1, 12) in store.data, false);
});
