import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEntry, cacheKey } from './src/cache.js';

let counter = 0;

const entryFor = (windowId, tabId, url = 'https://example.com/a/b?x=1') => makeEntry({
  windowId, tabId, url, detected: 'news', fingerprint: 'f', storedAt: 1,
  findings: [{ title: 't', detail: 'd', question: 'q', evidence: [{ quote: 'x', page: 1 }] }]
});

const seedEntries = () => ({
  [cacheKey(1, 10)]: entryFor(1, 10),
  [cacheKey(1, 11)]: entryFor(1, 11),
  [cacheKey(2, 20)]: entryFor(2, 20),
  settings: { keep: 'me' },
  'w1:t10:extra': { keep: true },
  w1: 'also kept'
});

// Installs a fresh chrome stub, imports a fresh copy of background.js and returns the listeners.
async function boot({ openWindows = [{ id: 1 }, { id: 2 }], seed = seedEntries() } = {}) {
  const store = { ...seed };
  const listeners = {};
  const reg = name => ({ addListener: fn => { listeners[name] = fn; } });
  const forbidden = () => new Proxy({}, { get() { throw new Error('storage.local/sync must not be used'); } });
  const calls = { open: [], sent: [] };
  globalThis.chrome = {
    action: { onClicked: reg('action') },
    sidePanel: { open: async arg => { calls.open.push(arg); } },
    runtime: { sendMessage: async msg => { calls.sent.push(msg); } },
    windows: { onRemoved: reg('windowRemoved'), getAll: async () => openWindows },
    tabs: { onRemoved: reg('tabRemoved'), onUpdated: reg('tabUpdated') },
    storage: {
      local: forbidden(),
      sync: forbidden(),
      session: {
        get: async () => structuredClone(store),
        remove: async keys => { for (const k of [].concat(keys)) delete store[k]; },
        set: async items => { Object.assign(store, structuredClone(items)); }
      }
    }
  };
  await import(`./src/background.js?case=${counter++}`);
  await flush();
  return { store, listeners, calls };
}

// Lets the serialized purge queue and pending promises settle.
async function flush() {
  for (let i = 0; i < 20; i++) {
    await new Promise(resolve => setImmediate(resolve));
  }
}

const keysOf = store => Object.keys(store).sort();

test('window close removes only that window\'s entries', async () => {
  const { store, listeners } = await boot();
  listeners.windowRemoved(1);
  await flush();
  assert.equal(cacheKey(1, 10) in store, false);
  assert.equal(cacheKey(1, 11) in store, false);
  assert.ok(cacheKey(2, 20) in store);
});

test('tab close removes entries for that tab', async () => {
  const { store, listeners } = await boot();
  listeners.tabRemoved(11);
  await flush();
  assert.equal(cacheKey(1, 11) in store, false);
  assert.ok(cacheKey(1, 10) in store);
  assert.ok(cacheKey(2, 20) in store);
});

test('tab URL change to a different path removes the entry', async () => {
  const { store, listeners } = await boot();
  listeners.tabUpdated(10, { url: 'https://example.com/other' });
  await flush();
  assert.equal(cacheKey(1, 10) in store, false);
  assert.ok(cacheKey(1, 11) in store);
});

test('tab URL change to a different origin removes the entry', async () => {
  const { store, listeners } = await boot();
  listeners.tabUpdated(10, { url: 'https://other.example/a/b' });
  await flush();
  assert.equal(cacheKey(1, 10) in store, false);
});

test('tab URL change with same origin and path keeps the entry', async () => {
  const { store, listeners } = await boot();
  listeners.tabUpdated(10, { url: 'https://example.com/a/b?y=2#frag' });
  await flush();
  assert.ok(cacheKey(1, 10) in store);
});

test('tab update without a url does not purge', async () => {
  const { store, listeners } = await boot();
  const before = keysOf(store);
  listeners.tabUpdated(10, { status: 'loading' });
  await flush();
  assert.deepEqual(keysOf(store), before);
});

test('keys not matching /^w\\d+:t\\d+$/ are never removed', async () => {
  const { store, listeners } = await boot();
  listeners.windowRemoved(1);
  listeners.tabRemoved(20);
  listeners.tabUpdated(11, { url: 'https://elsewhere.test/' });
  await flush();
  assert.deepEqual(store.settings, { keep: 'me' });
  assert.deepEqual(store['w1:t10:extra'], { keep: true });
  assert.equal(store.w1, 'also kept');
});

test('startup purge drops entries of windows that are no longer open', async () => {
  const { store } = await boot({ openWindows: [{ id: 2 }] });
  assert.equal(cacheKey(1, 10) in store, false);
  assert.equal(cacheKey(1, 11) in store, false);
  assert.ok(cacheKey(2, 20) in store);
  assert.deepEqual(store.settings, { keep: 'me' });
  assert.equal(store.w1, 'also kept');
});

test('startup purge keeps everything when all windows are open', async () => {
  const seed = seedEntries();
  const { store } = await boot({ seed });
  assert.deepEqual(keysOf(store), keysOf(seed));
});

test('overlapping events are applied in sequence', async () => {
  const { store, listeners } = await boot();
  listeners.tabRemoved(10);
  listeners.windowRemoved(2);
  listeners.tabRemoved(11);
  await flush();
  assert.deepEqual(keysOf(store).filter(k => /^w\d+:t\d+$/.test(k)), []);
});

test('action click opens the side panel and asks to read the tab', async () => {
  const { listeners, calls } = await boot();
  listeners.action({ id: 5, windowId: 1 });
  await flush();
  assert.deepEqual(calls.open, [{ windowId: 1 }]);
  assert.deepEqual(calls.sent, [{ type: 'read-tab', tabId: 5 }]);
});
