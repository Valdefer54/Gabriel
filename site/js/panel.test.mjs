// Unit tests for the stacked-carousel helpers and renderers in panel.js
// (Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.7). panel.js is a classic script, so it is
// loaded into a node:vm sandbox with a small fake DOM.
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

const document = {
  createElement: (t) => new FakeNode(t),
  createElementNS: (_ns, t) => new FakeNode(t)
};
const sandbox = { window: {}, document };
vm.createContext(sandbox);
vm.runInContext(readFileSync(join(here, 'panel.js'), 'utf8'), sandbox, { filename: 'panel.js' });
const P = sandbox.window.Gabriel.panel;
const plain = (v) => JSON.parse(JSON.stringify(v));

const finding = (title, category, extra = {}) => ({ title, category, explanation: `About ${title}`, ...extra });
const SECTION_LABELS = ['Possible fallacies', 'Possible biases', 'Other points'];
const sections = (root) => root.querySelectorAll('.carousel');
const arrow = (section, i) => section.querySelectorAll('.carousel-arrow')[i];
const labelOf = (section) => section.querySelector('.carousel-label').textContent;

test('sectionKeyFor maps categories and is total', () => {
  assert.equal(P.sectionKeyFor('Possible fallacy'), 'fallacies');
  assert.equal(P.sectionKeyFor('Possible bias'), 'biases');
  assert.equal(P.sectionKeyFor('Opinion'), 'biases');
  assert.equal(P.sectionKeyFor('Possible ragebait'), 'biases');
  assert.equal(P.sectionKeyFor('Amount'), 'other');
  assert.equal(P.sectionKeyFor(undefined), 'other');
  assert.equal(P.sectionKeyFor(null), 'other');
  assert.equal(P.sectionKeyFor(42), 'other');
});

test('partitionFindings groups by section and keeps order', () => {
  const a = finding('a', 'Possible fallacy');
  const b = finding('b', 'Possible bias');
  const c = finding('c', 'Possible fallacy');
  const d = finding('d');
  const part = P.partitionFindings([a, b, c, d]);
  assert.deepEqual(plain(part.fallacies.map((f) => f.title)), ['a', 'c']);
  assert.deepEqual(plain(part.biases.map((f) => f.title)), ['b']);
  assert.deepEqual(plain(part.other.map((f) => f.title)), ['d']);
  assert.deepEqual(plain(P.partitionFindings(undefined)), { fallacies: [], biases: [], other: [] });
});

test('carouselReducer wraps in both directions and stays in bounds', () => {
  assert.equal(P.carouselReducer(1, 3, 'next'), 2);
  assert.equal(P.carouselReducer(3, 3, 'next'), 1);
  assert.equal(P.carouselReducer(1, 3, 'previous'), 3);
  assert.equal(P.carouselReducer(2, 3, 'previous'), 1);
  assert.equal(P.carouselReducer(9, 3, 'stay'), 1);
  assert.equal(P.carouselReducer(2, 0, 'next'), 1);
});

test('SECTION_DISPLAY fixes the order fallacies, biases, other', () => {
  assert.deepEqual(plain(P.SECTION_DISPLAY.map((s) => s.label)), SECTION_LABELS);
});

test('renderCarousels renders the three sections in fixed order with arrows', () => {
  // Findings supplied in a different order than the display order.
  const root = P.renderCarousels({
    findings: [finding('o', 'Amount'), finding('b', 'Possible bias'), finding('f', 'Possible fallacy')]
  });
  const secs = sections(root);
  assert.equal(secs.length, 3);
  secs.forEach((s, i) => {
    assert.ok(labelOf(s).includes(SECTION_LABELS[i]), labelOf(s));
    assert.equal(s.querySelectorAll('.carousel-arrow').length, 2);
    assert.ok(s.querySelector('.carousel-arrow').getAttribute('aria-label').startsWith('Previous finding in'));
  });
});

test('renderCarousels shows an empty note and hides Show more for empty sections', () => {
  const root = P.renderCarousels({ findings: [finding('f', 'Possible fallacy')] });
  const [fallacies, biases, other] = sections(root);
  assert.equal(fallacies.querySelector('.carousel-more').hidden, false);
  assert.equal(fallacies.querySelectorAll('.empty-note').length, 0);
  for (const s of [biases, other]) {
    assert.equal(s.querySelector('.carousel-more').hidden, true);
    assert.equal(s.querySelector('.empty-note').textContent, 'Nothing flagged here');
  }
});

test('renderCarousels with no findings shows the empty message and hides the carousels', () => {
  const root = P.renderCarousels({ findings: [] });
  assert.equal(root.id, 'results');
  assert.equal(sections(root).length, 3);
  assert.equal(root.childNodes[0].id, 'empty-findings');
  assert.equal(root.childNodes[0].hidden, false);
  assert.equal(root.childNodes[1].id, 'carousels');
  assert.equal(root.childNodes[1].hidden, true);
});

test('arrows are disabled for a single finding and move with wrap-around for several', () => {
  const root = P.renderCarousels({
    findings: [finding('f1', 'Possible fallacy'), finding('f2', 'Possible fallacy'), finding('b1', 'Possible bias')]
  });
  const [fallacies, biases] = sections(root);
  assert.equal(arrow(biases, 1).disabled, true);
  assert.equal(arrow(fallacies, 1).disabled, false);
  const pos = () => fallacies.querySelector('.carousel-position').textContent;
  assert.equal(pos(), '1 / 2');
  arrow(fallacies, 1).click();
  assert.equal(pos(), '2 / 2');
  arrow(fallacies, 1).click();
  assert.equal(pos(), '1 / 2');
  arrow(fallacies, 0).click();
  assert.equal(pos(), '2 / 2');
});

test('Show more expands and Show less collapses; moving collapses first', () => {
  const states = [];
  const root = P.renderCarousels({
    findings: [finding('f1', 'Possible fallacy'), finding('f2', 'Possible fallacy')],
    onChange: (s) => states.push(plain(s))
  });
  const [fallacies] = sections(root);
  const more = fallacies.querySelector('.carousel-more');
  assert.equal(more.textContent, 'Show more');
  assert.equal(more.getAttribute('aria-expanded'), 'false');
  more.click();
  assert.equal(more.textContent, 'Show less');
  assert.equal(more.getAttribute('aria-expanded'), 'true');
  assert.ok(fallacies.hasClass('is-expanded'));
  arrow(fallacies, 1).click();
  assert.equal(more.textContent, 'Show more');
  assert.ok(!fallacies.hasClass('is-expanded'));
  assert.equal(states.at(-1).expanded, null);
  assert.equal(states.at(-1).positions.fallacies, 2);
  more.click();
  more.click();
  assert.equal(more.textContent, 'Show more');
});

test('renderQuote shows the passage control only for unique matches', () => {
  let shown = 0;
  const unique = P.renderQuote({ quote: 'a quote', page: 2, match: 'unique', onShow: () => { shown += 1; } });
  const control = unique.querySelector('.quote-link');
  assert.ok(control);
  assert.equal(control.textContent, 'Show passage on page');
  assert.equal(unique.querySelectorAll('.ambiguous').length, 0);
  assert.equal(unique.querySelector('small').textContent, 'Page 2');
  control.click();
  assert.equal(shown, 1);

  const ambiguous = P.renderQuote({ quote: 'a quote', page: 2, match: 'ambiguous' });
  assert.equal(ambiguous.querySelectorAll('.quote-link').length, 0);
  assert.ok(ambiguous.querySelector('.ambiguous').textContent.startsWith('Ambiguous passage'));
});

test('quote text keeps its original characters', () => {
  const text = 'No se cobrará "COP 8.500" <b>nunca</b>';
  const node = P.renderQuote({ quote: text, label: 'Page 1', match: 'unique' });
  assert.equal(node.querySelector('blockquote').textContent, text);
});
