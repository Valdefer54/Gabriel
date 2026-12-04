// Mock_Panel markup order (Requirement 11.8): after the Simulator finishes an analysis, the
// rendered Mock_Panel DOM holds the three carousel section labels in the order
// Possible fallacies, Possible biases, Other points. Uses the real panel.js and simulator.js
// in a node:vm sandbox with a small fake DOM; reduced motion skips the loading animation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const EXPECTED = ['Possible fallacies', 'Possible biases', 'Other points'];

class FakeNode {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.attributes = {};
    this.childNodes = [];
    this.listeners = {};
    this.parentNode = null;
    this.className = '';
    this.hidden = false;
    this.disabled = false;
    this.id = '';
    this._text = '';
  }
  get textContent() { return this._text + this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v) { this.childNodes.forEach((c) => { c.parentNode = null; }); this.childNodes = []; this._text = String(v); }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  removeAttribute(k) { delete this.attributes[k]; }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  appendChild(c) { c.parentNode = this; this.childNodes.push(c); return c; }
  append(...cs) {
    cs.forEach((c) => this.appendChild(typeof c === 'string' ? Object.assign(new FakeNode('#text'), { _text: c }) : c));
  }
  replaceWith(n) {
    const p = this.parentNode;
    if (!p) return;
    p.childNodes[p.childNodes.indexOf(this)] = n;
    n.parentNode = p;
    this.parentNode = null;
  }
  focus() {}
  scrollIntoView() {}
  hasClass(name) { return String(this.className).split(/\s+/).includes(name); }
  matchesClass(name) { return this.hasClass(name); }
  matches(sel) { return sel.startsWith('.') ? this.hasClass(sel.slice(1)) : this.tagName === sel.toUpperCase(); }
  querySelectorAll(sel) {
    const out = [];
    const walk = (n) => n.childNodes.forEach((c) => { if (c.matches && c.matches(sel)) out.push(c); walk(c); });
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

function makeLab() {
  const document = {
    activeElement: null,
    createElement: (t) => new FakeNode(t),
    createElementNS: (_ns, t) => new FakeNode(t),
    createTextNode: (t) => Object.assign(new FakeNode('#text'), { _text: String(t) }),
    getElementById: () => null
  };
  const win = { matchMedia: () => ({ matches: true }) };
  const ctx = vm.createContext({ window: win, document });
  for (const file of [
    'quote-verifier.js', 'fixtures.js', 'panel.js',
    'renderer-atlantic.js', 'renderer-x.js', 'renderer-uber.js', 'simulator.js'
  ]) {
    vm.runInContext(readFileSync(join(here, file), 'utf8'), ctx, { filename: file });
  }
  const g = win.Gabriel;
  const rootEl = new FakeNode('div');
  g.simulator.init(rootEl);
  return { g, rootEl };
}

// The label text is the second child of each carousel heading (glyph, label, count).
function carouselLabels(rootEl) {
  return rootEl.querySelectorAll('.carousel-label').map((h) => h.childNodes[1].textContent);
}

test('Mock_Panel renders the carousel labels in the order fallacies, biases, other for every fixture', () => {
  const { g, rootEl } = makeLab();
  const ids = g.fixtures.map((f) => f.id);
  assert.ok(ids.length > 0);
  for (const id of ids) {
    rootEl.querySelectorAll('.gb-selector-option')
      .find((b) => b.getAttribute('data-fixture') === id)
      .listeners.click[0]();
    assert.ok(rootEl.querySelector('.gb-panel'), `${id}: panel is rendered`);
    rootEl.querySelector('.gb-start').listeners.click[0]();
    assert.deepEqual(carouselLabels(rootEl), EXPECTED, id);
  }
});

test('panel.js SECTION_DISPLAY lists the labels in the same order', () => {
  const { g } = makeLab();
  assert.deepEqual([...g.panel.SECTION_DISPLAY.map((s) => s.label)], EXPECTED);
});
