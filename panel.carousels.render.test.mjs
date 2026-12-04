// Stacked carousel rendering examples (panel-stacked-carousels, requirements 1.1, 1.4, 2.15, 3.1, 3.2, 3.6, 7.4).
// src/panel.js runs unmodified on the shared harness.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cacheKey } from './src/cache.js';
import { entryWith, finding, loadPanel, click, TAB_ID, WINDOW_ID } from './panel.harness.mjs';

const KEYS = ['fallacies', 'biases', 'other'];
const key = cacheKey(WINDOW_ID, TAB_ID);
const cards = ($, k) => $('slide-' + k).children.filter(node => node.dataset.finding);
const visible = ($, k) => cards($, k).filter(card => !card.hidden);

test('labels appear in Display_Order: fallacies, biases, other points', async () => {
  const { $, document } = await loadPanel({ [key]: await entryWith([finding('Possible bias', 'B')]) });
  const labels = document.querySelectorAll('h2.carousel-label').map(h => h.querySelector('span').textContent);
  assert.deepEqual(labels, ['Possible fallacies', 'Possible biases', 'Other points']);
  const order = document.querySelectorAll('#carousels > section').map(s => s.id);
  assert.deepEqual(order, KEYS.map(k => 'carousel-' + k));
  assert.equal($('carousels').hidden, false);
});

test('a section with no findings shows the note, disabled arrows, no position and a hidden toggle', async () => {
  const findings = [finding('Possible bias', 'B1'), finding('Possible bias', 'B2')];
  const { $ } = await loadPanel({ [key]: await entryWith(findings) });
  for (const k of ['fallacies', 'other']) {
    assert.equal($('count-' + k).textContent, '0');
    assert.equal($('slide-' + k).textContent, 'Nothing flagged here');
    assert.equal(cards($, k).length, 0);
    assert.equal($('prev-' + k).disabled, true);
    assert.equal($('next-' + k).disabled, true);
    assert.equal($('more-' + k).hidden, true);
    assert.equal($('position-' + k).textContent, '');
    assert.equal($('position-text-' + k).textContent, '');
  }
  assert.equal($('more-biases').hidden, false);
  assert.equal($('prev-biases').disabled, false);
  assert.equal($('next-biases').disabled, false);
});

test('count text matches the number of findings per carousel, other categories and missing category go to other points', async () => {
  const findings = [
    finding('Possible fallacy', 'F1'),
    finding('Possible bias', 'B1'), finding('Opinion', 'B2'), finding('Possible ragebait', 'B3'),
    finding('News', 'O1'), finding(undefined, 'O2')
  ];
  const { $ } = await loadPanel({ [key]: await entryWith(findings) });
  assert.equal($('count-fallacies').textContent, '1');
  assert.equal($('count-biases').textContent, '3');
  assert.equal($('count-other').textContent, '2');
  assert.equal(cards($, 'biases').length, 3);
  assert.equal(visible($, 'biases').length, 1);
  assert.equal($('position-biases').textContent, '1 / 3');
  assert.equal($('position-text-biases').textContent, 'Finding 1 of 3');
  assert.equal($('position-fallacies').textContent, '1 / 1');
  assert.equal($('prev-fallacies').disabled, true);
});

test('restoring a Cache_Entry shows each carousel at its stored position', async () => {
  const findings = [
    finding('Possible fallacy', 'F1'), finding('Possible fallacy', 'F2'),
    finding('Possible bias', 'B1'), finding('Possible bias', 'B2'), finding('Possible bias', 'B3'),
    finding('News', 'O1'), finding('News', 'O2'), finding('News', 'O3')
  ];
  const positions = { Fallacies: 2, Biases: 3, 'Other points': 1 };
  const { $ } = await loadPanel({ [key]: await entryWith(findings, positions) });
  const titleOf = (k) => visible($, k)[0].querySelector('.title').textContent;
  assert.equal(titleOf('fallacies'), 'F2');
  assert.equal(titleOf('biases'), 'B3');
  assert.equal(titleOf('other'), 'O1');
  assert.equal($('position-fallacies').textContent, '2 / 2');
  assert.equal($('position-biases').textContent, '3 / 3');
  assert.equal($('position-other').textContent, '1 / 3');
});

test('a stored selectedSection does not change which carousels appear or their positions', async () => {
  const findings = [finding('Possible bias', 'B1'), finding('Possible fallacy', 'F1')];
  for (const selectedSection of ['Biases', 'Fallacies', 'Other points']) {
    const { $ } = await loadPanel({ [key]: await entryWith(findings, {}, { selectedSection }) });
    assert.equal($('carousels').hidden, false);
    for (const k of KEYS) assert.equal($('carousel-' + k).hidden, false);
    assert.equal($('count-biases').textContent, '1');
    assert.equal($('count-fallacies').textContent, '1');
    assert.equal($('count-other').textContent, '0');
    assert.equal(visible($, 'biases').length, 1);
    assert.equal(visible($, 'fallacies').length, 1);
    assert.equal($('position-biases').textContent, '1 / 1');
  }
});

test('zero findings after non-zero clears carousel text, counts and the expanded state', async () => {
  const env = await loadPanel({ [key]: await entryWith([finding('Possible bias', 'B1'), finding('Possible fallacy', 'F1')]) });
  const { $ } = env;
  click($('more-biases'));
  assert.equal($('carousel-biases').classList.contains('is-expanded'), true);
  assert.equal($('carousel-fallacies').inert, true);

  await env.activate(await entryWith([]));
  assert.equal($('empty-findings').hidden, false);
  assert.equal($('carousels').hidden, true);
  assert.equal($('carousel-live').textContent, '');
  for (const k of KEYS) {
    assert.equal($('slide-' + k).textContent, '');
    assert.equal($('slide-' + k).children.length, 0);
    assert.equal($('count-' + k).textContent, '0');
    assert.equal($('position-' + k).textContent, '');
    assert.equal($('position-text-' + k).textContent, '');
    assert.equal($('more-' + k).hidden, true);
    assert.equal($('more-' + k).getAttribute('aria-expanded'), 'false');
    assert.equal($('carousel-' + k).classList.contains('is-expanded'), false);
    assert.equal($('carousel-' + k).inert, false);
    assert.equal($('carousel-' + k).hasAttribute('aria-hidden'), false);
  }
});
