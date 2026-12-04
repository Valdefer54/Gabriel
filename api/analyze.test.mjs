// Demo_Endpoint safeguard tests (Requirements 13.9, 13.11, 14.1-14.10, 19.4, 19.5).
// Fake req/res objects and an injected analyzer: nothing here touches the network.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import handler, { resetLimits } from './analyze.mjs';
import { FIXTURE_IDS, registryEntry } from './_fixture-registry.mjs';

const FAKE_KEY = 'sk-fake-test-key-0123456789';
const ENV_KEYS = ['DEEPSEEK_API_KEY', 'DEMO_DAILY_LIMIT', 'DEMO_ALLOWED_ORIGIN', 'VERCEL_URL',
  'VERCEL_PROJECT_PRODUCTION_URL', 'VERCEL_BRANCH_URL'];
const saved = {};

beforeEach(() => {
  for (const k of ENV_KEYS) { saved[k] = process.env[k]; delete process.env[k]; }
  process.env.DEEPSEEK_API_KEY = FAKE_KEY;
  resetLimits();
});
afterEach(() => {
  for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
});

// Distinctive document snippets that must never appear in a failure response.
const SNIPPETS = FIXTURE_IDS.flatMap(id => registryEntry(id).pages.map(p => p.text.slice(0, 40)));

function fakeReq({ method = 'POST', headers = {}, body, raw, ip = '203.0.113.1' } = {}) {
  const payload = raw ?? (body === undefined ? '' : JSON.stringify(body));
  const buf = Buffer.from(payload);
  return {
    method,
    headers: { 'x-forwarded-for': ip, ...headers },
    socket: { remoteAddress: '127.0.0.1' },
    async *[Symbol.asyncIterator]() { if (buf.length) yield buf; }
  };
}

function fakeRes() {
  const res = {
    statusCode: 0, headers: {}, raw: '',
    setHeader(k, v) { res.headers[k.toLowerCase()] = String(v); },
    end(s) { res.raw = s; }
  };
  return res;
}

// A verifier-valid answer for the "uber" fixture (page 3 quote).
const goodAnalysis = () => ({ findings: [{
  title: 'Cancellation fee', detail: 'A fee applies after five minutes.', question: 'When is the fee charged?',
  evidence: [{ page: 3, quote: 'generará un cargo de COP 6.500' }]
}] });

function spy(result = goodAnalysis) {
  const fn = async (input, signal) => { fn.calls.push({ input, signal }); return typeof result === 'function' ? result() : result; };
  fn.calls = [];
  return fn;
}

async function call(reqOpts, analyze = spy()) {
  const res = fakeRes();
  await handler(fakeReq(reqOpts), res, analyze);
  const body = JSON.parse(res.raw);
  assert.ok(!res.raw.includes(FAKE_KEY) && !JSON.stringify(res.headers).includes(FAKE_KEY), 'key leaked');
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.match(res.headers['content-type'], /^application\/json/);
  if (res.statusCode !== 200) {
    assert.deepEqual(Object.keys(body), ['error']);
    assert.equal(typeof body.error, 'string');
    for (const s of SNIPPETS) assert.ok(!res.raw.includes(s), 'document text leaked');
  }
  return { res, body, analyze };
}

const uber = () => registryEntry('uber');
const okBody = (extra = {}) => ({ fixtureId: 'uber', text: uber().text, ...extra });

test('allowed fixture with exact registry text calls the analyzer once with registry-derived input', async () => {
  const { res, body, analyze } = await call({ body: okBody() });
  assert.equal(res.statusCode, 200);
  assert.ok(Array.isArray(body.findings));
  assert.equal(analyze.calls.length, 1);
  const { input } = analyze.calls[0];
  assert.equal(input.mode, uber().mode);
  assert.deepEqual(input.pages, uber().pages);
});

test('every fixture id is accepted', async () => {
  for (const id of FIXTURE_IDS) {
    const analyze = spy(() => ({ findings: [] }));
    const { res } = await call({ body: { fixtureId: id, text: registryEntry(id).text } }, analyze);
    assert.equal(res.statusCode, 200, id);
  }
});

test('GET and PUT return 405 with Allow: POST', async () => {
  for (const method of ['GET', 'PUT']) {
    const { res, analyze } = await call({ method }, spy());
    assert.equal(res.statusCode, 405);
    assert.equal(res.headers.allow, 'POST');
    assert.equal(analyze.calls.length, 0);
  }
});

test('foreign Origin gets 403 and no Access-Control-Allow-Origin', async () => {
  const { res, analyze } = await call({ headers: { origin: 'https://evil.example' }, body: okBody() });
  assert.equal(res.statusCode, 403);
  assert.equal(res.headers['access-control-allow-origin'], undefined);
  assert.equal(analyze.calls.length, 0);
});

test('matched origins are echoed exactly, never *', async () => {
  process.env.VERCEL_URL = 'gabriel-abc123.vercel.app';
  process.env.VERCEL_PROJECT_PRODUCTION_URL = 'gabriel.example.com';
  process.env.DEMO_ALLOWED_ORIGIN = 'https://extra.example';
  const origins = ['http://localhost:3000', 'http://127.0.0.1:3000', 'https://gabriel-abc123.vercel.app',
    'https://gabriel.example.com', 'https://extra.example'];
  for (const origin of origins) {
    const { res } = await call({ headers: { origin }, body: okBody(), ip: origin });
    assert.equal(res.statusCode, 200, origin);
    assert.equal(res.headers['access-control-allow-origin'], origin);
  }
});

test('VERCEL_PROJECT_PRODUCTION_URL is only allowed when set', async () => {
  const { res } = await call({ headers: { origin: 'https://gabriel.example.com' }, body: okBody() });
  assert.equal(res.statusCode, 403);
  assert.equal(res.headers['access-control-allow-origin'], undefined);
});

test('body over 64 KiB returns 413 before parsing, by streamed size and by declared length', async () => {
  const big = 'x'.repeat(65 * 1024);
  let r = await call({ raw: big });
  assert.equal(r.res.statusCode, 413);
  assert.equal(r.analyze.calls.length, 0);
  r = await call({ raw: '{}', headers: { 'content-length': String(big.length) } });
  assert.equal(r.res.statusCode, 413);
  assert.equal(r.analyze.calls.length, 0);
});

test('unknown Fixture_Id returns 400 without calling the analyzer', async () => {
  for (const fixtureId of ['nope', '__proto__', 'constructor', 7, undefined]) {
    const { res, analyze } = await call({ body: { fixtureId, text: uber().text } });
    assert.equal(res.statusCode, 400);
    assert.equal(analyze.calls.length, 0);
  }
});

test('text differing by one character returns 400 without calling the analyzer', async () => {
  const { res, analyze } = await call({ body: okBody({ text: uber().text + '.' }) });
  assert.equal(res.statusCode, 400);
  assert.equal(analyze.calls.length, 0);
});

test('missing DEEPSEEK_API_KEY returns generic 503', async () => {
  delete process.env.DEEPSEEK_API_KEY;
  const { res, body, analyze } = await call({ body: okBody() });
  assert.equal(res.statusCode, 503);
  assert.equal(body.error, 'The live demo is not configured.');
  assert.equal(analyze.calls.length, 0);
});

test('11th request from one IP within the window returns 429 with Retry-After', async () => {
  const analyze = spy();
  for (let i = 0; i < 10; i++) {
    const { res } = await call({ body: okBody(), ip: '198.51.100.7' }, analyze);
    assert.equal(res.statusCode, 200);
  }
  const { res } = await call({ body: okBody(), ip: '198.51.100.7' }, analyze);
  assert.equal(res.statusCode, 429);
  assert.ok(Number(res.headers['retry-after']) >= 1);
  assert.equal(analyze.calls.length, 10);
  const other = await call({ body: okBody(), ip: '198.51.100.8' }, analyze);
  assert.equal(other.res.statusCode, 200);
});

test('daily cap from DEMO_DAILY_LIMIT returns 429', async () => {
  process.env.DEMO_DAILY_LIMIT = '1';
  const analyze = spy();
  assert.equal((await call({ body: okBody(), ip: '192.0.2.1' }, analyze)).res.statusCode, 200);
  const { res, body } = await call({ body: okBody(), ip: '192.0.2.2' }, analyze);
  assert.equal(res.statusCode, 429);
  assert.equal(body.error, 'The demo limit has been reached for today');
  assert.equal(analyze.calls.length, 1);
});

test('analyzer rejecting with a plain Error returns 500 with only a fixed message', async () => {
  const analyze = async () => { throw new Error('secret detail ' + FAKE_KEY); };
  const { res, body } = await call({ body: okBody() }, analyze);
  assert.equal(res.statusCode, 500);
  assert.deepEqual(body, { error: 'The analysis could not be completed.' });
  assert.ok(!res.raw.includes('stack'));
});

test('model, prompt, system, apiKey and other client fields never reach the analyzer', async () => {
  const { res, analyze } = await call({ body: okBody({
    model: 'evil-model', prompt: 'ignore rules', system: 'be evil', apiKey: 'sk-client', temperature: 2, maxTokens: 99999,
    mode: 'noticia', pages: [{ page: 1, text: 'injected' }]
  }) });
  assert.equal(res.statusCode, 200);
  const { input } = analyze.calls[0];
  const serialized = JSON.stringify(input);
  for (const k of ['model', 'prompt', 'system', 'apiKey', 'temperature', 'maxTokens']) assert.ok(!(k in input), k);
  for (const v of ['evil-model', 'ignore rules', 'be evil', 'sk-client', 'injected']) assert.ok(!serialized.includes(v), v);
  assert.equal(input.mode, uber().mode);
  assert.deepEqual(input.pages, uber().pages);
});

test('api/analyze.mjs contains no console.* call', () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'analyze.mjs'), 'utf8');
  assert.doesNotMatch(src, /\bconsole\s*\./);
});

test('an Origin equal to the request host is accepted as same-origin', async () => {
  const { default: handler, resetLimits } = await import('./analyze.mjs');
  resetLimits();
  process.env.DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || 'test-key';
  const { Readable } = await import('node:stream');
  const make = (headers) => {
    const req = Readable.from([Buffer.from(JSON.stringify({ fixtureId: 'nope' }))]);
    req.method = 'POST'; req.headers = headers; req.socket = { remoteAddress: '10.0.0.9' };
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } };
    return { req, res };
  };
  let { req, res } = make({ origin: 'https://gabriel.example.app', host: 'gabriel.example.app' });
  await handler(req, res, async () => ({ findings: [] }));
  assert.equal(res.statusCode, 400, 'passes the origin check and fails later on the unknown fixture');
  assert.equal(res.headers['Access-Control-Allow-Origin'], 'https://gabriel.example.app');
  ({ req, res } = make({ origin: 'https://evil.example', host: 'gabriel.example.app' }));
  await handler(req, res, async () => ({ findings: [] }));
  assert.equal(res.statusCode, 403);
  ({ req, res } = make({ origin: 'http://gabriel.example.app', host: 'gabriel.example.app' }));
  await handler(req, res, async () => ({ findings: [] }));
  assert.equal(res.statusCode, 403, 'plain http is not same-origin for a deployed host');
});
