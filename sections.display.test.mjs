import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SECTIONS, SECTION_DISPLAY } from './src/sections.js';

const html = readFileSync(new URL('./src/panel.html', import.meta.url), 'utf8');
const allowedKeys = ['fallacies', 'biases', 'other'];

test('SECTION_DISPLAY names each Section once and equals SECTIONS as a set', () => {
  const names = SECTION_DISPLAY.map(entry => entry.name);
  assert.equal(new Set(names).size, names.length);
  assert.equal(names.length, SECTIONS.length);
  assert.deepEqual([...names].sort(), [...SECTIONS].sort());
});

test('display order is Fallacies, Biases, Other points and SECTIONS is unchanged', () => {
  assert.deepEqual(SECTION_DISPLAY.map(entry => entry.name), ['Fallacies', 'Biases', 'Other points']);
  assert.deepEqual(SECTIONS, ['Biases', 'Fallacies', 'Other points']);
});

test('labels are the agreed text and make no truth claim', () => {
  assert.deepEqual(SECTION_DISPLAY.map(entry => entry.label), ['Possible fallacies', 'Possible biases', 'Other points']);
  const banned = /fact-check|\btrue\b|\bfalse\b|verified|misinformation|disinformation/i;
  for (const entry of SECTION_DISPLAY) {
    assert.doesNotMatch(entry.label, banned);
    assert.doesNotMatch(entry.emptyNote, banned);
  }
});

test('every key is allowed, unique and matches the ids in panel.html', () => {
  const keys = SECTION_DISPLAY.map(entry => entry.key);
  assert.deepEqual(keys, allowedKeys);
  for (const key of keys) {
    for (const prefix of ['carousel', 'prev', 'next', 'more', 'position', 'position-text', 'slide', 'label', 'count']) {
      assert.ok(html.includes(`id="${prefix}-${key}"`), `missing id ${prefix}-${key}`);
    }
  }
});

test('every entry has a non-empty emptyNote', () => {
  for (const entry of SECTION_DISPLAY) assert.ok(entry.emptyNote.length > 0);
});
