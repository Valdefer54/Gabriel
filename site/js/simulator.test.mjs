// Simulator state logic tests (Requirements 3.3-3.5, 4.4, 6.5-6.7, 7.4, 7.7, 9.2, 9.3, 9.6, 16.3, 16.5).
// Loads the classic scripts into a node:vm sandbox with only `window` and drives the pure core.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const sandbox = { window: {} };
vm.createContext(sandbox);
for (const file of ['quote-verifier.js', 'fixtures.js', 'panel.js', 'simulator.js']) {
  vm.runInContext(readFileSync(join(here, file), 'utf8'), sandbox, { filename: file });
}
const G = sandbox.window.Gabriel;
const sim = G.simulator;
// Values from the sandbox realm have foreign prototypes; compare plain JSON copies.
const plain = (v) => JSON.parse(JSON.stringify(v));
const clone = (v) => plain(v);
const byId = (id) => G.fixtures.find((f) => f.id === id);
const news = () => byId('atlantic');
const uber = () => byId('uber-terms');
const Q = 'How large is the proposed defense budget?';

function runToReady(fixture) {
  let s = sim.selectFixture(sim.initialState(), fixture);
  s = sim.startLoading(s);
  while (s.status === 'loading') s = sim.advance(s, fixture);
  return s;
}

test('simulator loads with only window and exposes the helpers', () => {
  assert.equal(typeof sim.runAnalysis, 'function');
  assert.equal(typeof sim.matchQuestion, 'function');
  assert.ok(G.panel);
});

test('selecting a page resets state', () => {
  const ready = sim.ask(runToReady(news()), news(), Q);
  assert.equal(ready.turns.length, 1);
  const other = byId('x-post');
  const s = sim.selectFixture(ready, other);
  assert.equal(s.fixtureId, 'x-post');
  assert.equal(s.status, 'idle');
  assert.equal(s.phase, null);
  assert.equal(s.result, null);
  assert.deepEqual(plain(s.turns), []);
  assert.equal(s.highlight, null);
  assert.deepEqual(plain(s.log), []);
  const r = sim.reset(ready);
  assert.equal(r.status, 'idle');
  assert.equal(r.turns.length, 0);
  assert.equal(r.fixtureId, 'atlantic');
});

test('state machine goes idle -> loading x3 -> ready', () => {
  const f = news();
  let s = sim.selectFixture(sim.initialState(), f);
  assert.equal(s.status, 'idle');
  s = sim.startLoading(s);
  const seen = [[s.status, s.phase]];
  assert.equal(s.status, 'loading');
  while (s.status === 'loading') {
    s = sim.advance(s, f);
    seen.push([s.status, s.phase]);
  }
  assert.deepEqual(seen, [
    ['loading', 'extraction'],
    ['loading', 'analysis'],
    ['loading', 'verification'],
    ['ready', null]
  ]);
  assert.ok(s.result);
  assert.ok(s.result.findings.length > 0);
});

test('startLoading, advance and ask do nothing in the wrong status', () => {
  const f = news();
  const idle = sim.selectFixture(sim.initialState(), f);
  assert.equal(sim.advance(idle, f), idle);
  assert.equal(sim.ask(idle, f, Q), idle);
  const loading = sim.startLoading(idle);
  assert.equal(sim.startLoading(loading), loading);
});

test('repeated analysis gives identical ordered findings and log', () => {
  for (const f of G.fixtures) {
    const a = sim.runAnalysis(f);
    const b = sim.runAnalysis(f);
    assert.deepEqual(plain(a), plain(b), f.id);
    assert.deepEqual(plain(runToReady(f).result), plain(runToReady(f).result), f.id);
  }
  const ids = sim.runAnalysis(news()).findings.map((x) => x.id);
  assert.deepEqual(plain(ids), [
    'atlantic-amount-budget',
    'atlantic-amount-poll',
    'atlantic-fallacy-verdict',
    'atlantic-negation-denial',
    'atlantic-opinion-trust',
    'atlantic-fallacy-war',
    'atlantic-bias-naive',
    'atlantic-insufficient-expectation'
  ]);
});

test('analysis does not mutate the fixture', () => {
  const f = news();
  const before = JSON.stringify(f);
  sim.runAnalysis(f);
  runToReady(f);
  assert.equal(JSON.stringify(f), before);
});

test('invalid fixture finding is withheld and logged with a reason', () => {
  const { findings, log } = sim.runAnalysis(uber());
  assert.ok(!findings.some((x) => x.id === 'uber-bad-fee'));
  const bad = log.find((e) => e.quote === 'un cargo de COP 8.500');
  assert.ok(bad, 'rejected quote is in the log');
  assert.equal(bad.result, 'rejected');
  assert.ok(typeof bad.reason === 'string' && bad.reason.length > 0);
  assert.ok(log.some((e) => e.result === 'verified'));
  // Every finding with a rejected quote is withheld; fixtures without one keep all findings.
  for (const f of G.fixtures) {
    const r = sim.runAnalysis(f);
    const rejected = r.log.filter((e) => e.result === 'rejected');
    rejected.forEach((e) => assert.ok(e.reason, f.id));
    const shown = new Set(r.findings.map((x) => x.id));
    for (const finding of f.findings) {
      const bad = finding.evidence.some((e) => e.valid === false);
      assert.equal(shown.has(finding.id), !bad, finding.id);
    }
  }
});

test('results come from runtime verification, not the authored valid flag', () => {
  // Alter a valid:true quote: it must now be rejected.
  const altered = clone(news());
  altered.findings[0].evidence[0].quote = 'raised to 9.5 billion crowns';
  assert.equal(altered.findings[0].evidence[0].valid, true);
  let r = sim.runAnalysis(altered);
  assert.ok(!r.findings.some((x) => x.id === 'atlantic-amount-budget'));
  const entry = r.log.find((e) => e.quote === 'raised to 9.5 billion crowns');
  assert.equal(entry.result, 'rejected');

  // Flip valid on the bad quote to true: it must still be rejected.
  const flipped = clone(uber());
  const badIdx = flipped.findings.findIndex((x) => x.id === 'uber-bad-fee');
  flipped.findings[badIdx].evidence[0].valid = true;
  delete flipped.findings[badIdx].evidence[0].reason;
  r = sim.runAnalysis(flipped);
  assert.ok(!r.findings.some((x) => x.id === 'uber-bad-fee'));

  // A quote moved to a page that does not exist is rejected too.
  const wrongPage = clone(news());
  wrongPage.findings[0].evidence[0].page = 9;
  r = sim.runAnalysis(wrongPage);
  assert.ok(!r.findings.some((x) => x.id === 'atlantic-amount-budget'));

  // A finding with one rejected quote is withheld whole.
  const partial = clone(news());
  partial.findings[3].evidence[1].quote = 'has changed its position on the budget';
  r = sim.runAnalysis(partial);
  assert.ok(!r.findings.some((x) => x.id === 'atlantic-negation-denial'));
  assert.equal(r.log.filter((e) => e.result === 'verified').length > 0, true);
});

test('matched question returns a verified answer with quotes', () => {
  const f = news();
  const r = sim.matchQuestion(f, Q);
  assert.equal(r.matched, true);
  assert.ok(r.answer.includes('9.4'));
  assert.ok(r.quotes.length >= 1);
  assert.ok(r.quotes.every((q) => typeof q.quote === 'string' && q.page === 1));
  const s = sim.ask(runToReady(f), f, Q);
  assert.equal(s.turns.length, 1);
  assert.ok(s.turns[0].answer.includes('9.4'));
  assert.ok(s.turns[0].quotes.length >= 1);
});

test('answer whose quote fails verification is not returned', () => {
  const altered = clone(news());
  altered.answers[0].evidence[0].quote = 'raised to 9.5 billion crowns';
  const r = sim.matchQuestion(altered, Q);
  assert.equal(r.matched, false);
  assert.equal(r.answer, sim.ABSTENTION);
  assert.equal(r.quotes.length, 0);
});

test('unmatched question returns the abstention with no quotes', () => {
  const f = news();
  const r = sim.matchQuestion(f, 'What is the capital of Mars?');
  assert.equal(r.matched, false);
  assert.equal(r.answer, sim.ABSTENTION);
  assert.equal(r.answer, 'The available text does not answer that question.');
  assert.equal(r.quotes.length, 0);
  const s = sim.ask(runToReady(f), f, 'What is the capital of Mars?');
  assert.equal(s.turns[0].answer, sim.ABSTENTION);
  assert.equal(s.turns[0].quotes.length, 0);
});

test('matching ignores case and whitespace differences', () => {
  const f = news();
  for (const q of [
    'how large is the proposed defense budget?',
    'HOW LARGE IS THE PROPOSED DEFENSE BUDGET?',
    '  How   large\tis the\n proposed defense   budget?  '
  ]) {
    const r = sim.matchQuestion(f, q);
    assert.equal(r.matched, true, JSON.stringify(q));
    assert.ok(r.answer.includes('9.4'));
  }
});

test('blank question adds no turn', () => {
  const f = news();
  const ready = runToReady(f);
  assert.equal(sim.ask(ready, f, '   \n '), ready);
});

test('questions are capped at 1200 characters', () => {
  assert.equal(sim.MAX_QUESTION_LENGTH, 1200);
  assert.equal(sim.capQuestion('a'.repeat(1500)).length, 1200);
  assert.equal(sim.capQuestion('a'.repeat(1200)).length, 1200);
  assert.equal(sim.capQuestion('short'), 'short');
  const f = news();
  const s = sim.ask(runToReady(f), f, 'x'.repeat(1500));
  assert.ok(s.turns[0].question.length <= 1200);
});

test('total scheduled loading time is at most 6000 ms', () => {
  const plan = sim.schedule();
  assert.equal(plan.length, 3);
  const total = plan.reduce((sum, p) => sum + p.ms, 0);
  assert.ok(total <= 6000, `total ${total}`);
  assert.equal(total, sim.TOTAL_MS);
  assert.ok(sim.MAX_TOTAL_MS <= 6000);
  plan.forEach((p, i) => {
    assert.ok(p.ms > 0);
    if (i > 0) assert.equal(p.startMs, plan[i - 1].startMs + plan[i - 1].ms);
  });
});

test('simulator.js and panel.js contain no network, storage, cookie or console references', () => {
  const banned = [
    /\bfetch\b/,
    /XMLHttpRequest/,
    /sendBeacon/,
    /localStorage/,
    /sessionStorage/,
    /document\.cookie/,
    /console\./
  ];
  for (const file of ['simulator.js', 'panel.js']) {
    const src = readFileSync(join(here, file), 'utf8');
    for (const re of banned) assert.doesNotMatch(src, re, `${file} matches ${re}`);
  }
});

// ---- Renderer dispatch and fallback (Requirements 3.3, 3.4, 3.5) ----
// A small fake DOM is enough to run init(). The panel is stubbed because
// only the Mock_Browser dispatch is under test here.

class FakeNode {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.attributes = {};
    this.childNodes = [];
    this.listeners = {};
    this.parentNode = null;
    this.disabled = false;
    this.className = '';
    this._text = '';
  }
  get textContent() { return this._text + this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v) { this.childNodes.forEach((c) => { c.parentNode = null; }); this.childNodes = []; this._text = String(v); }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  removeAttribute(k) { delete this.attributes[k]; }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  appendChild(c) { c.parentNode = this; this.childNodes.push(c); return c; }
  append(...cs) { cs.forEach((c) => this.appendChild(c)); }
  replaceWith(n) {
    const p = this.parentNode;
    if (!p) return;
    p.childNodes[p.childNodes.indexOf(this)] = n;
    n.parentNode = p;
    this.parentNode = null;
  }
  focus() {}
  scrollIntoView() {}
  matchesClass(c) { return String(this.className).split(/\s+/).includes(c); }
  querySelectorAll(sel) {
    const cls = sel.replace(/^\./, '');
    const out = [];
    const walk = (n) => n.childNodes.forEach((c) => { if (c.matchesClass && c.matchesClass(cls)) out.push(c); walk(c); });
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

function makeLab(mutate) {
  const document = {
    activeElement: null,
    createElement: (t) => new FakeNode(t),
    createElementNS: (_ns, t) => new FakeNode(t),
    createTextNode: (t) => Object.assign(new FakeNode('#text'), { _text: String(t) }),
    getElementById: () => null
  };
  const win = { matchMedia: () => ({ matches: true }) };
  const ctx = vm.createContext({ window: win, document });
  for (const file of ['quote-verifier.js', 'fixtures.js', 'renderer-atlantic.js', 'renderer-x.js', 'renderer-uber.js', 'simulator.js']) {
    vm.runInContext(readFileSync(join(here, file), 'utf8'), ctx, { filename: file });
  }
  const g = win.Gabriel;
  const el = (cls) => Object.assign(new FakeNode('div'), { className: cls });
  g.panel = {
    renderHeader: () => { const h = el('gb-panel-header'); h.append(el('gb-start')); return h; },
    renderUpload: () => null,
    renderLoading: () => el('gb-loading'),
    renderCarousels: () => el('gb-notes'),
    renderConversation: () => el('gb-conv'),
    renderSourceLabel: (source, notice) => {
      const box = el('gb-source');
      box.setAttribute('data-source', source);
      if (source === 'live') box.append(Object.assign(el('gb-source-label'), { _text: 'Live analysis' }));
      else {
        if (notice) box.append(Object.assign(el('gb-notice'), { _text: notice }));
        box.append(Object.assign(el('gb-source-label'), { _text: 'Prepared example, not a live analysis' }));
      }
      return box;
    },
    renderVerificationLog: () => el('gb-log')
  };
  if (mutate) mutate(g);
  const rootEl = new FakeNode('div');
  g.simulator.init(rootEl);
  const lab = { g, rootEl, document };
  lab.pick = (id) => {
    rootEl.querySelectorAll('.gb-selector-option')
      .find((b) => b.getAttribute('data-fixture') === id)
      .listeners.click[0]();
  };
  lab.address = () => (rootEl.querySelector('.gb-address') || { textContent: null }).textContent;
  lab.fallback = () => rootEl.querySelectorAll('.gb-stage-body')[0].textContent.includes('This example could not be loaded.');
  return lab;
}

test('selecting each fixture renders its Mock_Browser address', () => {
  const lab = makeLab();
  assert.deepEqual(
    lab.rootEl.querySelectorAll('.gb-selector-option').map((b) => b.getAttribute('data-fixture')),
    ['atlantic', 'x-post', 'uber-terms']
  );
  for (const id of ['atlantic', 'x-post', 'uber-terms']) {
    lab.pick(id);
    assert.equal(lab.address(), byId(id).url, id);
    assert.equal(lab.fallback(), false, id);
  }
});

test('each fixture is dispatched to the renderer that matches its renderer field', () => {
  const lab = makeLab();
  const roots = { atlantic: 'gba-page', x: 'gbx-page', uber: 'gbu-page' };
  for (const f of lab.g.fixtures) {
    lab.pick(f.id);
    assert.ok(lab.rootEl.querySelector('.' + roots[f.renderer]), `${f.id} uses ${f.renderer}`);
  }
});

test('a missing registry entry falls back to the fallback message and recovers', () => {
  const lab = makeLab((g) => { delete g.renderers.x; });
  lab.pick('x-post');
  assert.equal(lab.fallback(), true);
  assert.equal(lab.address(), null);
  lab.pick('atlantic');
  assert.equal(lab.fallback(), false);
  assert.equal(lab.address(), byId('atlantic').url);
});

test('an unknown renderer value falls back to the fallback message', () => {
  const lab = makeLab((g) => { g.fixtures[1].renderer = 'nope'; });
  lab.pick('x-post');
  assert.equal(lab.fallback(), true);
  assert.equal(lab.address(), null);
});

// ---- Stage structure and sheet toggle (Requirements 7.3, 7.10, 7.12, 12.3, 12.6) ----

test('stage children are the Fixture_Bar, then the browser and the panel dock', () => {
  const lab = makeLab();
  const stage = lab.rootEl.querySelector('.gb-stage');
  assert.ok(stage, 'stage exists');
  const [bar, body] = stage.childNodes;
  assert.ok(bar.matchesClass('gb-stage-bar'));
  assert.ok(body.matchesClass('gb-stage-body'));
  assert.equal(stage.childNodes.length, 2);
  assert.ok(bar.querySelector('.gb-selector'), 'Fixture_Bar holds the selector');
  assert.deepEqual(
    body.childNodes.map((n) => n.className),
    ['gb-browser', 'gb-panel-dock']
  );
});

test('the Fixture_Bar has three buttons with accessible names', () => {
  const lab = makeLab();
  const buttons = lab.rootEl.querySelectorAll('.gb-selector-option');
  assert.equal(buttons.length, 3);
  for (const b of buttons) {
    assert.equal(b.tagName, 'BUTTON');
    assert.equal(b.type, 'button');
    assert.ok(b.textContent.trim().length > 0, `${b.getAttribute('data-fixture')} has a name`);
  }
  assert.equal(new Set(buttons.map((b) => b.textContent)).size, 3, 'names are distinct');
  const group = lab.rootEl.querySelector('.gb-selector');
  assert.equal(group.getAttribute('role'), 'group');
  assert.equal(group.getAttribute('aria-labelledby'), 'gb-selector-label');
});

test('the sheet toggle flips aria-expanded and data-expanded on each click', () => {
  const lab = makeLab();
  const toggle = lab.rootEl.querySelector('.gb-sheet-toggle');
  const dock = lab.rootEl.querySelector('.gb-panel-dock');
  assert.equal(toggle.tagName, 'BUTTON');
  assert.equal(toggle.getAttribute('aria-controls'), 'gb-panel');
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(dock.getAttribute('data-expanded'), 'false');
  toggle.listeners.click[0]();
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(dock.getAttribute('data-expanded'), 'true');
  toggle.listeners.click[0]();
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(dock.getAttribute('data-expanded'), 'false');
  // The toggle is a native button with no key handler: Enter and Space reach it as click.
  assert.equal(toggle.listeners.keydown, undefined);
  assert.equal(toggle.listeners.keyup, undefined);
});

test('selecting a fixture does not move focus off the Fixture_Bar', () => {
  const lab = makeLab();
  const original = FakeNode.prototype.focus;
  const focused = [];
  FakeNode.prototype.focus = function () { focused.push(this); };
  try {
    const option = lab.rootEl.querySelectorAll('.gb-selector-option')[1];
    lab.document.activeElement = option;
    option.listeners.click[0]();
    assert.equal(lab.document.activeElement, option);
    assert.deepEqual(focused, [], 'nothing outside the bar took focus');
    assert.equal(option.getAttribute('aria-pressed'), 'true');
    assert.ok(lab.rootEl.querySelector('.gb-stage-bar').querySelector('.gb-selector-option'));
  } finally {
    FakeNode.prototype.focus = original;
  }
});

test('changing fixture resets the replica viewport to the top-left', () => {
  const lab = makeLab();
  for (const id of ['x-post', 'uber-terms', 'atlantic']) {
    const old = lab.rootEl.querySelector('.gb-viewport');
    old.scrollTop = 480;
    old.scrollLeft = 30;
    lab.pick(id);
    const now = lab.rootEl.querySelector('.gb-viewport');
    assert.equal(now.scrollTop, 0, id);
    assert.equal(now.scrollLeft, 0, id);
  }
});

// ---- Pager compares units by id (regression: "Page 0 of 4") ----

test('the Uber pager status counts from 1 and the buttons follow the page id', () => {
  const lab = makeLab();
  lab.pick('uber-terms');
  const status = lab.rootEl.querySelector('.gbu-pager-status');
  assert.ok(status, 'pager status exists');
  const total = byId('uber-terms').pages.length;
  assert.match(status.textContent, new RegExp(`Page 1 of ${total}$`));
  const [prev, next] = lab.rootEl.querySelector('.gbu-pager').childNodes.filter((n) => n.tagName === 'BUTTON');
  assert.ok(prev && next, 'pager buttons exist');
  assert.equal(prev.disabled, true);
  assert.equal(next.disabled, false);
  for (const fn of next.listeners.click) if (typeof fn === 'function') fn();
  assert.match(status.textContent, new RegExp(`Page 2 of ${total}$`));
  assert.equal(prev.disabled, false);
  for (let i = 2; i < total; i++) for (const fn of next.listeners.click) if (typeof fn === 'function') fn();
  assert.match(status.textContent, new RegExp(`Page ${total} of ${total}$`));
  assert.equal(next.disabled, true);
});
