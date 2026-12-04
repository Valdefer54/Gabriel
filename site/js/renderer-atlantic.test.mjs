// Atlantic_Renderer unit tests (Requirements 5.1, 5.2, 5.5, 5.6).
// No jsdom: a minimal fake DOM, scripts loaded in a node:vm sandbox.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(here, p), 'utf8');

class FakeElement {
  constructor(tag, ns) {
    this.tagName = String(tag).toLowerCase();
    this.namespaceURI = ns || null;
    this.children = [];
    this.attributes = {};
    this.listeners = {};
    this._text = '';
    this.className = '';
    this.type = '';
    const self = this;
    this.classList = {
      contains: (c) => self.className.split(/\s+/).includes(c),
      add: (c) => { if (!self.classList.contains(c)) self.className = (self.className + ' ' + c).trim(); },
    };
  }
  append(...nodes) {
    for (const n of nodes) {
      if (typeof n === 'string') {
        this._text += n;
      } else {
        this.children.push(n);
      }
    }
  }
  appendChild(n) { this.append(n); return n; }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  hasAttribute(k) { return k in this.attributes; }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  descendants() {
    const out = [];
    for (const c of this.children) { out.push(c, ...c.descendants()); }
    return out;
  }
  hasClass(c) { return this.classList.contains(c); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  querySelectorAll(sel) {
    const cls = sel.startsWith('.') ? sel.slice(1) : null;
    return this.descendants().filter((n) => (cls ? n.hasClass(cls) : n.tagName === sel));
  }
}

const created = [];
const document = {
  createElement(tag) { const e = new FakeElement(tag); created.push(e); return e; },
  createElementNS(ns, tag) { const e = new FakeElement(tag, ns); created.push(e); return e; },
};

const location = { href: 'about:blank' };
let fetchCalls = 0;
const fetchStub = () => { fetchCalls += 1; return Promise.reject(new Error('network is off')); };
const sandbox = { window: {}, document, location, fetch: fetchStub };
vm.createContext(sandbox);
for (const file of ['quote-verifier.js', 'fixtures.js', 'simulator.js', 'renderer-atlantic.js']) {
  vm.runInContext(read(file), sandbox, { filename: file });
}
const G = sandbox.window.Gabriel;
const fixture = G.fixtures.find((f) => f.id === 'atlantic');

function make(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}
function plainButton(className, text, onClick) {
  const b = make('button', className, text);
  b.type = 'button';
  if (onClick) b.onclick = onClick;
  return b;
}
function getUnits(fx) {
  return (fx.pages || []).map((p) => ({ id: p.page, label: 'Page ' + p.page, text: p.text, kind: 'page' }));
}

const before = created.length;
const result = G.renderers.atlantic.render(fixture, { make, plainButton, getUnits });
const root = result.node;
const made = created.slice(before);
const meta = fixture.meta || {};

test('fixture is paginated with at least two pages', () => {
  assert.ok(fixture.pages.length >= 2);
});

test('root has class gba-page', () => {
  assert.ok(root.hasClass('gba-page'));
});

test('masthead shows the wordmark', () => {
  const masthead = root.querySelector('.gba-masthead');
  assert.ok(masthead);
  assert.equal(masthead.querySelector('.gba-wordmark').textContent, 'The Atlantic');
});

test('section label, headline and byline come from the fixture meta', () => {
  const section = root.querySelector('.gba-section');
  assert.ok(section && section.textContent.length > 0);
  if (meta.section) assert.equal(section.textContent, meta.section);
  const headline = root.querySelector('.gba-headline');
  assert.ok(headline && headline.textContent.length > 0);
  assert.equal(headline.textContent, meta.headline || fixture.title);
  const byline = root.querySelector('.gba-byline');
  assert.ok(byline, 'byline present');
  if (meta.byline) assert.ok(byline.textContent.includes(meta.byline));
});

test('hero element contains an svg', () => {
  const hero = root.querySelector('.gba-hero');
  assert.ok(hero);
  assert.ok(hero.querySelectorAll('svg').length >= 1);
});

test('listen module is present', () => {
  const listen = root.querySelector('.gba-listen');
  assert.ok(listen);
  assert.ok(listen.querySelector('.gba-listen-label').textContent.length > 0);
});

test('every page shares one body element', () => {
  const ids = Object.keys(result.texts);
  assert.equal(ids.length, fixture.pages.length);
  assert.ok(result.texts[1]);
  assert.strictEqual(result.texts[1], result.texts[2]);
  assert.ok(result.texts[1].hasClass('gba-body'));
});

test('pager exposes prev, next and status elements inside the page', () => {
  const { prev, next, status } = result.pager;
  assert.ok(prev && next && status);
  assert.equal(prev.tagName, 'button');
  assert.equal(next.tagName, 'button');
  assert.equal(prev.type, 'button');
  assert.equal(next.type, 'button');
  const inside = root.descendants();
  for (const el of [prev, next, status]) assert.ok(inside.includes(el));
});

test('no <img> element is created', () => {
  assert.equal(made.filter((e) => e.tagName === 'img').length, 0);
  assert.equal(root.querySelectorAll('img').length, 0);
});

test('static source: no innerHTML and no network calls', () => {
  // Strip comments: the header comment mentions innerHTML to forbid it.
  const src = read('renderer-atlantic.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/innerHTML/.test(src), 'innerHTML');
  assert.ok(!/\bfetch\s*\(/.test(src), 'fetch');
  assert.ok(!/XMLHttpRequest/.test(src), 'XMLHttpRequest');
  assert.ok(!/\bsendBeacon\b|\bWebSocket\b|\bEventSource\b/.test(src), 'other network APIs');
  assert.ok(!/https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(src), 'http(s) URL other than the SVG namespace');
});

test('static css: no remote url() and no @import', () => {
  const css = read('../css/renderer-atlantic.css');
  assert.ok(!/url\(\s*['"]?\s*(https?:)?\/\//i.test(css), 'remote url()');
  assert.ok(!/@import/i.test(css), '@import');
});

// Task 26.2: Site_Chrome presence (Req 5.8, 5.15, 5.16) and Property 14.
const CHROME_ATLANTIC = [
  'gba-utility', 'gba-util-search', 'gba-util-signin', 'gba-subscribe', 'gba-masthead',
  'gba-nav', 'gba-layout', 'gba-article', 'gba-sidebar', 'gba-sidebar-item',
  'gba-player', 'gba-footer', 'gba-footer-col', 'gba-consent'
];

function pathTo(from, target) {
  if (from === target) return [from];
  for (const c of from.children) {
    const p = pathTo(c, target);
    if (p) return [from, ...p];
  }
  return null;
}

function stickyRule(css, cls, edge) {
  const re = new RegExp('\\.' + cls + '\\s*\\{([^}]*)\\}', 'g');
  let m;
  while ((m = re.exec(css))) {
    if (/position:\s*sticky/.test(m[1]) && new RegExp('(^|[;\\s])' + edge + ':').test(m[1])) return true;
  }
  return false;
}

test('every Site_Chrome class is present', () => {
  for (const cls of CHROME_ATLANTIC) assert.ok(root.querySelectorAll('.' + cls).length >= 1, cls);
});

test('css: utility bar and masthead stick to the top, player to the bottom', () => {
  const css = read('../css/renderer-atlantic.css');
  assert.ok(stickyRule(css, 'gba-utility', 'top'), 'gba-utility');
  assert.ok(stickyRule(css, 'gba-masthead', 'top'), 'gba-masthead');
  assert.ok(stickyRule(css, 'gba-player', 'bottom'), 'gba-player');
});

// Feature: landing-realistic-lab, Property 14: Highlight targets are main-content only
test('Property 14: every texts node is inside the article and none inside chrome', () => {
  const chromeClasses = ['gba-utility', 'gba-masthead', 'gba-sidebar', 'gba-player', 'gba-footer', 'gba-consent'];
  const nodes = Object.values(result.texts);
  assert.ok(nodes.length > 0);
  for (const node of nodes) {
    const p = pathTo(root, node);
    assert.ok(p, 'texts node is part of the output');
    assert.ok(p.some((n) => n.hasClass('gba-article')), 'inside gba-article');
    for (const n of p) for (const c of chromeClasses) assert.ok(!n.hasClass(c), 'inside chrome ' + c);
  }
});

// Task 26.3: Site_Chrome is inert (Req 5.5, 5.6, 5.12, 5.13) and ships no assets (Req 11.10).
function renderWithRealChrome() {
  const real = G.simulator.chrome;
  const controls = [];
  // The fake DOM lowercases tagName, a browser reports BUTTON; real.inert compares against BUTTON.
  const chrome = {
    inert: (el) => {
      controls.push(el);
      const tag = el.tagName;
      el.tagName = tag.toUpperCase();
      try { return real.inert(el); } finally { el.tagName = tag; }
    },
    icon: real.icon
  };
  const out = G.renderers.atlantic.render(fixture, { make, plainButton, getUnits, chrome });
  return { out, controls };
}

test('chrome elements have no href, src or form owner', () => {
  const { out, controls } = renderWithRealChrome();
  assert.ok(controls.length > 0);
  for (const el of [out.node, ...out.node.descendants()]) {
    assert.ok(!['a', 'img', 'form', 'input', 'select', 'textarea', 'iframe'].includes(el.tagName), el.tagName);
    for (const attr of ['href', 'src', 'form', 'action', 'xlink:href']) assert.ok(!el.hasAttribute(attr), el.tagName + ' has ' + attr);
  }
  for (const el of controls) assert.equal(el.tagName === 'button' ? el.type : 'button', 'button');
});

test('clicking each chrome control keeps location and makes no request', () => {
  const { controls } = renderWithRealChrome();
  const startHref = location.href;
  const startFetch = fetchCalls;
  for (const el of controls) {
    const event = { type: 'click', defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    (el.listeners.click || []).forEach((fn) => fn(event));
    assert.ok(event.defaultPrevented, 'click is prevented on ' + el.className);
  }
  assert.equal(location.href, startHref);
  assert.equal(fetchCalls - startFetch, 0);
});

test('JS and CSS contain no image, font, request or remote host strings', () => {
  for (const name of ['renderer-atlantic.js', '../css/renderer-atlantic.css']) {
    const text = read(name).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const bad of ['<img', 'url(', '@font-face', 'fetch(', 'XMLHttpRequest']) assert.ok(!text.includes(bad), name + ' contains ' + bad);
    const withoutSvgNs = text.replace('http://www.w3.org/2000/svg', '');
    assert.doesNotMatch(withoutSvgNs, /https?:\/\/|(^|[^:\w])\/\/[a-z0-9-]+\.[a-z]{2,}|\b[a-z0-9-]+\.(com|net|org|io|co|edu|gov|app|dev)\b/i, name + ' has a remote host');
  }
});
