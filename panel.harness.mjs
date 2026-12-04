// Shared fake-DOM harness for the panel tests (not a test file: node --test does not run it).
// It runs the unmodified src/panel.js against a small DOM built from src/panel.html and a fake chrome.
//
// Exports
//   loadPanel(storage, options)  installs globals, imports src/panel.js, waits, returns the environment
//   entryWith(findings, positions, extras)  a valid Cache_Entry for the harness page
//   finding(category, title, detail, extras) one finding in the shape the server returns
//   seededRandom(seed), runProperty(name, fn, options)  seeded generator; failures print the seed
//   click(el), key(el, name, init), text(el), dispatch(el, type, init), submit(el), toggleDetails(el, open)
//   until(check, label)  poll helper
//
// Differences from a browser that tests should know about:
//   - document.getElementById THROWS for an id that is not in panel.html or in the live tree, so a
//     missing id fails the test. Use env.has(id) to ask without throwing.
//   - click() does nothing on a disabled element, as in a browser.
//   - requestAnimationFrame callbacks are queued and only run by env.flushFrames().
//   - There is no layout: scrollHeight, clientHeight and scrollTop are plain numbers (default 0).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cacheKey, CATEGORIES, fingerprint, makeEntry, originPath } from './src/cache.js';
import { compact } from './src/context.js';

export const PAGE_TEXT = 'An opinion column that argues one side. '.repeat(20);
export const PAGE_URL = 'https://example.com/column';
export const TITLE = 'A column';
export const WINDOW_ID = 1;
export const TAB_ID = 7;
export const STATUS = 'Analysis by Gabriel · AI';
export const MODEL_CATEGORIES = CATEGORIES;
export const SECTION_KEYS = { 'Fallacies': 'fallacies', 'Biases': 'biases', 'Other points': 'other' };

const HTML_PATH = new URL('./src/panel.html', import.meta.url);

// ---------------------------------------------------------------- DOM nodes

class FakeText {
  constructor(data) { this.nodeType = 3; this.data = String(data); this.parentElement = null; }
  get textContent() { return this.data; }
}

// Boolean attributes mirrored by plain properties.
const BOOLEAN_PROPS = ['hidden', 'inert', 'disabled', 'open'];
// String attributes mirrored by plain properties.
const STRING_PROPS = { id: 'id', title: 'title', type: 'type', role: 'role', name: 'name', href: 'href' };

class FakeElement {
  constructor(tag, doc) {
    this.nodeType = 1;
    this.tagName = String(tag).toUpperCase();
    this.localName = String(tag).toLowerCase();
    this.ownerDocument = doc;
    this.attrs = {};
    this.childNodes = [];
    this.parentElement = null;
    this.dataset = {};
    this.listeners = {};
    this.ownText = '';
    this.value = '';
    this.scrollTop = 0;
    this.scrollHeight = 0;
    this.clientHeight = 0;
    this.clientWidth = 0;
    this.files = [];
    this.style = {};
    const classes = new Set();
    const owner = this;
    const sync = () => { if (classes.size) owner.attrs.class = [...classes].join(' '); else delete owner.attrs.class; };
    this.classes = classes;
    this.classList = {
      add(...names) { names.forEach(name => classes.add(name)); sync(); },
      remove(...names) { names.forEach(name => classes.delete(name)); sync(); },
      toggle(name, force) { const on = force ?? !classes.has(name); on ? classes.add(name) : classes.delete(name); sync(); return on; },
      contains: name => classes.has(name),
      get length() { return classes.size; },
      [Symbol.iterator]: () => classes[Symbol.iterator]()
    };
  }

  // -- reflected properties
  get className() { return [...this.classes].join(' '); }
  set className(value) { this.classes.clear(); String(value).split(/\s+/).filter(Boolean).forEach(name => this.classes.add(name)); this.#syncClass(); }
  #syncClass() { if (this.classes.size) this.attrs.class = [...this.classes].join(' '); else delete this.attrs.class; }
  get tabIndex() { return 'tabindex' in this.attrs ? Number(this.attrs.tabindex) : -1; }
  set tabIndex(value) { this.attrs.tabindex = String(value); }

  // -- text
  get textContent() {
    if (!this.childNodes.length) return this.ownText;
    return this.childNodes.map(node => node.textContent).join('');
  }
  set textContent(value) {
    for (const node of this.childNodes) node.parentElement = null;
    this.childNodes = [];
    this.ownText = value == null ? '' : String(value);
  }

  // -- tree
  get children() { return this.childNodes.filter(node => node.nodeType === 1); }
  get childElementCount() { return this.children.length; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get lastChild() { return this.childNodes.at(-1) ?? null; }
  get firstElementChild() { return this.children[0] ?? null; }
  get lastElementChild() { return this.children.at(-1) ?? null; }
  get parentNode() { return this.parentElement; }
  get nextElementSibling() { return this.#sibling(1); }
  get previousElementSibling() { return this.#sibling(-1); }
  get isConnected() { let node = this; while (node.parentElement) node = node.parentElement; return node === this.ownerDocument.documentElement; }
  #sibling(step) {
    const siblings = this.parentElement?.children;
    if (!siblings) return null;
    return siblings[siblings.indexOf(this) + step] ?? null;
  }
  #adopt(node) {
    const owner = node.parentElement;
    if (owner) owner.childNodes.splice(owner.childNodes.indexOf(node), 1);
    node.parentElement = this;
  }
  #prepared(nodes) {
    return nodes.map(node => typeof node === 'object' && node !== null ? node : new FakeText(node));
  }
  append(...nodes) {
    this.ownText = '';
    for (const node of this.#prepared(nodes)) { this.#adopt(node); this.childNodes.push(node); }
  }
  prepend(...nodes) {
    this.ownText = '';
    const list = this.#prepared(nodes);
    for (const node of list) this.#adopt(node);
    this.childNodes.unshift(...list);
  }
  appendChild(node) { this.append(node); return node; }
  insertBefore(node, reference) {
    if (!reference) { this.append(node); return node; }
    this.#adopt(node);
    this.childNodes.splice(this.childNodes.indexOf(reference), 0, node);
    return node;
  }
  removeChild(node) { assert.equal(node.parentElement, this, 'removeChild: not a child'); this.childNodes.splice(this.childNodes.indexOf(node), 1); node.parentElement = null; return node; }
  replaceChildren(...nodes) {
    for (const node of this.childNodes) node.parentElement = null;
    this.childNodes = [];
    this.ownText = '';
    this.append(...nodes);
  }
  after(...nodes) {
    const parent = this.parentElement;
    if (!parent) return;
    const list = this.#prepared(nodes);
    for (const node of list) if (node.parentElement) node.parentElement.childNodes.splice(node.parentElement.childNodes.indexOf(node), 1);
    for (const node of list) node.parentElement = parent;
    parent.childNodes.splice(parent.childNodes.indexOf(this) + 1, 0, ...list);
  }
  before(...nodes) {
    const parent = this.parentElement;
    if (!parent) return;
    const list = this.#prepared(nodes);
    for (const node of list) if (node.parentElement) node.parentElement.childNodes.splice(node.parentElement.childNodes.indexOf(node), 1);
    for (const node of list) node.parentElement = parent;
    parent.childNodes.splice(parent.childNodes.indexOf(this), 0, ...list);
  }
  remove() { this.parentElement?.removeChild(this); }
  contains(node) { for (let at = node; at; at = at.parentElement) if (at === this) return true; return false; }

  // -- attributes
  setAttribute(name, value) {
    name = String(name).toLowerCase();
    if (name === 'class') { this.className = value; return; }
    this.attrs[name] = String(value);
  }
  getAttribute(name) { name = String(name).toLowerCase(); return name in this.attrs ? this.attrs[name] : null; }
  hasAttribute(name) { return String(name).toLowerCase() in this.attrs; }
  removeAttribute(name) {
    name = String(name).toLowerCase();
    if (name === 'class') this.classes.clear();
    delete this.attrs[name];
  }
  toggleAttribute(name, force) {
    const on = force ?? !this.hasAttribute(name);
    on ? this.setAttribute(name, '') : this.removeAttribute(name);
    return on;
  }

  // -- selectors
  matches(selector) { return parseSelector(selector).some(chain => matchesChain(this, chain, chain.length - 1)); }
  closest(selector) {
    const chains = parseSelector(selector);
    for (let at = this; at; at = at.parentElement) if (chains.some(chain => matchesChain(at, chain, chain.length - 1))) return at;
    return null;
  }
  querySelectorAll(selector) {
    const chains = parseSelector(selector);
    const found = [];
    const walk = node => {
      for (const child of node.children) {
        if (chains.some(chain => matchesChain(child, chain, chain.length - 1, this))) found.push(child);
        walk(child);
      }
    };
    walk(this);
    return found;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  getElementsByTagName(tag) { return this.querySelectorAll(tag); }

  // -- events
  addEventListener(type, handler) { (this.listeners[type] ||= []).push(handler); }
  removeEventListener(type, handler) { this.listeners[type] = (this.listeners[type] || []).filter(fn => fn !== handler); }
  dispatchEvent(event) {
    event.target ??= this;
    event.defaultPrevented ??= false;
    let stopped = false;
    event.stopPropagation ??= () => { stopped = true; };
    event.preventDefault ??= () => { event.defaultPrevented = true; };
    for (let at = this; at && !stopped; at = event.bubbles ? at.parentElement : null) {
      event.currentTarget = at;
      for (const handler of [...(at.listeners[event.type] || [])]) handler.call(at, event);
    }
    event.currentTarget = null;
    return !event.defaultPrevented;
  }

  // -- focus, dialog, misc
  focus() { this.ownerDocument.recordFocus(this); }
  blur() { if (this.ownerDocument.activeElement === this) this.ownerDocument.activeElement = this.ownerDocument.body; }
  showModal() { this.open = true; }
  close() { this.open = false; this.ownerDocument.closeCalls.push(this); }
  scrollIntoView() {}
  getBoundingClientRect() { return { x: 0, y: 0, top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0 }; }
}

for (const name of BOOLEAN_PROPS) {
  Object.defineProperty(FakeElement.prototype, name, {
    get() { return name in this.attrs; },
    set(value) { value ? this.attrs[name] = '' : delete this.attrs[name]; }
  });
}
for (const [prop, attr] of Object.entries(STRING_PROPS)) {
  Object.defineProperty(FakeElement.prototype, prop, {
    get() { return attr in this.attrs ? this.attrs[attr] : ''; },
    set(value) { this.attrs[attr] = String(value); }
  });
}

// ---------------------------------------------------------------- selectors
// Supported: tag, *, .class, #id, [attr], [attr="v"], [attr=v], compounds of those,
// descendant (space) and child (>) combinators, and comma lists. Anything else throws.

const selectorCache = new Map();
function parseSelector(selector) {
  if (selectorCache.has(selector)) return selectorCache.get(selector);
  const chains = splitTopLevel(selector, ',').map(part => parseChain(part.trim(), selector));
  selectorCache.set(selector, chains);
  return chains;
}
function splitTopLevel(text, separator) {
  const parts = [];
  let depth = 0, quote = '', from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '[') depth++;
    else if (c === ']') depth--;
    else if (c === separator && depth === 0) { parts.push(text.slice(from, i)); from = i + 1; }
  }
  parts.push(text.slice(from));
  return parts;
}
// A chain is an array of { combinator, tag, id, classes, attrs } from left to right.
// combinator describes the relation to the PREVIOUS compound: ' ' or '>' (first has none).
function parseChain(text, whole) {
  if (!text) throw new Error('Unsupported selector (empty part): ' + whole);
  const chain = [];
  let rest = text, combinator = '';
  const compound = /^(\*|[a-zA-Z][\w-]*)?((?:#[\w-]+|\.[\w-]+|\[[^\]]+\])*)/;
  while (rest) {
    const m = compound.exec(rest);
    if (!m || !m[0]) throw new Error(`Unsupported selector "${whole}" near "${rest}"`);
    const item = { combinator, tag: m[1] && m[1] !== '*' ? m[1].toLowerCase() : '', id: '', classes: [], attrs: [] };
    for (const piece of m[2].match(/#[\w-]+|\.[\w-]+|\[[^\]]+\]/g) || []) {
      if (piece[0] === '#') item.id = piece.slice(1);
      else if (piece[0] === '.') item.classes.push(piece.slice(1));
      else {
        const a = /^\[\s*([\w:-]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\]\s]*))\s*)?\]$/.exec(piece);
        if (!a) throw new Error(`Unsupported attribute selector "${piece}" in "${whole}"`);
        item.attrs.push({ name: a[1].toLowerCase(), value: a[2] ?? a[3] ?? a[4] ?? null });
      }
    }
    chain.push(item);
    rest = rest.slice(m[0].length);
    const next = /^\s*(>)?\s*/.exec(rest);
    combinator = next[1] ? '>' : (next[0] ? ' ' : '');
    rest = rest.slice(next[0].length);
    if (!rest && next[1]) throw new Error('Unsupported selector (trailing combinator): ' + whole);
  }
  return chain;
}
function matchesCompound(node, item) {
  if (item.tag && node.localName !== item.tag) return false;
  if (item.id && node.attrs.id !== item.id) return false;
  if (!item.classes.every(name => node.classes.has(name))) return false;
  return item.attrs.every(({ name, value }) => name in node.attrs && (value === null || node.attrs[name] === value));
}
// Matches chain[index] against node, walking ancestors for the earlier compounds.
// `scope` limits ancestors to descendants of the element that queried (as querySelectorAll does).
function matchesChain(node, chain, index, scope) {
  if (!matchesCompound(node, chain[index])) return false;
  if (index === 0) return true;
  const { combinator } = chain[index];
  for (let up = node.parentElement; up; up = up.parentElement) {
    if (up.nodeType !== 1) break;
    if (matchesChain(up, chain, index - 1, scope)) return true;
    if (combinator === '>') break;
  }
  return false;
}

// ---------------------------------------------------------------- html parsing

const VOID = new Set(['meta', 'link', 'img', 'input', 'br', 'hr']);
const decode = value => value.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

function parseHtml(source, doc) {
  const html = source.replace(/<!--[\s\S]*?-->/g, '').replace(/<!doctype[^>]*>/gi, '');
  const root = new FakeElement('#root', doc);
  const stack = [root];
  const tag = /<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>/g;
  let last = 0, m;
  const addText = chunk => {
    const t = decode(chunk).replace(/\s+/g, ' ');
    if (t.trim()) stack.at(-1).append(t.trim() === t ? t : t);
  };
  while ((m = tag.exec(html))) {
    addText(html.slice(last, m.index));
    last = tag.lastIndex;
    const [, closing, name, attrText, selfClose] = m;
    const lower = name.toLowerCase();
    if (closing) {
      for (let i = stack.length - 1; i > 0; i--) if (stack[i].localName === lower) { stack.length = i; break; }
      continue;
    }
    const el = new FakeElement(lower, doc);
    for (const a of attrText.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
      const value = a[2] ?? a[3] ?? a[4];
      el.setAttribute(a[1], value === undefined ? '' : decode(value));
    }
    stack.at(-1).append(el);
    if (!selfClose && !VOID.has(lower)) stack.push(el);
  }
  addText(html.slice(last));
  return root;
}

// ---------------------------------------------------------------- document

function makeDocument() {
  const doc = {
    activeElement: null,
    focusLog: [],
    closeCalls: [],
    recordFocus(el) {
      this.focusLog.push(el);
      let focusable = !el.disabled;
      for (let at = el; at && focusable; at = at.parentElement) if (at.hidden || at.inert) focusable = false;
      if (focusable) this.activeElement = el;
    },
    createElement: tag => new FakeElement(tag, doc),
    createTextNode: data => new FakeText(data),
    addEventListener() {},
    removeEventListener() {},
    querySelector: selector => doc.documentElement.querySelector(selector),
    querySelectorAll: selector => doc.documentElement.querySelectorAll(selector),
    getElementById(id) {
      const found = doc.documentElement.querySelector('#' + id) ?? doc.detached.get(id);
      if (!found) throw new Error(`No element with id "${id}" in src/panel.html or the live tree`);
      return found;
    },
    detached: new Map()
  };
  return doc;
}

// Ids of every element in the static markup, read with a regex so a missing id is easy to see.
export function markupIds(source = readFileSync(HTML_PATH, 'utf8')) {
  const ids = [];
  for (const m of source.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<[a-zA-Z][^>]*?\sid\s*=\s*"([^"]+)"/g)) ids.push(m[1]);
  return ids;
}

// ---------------------------------------------------------------- events and helpers

export function dispatch(el, type, init = {}) {
  const event = { type, bubbles: true, ...init };
  el.dispatchEvent(event);
  return event;
}
// Does nothing on a disabled element. A click on a summary toggles its details.
export function click(el) {
  if (el.disabled) return undefined;
  const event = dispatch(el, 'click');
  if (el.localName === 'summary' && !event.defaultPrevented && el.parentElement?.localName === 'details') {
    toggleDetails(el.parentElement, !el.parentElement.open);
  }
  return event;
}
export const key = (el, name, init = {}) => dispatch(el, 'keydown', { key: name, ...init });
export const submit = el => dispatch(el, 'submit');
export function toggleDetails(details, open = !details.open) {
  details.open = open;
  return dispatch(details, 'toggle', { bubbles: false });
}
export const text = el => el.textContent;

export async function until(check, label, { tries = 400, delay = 5 } = {}) {
  for (let i = 0; i < tries; i++) {
    if (await check()) return;
    await new Promise(resolve => setTimeout(resolve, delay));
  }
  assert.fail('Timed out waiting for ' + label);
}

// ---------------------------------------------------------------- seeded randomness

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function seededRandom(seed) {
  const next = mulberry32(seed);
  const rng = {
    seed, next,
    int: (low, high) => low + Math.floor(next() * (high - low + 1)),
    bool: (p = 0.5) => next() < p,
    pick: list => list[Math.floor(next() * list.length)],
    shuffle: list => { const copy = [...list]; for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; } return copy; },
    text: (words = rng.int(1, 12)) => Array.from({ length: words }, () => rng.pick(WORDS)).join(' '),
    // Random findings list; category is one of the nine model categories or omitted.
    findings: (max = 8) => Array.from({ length: rng.int(0, max) }, (_, i) =>
      finding(rng.bool(0.15) ? undefined : rng.pick(MODEL_CATEGORIES), `T${i} ${rng.text(rng.int(1, 6))}`, rng.text(rng.int(1, 40)), { question: `Q${i} ${rng.text(3)}?` }))
  };
  return rng;
}
const WORDS = ['claim', 'source', 'wording', 'evidence', 'argues', 'because', 'never', 'always', 'some', 'many', 'the', 'a', 'of', 'not', '42', '3.5%', 'but', 'however'];

// Runs fn(rng, seed) for `iterations` seeds. A failure is rethrown with the seed so it can be replayed:
//   PANEL_SEED=<seed> PANEL_ITERATIONS=1 node --test <file>
export async function runProperty(name, fn, { iterations = Number(process.env.PANEL_ITERATIONS) || 100, seed = process.env.PANEL_SEED ? Number(process.env.PANEL_SEED) : 20240601 } = {}) {
  for (let i = 0; i < iterations; i++) {
    const current = seed + i;
    try {
      await fn(seededRandom(current), current);
    } catch (error) {
      const wrapped = new Error(`${name} failed at iteration ${i} with seed ${current} (replay with PANEL_SEED=${current} PANEL_ITERATIONS=1): ${error?.message ?? error}`);
      wrapped.cause = error;
      wrapped.seed = current;
      throw wrapped;
    }
  }
}

// ---------------------------------------------------------------- data builders

// Same shape the server returns. A null or undefined category leaves the key out.
export function finding(category, title = 'A finding', detail = 'Detail text.', extras = {}) {
  return {
    ...(category != null && { category }),
    title,
    detail,
    question: 'Why?',
    evidence: [{ quote: 'argues one side', page: null }],
    ...extras
  };
}

// A valid Cache_Entry for the harness page. positions: { Biases, Fallacies, 'Other points' } (1-based).
export async function entryWith(findings, positions = {}, extras = {}) {
  const { turns = [], detected = 'opinion', selectedSection, draftQuestion = '', windowId = WINDOW_ID, tabId = TAB_ID, url = PAGE_URL, pageText = PAGE_TEXT } = extras;
  const print = await fingerprint(compact(pageText), originPath(url));
  return makeEntry({ windowId, tabId, findings, turns, detected, fingerprint: print, url,
    viewState: { ...(selectedSection && { selectedSection }), positions, draftQuestion } });
}

// ---------------------------------------------------------------- environment

function installGlobals(storage, options) {
  const { windowId = WINDOW_ID, tabId = TAB_ID, url = PAGE_URL, title = TITLE, pageText = PAGE_TEXT, resizeObserver = false } = options;
  const doc = makeDocument();
  const root = parseHtml(readFileSync(HTML_PATH, 'utf8'), doc);
  doc.documentElement = root.querySelector('html') ?? root;
  doc.body = root.querySelector('body') ?? doc.documentElement;
  doc.activeElement = doc.body;
  globalThis.document = doc;

  const activated = [];
  const sets = [];
  const frames = [];
  const executeScript = options.executeScript ?? (async () => [{ documentId: 'doc-1', result: {
    kind: 'html', text: pageText, title, readable: true, newsArticle: false, signals: {} } }]);
  globalThis.chrome = {
    windows: { getCurrent: async () => ({ id: windowId }) },
    tabs: {
      query: async () => [{ id: tabId, windowId, url, title, active: true }],
      onActivated: { addListener: fn => activated.push(fn) },
      onUpdated: { addListener() {} }
    },
    runtime: { onMessage: { addListener() {} } },
    scripting: { executeScript, insertCSS: async () => {} },
    storage: { session: {
      get: async name => (name === null ? { ...storage } : { [name]: storage[name] }),
      set: async items => { sets.push(JSON.parse(JSON.stringify(items))); Object.assign(storage, items); },
      remove: async names => { for (const name of [].concat(names)) delete storage[name]; }
    } }
  };
  globalThis.requestAnimationFrame = fn => frames.push(fn);
  const observers = [];
  if (resizeObserver) {
    globalThis.ResizeObserver = class { constructor(fn) { this.fn = fn; this.targets = []; observers.push(this); } observe(t) { this.targets.push(t); } unobserve() {} disconnect() {} };
  } else {
    delete globalThis.ResizeObserver;
  }

  const $ = id => doc.getElementById(id);
  return {
    $, document: doc, storage, sets, observers,
    ids: markupIds(),
    has: id => !!(doc.documentElement.querySelector('#' + id) ?? doc.detached.get(id)),
    // Focus spy: every focus() call in order, the last call, and the element that holds focus.
    focus: { get log() { return doc.focusLog; }, get last() { return doc.focusLog.at(-1) ?? null; }, get active() { return doc.activeElement; }, reset() { doc.focusLog.length = 0; } },
    listeners: { activated },
    windowId, tabId,
    cacheKey: cacheKey(windowId, tabId),
    // Runs queued requestAnimationFrame callbacks (callbacks queued while running wait for the next call).
    flushFrames() { const run = frames.splice(0); run.forEach(fn => fn(0)); return run.length; }
  };
}

let loads = 0;
// storage: the object backing chrome.storage.session (put a Cache_Entry under cacheKey(WINDOW_ID, TAB_ID)).
// options.wait: 'auto' (default: 'restore' when storage holds an entry for the tab, else 'idle'),
//   'restore' (status reads STATUS), 'idle' (loading dialog closed after the first read), or 'none'.
// Other options: windowId, tabId, url, title, pageText, executeScript, resizeObserver, panelUrl.
export async function loadPanel(storage = {}, options = {}) {
  const env = installGlobals(storage, options);
  const { wait = 'auto', panelUrl = './src/panel.js' } = options;
  const mode = wait === 'auto' ? (env.cacheKey in storage ? 'restore' : 'idle') : wait;
  await import(`${panelUrl}?harness=${++loads}`);
  env.waitRestore = () => until(() => env.$('status').textContent === STATUS, 'cached analysis restore');
  env.waitIdle = async () => {
    await until(() => env.document.closeCalls.length >= 1 && !env.$('loading').open, 'the first read to finish');
    await new Promise(resolve => setTimeout(resolve, 0));
  };
  // Simulates switching back to the tab: clears the status, fires onActivated, waits for the restore.
  env.activate = async (entry, waitFor = 'restore') => {
    if (entry) storage[env.cacheKey] = entry;
    env.$('status').textContent = '';
    for (const fn of env.listeners.activated) fn({ windowId: env.windowId });
    if (waitFor === 'restore') await env.waitRestore();
    else if (waitFor === 'idle') await env.waitIdle();
  };
  if (mode === 'restore') await env.waitRestore();
  else if (mode === 'idle') await env.waitIdle();
  return env;
}
