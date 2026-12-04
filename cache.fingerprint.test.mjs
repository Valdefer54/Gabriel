import test from 'node:test';
import assert from 'node:assert/strict';
import { fingerprint, restoreDecision, makeEntry } from './src/cache.js';

// Feature: panel-session-cache-carousels, Property 2: Fingerprint stability and mismatch discard
// Validates: Requirements 1.5, 3.3, 3.4

const ITERATIONS = 200;
const ALPHABET = ['a', 'b', 'Z', ' ', '\n', '\u00e9', '\u4e2d', '\ud83d\ude00', '0', '/', ':', '.', '-'];
const int = n => Math.floor(Math.random() * n);
const randText = (max = 40) => Array.from({ length: int(max + 1) }, () => ALPHABET[int(ALPHABET.length)]).join('');
const randPath = () => 'https://' + randText(8).replace(/\s/g, '') + '.example/' + randText(10).replace(/\s/g, '');
const mutate = s => {
  const kind = int(3);
  if (kind === 0) return s + ALPHABET[int(ALPHABET.length)];
  if (kind === 1 && s.length) { const i = int(s.length); return s.slice(0, i) + s.slice(i + 1); }
  return ALPHABET[int(ALPHABET.length)] + s;
};
const entryFor = print => makeEntry({
  windowId: int(100), tabId: int(100), findings: [], detected: 'news',
  fingerprint: print, url: 'https://example.com/a', storedAt: int(1e6)
});
const check = (input, fn) => async () => {
  try { await fn(); } catch (error) {
    error.message = `${error.message}\nFailing input: ${JSON.stringify(input)}`;
    throw error;
  }
};

test('equal (text, originPath) pairs give equal digests; differing pairs give different digests', async () => {
  for (let i = 0; i < ITERATIONS; i++) {
    const text = randText(), path = randPath();
    const input = { text, path };
    await check(input, async () => {
      const base = await fingerprint(text, path);
      assert.equal(await fingerprint(text, path), base);
      assert.notEqual(await fingerprint(mutate(text), path), base, 'text change');
      assert.notEqual(await fingerprint(text, mutate(path)), base, 'path change');
      const otherText = randText(), otherPath = randPath();
      const other = await fingerprint(otherText, otherPath);
      const same = otherText === text && otherPath === path;
      assert.equal(other === base, same, 'independent pair');
    })();
  }
});

test('restoreDecision restores on matching fingerprint and discards on mismatch', async () => {
  for (let i = 0; i < ITERATIONS; i++) {
    const text = randText(), path = randPath();
    const input = { text, path };
    await check(input, async () => {
      const stored = await fingerprint(text, path);
      const entry = entryFor(stored);
      assert.equal(restoreDecision({ entry, freshFingerprint: await fingerprint(text, path) }), 'restore');
      const changedText = await fingerprint(mutate(text), path);
      const changedPath = await fingerprint(text, mutate(path));
      assert.equal(restoreDecision({ entry, freshFingerprint: changedText }), 'discard-changed');
      assert.equal(restoreDecision({ entry, freshFingerprint: changedPath }), 'discard-changed');
    })();
  }
});
