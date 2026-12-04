import test from 'node:test';
import assert from 'node:assert/strict';
import { cacheKey, makeEntry, purgeByWindow, purgeByTab, purgeByTabUrl, purgeClosedWindows } from './src/cache.js';

const RUNS = 200;
const rint = n => Math.floor(Math.random() * n);
const PATHS = ['https://a.example/x', 'https://a.example/y', 'https://b.example/', 'https://c.example/z'];

// Random store with unique (windowId, tabId) keys.
function randomStore() {
  const store = {};
  const count = rint(15);
  for (let i = 0; i < count; i++) {
    const windowId = rint(5);
    const tabId = rint(8);
    store[cacheKey(windowId, tabId)] = makeEntry({
      windowId, tabId, findings: [], detected: 'news', fingerprint: 'f' + rint(100),
      url: PATHS[rint(PATHS.length)], storedAt: rint(1e6)
    });
  }
  return store;
}
const entriesOf = store => Object.values(store);
const describeInput = input => JSON.stringify(input);

function check(name, body) {
  for (let i = 0; i < RUNS; i++) {
    const store = randomStore();
    try { body(store); } catch (error) {
      error.message += `\nFailing input (run ${i}): ${describeInput(store)}`;
      throw error;
    }
  }
}

// Feature: panel-session-cache-carousels, Property 4: Window cleanup removes exactly that window's entries
test('Property 4: purgeByWindow removes exactly the closed window', () => {
  check('p4', store => {
    const closed = rint(6);
    for (const input of [store, entriesOf(store)]) {
      const snapshot = structuredClone(input);
      const out = purgeByWindow(input, closed);
      const expected = entriesOf(store).filter(e => e.windowId !== closed);
      assert.deepEqual(entriesOf(out), expected);
      assert.ok(entriesOf(out).every(e => e.windowId !== closed));
      assert.deepEqual(input, snapshot, 'input must not be mutated');
    }
    if (!Array.isArray(store)) {
      const out = purgeByWindow(store, closed);
      for (const [key, entry] of Object.entries(out)) assert.equal(store[key], entry);
    }
  });
});

// Feature: panel-session-cache-carousels, Property 5: Tab cleanup removes exactly that tab's entries
test('Property 5: purgeByTab removes exactly the closed tab', () => {
  check('p5', store => {
    const closed = rint(9);
    for (const input of [store, entriesOf(store)]) {
      const snapshot = structuredClone(input);
      const out = purgeByTab(input, closed);
      assert.deepEqual(entriesOf(out), entriesOf(store).filter(e => e.tabId !== closed));
      assert.ok(entriesOf(out).every(e => e.tabId !== closed));
      assert.deepEqual(input, snapshot, 'input must not be mutated');
    }
  });
});

// Feature: panel-session-cache-carousels, Property 6: Navigation within a tab drops only that tab's stale entry
test('Property 6: purgeByTabUrl drops only the stale entry of that tab', () => {
  check('p6', store => {
    const tabId = rint(9);
    const newPath = [...PATHS, 'https://d.example/new'][rint(PATHS.length + 1)];
    const out = purgeByTabUrl(store, tabId, newPath);
    const expected = entriesOf(store).filter(e => e.tabId !== tabId || e.originPath === newPath);
    assert.deepEqual(entriesOf(out), expected);
    // Entries for other tabs are untouched regardless of their URL.
    assert.deepEqual(entriesOf(out).filter(e => e.tabId !== tabId), entriesOf(store).filter(e => e.tabId !== tabId));
    // Same path keeps the entry; different path removes it.
    for (const entry of entriesOf(store).filter(e => e.tabId === tabId)) {
      assert.equal(entriesOf(out).includes(entry), entry.originPath === newPath);
    }
  });
});

// Feature: panel-session-cache-carousels, Property 7: Startup cleanup keeps only entries whose window is open
test('Property 7: purgeClosedWindows keeps exactly entries in open windows', () => {
  check('p7', store => {
    const open = [];
    for (let id = 0; id < 7; id++) if (Math.random() < 0.5) open.push(id);
    const out = purgeClosedWindows(store, open);
    assert.deepEqual(entriesOf(out), entriesOf(store).filter(e => open.includes(e.windowId)));
    assert.deepEqual(entriesOf(purgeClosedWindows(store, [])), []);
    assert.deepEqual(entriesOf(purgeClosedWindows(entriesOf(store), open)), entriesOf(out));
  });
});
