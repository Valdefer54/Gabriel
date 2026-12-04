import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { createDemoServer } from './demo-server.mjs';

let seen = [];
const server = createDemoServer({
  handler: async (req, res) => {
    seen.push(req.method + ' ' + req.url);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end('{"stub":true}');
  }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
test.after(() => server.close());
const url = p => 'http://127.0.0.1:' + port + p;

// Raw request so "../" is not normalized by the client.
function raw(requestPath) {
  return new Promise((resolve, reject) => {
    const s = net.connect(port, '127.0.0.1', () => s.write('GET ' + requestPath + ' HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'));
    let out = '';
    s.on('data', d => { out += d; });
    s.on('end', () => resolve(out));
    s.on('error', reject);
  });
}

test('/ serves the landing page', async () => {
  const r = await fetch(url('/'));
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/html/);
  assert.match(await r.text(), /<html/i);
});

test('/js and /css rewrite to site/', async () => {
  assert.equal((await fetch(url('/js/live.js'))).status, 200);
  assert.match((await fetch(url('/css/tokens.css'))).headers.get('content-type'), /text\/css/);
});

test('a ../src/icons path serves the PNG', async () => {
  const r = await fetch(url('/site/../src/icons/gabriel-32.png'));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'image/png');
  const out = await raw('/site/../src/icons/gabriel-32.png');
  assert.match(out, /^HTTP\/1\.1 (200|404)/);
});

test('.env, .git and node_modules are not served', async () => {
  for (const p of ['/.env', '/.env.example', '/.git/config', '/node_modules/fflate/package.json'])
    assert.equal((await fetch(url(p))).status, 404, p);
});

test('traversal outside the root is blocked', async () => {
  for (const p of ['/../../etc/passwd', '/..%2f..%2fetc/passwd', '/%2e%2e/%2e%2e/etc/passwd', '/site/..%5c..%5cpackage.json']) {
    const out = await raw(p);
    assert.match(out, /^HTTP\/1\.1 404/, p);
    assert.doesNotMatch(out, /root:/);
  }
});

test('POST /api/analyze reaches the handler', async () => {
  seen = [];
  const r = await fetch(url('/api/analyze'), { method: 'POST', body: '{}' });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { stub: true });
  assert.deepEqual(seen, ['POST /api/analyze']);
});
