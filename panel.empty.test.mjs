// Zero-findings state and its transitions (panel-stacked-carousels, requirements 3.3 to 3.5).
// src/panel.js runs unmodified on the shared harness. The cached entry is restored through prepare(),
// and env.activate() re-runs prepare() for the later states.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cacheKey } from './src/cache.js';
import { entryWith, finding, loadPanel, TAB_ID, WINDOW_ID } from './panel.harness.mjs';

const KEYS = ['fallacies', 'biases', 'other'];
const key = cacheKey(WINDOW_ID, TAB_ID);

function assertZeroState($) {
  assert.equal($('empty-findings').hidden, false);
  assert.equal($('carousels').hidden, true);
  assert.equal($('carousel-live').textContent, '');
  assert.equal($('results').hidden, false);
  assert.equal($('chat').hidden, false);
  for (const k of KEYS) assert.equal($('count-' + k).textContent, '0');
}

test('zero findings: empty message shown, carousels hidden, conversation visible', async () => {
  const { $ } = await loadPanel({ [key]: await entryWith([]) });
  assertZeroState($);
});

test('one or more findings: empty message hidden, carousels visible, conversation visible', async () => {
  const { $ } = await loadPanel({ [key]: await entryWith([finding('Possible bias', 'Loaded wording')]) });
  assert.equal($('empty-findings').hidden, true);
  assert.equal($('carousels').hidden, false);
  assert.equal($('carousel-live').hidden, false);
  assert.equal($('count-biases').textContent, '1');
  assert.equal($('count-fallacies').textContent, '0');
  assert.equal($('count-other').textContent, '0');
  assert.equal($('results').hidden, false);
  assert.equal($('chat').hidden, false);
});

test('moving from zero findings to findings and back toggles the message each time', async () => {
  const env = await loadPanel({ [key]: await entryWith([]) });
  const { $ } = env;
  assertZeroState($);

  await env.activate(await entryWith([finding('Possible fallacy', 'Hasty claim')]));
  assert.equal($('empty-findings').hidden, true);
  assert.equal($('carousels').hidden, false);
  assert.equal($('count-fallacies').textContent, '1');
  assert.equal($('count-biases').textContent, '0');
  assert.equal($('chat').hidden, false);

  await env.activate(await entryWith([]));
  assertZeroState($);
});
