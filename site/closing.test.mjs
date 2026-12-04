// Closing scene and footer checks. Files are read as text only.
// Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 9.1, 9.2
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const siteDir = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(siteDir, 'index.html'), 'utf8');

function section() {
  const m = html.match(/<section\b[^>]*\bid="scene-run"[^>]*>([\s\S]*?)<\/section>/i);
  assert.ok(m, '#scene-run exists');
  return m[1];
}
function footer() {
  const m = html.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/i);
  assert.ok(m, 'footer exists');
  return m[1];
}
function attr(tag, name) {
  const m = tag.match(new RegExp('\\s' + name + '\\s*=\\s*("([^"]*)"|\'([^\']*)\')', 'i'));
  return m ? (m[2] ?? m[3]) : null;
}

test('closing scene has exactly one paragraph mentioning simulation and Google Chrome', () => {
  const ps = [...section().matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)];
  assert.equal(ps.length, 1);
  assert.match(ps[0][1], /simulation/i);
  assert.match(ps[0][1], /Google Chrome/);
});

test('closing scene has exactly one link to the repository, opening safely in a new tab', () => {
  const as = section().match(/<a\b[^>]*>/gi) || [];
  assert.equal(as.length, 1);
  assert.equal(attr(as[0], 'href'), 'https://github.com/Valdefer54/Gabriel');
  assert.equal(attr(as[0], 'target'), '_blank');
  assert.match(attr(as[0], 'rel') || '', /\bnoopener\b/);
});

test('closing scene has no ol, ul or li', () => {
  assert.equal((section().match(/<(ol|ul|li)\b/gi) || []).length, 0);
});

test('footer has the trademark note and keeps the judging document links', () => {
  const f = footer();
  assert.match(f, /Not affiliated with The Atlantic, X or Uber/);
  assert.match(f, /href="\.\.\/submission\/JUDGES\.txt"/);
});
