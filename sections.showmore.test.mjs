import test from 'node:test';
import assert from 'node:assert/strict';
import { collapsedText } from './src/sections.js';

// Feature: panel-session-cache-carousels, Property 11: Show more / Show less is a lossless round trip
// Validates: Requirements 6.8, 6.9, 6.10, 6.11, 6.13

const iterations = 200;
const pieces = [
  'The report does not say the plan failed.', 'No hubo aumento de precios.', 'Costó $1,250.50 en total.',
  'Ni siquiera llegó a 3 000 € ni a 15%.', 'Café, acción, niño, über, naïve.', 'It never cost more than 40 dollars.',
  'x', '', '   ', '“quoted” — text', 'Sin evidencia de pago de 2.5 millones.'
];
const separators = [' ', '\n', '\r\n', '\n\n', '\r', ' '];

let seed = 123456789;
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const pick = (list) => list[Math.floor(rand() * list.length)];

function randomText() {
  const count = Math.floor(rand() * (rand() < 0.5 ? 3 : 40));
  let text = '';
  for (let i = 0; i < count; i += 1) text += pick(pieces) + pick(separators);
  return text;
}

for (const field of ['Finding detail', 'Conversation answer']) {
  test(`${field}: Show more / Show less is a lossless round trip`, () => {
    let sawTruncated = false;
    let sawShort = false;
    for (let i = 0; i < iterations; i += 1) {
      const original = randomText();
      const input = String(original);
      const initial = collapsedText(input, false);
      const expanded = collapsedText(input, true);
      const recollapsed = collapsedText(input, false);

      assert.equal(initial.visible, original);
      assert.equal(expanded.visible, original);
      assert.equal(recollapsed.visible, original);
      assert.equal(expanded.isTruncated, false);
      assert.deepEqual(recollapsed, initial);
      assert.equal(input, original);
      if (initial.isTruncated) sawTruncated = true; else sawShort = true;
    }
    assert.ok(sawTruncated && sawShort, 'generator covers short and long text');
  });
}
