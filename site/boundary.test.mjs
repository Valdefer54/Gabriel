// Feature: gabriel-landing-page, repository boundary (Requirements 17.1, 17.3, 17.5)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const siteDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(siteDir, '..');

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

const textExt = new Set(['.html', '.js', '.mjs', '.css']);
const siteFiles = walk(siteDir).filter(
  (file) => textExt.has(path.extname(file)) && !/\.test\.mjs$/.test(file)
);

// A code reference points at a .js or .mjs file under src/ or server/.
const codeTarget = String.raw`[^'"\s)]*(?:src|server)/[^'"\s)]*\.m?js`;
const forbidden = [
  new RegExp(String.raw`\bimport\s*(?:[^'"]*?\sfrom\s*)?['"]${codeTarget}['"]`),
  new RegExp(String.raw`\bimport\s*\(\s*['"]${codeTarget}['"]`),
  new RegExp(String.raw`\brequire\s*\(\s*['"]${codeTarget}['"]`),
  new RegExp(String.raw`<script\b[^>]*\bsrc\s*=\s*['"]${codeTarget}['"]`, 'i'),
  new RegExp(String.raw`<link\b[^>]*\bhref\s*=\s*['"]${codeTarget}['"]`, 'i'),
  new RegExp(String.raw`@import\s+(?:url\()?['"]?${codeTarget}`),
];

test('site files were found for the boundary check', () => {
  assert.ok(siteFiles.length > 0);
  assert.ok(siteFiles.some((file) => file.endsWith('index.html')));
});

test('site non-test files do not import or load code from src/ or server/', () => {
  for (const file of siteFiles) {
    const text = fs.readFileSync(file, 'utf8');
    for (const pattern of forbidden) {
      assert.doesNotMatch(text, pattern, `${path.relative(root, file)} references repository code`);
    }
  }
});

test('build.mjs does not mention site', () => {
  const build = fs.readFileSync(path.join(root, 'build.mjs'), 'utf8');
  assert.doesNotMatch(build, /\bsite\b/i);
});

test('demo/index.html still exists', () => {
  assert.ok(fs.statSync(path.join(root, 'demo', 'index.html')).isFile());
});
