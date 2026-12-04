import { originPath, purgeByTab, purgeByTabUrl, purgeByWindow, purgeClosedWindows } from './cache.js';

chrome.action.onClicked.addListener(tab => {
  chrome.sidePanel.open({ windowId: tab.windowId }).catch(console.error);
  chrome.runtime.sendMessage({ type: 'read-tab', tabId: tab.id }).catch(() => {});
});

// Session cache cleanup. Each entry lives under its own key "w<windowId>:t<tabId>".
const CACHE_KEY = /^w\d+:t\d+$/;
let queue = Promise.resolve();

// Runs purges one at a time so overlapping events cannot undo each other.
function purgeStore(purge) {
  queue = queue.then(async () => {
    const all = await chrome.storage.session.get(null);
    const store = {};
    for (const key of Object.keys(all || {})) if (CACHE_KEY.test(key)) store[key] = all[key];
    const kept = purge(store);
    const removed = Object.keys(store).filter(key => !(key in kept));
    if (removed.length) await chrome.storage.session.remove(removed);
  }).catch(() => {});
  return queue;
}

chrome.windows.onRemoved.addListener(windowId => purgeStore(store => purgeByWindow(store, windowId)));

chrome.tabs.onRemoved.addListener(tabId => purgeStore(store => purgeByTab(store, tabId)));

chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (!change.url) return;
  const path = originPath(change.url);
  purgeStore(store => purgeByTabUrl(store, tabId, path));
});

// Service worker start: drop entries whose window no longer exists.
chrome.windows.getAll().then(windows => {
  const open = windows.map(w => w.id);
  return purgeStore(store => purgeClosedWindows(store, open));
}).catch(() => {});
