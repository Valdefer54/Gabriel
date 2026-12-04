// Pure helpers for the window-session cache. No chrome.* calls and no DOM access.
// Entries never hold page text, uploaded file contents or credentials.

export const CACHE_VERSION = 1;
export const CONTEXT_LIMIT = 20000;
export const SECTION_NAMES = ['Biases', 'Fallacies', 'Other points'];
export const CATEGORIES = [
  'Possible bias', 'Possible fallacy', 'Insufficient evidence',
  'News', 'Opinion', 'Meme or humor', 'Possible sarcasm', 'Possible ragebait', 'Possible hate speech'
];

const ENTRY_FIELDS = ['version', 'windowId', 'tabId', 'originPath', 'fingerprint', 'detected', 'findings', 'turns', 'viewState', 'storedAt'];

export function cacheKey(windowId, tabId) {
  return `w${windowId}:t${tabId}`;
}

export function originPath(urlString) {
  try {
    const url = new URL(urlString);
    return url.origin === 'null' ? url.protocol + url.pathname : url.origin + url.pathname;
  } catch {
    return '';
  }
}

export async function fingerprint(compactedText, originPathString) {
  const bytes = new TextEncoder().encode(String(originPathString) + '\n' + String(compactedText));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function makeEntry({ windowId, tabId, findings, turns = [], detected, fingerprint: print, url, viewState, storedAt = Date.now() }) {
  const view = viewState || {};
  const positions = view.positions || {};
  return {
    version: CACHE_VERSION,
    windowId,
    tabId,
    originPath: originPath(url),
    fingerprint: print,
    detected,
    findings: findings.map(finding => ({
      ...(finding.category !== undefined && { category: finding.category }),
      title: finding.title,
      detail: finding.detail,
      question: finding.question,
      evidence: finding.evidence.map(({ quote, page }) => ({ quote, page }))
    })),
    turns: turns.map(turn => ({
      question: turn.question,
      answer: turn.answer,
      evidence: (turn.evidence || []).map(({ quote, page }) => ({ quote, page }))
    })),
    viewState: {
      selectedSection: view.selectedSection || SECTION_NAMES[0],
      positions: {
        Biases: positions.Biases ?? 1,
        Fallacies: positions.Fallacies ?? 1,
        'Other points': positions['Other points'] ?? 1
      },
      draftQuestion: view.draftQuestion || ''
    },
    storedAt
  };
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isId = value => Number.isInteger(value);
const text = value => typeof value === 'string';
const validEvidence = list => Array.isArray(list) && list.every(item =>
  isObject(item) && text(item.quote) && (item.page === null || Number.isInteger(item.page)));

export function isValidEntry(value) {
  if (!isObject(value)) return false;
  if (Object.keys(value).some(key => !ENTRY_FIELDS.includes(key))) return false;
  if (value.version !== CACHE_VERSION || !isId(value.windowId) || !isId(value.tabId)) return false;
  if (!text(value.originPath) || !text(value.fingerprint) || !text(value.detected)) return false;
  if (typeof value.storedAt !== 'number' || !Number.isFinite(value.storedAt)) return false;
  if (!Array.isArray(value.findings) || !value.findings.every(finding =>
    isObject(finding) && text(finding.title) && text(finding.detail) && text(finding.question) &&
    validEvidence(finding.evidence) &&
    (finding.category === undefined || CATEGORIES.includes(finding.category)))) return false;
  if (!Array.isArray(value.turns) || !value.turns.every(turn =>
    isObject(turn) && text(turn.question) && text(turn.answer) && validEvidence(turn.evidence))) return false;
  const view = value.viewState;
  if (!isObject(view) || !SECTION_NAMES.includes(view.selectedSection) || !text(view.draftQuestion)) return false;
  if (!isObject(view.positions)) return false;
  return SECTION_NAMES.every(name => Number.isInteger(view.positions[name]) && view.positions[name] >= 1);
}

// Purge helpers accept a store object keyed by cacheKey (or an array of entries)
// and return the same kind of collection without the removed entries.
function filterEntries(entries, keep) {
  if (Array.isArray(entries)) return entries.filter(keep);
  return Object.fromEntries(Object.entries(entries).filter(([, entry]) => keep(entry)));
}
const list = entries => Array.isArray(entries) ? entries : Object.values(entries);

export const purgeByWindow = (entries, closedWindowId) =>
  filterEntries(entries, entry => entry?.windowId !== closedWindowId);

export const purgeByTab = (entries, closedTabId) =>
  filterEntries(entries, entry => entry?.tabId !== closedTabId);

export const purgeByTabUrl = (entries, tabId, newOriginPath) =>
  filterEntries(entries, entry => entry?.tabId !== tabId || entry.originPath === newOriginPath);

export const purgeClosedWindows = (entries, openWindowIds) => {
  const open = new Set(openWindowIds);
  return filterEntries(entries, entry => open.has(entry?.windowId));
};

export function withEvictedOldest(entries, windowId) {
  let oldest;
  for (const entry of list(entries)) {
    if (entry?.windowId === windowId && (!oldest || entry.storedAt < oldest.storedAt)) oldest = entry;
  }
  return oldest ? filterEntries(entries, entry => entry !== oldest) : entries;
}

export function restoreDecision({ entry, freshFingerprint }) {
  if (!isValidEntry(entry)) return 'discard-invalid';
  return entry.fingerprint === freshFingerprint ? 'restore' : 'discard-changed';
}

export function contextOrCache({ entry, freshFingerprint, kind }) {
  return restoreDecision({ entry, freshFingerprint }) === 'restore' ? 'cached' : kind;
}

export function buildQuestionPayload({ entry, freshText, question, partial = false }) {
  const findings = entry.findings.map(f => ({
    category: f.category,
    sources: f.evidence.map(e => e.page),
    title: f.title.slice(0, 200),
    detail: f.detail.slice(0, 1000),
    question: f.question.slice(0, 500)
  }));
  const turns = entry.turns.slice(-3).map(t => ({ question: t.question, answer: t.answer.slice(0, 2000) }));
  const build = () => JSON.stringify({ findings, conversation: turns });
  let context = build();
  while (context.length > CONTEXT_LIMIT && turns.length) { turns.shift(); context = build(); }
  while (context.length > CONTEXT_LIMIT && findings.length) { findings.pop(); context = build(); }
  return {
    mode: entry.detected,
    pages: [{ page: null, text: freshText }],
    partial,
    question,
    context
  };
}
