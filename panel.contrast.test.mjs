import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('./src/panel.css', import.meta.url), 'utf8');
const root = css.match(/:root\s*\{([^}]*)\}/);
assert.ok(root, ':root block present');
const tokens = {};
for (const m of root[1].matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\b/g)) tokens[m[1]] = m[2];

const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => lin(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const t = (name) => {
  assert.ok(tokens[name], `token --${name} defined in :root`);
  return tokens[name];
};
const WHITE = '#ffffff';

test('color tokens parse from :root', () => {
  for (const n of ['ink', 'muted', 'line', 'line-strong', 'paper', 'surface', 'accent', 'tint']) t(n);
});

test('text and icon pairs meet 4.5:1', () => {
  const pairs = [
    ['ink', 'surface'], ['ink', 'paper'], ['ink', 'tint'],
    ['muted', 'surface'], ['muted', 'paper'], ['muted', 'tint'],
    ['accent', 'surface'], ['accent', 'paper'], ['accent', 'tint'],
  ];
  for (const [fg, bg] of pairs) {
    const r = ratio(t(fg), t(bg));
    assert.ok(r >= 4.5, `--${fg} on --${bg} is ${r.toFixed(2)}`);
  }
  const w = ratio(WHITE, t('accent'));
  assert.ok(w >= 4.5, `white on --accent is ${w.toFixed(2)}`);
});

test('--line-strong meets 3:1 on surface and paper', () => {
  for (const bg of ['surface', 'paper']) {
    const r = ratio(t('line-strong'), t(bg));
    assert.ok(r >= 3, `--line-strong on --${bg} is ${r.toFixed(2)}`);
  }
});

// Values documented in design.md (Design System table), compared to 2 decimals within 0.02.
const documented = [
  ['ink', 'surface', 15.81], ['ink', 'paper', 14.48],
  ['muted', 'surface', 6.39], ['muted', 'paper', 5.85], ['muted', 'tint', 5.19],
  ['accent', 'surface', 15.85], ['accent', 'tint', 12.87],
  ['#ffffff', 'accent', 15.85],
  ['line-strong', 'surface', 3.61], ['line-strong', 'paper', 3.30],
  ['line', 'surface', 1.77],
];
for (const [fg, bg, expected] of documented) {
  test(`documented ratio ${fg} on ${bg} is about ${expected}`, () => {
    const a = fg.startsWith('#') ? fg : t(fg);
    const r = ratio(a, t(bg));
    assert.ok(Math.abs(r - expected) <= 0.02, `computed ${r.toFixed(2)}, design says ${expected}`);
  });
}
