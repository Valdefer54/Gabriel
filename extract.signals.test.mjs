import assert from 'node:assert/strict';
import test from 'node:test';
import { extractPage } from './src/extract.js';

const PUBLISHED = 'meta[property="article:published_time"], time[datetime]';
const AUTHOR = '[rel="author"], meta[name="author"], [itemprop="author"]';
const BODY_TEXT = 'SECRET-BODY-TEXT ' + 'x'.repeat(83); // 100 characters

const el = (tagName, innerText = '', extra = {}) => ({ tagName, innerText, ...extra });

// Minimal hand-written DOM: only what extractPage touches on the html path.
function install({ dt = 0, headings = [], links = [], bodyText = BODY_TEXT, published = false, author = false,
  origin = 'https://example.org', throwOnDt = false } = {}) {
  const saved = {};
  const names = ['location', 'document', 'window', 'getComputedStyle', 'Node'];
  for (const name of names) saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
  const url = new URL(origin + '/page');
  const body = {
    tagName: 'BODY', innerText: bodyText, childNodes: [],
    matches: () => false, querySelector: () => null, querySelectorAll: () => []
  };
  const lists = {
    dt: () => { if (throwOnDt) throw new Error('boom'); return Array.from({ length: dt }, () => el('DT')); },
    'h1, h2, h3, h4, h5, h6': () => headings.map(next => ({ nextElementSibling: next })),
    'a[href]': () => links
  };
  const document = {
    contentType: 'text/html', title: 'Fixture', body,
    querySelectorAll: selector => (lists[selector] ? lists[selector]() : []),
    querySelector: selector => (selector === PUBLISHED ? (published ? {} : null) : selector === AUTHOR ? (author ? {} : null) : null)
  };
  const define = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  define('location', { hostname: url.hostname, pathname: url.pathname, href: url.href, origin: url.origin });
  define('document', document);
  define('window', {});
  define('getComputedStyle', () => ({ display: 'block', visibility: 'visible', contentVisibility: 'visible', whiteSpace: 'normal' }));
  define('Node', { TEXT_NODE: 3, ELEMENT_NODE: 1 });
  return () => {
    for (const name of names) {
      if (saved[name]) Object.defineProperty(globalThis, name, saved[name]);
      else delete globalThis[name];
    }
  };
}

function signalsFor(options) {
  const restore = install(options);
  try {
    const result = extractPage();
    assert.equal(result.kind, 'html');
    assert.ok(result.signals);
    return result.signals;
  } finally {
    restore();
  }
}

test('definitionEntryCount counts dt elements and headings followed by a short paragraph', () => {
  const signals = signalsFor({
    dt: 3,
    headings: [
      el('P', 'Short definition.'),          // counts
      el('P', 'y'.repeat(300)),              // counts (boundary)
      el('P', 'y'.repeat(301)),              // too long
      el('DIV', 'not a paragraph'),          // wrong tag
      null                                   // no sibling
    ]
  });
  assert.equal(signals.definitionEntryCount, 5);
});

test('definitionEntryCount is 0 for a page without definitions', () => {
  assert.equal(signalsFor({}).definitionEntryCount, 0);
});

test('internalLinkRatio sums same-origin link text over body length and ignores other origins', () => {
  const signals = signalsFor({
    links: [
      { href: '/a', innerText: 'a'.repeat(10) },
      { href: 'https://example.org/b', innerText: 'b'.repeat(15) },
      { href: 'https://other.example/c', innerText: 'c'.repeat(50) }
    ]
  });
  assert.equal(signals.internalLinkRatio, 0.25);
});

test('internalLinkRatio is capped at 1', () => {
  const signals = signalsFor({ links: [{ href: '/a', innerText: 'a'.repeat(500) }] });
  assert.equal(signals.internalLinkRatio, 1);
});

test('internalLinkRatio is 0 with no links or an empty body', () => {
  assert.equal(signalsFor({}).internalLinkRatio, 0);
  assert.equal(signalsFor({ bodyText: '', links: [{ href: '/a', innerText: 'abc' }] }).internalLinkRatio, 0);
});

test('publicationMetadata requires both a publication date and an author', () => {
  assert.equal(signalsFor({ published: true, author: true }).publicationMetadata, true);
  assert.equal(signalsFor({ published: true, author: false }).publicationMetadata, false);
  assert.equal(signalsFor({ published: false, author: true }).publicationMetadata, false);
  assert.equal(signalsFor({}).publicationMetadata, false);
});

test('a throwing document yields zero/zero/false and no page text in signals', () => {
  const signals = signalsFor({ throwOnDt: true, dt: 4, published: true, author: true, links: [{ href: '/a', innerText: 'abc' }] });
  assert.equal(signals.definitionEntryCount, 0);
  assert.equal(signals.internalLinkRatio, 0);
  assert.equal(signals.publicationMetadata, false);
  assert.equal(signals.visibleTextLength, 0);
  assert.ok(!JSON.stringify(signals).includes('SECRET-BODY-TEXT'));
});

test('signals never include the page body text', () => {
  const signals = signalsFor({ dt: 1, published: true, author: true });
  assert.ok(!JSON.stringify(signals).includes('SECRET-BODY-TEXT'));
});
