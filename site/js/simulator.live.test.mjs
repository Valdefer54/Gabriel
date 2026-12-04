// Simulator live integration tests (Requirements 13.4, 15.4, 15.5, 15.6, 19.2).
// Real simulator.js and live.js run in a node:vm sandbox with a fake DOM, a stubbed
// window.fetch and fake timers. The panel is a stub that records what the Simulator passes it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const PREPARED = 'Prepared example, not a live analysis';
const LIVE = 'Live analysis';
const Q = 'How large is the proposed defense budget?';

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
  hasAttribute(k) { return k in this.attributes; }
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

const tick = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)); };

// Response helpers. `data` is built in the test realm; live.js only reads it.
const reply = (status, data) => ({ status, json: async () => data });
const deferred = () => {
  let resolve; let reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};

function makeLab({ protocol = 'https:', reduced = true } = {}) {
  const document = {
    activeElement: null,
    createElement: (t) => new FakeNode(t),
    createElementNS: (_ns, t) => new FakeNode(t),
    createTextNode: (t) => Object.assign(new FakeNode('#text'), { _text: String(t) }),
    getElementById: () => null
  };
  const fetchCalls = [];
  const queue = [];
  const win = {
    matchMedia: () => ({ matches: reduced }),
    location: { protocol },
    // Each call takes the next queued handler; with an empty queue the request fails as a network error.
    fetch: (url, options) => {
      fetchCalls.push({ url, options });
      const next = queue.shift();
      return next ? next() : Promise.reject(new Error('offline'));
    }
  };
  const timers = [];
  const ctx = vm.createContext({
    window: win,
    document,
    setTimeout: (fn, ms) => { timers.push({ fn, ms, live: true }); return timers.length - 1; },
    clearTimeout: (id) => { if (timers[id]) timers[id].live = false; }
  });
  for (const file of ['quote-verifier.js', 'fixtures.js', 'renderer-atlantic.js', 'renderer-x.js', 'renderer-uber.js', 'live.js', 'simulator.js']) {
    vm.runInContext(readFileSync(join(here, file), 'utf8'), ctx, { filename: file });
  }
  const g = win.Gabriel;
  const el = (cls) => Object.assign(new FakeNode('div'), { className: cls });
  const seen = { onStart: null, onAsk: null, logs: [] };
  g.panel = {
    renderHeader: (o) => { seen.onStart = o.onStart; const h = el('gb-panel-header'); h.append(el('gb-start')); return h; },
    renderUpload: () => null,
    renderLoading: () => el('gb-loading'),
    renderCarousels: () => el('gb-notes'),
    renderConversation: (o) => { seen.onAsk = o.onAsk; return el('gb-conv'); },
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
    renderVerificationLog: (o) => { seen.logs.push(o.entries); return el('gb-log'); }
  };
  const rootEl = new FakeNode('div');
  g.simulator.init(rootEl);
  const q = (cls) => rootEl.querySelector('.' + cls);
  return {
    g, rootEl, fetchCalls, queue, seen, timers, q,
    fixture: (id) => g.fixtures.find((f) => f.id === id),
    pick: (id) => rootEl.querySelectorAll('.gb-selector-option')
      .find((b) => b.getAttribute('data-fixture') === id).listeners.click[0](),
    start: () => seen.onStart(),
    ask: (text) => seen.onAsk(text),
    sourceLabel: () => (q('gb-source-label') || { textContent: null }).textContent,
    notice: () => (q('gb-notice') || { textContent: null }).textContent,
    turnLabels: () => rootEl.querySelectorAll('.gb-turn-source').map((n) => n.textContent),
    ready: () => !!q('gb-source'),
    startDisabled: () => q('gb-start').disabled
  };
}

// A Demo_Endpoint body built from the first fully valid Fixture finding.
function liveBody(fixture) {
  const f = fixture.findings.find((x) => x.evidence.every((e) => e.valid !== false));
  return {
    findings: [{
      category: f.category,
      title: f.title,
      detail: f.explanation,
      question: f.question || null,
      evidence: f.evidence.map((e) => ({ quote: e.quote, page: e.page }))
    }]
  };
}

function liveAnswer(fixture) {
  const a = fixture.answers[0];
  return { answer: a.answer, evidence: a.evidence.map((e) => ({ quote: e.quote, page: e.page })) };
}

// ---- Pure core ----

test('advanceWithResult sets resultSource and only works while loading', () => {
  const lab = makeLab();
  const sim = lab.g.simulator;
  const f = lab.fixture('atlantic');
  const loading = sim.startLoading(sim.selectFixture(sim.initialState(), f));
  const result = sim.runAnalysis(f);
  const live = sim.advanceWithResult(loading, result, 'live');
  assert.equal(live.status, 'ready');
  assert.equal(live.resultSource, 'live');
  assert.equal(sim.advanceWithResult(loading, result, 'prepared').resultSource, 'prepared');
  assert.equal(sim.advanceWithResult(loading, result, 'bogus').resultSource, 'prepared');
  assert.equal(sim.advanceWithResult(loading, null, 'live'), loading);
  assert.equal(sim.advanceWithResult(live, result, 'live'), live, 'a ready state is unchanged');
  // advance() through the three phases still lands on a prepared result.
  let s = loading;
  while (s.status === 'loading') s = sim.advance(s, f);
  assert.equal(s.resultSource, 'prepared');
});

// ---- Start analysis ----

test('live success shows the Live analysis label and no prepared label', async () => {
  const lab = makeLab();
  const f = lab.fixture('atlantic');
  lab.queue.push(async () => reply(200, liveBody(f)));
  lab.start();
  await tick();
  assert.equal(lab.fetchCalls.length, 1);
  assert.equal(lab.fetchCalls[0].url, '/api/analyze');
  assert.ok(lab.ready());
  assert.equal(lab.sourceLabel(), LIVE);
  assert.equal(lab.q('gb-source').getAttribute('data-source'), 'live');
  assert.equal(lab.notice(), null);
  assert.ok(!lab.rootEl.textContent.includes(PREPARED));
  assert.equal(lab.startDisabled(), false);
  const entries = lab.seen.logs.at(-1);
  assert.ok(entries.length > 0 && entries.every((e) => e.result === 'verified'));
});

const failures = [
  ['429', () => reply(429, {}), 'limit'],
  ['429 with a server message', () => reply(429, { error: 'Daily demo limit reached.' }), null, 'Daily demo limit reached.'],
  ['503', () => reply(503, {}), 'unconfigured'],
  ['500', () => reply(500, {}), 'unavailable'],
  ['network error', () => Promise.reject(new Error('offline')), 'unavailable'],
  ['timeout', () => Promise.reject({ name: 'AbortError' }), 'unavailable']
];
for (const [name, handler, key, literal] of failures) {
  test(`${name} falls back with the message and the prepared label`, async () => {
    const lab = makeLab();
    lab.queue.push(async () => handler());
    lab.start();
    await tick();
    assert.ok(lab.ready());
    assert.equal(lab.notice(), literal || lab.g.live.messages[key]);
    assert.equal(lab.sourceLabel(), PREPARED);
    assert.equal(lab.q('gb-source').getAttribute('data-source'), 'prepared');
    // The notice itself may say "Live analysis is unavailable"; the live label must be absent.
    assert.ok(lab.rootEl.querySelectorAll('.gb-source-label').every((n) => n.textContent !== LIVE));
    assert.equal(lab.startDisabled(), false);
    // The Prepared_Examples are what is shown.
    const prepared = lab.g.simulator.runAnalysis(lab.fixture('atlantic'));
    assert.equal(lab.seen.logs.at(-1).length, prepared.log.length);
  });
}

test('a live finding whose quote does not verify is withheld and logged as rejected', async () => {
  const lab = makeLab();
  const body = liveBody(lab.fixture('atlantic'));
  body.findings[0].evidence[0].quote = 'raised to 9.5 billion crowns';
  lab.queue.push(async () => reply(200, body));
  lab.start();
  await tick();
  // Re-verification drops the finding; the result is still a live one.
  assert.ok(lab.ready());
  assert.equal(lab.sourceLabel(), LIVE);
  assert.equal(lab.seen.logs.at(-1).some((e) => e.result === 'rejected'), true);
});

test('pressing Start analysis again after a fallback calls fetch again', async () => {
  const lab = makeLab();
  const f = lab.fixture('atlantic');
  lab.queue.push(async () => reply(503, {}));
  lab.queue.push(async () => reply(200, liveBody(f)));
  lab.start();
  await tick();
  assert.equal(lab.sourceLabel(), PREPARED);
  assert.equal(lab.fetchCalls.length, 1);
  lab.start();
  await tick();
  assert.equal(lab.fetchCalls.length, 2);
  assert.equal(lab.sourceLabel(), LIVE);
});

test('a file:// page goes to the prepared example without calling fetch', async () => {
  const lab = makeLab({ protocol: 'file:' });
  lab.start();
  await tick();
  assert.equal(lab.fetchCalls.length, 0);
  assert.ok(lab.ready());
  assert.equal(lab.sourceLabel(), PREPARED);
  assert.equal(lab.notice(), lab.g.live.messages.file);
});

test('a stale response is ignored after the fixture changes', async () => {
  const lab = makeLab();
  const pending = deferred();
  lab.queue.push(() => pending.promise);
  lab.start();
  await tick();
  assert.equal(lab.startDisabled(), true);
  lab.pick('x-post');
  pending.resolve(reply(200, liveBody(lab.fixture('atlantic'))));
  await tick();
  assert.ok(!lab.ready(), 'the old response did not render');
  assert.equal(lab.sourceLabel(), null);
  assert.equal(lab.startDisabled(), false);
});

test('loading never completes before the response arrives', async () => {
  const lab = makeLab({ reduced: false });
  const pending = deferred();
  lab.queue.push(() => pending.promise);
  lab.start();
  await tick();
  // Run every scheduled phase timer; the last phase must stay on screen.
  for (const t of lab.timers) if (t.live) t.fn();
  await tick();
  assert.ok(lab.timers.length >= 2, 'phase timers were scheduled');
  assert.ok(lab.q('gb-loading'), 'loading is still shown');
  assert.ok(!lab.ready(), 'no result before the response');
  assert.equal(lab.startDisabled(), true);
  pending.resolve(reply(200, liveBody(lab.fixture('atlantic'))));
  await tick();
  assert.ok(lab.ready());
  assert.equal(lab.sourceLabel(), LIVE);
  assert.ok(!lab.q('gb-loading'));
});

// ---- Ask ----

test('Ask uses the live answer when the endpoint succeeds', async () => {
  const lab = makeLab();
  const f = lab.fixture('atlantic');
  lab.queue.push(async () => reply(200, liveBody(f)));
  lab.start();
  await tick();
  lab.queue.push(async () => reply(200, liveAnswer(f)));
  lab.ask(Q);
  await tick();
  assert.equal(lab.fetchCalls.length, 2);
  const sent = JSON.parse(lab.fetchCalls[1].options.body);
  assert.equal(sent.question, Q);
  assert.deepEqual(lab.turnLabels(), ['Answer 1: ' + LIVE]);
});

test('Ask falls back to the prepared answer when the endpoint fails', async () => {
  const lab = makeLab();
  const f = lab.fixture('atlantic');
  lab.queue.push(async () => reply(200, liveBody(f)));
  lab.start();
  await tick();
  lab.queue.push(async () => reply(429, {}));
  lab.ask(Q);
  await tick();
  assert.equal(lab.fetchCalls.length, 2);
  assert.deepEqual(lab.turnLabels(), ['Answer 1: ' + PREPARED]);
});

test('Ask on a file:// page answers from the prepared lookup without fetch', async () => {
  const lab = makeLab({ protocol: 'file:' });
  lab.start();
  await tick();
  lab.ask(Q);
  await tick();
  assert.equal(lab.fetchCalls.length, 0);
  assert.deepEqual(lab.turnLabels(), ['Answer 1: ' + PREPARED]);
});
