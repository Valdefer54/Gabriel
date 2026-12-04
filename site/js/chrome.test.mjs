import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));

// Minimal fake DOM: enough for chrome.inert and chrome.icon.
class FakeElement {
  constructor(tag, ns) {
    this.tagName = ns ? String(tag) : String(tag).toUpperCase();
    this.namespaceURI = ns || 'http://www.w3.org/1999/xhtml';
    this.attributes = {};
    this.childNodes = [];
    this.parentNode = null;
    this.listeners = {};
  }
  get form() {
    for (let n = this.parentNode; n; n = n.parentNode) if (n.tagName === 'FORM') return n;
    return null;
  }
  get type() { return this.attributes.type; }
  set type(v) { this.attributes.type = String(v); }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  hasAttribute(k) { return k in this.attributes; }
  appendChild(c) { c.parentNode = this; this.childNodes.push(c); return c; }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  click() {
    // Default action (navigation) only happens if no handler prevents it.
    let prevented = false;
    const e = { type: 'click', preventDefault() { prevented = true; } };
    (this.listeners.click || []).forEach((fn) => fn(e));
    if (!prevented && this.attributes.href) sandbox.location.href = this.attributes.href;
  }
}

let fetchCalls = 0;
const sandbox = {
  window: {},
  document: {
    createElement: (t) => new FakeElement(t),
    createElementNS: (ns, t) => new FakeElement(t, ns)
  },
  location: { href: 'https://example.test/lab' },
  fetch: () => { fetchCalls += 1; return Promise.resolve({}); }
};
vm.createContext(sandbox);
vm.runInContext(readFileSync(join(here, 'simulator.js'), 'utf8'), sandbox, { filename: 'simulator.js' });
const chrome = sandbox.window.Gabriel.simulator.chrome;

function walk(node, fn) {
  fn(node);
  node.childNodes.forEach((c) => walk(c, fn));
}

test('inert button has type=button, no href, no form owner', () => {
  const b = sandbox.document.createElement('button');
  assert.equal(chrome.inert(b), b);
  assert.equal(b.type, 'button');
  assert.equal(b.hasAttribute('href'), false);
  assert.equal(b.hasAttribute('formaction'), false);
  assert.equal(b.form, null);
});

test('inert button click leaves location unchanged and never calls fetch', () => {
  const before = sandbox.location.href;
  fetchCalls = 0;
  const b = chrome.inert(sandbox.document.createElement('button'));
  b.click();
  assert.equal(sandbox.location.href, before);
  assert.equal(fetchCalls, 0);
});

test('inert non-button gets no href and a click does not navigate', () => {
  const before = sandbox.location.href;
  fetchCalls = 0;
  const d = chrome.inert(sandbox.document.createElement('div'));
  assert.equal(d.hasAttribute('href'), false);
  assert.equal(d.form, null);
  d.click();
  assert.equal(sandbox.location.href, before);
  assert.equal(fetchCalls, 0);
});

test('inert tolerates a missing element', () => {
  assert.equal(chrome.inert(null), null);
});

test('icon returns an svg with aria-hidden=true and no image or href', () => {
  for (const name of ['search', 'home', 'bell', 'mail', 'user', 'play', 'share', 'heart', 'repost', 'reply', 'chart', 'globe', 'menu']) {
    const svg = chrome.icon(name);
    assert.equal(svg.tagName, 'svg');
    assert.equal(svg.getAttribute('aria-hidden'), 'true');
    assert.ok(svg.childNodes.length > 0, name + ' has paths');
    walk(svg, (n) => {
      assert.notEqual(n.tagName.toLowerCase(), 'image');
      assert.equal(n.hasAttribute('href'), false);
      assert.equal(n.hasAttribute('xlink:href'), false);
    });
  }
});

test('icon with an unknown name still returns a decorative empty svg', () => {
  const svg = chrome.icon('nope');
  assert.equal(svg.tagName, 'svg');
  assert.equal(svg.getAttribute('aria-hidden'), 'true');
  assert.equal(svg.childNodes.length, 0);
});
