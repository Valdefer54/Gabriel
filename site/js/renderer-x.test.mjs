import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const siteDir = path.join(here, '..');

// Minimal fake DOM.
class FakeElement {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.attributes = {};
    this.listeners = {};
    this.childNodes = [];
    this._text = '';
    const self = this;
    this.classList = {
      add(...c) { const s = new Set(self._classes()); c.forEach((x) => s.add(x)); self.attributes.class = [...s].join(' '); },
      contains(c) { return self._classes().includes(c); }
    };
  }
  _classes() { return (this.attributes.class || '').split(/\s+/).filter(Boolean); }
  get className() { return this.attributes.class || ''; }
  set className(v) { this.attributes.class = String(v); }
  get children() { return this.childNodes; }
  set textContent(v) { this.childNodes = []; this._text = String(v); }
  get textContent() { return this._text + this.childNodes.map((c) => c.textContent).join(''); }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  hasAttribute(k) { return k in this.attributes; }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  appendChild(c) { this.childNodes.push(c); return c; }
  append(...cs) { cs.forEach((c) => this.appendChild(typeof c === 'string' ? Object.assign(new FakeElement('#text'), { _text: c }) : c)); }
  querySelectorAll(sel) {
    const cls = sel.replace(/^\./, '');
    const out = [];
    const walk = (n) => n.childNodes.forEach((c) => { if (c._classes().includes(cls)) out.push(c); walk(c); });
    walk(this);
    return out;
  }
}

const document = {
  createElement: (t) => new FakeElement(t),
  createElementNS: (_ns, t) => new FakeElement(t)
};
const window = {};
const location = { href: 'about:blank' };
let fetchCalls = 0;
const fetchStub = () => { fetchCalls += 1; return Promise.reject(new Error('network is off')); };
const ctx = vm.createContext({ window, document, location, fetch: fetchStub, globalThis: undefined });

function load(file) {
  const src = fs.readFileSync(path.join(siteDir, 'js', file), 'utf8');
  vm.runInContext(src, ctx, { filename: file });
  return src;
}
load('quote-verifier.js');
load('fixtures.js');
load('simulator.js');
const rendererSrc = load('renderer-x.js');

const G = window.Gabriel;
const xFixture = G.fixtures.find((f) => f.renderer === 'x');

function make(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined && text !== null && text !== '') el.textContent = text;
  return el;
}
const helpers = { make, plainButton: () => make('button'), getUnits: () => [] };
const clone = (o) => JSON.parse(JSON.stringify(o));
const all = (node, cls) => node.querySelectorAll('.' + cls);

test('x renderer: page root, avatar, handle and counts', () => {
  assert.ok(xFixture, 'x fixture exists');
  const out = G.renderers.x.render(xFixture, helpers);
  assert.ok(out.node._classes().includes('gbx-page'));
  const avatars = all(out.node, 'gbx-avatar');
  assert.ok(avatars.length >= 1);
  assert.notEqual(avatars[0].tagName, 'IMG');
  assert.equal(all(out.node, 'img').length, 0);
  const text = out.node.textContent;
  if (xFixture.meta.handle) assert.ok(text.includes(xFixture.meta.handle));
  const counts = xFixture.meta.counts || {};
  assert.ok(Object.keys(counts).length > 0);
  assert.ok(all(out.node, 'gbx-count').length > 0);
});

test('x renderer: texts holds every post index, pager undefined', () => {
  const out = G.renderers.x.render(xFixture, helpers);
  for (const p of xFixture.posts) {
    assert.ok(out.texts[p.index], 'texts[' + p.index + ']');
    assert.equal(out.texts[p.index].textContent, p.text);
  }
  assert.equal(out.pager, undefined);
});

test('x renderer: no network strings, no innerHTML, no remote css url()', () => {
  const code = rendererSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /innerHTML/);
  assert.doesNotMatch(code, /https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
  assert.doesNotMatch(code, /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|importScripts)\b/);
  assert.doesNotMatch(code, /new\s+Image\b|\.src\s*=/);
  const css = fs.readFileSync(path.join(siteDir, 'css', 'renderer-x.css'), 'utf8');
  assert.doesNotMatch(css, /url\(\s*['"]?(https?:)?\/\//i);
  assert.doesNotMatch(css, /@import/);
});

// Feature: landing-realistic-lab, Property 9: reply count matches fixture reply count
// Validates: Requirements 5
test('Property 9: reply count matches fixture reply count', () => {
  let seed = 0x9e3779b9;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 150; i++) {
    const f = clone(xFixture);
    const extra = Math.floor(rnd() * 13);
    const start = f.posts.length;
    for (let k = 0; k < extra; k++) {
      f.posts.push({
        index: start + k + 1,
        author: 'Invented ' + k + ' (@invented' + k + ')',
        text: 'Invented reply ' + Math.floor(rnd() * 1e6)
      });
    }
    const out = G.renderers.x.render(f, helpers);
    assert.equal(all(out.node, 'gbx-reply').length, f.posts.length - 1, 'iteration ' + i);
    assert.equal(Object.keys(out.texts).length, f.posts.length);
  }
});

// Task 26.2: Site_Chrome presence (Req 5.9, 5.15, 5.16) and Property 14.
const CHROME_X = [
  'gbx-rail', 'gbx-rail-nav', 'gbx-rail-item', 'gbx-rail-post', 'gbx-timeline',
  'gbx-aside', 'gbx-search', 'gbx-happening', 'gbx-trend', 'gbx-actions',
  'gbx-action-reply', 'gbx-action-repost', 'gbx-action-heart', 'gbx-action-chart',
  'gbx-action-share', 'gbx-signup', 'gbx-footer-links'
];

function pathTo(root, target) {
  if (root === target) return [root];
  for (const c of root.childNodes) {
    const p = pathTo(c, target);
    if (p) return [root, ...p];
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

test('x renderer: every Site_Chrome class is present', () => {
  const out = G.renderers.x.render(xFixture, helpers);
  for (const cls of CHROME_X) assert.ok(all(out.node, cls).length >= 1, cls);
  assert.equal(all(out.node, 'gbx-rail-item').length, 5);
});

test('x renderer css: rail, aside and top bar stick to the top, sign-up bar to the bottom', () => {
  const css = fs.readFileSync(path.join(siteDir, 'css', 'renderer-x.css'), 'utf8');
  for (const cls of ['gbx-topbar', 'gbx-rail', 'gbx-aside']) assert.ok(stickyRule(css, cls, 'top'), cls);
  assert.ok(stickyRule(css, 'gbx-signup', 'bottom'), 'gbx-signup');
});

// Feature: landing-realistic-lab, Property 14: Highlight targets are main-content only
test('Property 14: every texts node is inside the main region and none inside chrome', () => {
  const out = G.renderers.x.render(xFixture, helpers);
  const chromeClasses = ['gbx-rail', 'gbx-aside', 'gbx-signup', 'gbx-footer-links', 'gbx-topbar', 'gbx-actions', 'gbx-compose'];
  const nodes = Object.values(out.texts);
  assert.ok(nodes.length > 0);
  for (const node of nodes) {
    const p = pathTo(out.node, node);
    assert.ok(p, 'texts node is part of the output');
    assert.ok(p.some((n) => n._classes().includes('gbx-timeline')), 'inside gbx-timeline');
    for (const n of p) for (const c of chromeClasses) assert.ok(!n._classes().includes(c), 'inside chrome ' + c);
  }
});

// Task 26.3: Site_Chrome is inert (Req 5.5, 5.6, 5.12, 5.13) and ships no assets (Req 11.10).
function renderWithRealChrome() {
  const real = G.simulator.chrome;
  const controls = [];
  const chrome = { inert: (el) => { controls.push(el); return real.inert(el); }, icon: real.icon };
  const out = G.renderers.x.render(xFixture, { ...helpers, chrome });
  return { out, controls };
}
function allNodes(node) {
  return [node, ...node.childNodes.flatMap(allNodes)];
}

test('x renderer: chrome elements have no href, src or form owner', () => {
  const { out, controls } = renderWithRealChrome();
  assert.ok(controls.length > 0);
  for (const el of allNodes(out.node)) {
    const tag = el.tagName.toLowerCase();
    assert.ok(!['a', 'img', 'form', 'input', 'select', 'textarea', 'iframe'].includes(tag), tag);
    for (const attr of ['href', 'src', 'form', 'action', 'xlink:href']) assert.ok(!el.hasAttribute(attr), tag + ' has ' + attr);
  }
  for (const el of controls) assert.equal(el.tagName === 'BUTTON' ? el.type : 'button', 'button');
});

test('x renderer: clicking each chrome control keeps location and makes no request', () => {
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

test('x renderer: JS and CSS contain no image, font, request or remote host strings', () => {
  const css = fs.readFileSync(path.join(siteDir, 'css', 'renderer-x.css'), 'utf8');
  for (const [name, rawText] of [['renderer-x.js', rendererSrc], ['renderer-x.css', css]]) {
    const text = rawText.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const bad of ['<img', 'url(', '@font-face', 'fetch(', 'XMLHttpRequest']) assert.ok(!text.includes(bad), name + ' contains ' + bad);
    const withoutSvgNs = text.replace('http://www.w3.org/2000/svg', '');
    assert.doesNotMatch(withoutSvgNs, /https?:\/\/|(^|[^:\w])\/\/[a-z0-9-]+\.[a-z]{2,}|\b[a-z0-9-]+\.(com|net|org|io|co|edu|gov|app|dev)\b/i, name + ' has a remote host');
  }
});
