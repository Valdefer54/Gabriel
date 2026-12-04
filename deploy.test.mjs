// Deployment, boundary and secret checks (landing-realistic-lab tasks 39.1, 39.2)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : [full];
  });
const rel = (file) => path.relative(root, file);
const isTest = (file) => /\.test\.mjs$/.test(file);
const textExt = new Set(['.html', '.js', '.mjs', '.css']);
const sourceFiles = (dir) =>
  walk(path.join(root, dir)).filter((f) => textExt.has(path.extname(f)) && !isTest(f));

const vercel = JSON.parse(read('vercel.json'));

test('vercel.json is valid JSON with no build or install command', () => {
  // Empty strings (not null) tell Vercel to skip the step; null means "use the default".
  assert.equal(vercel.buildCommand, '');
  assert.equal(vercel.installCommand, '');
  assert.equal(vercel.outputDirectory, undefined);
});

test('vercel.json declares api/analyze.mjs as the only function', () => {
  assert.deepEqual(Object.keys(vercel.functions), ['api/analyze.mjs']);
});

test('vercel.json rewrites /, /css/* and /js/* to site/', () => {
  const map = Object.fromEntries(vercel.rewrites.map((r) => [r.source, r.destination]));
  assert.equal(map['/'], '/site/index.html');
  assert.equal(map['/css/:path*'], '/site/css/:path*');
  assert.equal(map['/js/:path*'], '/site/js/:path*');
});

test('site pages get a CSP limited to self with no unsafe-inline', () => {
  const entry = vercel.headers.find((h) => h.source.includes('(?!submission/library-news'));
  assert.ok(entry, 'header rule for site pages');
  const csp = entry.headers.find((h) => h.key === 'Content-Security-Policy').value;
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.match(csp, /style-src 'self'(;|$)/);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval|https?:|\*/);
  assert.ok(entry.headers.some((h) => h.key === 'X-Content-Type-Options' && h.value === 'nosniff'));
  // The rule must not apply to the fictional library page that needs inline styles.
  assert.ok(new RegExp(`^${entry.source}$`).test('/') );
  assert.ok(!new RegExp(`^${entry.source}$`).test('/submission/library-news.html'));
});

test('.vercelignore excludes .env files', () => {
  const lines = read('.vercelignore').split(/\r?\n/).map((l) => l.trim());
  assert.ok(lines.includes('.env'));
  assert.ok(lines.includes('.env.*'));
});

test('.env.example names the settings and holds no key value', () => {
  const text = read('.env.example');
  for (const name of ['DEEPSEEK_API_KEY', 'DEEPSEEK_MODEL', 'DEMO_DAILY_LIMIT']) {
    assert.match(text, new RegExp(`^#?\\s*${name}=`, 'm'));
  }
  assert.match(text, /^#?\s*DEEPSEEK_API_KEY=\s*$/m);
  assert.doesNotMatch(text, /\bsk-[A-Za-z0-9_-]{8,}/);
});

test('package.json dependencies are unchanged', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.deepEqual(Object.keys(pkg.dependencies).sort(), ['fflate', 'pdfjs-dist']);
  assert.equal(pkg.devDependencies, undefined);
});

test('build.mjs does not touch site/ or api/', () => {
  assert.doesNotMatch(read('build.mjs'), /['"`/]site\b|['"`/]api\b/);
});

test('no DEEPSEEK_API_KEY or sk- key appears under site/ or api/', () => {
  const allowed = path.join(root, 'api', 'analyze.mjs');
  const files = [...sourceFiles('site'), ...sourceFiles('api')];
  assert.ok(files.length > 0);
  for (const file of files) {
    let text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /\bsk-[A-Za-z0-9_-]{8,}/, `${rel(file)} has a key-like string`);
    if (file === allowed) {
      text = text.replaceAll('process.env.DEEPSEEK_API_KEY', '');
    }
    assert.ok(!text.includes('DEEPSEEK_API_KEY'), `${rel(file)} names DEEPSEEK_API_KEY`);
  }
});

test('the real .env key value never appears under site/ or api/', () => {
  const envPath = path.join(root, '.env');
  if (!fs.existsSync(envPath)) return;
  const match = /^DEEPSEEK_API_KEY=(.+)$/m.exec(fs.readFileSync(envPath, 'utf8'));
  const value = match && match[1].trim().replace(/^['"]|['"]$/g, '');
  if (!value || value.length < 8) return;
  for (const file of [...walk(path.join(root, 'site')), ...walk(path.join(root, 'api'))]) {
    assert.ok(!fs.readFileSync(file, 'utf8').includes(value), `${rel(file)} contains the key`);
  }
});

test('api/ code does not import from site/ or src/', () => {
  for (const file of sourceFiles('api')) {
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /(?:from\s*|import\s*\(\s*|require\s*\(\s*)['"][^'"]*\b(?:site|src)\//, rel(file));
  }
});

test('site code does not import or load api/, server/ or src/ code', () => {
  const target = String.raw`[^'"\s)]*(?:api|server|src)/[^'"\s)]*\.m?js`;
  const patterns = [
    new RegExp(String.raw`\bimport\s*(?:[^'"]*?\sfrom\s*)?['"]${target}['"]`),
    new RegExp(String.raw`\bimport\s*\(\s*['"]${target}['"]`),
    new RegExp(String.raw`\brequire\s*\(\s*['"]${target}['"]`),
    new RegExp(String.raw`<script\b[^>]*\bsrc\s*=\s*['"]${target}['"]`, 'i'),
    new RegExp(String.raw`<link\b[^>]*\bhref\s*=\s*['"]${target}['"]`, 'i'),
    new RegExp(String.raw`@import\s+(?:url\()?['"]?${target}`),
  ];
  for (const file of sourceFiles('site')) {
    const text = fs.readFileSync(file, 'utf8');
    for (const p of patterns) assert.doesNotMatch(text, p, `${rel(file)} loads repository code`);
  }
});

test('site only references src/ for icon PNGs', () => {
  for (const file of sourceFiles('site')) {
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(/(?:\.\.\/)+src\/[^'"\s)]+/g)) {
      assert.match(m[0], /^(?:\.\.\/)+src\/icons\/[\w-]+\.png$/, `${rel(file)}: ${m[0]}`);
    }
  }
});

test('every relative asset in site/index.html resolves in the deployed layout', () => {
  const html = read('site/index.html');
  const refs = [...html.matchAll(/\b(?:href|src)\s*=\s*"([^"]+)"/g)].map((m) => m[1]);
  refs.push(...[...html.matchAll(/\bsrcset\s*=\s*"([^"]+)"/g)].flatMap((m) =>
    m[1].split(',').map((s) => s.trim().split(/\s+/)[0])));
  const rewrites = vercel.rewrites.filter((r) => r.source.endsWith('/:path*'));
  let checked = 0;
  for (const ref of refs) {
    if (/^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(ref)) continue;
    // index.html is served at "/", so relative URLs resolve against the origin root.
    const url = new URL(ref, 'https://example.test/').pathname;
    const rewrite = rewrites.find((r) => url.startsWith(r.source.replace(':path*', '')));
    const fileRel = rewrite
      ? url.replace(rewrite.source.replace(':path*', ''), rewrite.destination.replace(':path*', '')).slice(1)
      : url.slice(1);
    assert.ok(fs.existsSync(path.join(root, fileRel)), `${ref} -> ${fileRel} does not exist`);
    checked++;
  }
  assert.ok(checked >= 10);
  assert.ok(refs.some((r) => r.startsWith('css/')) && refs.some((r) => r.startsWith('js/')));
  assert.ok(refs.some((r) => r.startsWith('../src/icons/')));
});

test('only api/analyze.mjs is a function; other api files are helpers or tests', () => {
  const functions = fs.readdirSync(path.join(root, 'api'), { withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('_') && !isTest(e.name))
    .map((e) => e.name);
  assert.deepEqual(functions, ['analyze.mjs']);
});
