// Tests for site/js/live.js with a stubbed fetch and a manual timer.
// Run: node --test site/js/live.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const liveSource = fs.readFileSync(path.join(here, 'live.js'), 'utf8');
const verifierSource = fs.readFileSync(path.join(here, 'quote-verifier.js'), 'utf8');

const FIXTURE = {
  id: 'atlantic',
  pages: [
    { page: 1, label: 'Page 1', text: 'The report did not find any increase in revenue.' },
    { page: 2, label: 'Page 2', text: 'Costs grew by 12% in 2024.' }
  ]
};

// Loads both scripts in a fresh sandbox. Timers are manual so the 90 s timeout
// is triggered without waiting.
function load({ fetchImpl, protocol = 'https:' } = {}) {
  const timers = [];
  const calls = [];
  const window = {
    location: { protocol },
    fetch: fetchImpl
      ? (...args) => { calls.push(args); return fetchImpl(...args); }
      : undefined
  };
  const sandbox = {
    window,
    AbortController,
    Promise,
    JSON,
    setTimeout: (fn, ms) => { timers.push({ fn, ms, cleared: false }); return timers.length - 1; },
    clearTimeout: (id) => { if (timers[id]) timers[id].cleared = true; }
  };
  vm.createContext(sandbox);
  vm.runInContext(verifierSource, sandbox, { filename: 'quote-verifier.js' });
  vm.runInContext(liveSource, sandbox, { filename: 'live.js' });
  return { live: window.Gabriel.live, calls, timers };
}

const reply = (status, data, bad) => () =>
  Promise.resolve({ status, json: () => (bad ? Promise.reject(new SyntaxError('bad json')) : Promise.resolve(data)) });

async function run(env, fixture = FIXTURE, question) {
  let outcome;
  try {
    outcome = await env.live.fetchLive(fixture, question, question ? 'ctx' : undefined);
  } catch (e) {
    outcome = e;
  }
  return env.live.classify(outcome, fixture, question);
}

const goodFinding = {
  category: 'omission', title: 'No increase', detail: 'The report found none.', question: 'Why?',
  evidence: [{ quote: 'did not find any increase', page: 1 }]
};
const alteredFinding = {
  category: 'number', title: 'Altered', detail: 'x',
  evidence: [{ quote: 'Costs grew by 21% in 2024.', page: 2 }]
};

test('live success keeps the valid Finding, rejects the altered one, labels the log live', async () => {
  const env = load({ fetchImpl: reply(200, { findings: [goodFinding, alteredFinding] }) });
  const r = await run(env);
  assert.equal(r.kind, 'live');
  assert.equal(r.findings.length, 1);
  assert.equal(r.findings[0].title, 'No increase');
  assert.equal(r.findings[0].quotes[0].quote, 'did not find any increase');
  assert.equal(r.log.length, 2);
  assert.ok(r.log.every((e) => e.source === 'live'));
  const rejected = r.log.filter((e) => e.result === 'rejected');
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].quote, alteredFinding.evidence[0].quote);
  assert.ok(rejected[0].reason);
});

test('a Finding is dropped when the claimed page does not hold the quote', () => {
  const env = load();
  const r = env.live.reverify(FIXTURE, [{ ...goodFinding, evidence: [{ quote: 'did not find any increase', page: 2 }] }]);
  assert.equal(r.findings.length, 0);
  assert.equal(r.log[0].result, 'rejected');
});

test('429 falls back with the endpoint message', async () => {
  const env = load({ fetchImpl: reply(429, { error: 'Daily limit reached.' }) });
  const r = await run(env);
  assert.deepEqual([r.kind, r.reason, r.message], ['fallback', 'limit', 'Daily limit reached.']);
});

test('503 falls back with the not-configured message', async () => {
  const env = load({ fetchImpl: reply(503, { error: 'secret detail' }) });
  const r = await run(env);
  assert.equal(r.kind, 'fallback');
  assert.equal(r.reason, 'unconfigured');
  assert.equal(r.message, env.live.messages.unconfigured);
});

test('other 5xx and 4xx fall back', async () => {
  for (const [status, reason] of [[500, 'server'], [502, 'server'], [400, 'error'], [404, 'error']]) {
    const env = load({ fetchImpl: reply(status, {}) });
    const r = await run(env);
    assert.equal(r.kind, 'fallback');
    assert.equal(r.reason, reason);
  }
});

test('a rejected fetch falls back as unavailable', async () => {
  const env = load({ fetchImpl: () => Promise.reject(new TypeError('failed')) });
  const r = await run(env);
  assert.deepEqual([r.kind, r.reason, r.message], ['fallback', 'network', env.live.messages.unavailable]);
  assert.ok(env.timers[0].cleared);
});

test('a synchronous fetch throw falls back as network', async () => {
  const env = load({ fetchImpl: () => { throw new Error('boom'); } });
  const r = await run(env);
  assert.equal(r.reason, 'network');
});

test('timeout: a 90000 ms timer aborts the request and falls back', async () => {
  const env = load({
    fetchImpl: (url, opts) => new Promise((resolve, reject) => {
      opts.signal.addEventListener('abort', () => {
        const err = new Error('aborted');
        err.name = 'AbortError';
        reject(err);
      });
    })
  });
  const pending = run(env);
  assert.equal(env.timers.length, 1);
  assert.equal(env.timers[0].ms, 90000);
  env.timers[0].fn();
  const r = await pending;
  assert.deepEqual([r.kind, r.reason], ['fallback', 'timeout']);
});

test('malformed JSON body on 200 falls back', async () => {
  const env = load({ fetchImpl: reply(200, null, true) });
  const r = await run(env);
  assert.deepEqual([r.kind, r.reason], ['fallback', 'malformed']);
});

test('wrong-shaped 200 bodies fall back', async () => {
  for (const data of [[], 'text', { findings: 'nope' }, {}]) {
    const env = load({ fetchImpl: reply(200, data) });
    const r = await run(env);
    assert.equal(r.kind, 'fallback');
    assert.equal(r.reason, 'malformed');
  }
});

test('file:// page: preflight falls back and fetch is never called', () => {
  const env = load({ protocol: 'file:', fetchImpl: reply(200, { findings: [] }) });
  assert.equal(env.live.isFileProtocol(), true);
  const decision = env.live.preflight();
  assert.equal(decision.kind, 'fallback');
  assert.equal(decision.reason, 'file');
  assert.match(decision.message, /file/);
  assert.equal(env.calls.length, 0);
  assert.equal(env.live.classify({ kind: 'file' }, FIXTURE).reason, 'file');
});

test('http(s) pages have no preflight fallback', () => {
  assert.equal(load({ protocol: 'https:' }).live.preflight(), null);
  assert.equal(load({ protocol: 'http:' }).live.isFileProtocol(), false);
});

test('question flow: verified answer is live, altered quote falls back', async () => {
  const ok = load({ fetchImpl: reply(200, { answer: 'No increase.', evidence: [{ quote: 'Costs grew by 12% in 2024.', page: 2 }] }) });
  const r = await run(ok, FIXTURE, 'What grew?');
  assert.equal(r.kind, 'live');
  assert.equal(r.answer, 'No increase.');
  assert.equal(r.quotes.length, 1);
  assert.equal(r.log[0].source, 'live');

  const bad = load({ fetchImpl: reply(200, { answer: 'x', evidence: [{ quote: 'Costs grew by 99%', page: 2 }] }) });
  const b = await run(bad, FIXTURE, 'What grew?');
  assert.deepEqual([b.kind, b.reason], ['fallback', 'unverified']);

  const none = load({ fetchImpl: reply(200, { answer: 'The text does not say.', evidence: [] }) });
  const n = await run(none, FIXTURE, 'Unknown?');
  assert.equal(n.kind, 'live');
  assert.equal(n.quotes.length, 0);

  const empty = load({ fetchImpl: reply(200, { evidence: [] }) });
  assert.equal((await run(empty, FIXTURE, 'q')).reason, 'malformed');
});

test('request goes to /api/analyze by POST with only allowed body keys', async () => {
  const env = load({ fetchImpl: reply(200, { findings: [] }) });
  await run(env);
  await run(env, FIXTURE, 'What grew?');
  assert.equal(env.calls.length, 2);
  const allowed = new Set(['fixtureId', 'text', 'question', 'context']);
  for (const [url, opts] of env.calls) {
    assert.equal(url, '/api/analyze');
    assert.equal(opts.method, 'POST');
    const body = JSON.parse(opts.body);
    assert.ok(Object.keys(body).every((k) => allowed.has(k)));
    assert.equal(body.fixtureId, 'atlantic');
    assert.equal(body.text, env.live.registryText(FIXTURE));
  }
  const first = JSON.parse(env.calls[0][1].body);
  assert.deepEqual(Object.keys(first).sort(), ['fixtureId', 'text']);
  const second = JSON.parse(env.calls[1][1].body);
  assert.deepEqual(Object.keys(second).sort(), ['context', 'fixtureId', 'question', 'text']);
  assert.equal(second.question, 'What grew?');
  assert.equal(second.context, 'ctx');
});

test('fixture ids map to endpoint ids and registry text joins with a newline', async () => {
  assert.equal(load().live.registryText(FIXTURE), FIXTURE.pages[0].text + '\n' + FIXTURE.pages[1].text);
  const thread = { id: 'x-post', posts: [{ index: 1, text: 'a' }, { index: 2, text: 'b' }] };
  const uber = { id: 'uber-terms', pages: [{ page: 1, text: 'c' }] };
  const env = load({ fetchImpl: reply(200, { findings: [] }) });
  await run(env, thread);
  await run(env, uber);
  assert.equal(JSON.parse(env.calls[0][1].body).fixtureId, 'x');
  assert.equal(JSON.parse(env.calls[0][1].body).text, 'a\nb');
  assert.equal(JSON.parse(env.calls[1][1].body).fixtureId, 'uber');
});

test('source scan: no console, storage, cookie, third-party host or key strings', () => {
  const code = liveSource.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /console\./);
  assert.doesNotMatch(code, /localStorage|sessionStorage|indexedDB|document\.cookie|\bcookie\b/i);
  assert.doesNotMatch(code, /https?:\/\//i);
  assert.doesNotMatch(code, /XMLHttpRequest|WebSocket|sendBeacon|importScripts/);
  assert.doesNotMatch(code, /sk-[A-Za-z0-9]|api[_-]?key|authorization|bearer|secret|x-api-key/i);
  assert.equal((code.match(/\bfetch\(/g) || []).length, 1);
});
