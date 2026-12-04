// Live check: calls the real api/analyze.mjs handler (no injected analyzer) once
// per fixture plus one question, then re-verifies the quotes with the site's
// own quote-verifier.js and live.js. Needs DEEPSEEK_API_KEY (npm run live-check
// loads .env). Prints counts, statuses and short quote snippets only; never the
// key and never document text.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import handler from '../api/analyze.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(root, 'site/js', f), 'utf8');

if (!process.env.DEEPSEEK_API_KEY) {
  console.log('no key available; nothing was run');
  process.exit(0);
}

const sandbox = { window: {}, AbortController, Promise, JSON, setTimeout, clearTimeout };
vm.createContext(sandbox);
for (const f of ['quote-verifier.js', 'fixtures.js', 'live.js']) vm.runInContext(read(f), sandbox, { filename: f });
const { fixtures, live } = sandbox.window.Gabriel;
const SITE_IDS = { atlantic: 'atlantic', x: 'x-post', uber: 'uber-terms' };
const snippet = s => { const t = String(s).replace(/\s+/g, ' '); return t.length > 60 ? t.slice(0, 57) + '...' : t; };

async function call(body) {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]);
  req.method = 'POST';
  req.headers = { origin: 'http://127.0.0.1:3000', 'content-type': 'application/json' };
  req.socket = { remoteAddress: '127.0.0.1' };
  const res = {
    statusCode: 0, headers: {}, body: '',
    setHeader(k, v) { this.headers[k] = v; },
    end(chunk) { this.body = chunk || ''; }
  };
  await handler(req, res);
  let data = null;
  try { data = JSON.parse(res.body); } catch { /* leave null */ }
  return { status: res.statusCode, data };
}

function report(label, fixture, status, data, question) {
  const line = [label, 'status ' + status];
  if (status !== 200 || !data) {
    console.log(line.join(' | ') + ' | error: ' + snippet(data && data.error ? data.error : 'no body'));
    return;
  }
  if (question) {
    const c = live.classify({ response: { status }, data }, fixture, true);
    const log = c.log || [];
    line.push('answer ' + (c.kind === 'live' ? 'verified' : 'fallback:' + c.reason));
    line.push('quotes ' + log.filter(e => e.result === 'verified').length + ' verified, ' + log.filter(e => e.result === 'rejected').length + ' rejected');
    console.log(line.join(' | '));
    if (c.kind !== 'live' && Array.isArray(data.evidence)) for (const e of data.evidence) console.log('  evidence: "' + snippet(e && e.quote) + '"');
    return;
  }
  const returned = Array.isArray(data.findings) ? data.findings : [];
  const result = live.reverify(fixture, returned);
  const rejected = result.log.filter(e => e.result === 'rejected');
  line.push('findings returned ' + returned.length, 'survive re-verification ' + result.findings.length);
  console.log(line.join(' | '));
  for (const e of rejected) console.log('  rejected: "' + snippet(e.quote) + '" (page ' + e.claimedPage + '): ' + snippet(e.reason));
}

for (const id of ['atlantic', 'x', 'uber']) {
  const fixture = fixtures.find(f => f.id === SITE_IDS[id]);
  const started = Date.now();
  try {
    const { status, data } = await call({ fixtureId: id, text: live.registryText(fixture) });
    report(id, fixture, status, data, false);
  } catch {
    console.log(id + ' | call failed');
  }
  console.log('  elapsed ' + (Date.now() - started) + ' ms');
}

{
  const fixture = fixtures.find(f => f.id === 'atlantic');
  const started = Date.now();
  try {
    const { status, data } = await call({
      fixtureId: 'atlantic', text: live.registryText(fixture),
      question: 'What budget figure is mentioned?', context: ''
    });
    report('atlantic question', fixture, status, data, true);
  } catch {
    console.log('atlantic question | call failed');
  }
  console.log('  elapsed ' + (Date.now() - started) + ' ms');
}
