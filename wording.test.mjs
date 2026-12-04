// Wording scan. Requirements 4.11, 7.5, 7.6, 7.7.
// Allowance rule: a banned term is allowed only when its sentence contains an
// explicit negation (not, no, never, cannot, n't, nor, without; Spanish: no,
// nunca, ni, sin). Any other sentence with a banned term fails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';

const BANNED = /disinformation|desinformaci[oó]n|misinformation|fact[- ]?check(?:ing|s)?|debunk\w*|false claims?|verifies the truth/i;
const NEGATION = /\b(?:not|no|never|cannot|nor|without|nunca|ni|sin)\b|n['’]t\b/i;
const SKIP_DIRS = new Set(['pdf', 'zip', 'icons', 'node_modules']);
const TEXT_EXT = new Set(['.js', '.mjs', '.json', '.html', '.css', '.md', '.txt', '.svg']);

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (!SKIP_DIRS.has(name)) walk(p, out);
    } else if (TEXT_EXT.has(extname(name)) && !name.endsWith('.test.mjs')) {
      out.push(p);
    }
  }
  return out;
}

const files = [
  ...walk('src'),
  ...walk('site'),
  ...walk('api'),
  'README.md',
  'README.es.md',
  'DEVELOPMENT.md',
  ...walk('submission').filter((f) => /\.(md|txt|html)$/.test(f)),
];

function violations(text) {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .filter((s) => BANNED.test(s) && !NEGATION.test(s));
}

test('allowance rule accepts negations and rejects claims', () => {
  assert.equal(violations('Gabriel does not detect disinformation.').length, 0);
  assert.equal(violations('Gabriel no detecta desinformación.').length, 0);
  assert.equal(violations('Gabriel detects disinformation.').length, 1);
  assert.equal(violations('Gabriel verifies the truth of claims.').length, 1);
});

test('no file claims disinformation or truth detection', () => {
  assert.ok(files.length > 5);
  const found = [];
  for (const f of files) {
    for (const s of violations(readFileSync(f, 'utf8'))) found.push(`${f}: ${s.trim().slice(0, 120)}`);
  }
  assert.deepEqual(found, []);
});

const read = (f) => readFileSync(f, 'utf8').replace(/<[^>]+>/g, '').replace(/[*`]/g, '').replace(/\s+/g, ' ');

test('documents keep the send-after-choice statement', () => {
  assert.match(read('README.md'), /runs locally until you choose Start analysis or Ask/i);
  assert.match(read('README.es.md'), /solo después de que el lector elige Start analysis o Ask/i);
  assert.match(read('DEVELOPMENT.md'), /explicitly starts an analysis or asks a question, the extension sends extracted text .* to DeepSeek/i);
  assert.match(read('site/index.html'), /sends text to DeepSeek only after the reader chooses Start analysis or Ask/i);
});

test('documents limit verification to quoted words on the claimed page', () => {
  assert.match(read('README.md'), /verification covers only that the quoted words appear on the claimed page/i);
  assert.match(read('README.es.md'), /verificación cubre únicamente que las palabras citadas aparecen en la página indicada/i);
  assert.match(read('DEVELOPMENT.md'), /verification covers only that the quoted words appear on the claimed page/i);
  assert.match(read('site/index.html'), /proves that the words appear on the claimed page\. It does not prove that the interpretation is correct/i);
});

test('scanned set includes the live client and the api handlers', () => {
  assert.ok(files.includes(join('site', 'js', 'live.js')));
  assert.ok(files.some((f) => f.startsWith('api') && f.endsWith('analyze.mjs')));
});

test('no document says the Simulator sends nothing or calls no model', () => {
  const docs = ['site/index.html', 'site/README.md', 'README.md', 'README.es.md', 'DEVELOPMENT.md'];
  for (const f of docs) {
    assert.doesNotMatch(read(f), /sends nothing|does not call any model|doesn['’]t call any model|no model is called|no env[ií]a nada|no llama a ning[uú]n modelo/i, f);
  }
});

test('no tracked example or doc contains a key-like string', () => {
  const tracked = ['.env.example', 'vercel.json', 'site/README.md', 'README.md', 'README.es.md', 'DEVELOPMENT.md', 'site/index.html'];
  for (const f of tracked) {
    if (existsSync(f)) assert.doesNotMatch(readFileSync(f, 'utf8'), /sk-[A-Za-z0-9_-]{20,}/, f);
  }
});

test('.env.example leaves DEEPSEEK_API_KEY empty', () => {
  const m = readFileSync('.env.example', 'utf8').match(/^DEEPSEEK_API_KEY=(.*)$/m);
  assert.ok(m, 'DEEPSEEK_API_KEY missing');
  assert.equal(m[1].trim(), '');
});
