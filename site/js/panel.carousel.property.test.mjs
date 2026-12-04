// Feature: landing-realistic-lab, Properties 3, 5, 6, 7 for the Mock_Panel carousels.
// Seeded pseudo-random generation (no extra dependency); each property runs many cases.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

class FakeNode {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.attributes = {};
    this.childNodes = [];
    this.listeners = {};
    this.className = '';
    this.hidden = false;
    this.id = '';
    this._text = '';
  }
  set textContent(v) { this.childNodes = []; this._text = String(v); }
  get textContent() { return this._text + this.childNodes.map((c) => c.textContent).join(''); }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  removeAttribute(k) { delete this.attributes[k]; }
  append(...cs) {
    cs.forEach((c) => this.childNodes.push(typeof c === 'string' ? Object.assign(new FakeNode('#text'), { _text: c }) : c));
  }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  click() {
    if (this.disabled) return;
    (this.listeners.click || []).forEach((fn) => fn({ type: 'click', preventDefault() {} }));
  }
  focus() {}
  hasClass(name) { return this.className.split(/\s+/).includes(name); }
  matches(sel) {
    return sel.startsWith('.') ? this.hasClass(sel.slice(1)) : this.tagName === sel.toUpperCase();
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (n) => n.childNodes.forEach((c) => { if (c.matches && c.matches(sel)) out.push(c); walk(c); });
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

const sandbox = {
  window: {},
  document: { createElement: (t) => new FakeNode(t), createElementNS: (_ns, t) => new FakeNode(t) }
};
vm.createContext(sandbox);
vm.runInContext(readFileSync(join(here, 'panel.js'), 'utf8'), sandbox, { filename: 'panel.js' });
const P = sandbox.window.Gabriel.panel;

// Seeded PRNG (mulberry32).
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const int = (r, min, max) => min + Math.floor(r() * (max - min + 1));
const pick = (r, list) => list[int(r, 0, list.length - 1)];

const CATEGORIES = ['Possible fallacy', 'Possible bias', 'Opinion', 'Possible ragebait', 'Amount', 'Negation', undefined];
const KEYS = ['fallacies', 'biases', 'other'];
const RUNS = 200;

function genFindings(r, min = 0, max = 12) {
  const n = int(r, min, max);
  return Array.from({ length: n }, (_, i) => ({
    title: `Finding ${i}`,
    category: pick(r, CATEGORIES),
    explanation: `Explanation ${i}`,
    quotes: r() < 0.5 ? [{ quote: `quote ${i}`, page: 1, match: pick(r, ['unique', 'ambiguous']) }] : [],
    question: r() < 0.5 ? `Question ${i}?` : undefined
  }));
}

const sectionOf = (root, key) => root.querySelectorAll('.carousel').find((s) => s.id === 'carousel-' + key);

// Property 3
test('Property 3: ambiguous quotations never get a "Show passage on page" control', () => {
  // **Validates: Requirements 4.7**
  const r = rng(3);
  for (let i = 0; i < RUNS; i += 1) {
    const base = { quote: `quote ${int(r, 0, 1e6)}`, page: int(r, 1, 30), onShow() {} };
    if (r() < 0.5) delete base.page;
    if (r() < 0.5) base.label = `Post ${int(r, 1, 9)}`;
    const ambiguous = P.renderQuote({ ...base, match: 'ambiguous' });
    assert.equal(ambiguous.querySelectorAll('.quote-link').length, 0);
    const unique = P.renderQuote({ ...base, match: 'unique' });
    assert.equal(unique.querySelectorAll('.quote-link').length, 1);
  }
});

// Property 5
test('Property 5: carousel navigation always returns to the collapsed state', () => {
  // **Validates: Requirements 6.4**
  const r = rng(5);
  for (let i = 0; i < RUNS; i += 1) {
    const key = pick(r, KEYS);
    const total = int(r, 2, 6);
    const findings = genFindings(r, 0, 8).filter((f) => P.sectionKeyFor(f.category) !== key);
    const cat = { fallacies: 'Possible fallacy', biases: 'Possible bias', other: 'Amount' }[key];
    for (let k = 0; k < total; k += 1) findings.push({ title: `T${k}`, category: cat, explanation: 'x' });
    const root = P.renderCarousels({ findings });
    const section = sectionOf(root, key);
    const more = section.querySelector('.carousel-more');
    const steps = int(r, 1, 12);
    for (let s = 0; s < steps; s += 1) {
      if (r() < 0.6) more.click(); // toggle (may expand or collapse)
      if (more.getAttribute('aria-expanded') === 'false') more.click(); // ensure expanded
      assert.equal(more.textContent, 'Show less');
      section.querySelectorAll('.carousel-arrow')[r() < 0.5 ? 1 : 0].click();
      assert.equal(more.getAttribute('aria-expanded'), 'false');
      assert.equal(more.textContent, 'Show more');
      assert.ok(!section.hasClass('is-expanded'));
    }
  }
});

// Property 6
test('Property 6: carousel position wraps and stays in bounds', () => {
  // **Validates: Requirements 6.1, 6.3**
  const r = rng(6);
  for (let i = 0; i < RUNS; i += 1) {
    const length = int(r, 1, 40);
    const start = int(r, 1, length);
    let pos = start;
    for (let k = 0; k < length; k += 1) {
      pos = P.carouselReducer(pos, length, 'next');
      assert.ok(Number.isInteger(pos) && pos >= 1 && pos <= length);
    }
    assert.equal(pos, start);
    // previous also stays in bounds and inverts next
    const prev = P.carouselReducer(start, length, 'previous');
    assert.ok(Number.isInteger(prev) && prev >= 1 && prev <= length);
    assert.equal(P.carouselReducer(prev, length, 'next'), start);
  }
});

// Property 7
test('Property 7: non-empty sections expose a Show more toggle; empty ones an empty note', () => {
  // **Validates: Requirements 6.3, 6.7**
  const r = rng(7);
  for (let i = 0; i < RUNS; i += 1) {
    const findings = genFindings(r, 1, 12);
    const part = P.partitionFindings(findings);
    const root = P.renderCarousels({ findings });
    for (const key of KEYS) {
      const section = sectionOf(root, key);
      const more = section.querySelector('.carousel-more');
      assert.ok(more, 'toggle element present');
      if (part[key].length > 0) {
        assert.equal(more.hidden, false);
        assert.equal(section.querySelectorAll('.empty-note').length, 0);
        assert.equal(section.querySelectorAll('article').length, part[key].length);
        assert.equal(more.textContent, 'Show more');
        more.click();
        assert.equal(more.textContent, 'Show less');
        more.click();
        assert.equal(more.textContent, 'Show more');
      } else {
        assert.equal(section.querySelectorAll('.empty-note').length, 1);
        assert.equal(section.querySelectorAll('article').length, 0);
        assert.equal(more.hidden, true);
      }
    }
  }
});
