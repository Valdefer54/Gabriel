// Uber_Renderer tests (unit + Property 8). Minimal fake DOM, no jsdom.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));

class El {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.children = [];
    this.attrs = {};
    this.listeners = {};
    this.className = '';
    this._text = '';
    const self = this;
    this.classList = {
      contains: (c) => self.className.split(/\s+/).includes(c),
    };
  }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  appendChild(c) { this.children.push(c); return c; }
  append(...cs) { cs.forEach((c) => this.children.push(c)); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k) { return k in this.attrs; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  click() { (this.listeners.click || []).forEach((fn) => fn({ type: 'click', target: this })); }
  all() { return this.children.flatMap((c) => [c, ...c.all()]); }
  querySelectorAll(sel) {
    if (sel[0] === '.') return this.all().filter((e) => e.classList.contains(sel.slice(1)));
    return this.all().filter((e) => e.tagName === sel.toUpperCase());
  }
}
const document = {
  createElement: (t) => new El(t),
  createElementNS: (_ns, t) => new El(t),
};
const location = { href: 'about:blank' };
let fetchCalls = 0;
const fetchStub = () => { fetchCalls += 1; return Promise.reject(new Error('network is off')); };
const sandbox = { window: {}, document, location, fetch: fetchStub };
vm.createContext(sandbox);
const rendererSrc = readFileSync(join(here, 'renderer-uber.js'), 'utf8');
for (const [file, src] of [
  ['quote-verifier.js', readFileSync(join(here, 'quote-verifier.js'), 'utf8')],
  ['fixtures.js', readFileSync(join(here, 'fixtures.js'), 'utf8')],
  ['simulator.js', readFileSync(join(here, 'simulator.js'), 'utf8')],
  ['renderer-uber.js', rendererSrc],
]) vm.runInContext(src, sandbox, { filename: file });
const G = sandbox.window.Gabriel;
const fixture = G.fixtures.find((f) => f.id === 'uber-terms');
const renderer = G.renderers.uber;

function makeHelpers(calls) {
  return {
    make(tag, cls, text) {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    },
    plainButton(cls, text, onClick) {
      const b = document.createElement('button');
      b.className = cls;
      b.textContent = text;
      if (onClick) b.addEventListener('click', onClick);
      return b;
    },
    getUnits: (f) => f.pages,
    gotoPage: (p) => calls.push(p),
  };
}

test('renders root, header wordmark, nav and pager', () => {
  const out = renderer.render(fixture, makeHelpers([]));
  assert.ok(out.node.classList.contains('gbu-page'));
  const header = out.node.querySelectorAll('.gbu-header');
  assert.equal(header.length, 1);
  assert.equal(out.node.querySelectorAll('.gbu-wordmark')[0].textContent, 'Uber');
  const nav = out.node.querySelectorAll('nav').find((n) => n.getAttribute('aria-label') === 'Secciones');
  assert.ok(nav);
  assert.equal(out.pager.prev.textContent, 'Anterior');
  assert.equal(out.pager.next.textContent, 'Siguiente');
});

test('shares one body element across pages 1 and 4', () => {
  const out = renderer.render(fixture, makeHelpers([]));
  assert.ok(out.texts[1]);
  assert.equal(out.texts[1], out.texts[4]);
});

test('clicking a TOC button calls gotoPage with its page id', () => {
  const calls = [];
  const out = renderer.render(fixture, makeHelpers(calls));
  const buttons = out.node.querySelectorAll('.gbu-toc-item');
  const toc = fixture.meta.toc;
  assert.equal(buttons.length, toc.length);
  buttons[buttons.length - 1].click();
  buttons[0].click();
  assert.deepEqual(calls, [toc[toc.length - 1].page, toc[0].page]);
  assert.equal(buttons[0].getAttribute('aria-current'), 'true');
});

test('no img, no network strings, no innerHTML', () => {
  const out = renderer.render(fixture, makeHelpers([]));
  assert.equal(out.node.querySelectorAll('img').length, 0);
  const code = rendererSrc.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(code, /https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
  assert.doesNotMatch(code, /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|import\()/);
  assert.doesNotMatch(code, /innerHTML|insertAdjacentHTML/);
});

test('css has no remote url()', () => {
  const css = readFileSync(join(here, '..', 'css', 'renderer-uber.css'), 'utf8');
  assert.doesNotMatch(css, /url\(\s*['"]?\s*(https?:)?\/\//i);
  assert.doesNotMatch(css, /@import/);
});

// Feature: landing-realistic-lab, Property 8: table-of-contents entries match Uber_Fixture page count
test('Property 8: TOC button count equals fixture page count', () => {
  let seed = 20260315;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 150; i++) {
    const n = 1 + Math.floor(rnd() * 12);
    const f = JSON.parse(JSON.stringify(fixture));
    f.pages = Array.from({ length: n }, (_, k) => ({ page: k + 1, label: `Sección ${k + 1}`, text: `Texto ${k + 1}` }));
    f.meta.toc = f.pages.map((p) => ({ page: p.page, label: p.label }));
    const out = renderer.render(f, makeHelpers([]));
    const count = out.node.querySelectorAll('.gbu-toc-item').length;
    assert.equal(count, n, `iteration ${i}`);
    assert.equal(count, f.pages.length);
  }
});

// Task 26.2: Site_Chrome presence (Req 5.10, 5.15, 5.16) and Property 14.
const CHROME_UBER = [
  'gbu-topbar', 'gbu-nav', 'gbu-signin', 'gbu-signup', 'gbu-locale', 'gbu-breadcrumb',
  'gbu-toc', 'gbu-article', 'gbu-footer', 'gbu-footer-col', 'gbu-cookie'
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
  const out = renderer.render(fixture, makeHelpers([]));
  for (const cls of CHROME_UBER) assert.ok(out.node.querySelectorAll('.' + cls).length >= 1, cls);
});

test('css: top bar and table of contents stick to the top, cookie banner to the bottom', () => {
  const css = readFileSync(join(here, '..', 'css', 'renderer-uber.css'), 'utf8');
  assert.ok(stickyRule(css, 'gbu-topbar', 'top'), 'gbu-topbar');
  assert.ok(stickyRule(css, 'gbu-toc', 'top'), 'gbu-toc');
  assert.ok(stickyRule(css, 'gbu-cookie', 'bottom'), 'gbu-cookie');
});

// Feature: landing-realistic-lab, Property 14: Highlight targets are main-content only
test('Property 14: every texts node is inside the article and none inside chrome', () => {
  const out = renderer.render(fixture, makeHelpers([]));
  const chromeClasses = ['gbu-topbar', 'gbu-breadcrumb', 'gbu-toc', 'gbu-footer', 'gbu-cookie'];
  const nodes = Object.values(out.texts);
  assert.ok(nodes.length > 0);
  for (const node of nodes) {
    const p = pathTo(out.node, node);
    assert.ok(p, 'texts node is part of the output');
    assert.ok(p.some((n) => n.classList.contains('gbu-article')), 'inside gbu-article');
    for (const n of p) for (const c of chromeClasses) assert.ok(!n.classList.contains(c), 'inside chrome ' + c);
  }
});

// Task 26.3: Site_Chrome is inert (Req 5.5, 5.6, 5.12, 5.13) and ships no assets (Req 11.10).
function renderWithRealChrome() {
  const real = G.simulator.chrome;
  const controls = [];
  const chrome = { inert: (el) => { controls.push(el); return real.inert(el); }, icon: real.icon };
  const out = renderer.render(fixture, { ...makeHelpers([]), chrome });
  return { out, controls };
}

test('chrome elements have no href, src or form owner', () => {
  const { out, controls } = renderWithRealChrome();
  assert.ok(controls.length > 0);
  for (const el of [out.node, ...out.node.all()]) {
    const tag = el.tagName.toLowerCase();
    assert.ok(!['a', 'img', 'form', 'input', 'select', 'textarea', 'iframe'].includes(tag), tag);
    for (const attr of ['href', 'src', 'form', 'action', 'xlink:href']) assert.ok(!el.hasAttribute(attr), tag + ' has ' + attr);
  }
  for (const el of controls) assert.equal(el.tagName === 'BUTTON' ? el.type : 'button', 'button');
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
  const css = readFileSync(join(here, '..', 'css', 'renderer-uber.css'), 'utf8');
  for (const [name, rawText] of [['renderer-uber.js', rendererSrc], ['renderer-uber.css', css]]) {
    const text = rawText.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const bad of ['<img', 'url(', '@font-face', 'fetch(', 'XMLHttpRequest']) assert.ok(!text.includes(bad), name + ' contains ' + bad);
    const withoutSvgNs = text.replace('http://www.w3.org/2000/svg', '');
    assert.doesNotMatch(withoutSvgNs, /https?:\/\/|(^|[^:\w])\/\/[a-z0-9-]+\.[a-z]{2,}|\b[a-z0-9-]+\.(com|net|org|io|co|edu|gov|app|dev)\b/i, name + ' has a remote host');
  }
});
