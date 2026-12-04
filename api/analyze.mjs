// Demo_Endpoint core: same-origin Vercel function that runs the real
// Analysis_Pipeline from server/analysis.mjs on a registry fixture.
// Safeguards: method, Origin, body size, Fixture_Id and text equality,
// missing key, per-IP and daily limits. No document text or secrets are logged or returned.
import { Problem, validateInput, analyzeVerified, askDeepSeek } from '../server/analysis.mjs';
import { registryEntry } from './_fixture-registry.mjs';

const MAX_BODY_BYTES = 64 * 1024;
const WINDOW_MS = 10 * 60 * 1000;
const WINDOW_MAX = 10;

// Rate limits are best-effort and per-instance: state lives in this module's
// memory, so serverless instances do not share it and a cold start resets it.
const ipHits = new Map();           // ip -> array of request timestamps (ms)
let daily = { day: '', count: 0 };  // UTC day key and requests served that day

export function resetLimits() {
  ipHits.clear();
  daily = { day: '', count: 0 };
}

function allowedOrigins() {
  const list = ['http://127.0.0.1:3000', 'http://localhost:3000'];
  if (process.env.VERCEL_URL) list.push('https://' + process.env.VERCEL_URL);
  // The production alias (project domain) differs from the per-deployment VERCEL_URL.
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) list.push('https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL);
  if (process.env.VERCEL_BRANCH_URL) list.push('https://' + process.env.VERCEL_BRANCH_URL);
  if (process.env.DEMO_ALLOWED_ORIGIN) list.push(process.env.DEMO_ALLOWED_ORIGIN);
  return list;
}

// The page and the endpoint are served together, so an Origin equal to the
// request's own https host is same-origin (covers custom domains and aliases).
function sameOrigin(req, origin) {
  const host = req.headers?.['x-forwarded-host'] || req.headers?.host;
  return typeof host === 'string' && /^[a-z0-9.-]+(?::\d+)?$/i.test(host) && origin === 'https://' + host;
}

function clientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  const first = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '';
  return first || req.socket?.remoteAddress || 'unknown';
}

// Returns seconds to wait when the per-IP window is full, otherwise records the hit.
function takeIpSlot(ip, now) {
  for (const [key, hits] of ipHits) {
    if (!hits.some(t => now - t < WINDOW_MS)) ipHits.delete(key);
  }
  const hits = (ipHits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  if (hits.length >= WINDOW_MAX) {
    ipHits.set(ip, hits);
    return Math.max(1, Math.ceil((hits[0] + WINDOW_MS - now) / 1000));
  }
  hits.push(now);
  ipHits.set(ip, hits);
  return 0;
}

function dailyLimit() {
  const n = Number.parseInt(process.env.DEMO_DAILY_LIMIT ?? '', 10);
  return Number.isFinite(n) && n >= 0 ? n : 300;
}

async function readJsonBody(req) {
  const declared = Number(req.headers?.['content-length']);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) throw new Problem(413, 'The request is too large.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.from(chunk);
    size += buf.length;
    if (size > MAX_BODY_BYTES) throw new Problem(413, 'The request is too large.');
    chunks.push(buf);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new Problem(400, 'Could not read the request.'); }
}

// Same labels the extension panel gives X thread posts (src/panel.js).
const threadLabel = page => page === 1 ? 'Original post' : 'Reply ' + (page - 1);

export default async function handler(req, res, analyze = askDeepSeek) {
  const extra = {};
  const send = (status, body) => {
    res.statusCode = status;
    for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
  };
  try {
    if (req.method !== 'POST') {
      extra.Allow = 'POST';
      throw new Problem(405, 'Method not allowed.');
    }
    // Browsers always send Origin on cross-origin and same-origin POSTs; a request
    // without it is not a browser cross-site request and falls through to the limits.
    const origin = req.headers?.origin;
    if (origin !== undefined) {
      if (!allowedOrigins().includes(origin) && !sameOrigin(req, origin)) throw new Problem(403, 'This origin is not allowed.');
      extra['Access-Control-Allow-Origin'] = origin;
      extra.Vary = 'Origin';
    }
    const body = await readJsonBody(req);
    const entry = typeof body?.fixtureId === 'string' ? registryEntry(body.fixtureId) : undefined;
    if (!entry) throw new Problem(400, 'Unknown simulated page.');
    if (body.text !== undefined && body.text !== entry.text) throw new Problem(400, 'The text does not match the simulated page.');
    if (!process.env.DEEPSEEK_API_KEY) throw new Problem(503, 'The live demo is not configured.');
    const now = Date.now();
    const retry = takeIpSlot(clientIp(req), now);
    if (retry) {
      extra['Retry-After'] = String(retry);
      throw new Problem(429, 'Too many requests. Try again later.');
    }
    const day = new Date(now).toISOString().slice(0, 10);
    if (daily.day !== day) daily = { day, count: 0 };
    if (daily.count >= dailyLimit()) throw new Problem(429, 'The demo limit has been reached for today');
    daily.count += 1;
    const thread = entry.mode === 'tweet';
    // Built field by field. mode, pages, thread and partial come only from the
    // registry. model, prompt, system, temperature, maxTokens, apiKey and any
    // other client field are never read.
    const input = {
      mode: entry.mode,
      pages: entry.pages.map(p => thread ? { page: p.page, label: threadLabel(p.page), text: p.text } : { page: p.page, text: p.text }),
      partial: thread
    };
    if (thread) input.thread = true;
    if (body.question !== undefined) input.question = body.question;
    if (body.context !== undefined) input.context = body.context;
    validateInput(input);
    const result = await analyzeVerified(analyze, input, AbortSignal.timeout(85000));
    send(200, result);
  } catch (error) {
    send(error instanceof Problem ? error.status : 500,
      { error: error instanceof Problem ? error.message : 'The analysis could not be completed.' });
  }
}
