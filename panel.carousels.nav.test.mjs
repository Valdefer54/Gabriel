// Carousel navigation examples (panel-stacked-carousels, requirements 2.6, 2.7, 2.8, 2.13).
// src/panel.js runs unmodified on the shared harness.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cacheKey } from './src/cache.js';
import { click, entryWith, finding, key, loadPanel, TAB_ID, WINDOW_ID } from './panel.harness.mjs';

const storageKey = cacheKey(WINDOW_ID, TAB_ID);
const THREE = ['First', 'Second', 'Third'].map(title => finding('Possible fallacy', title, `${title} detail.`));

async function load(findings = THREE, positions = {}) {
  return loadPanel({ [storageKey]: await entryWith(findings, positions) });
}
const shownTitle = $ => {
  const shown = $('slide-fallacies').children.filter(node => node.dataset.finding && !node.hidden);
  assert.equal(shown.length, 1, 'exactly one Slide is shown');
  return shown[0].textContent;
};

test('next on the last finding wraps to the first', async () => {
  const { $ } = await load(THREE, { Fallacies: 3 });
  assert.equal($('position-fallacies').textContent, '3 / 3');
  click($('next-fallacies'));
  assert.equal($('position-fallacies').textContent, '1 / 3');
  assert.match(shownTitle($), /First/);
});

test('previous on the first finding wraps to the last', async () => {
  const { $ } = await load();
  assert.equal($('position-fallacies').textContent, '1 / 3');
  click($('prev-fallacies'));
  assert.equal($('position-fallacies').textContent, '3 / 3');
  assert.match(shownTitle($), /Third/);
});

test('next and previous step through the findings in order', async () => {
  const { $ } = await load();
  click($('next-fallacies'));
  assert.match(shownTitle($), /Second/);
  assert.equal($('position-text-fallacies').textContent, 'Finding 2 of 3');
  click($('prev-fallacies'));
  assert.match(shownTitle($), /First/);
});

test('ArrowRight and ArrowLeft on an arrow button move the carousel and call preventDefault', async () => {
  const { $ } = await load();
  for (const button of [$('next-fallacies'), $('prev-fallacies')]) {
    const right = key(button, 'ArrowRight');
    assert.equal(right.defaultPrevented, true);
  }
  // Two ArrowRight presses from position 1 end at 3.
  assert.equal($('position-fallacies').textContent, '3 / 3');
  const left = key($('next-fallacies'), 'ArrowLeft');
  assert.equal(left.defaultPrevented, true);
  assert.equal($('position-fallacies').textContent, '2 / 3');
  key($('prev-fallacies'), 'ArrowLeft');
  assert.equal($('position-fallacies').textContent, '1 / 3');
  key($('prev-fallacies'), 'ArrowLeft');
  assert.equal($('position-fallacies').textContent, '3 / 3', 'ArrowLeft wraps from the first to the last');
});

test('other keys on an arrow button do nothing and are not prevented', async () => {
  const { $ } = await load();
  const event = key($('next-fallacies'), 'ArrowDown');
  assert.notEqual(event.defaultPrevented, true);
  assert.equal($('position-fallacies').textContent, '1 / 3');
});

test('moving a carousel announces "<label>: Finding N of M" and leaves the others alone', async () => {
  const { $ } = await load([...THREE, finding('Possible bias', 'Loaded', 'Detail.')]);
  click($('next-fallacies'));
  assert.equal($('carousel-live').textContent, 'Possible fallacies: Finding 2 of 3');
  assert.equal($('position-biases').textContent, '1 / 1');
});

test('moving to another finding does not call focus() on any element', async () => {
  const env = await load();
  env.focus.reset();
  click(env.$('next-fallacies'));
  key(env.$('prev-fallacies'), 'ArrowLeft');
  key(env.$('next-fallacies'), 'ArrowRight');
  assert.deepEqual(env.focus.log, []);
});

test('a carousel with one finding has disabled arrows and does not move', async () => {
  const { $ } = await load([finding('Possible fallacy', 'Only', 'Detail.')]);
  assert.equal($('prev-fallacies').disabled, true);
  assert.equal($('next-fallacies').disabled, true);
  key($('next-fallacies'), 'ArrowRight');
  assert.equal($('position-fallacies').textContent, '1 / 1');
  assert.equal($('carousel-live').textContent, '');
});

test('moving to another finding leaves the carousel collapsed, even when it was expanded', async () => {
  for (const via of ['click-next', 'click-prev', 'key-right', 'key-left']) {
    const { $ } = await load();
    click($('more-fallacies'));
    assert.equal($('more-fallacies').textContent, 'Show less');
    assert.equal($('more-fallacies').getAttribute('aria-expanded'), 'true');
    if (via === 'click-next') click($('next-fallacies'));
    else if (via === 'click-prev') click($('prev-fallacies'));
    else if (via === 'key-right') key($('next-fallacies'), 'ArrowRight');
    else key($('prev-fallacies'), 'ArrowLeft');
    assert.equal($('more-fallacies').textContent, 'Show more', via);
    assert.equal($('more-fallacies').getAttribute('aria-expanded'), 'false', via);
    assert.equal($('carousel-fallacies').classList.contains('is-expanded'), false, via);
    for (const other of ['biases', 'other']) {
      assert.equal($('carousel-' + other).inert, false, via);
      assert.equal($('carousel-' + other).hasAttribute('aria-hidden'), false, via);
    }
  }
});

test('navigating one carousel does not change the position of another', async () => {
  const { $ } = await load([...THREE, finding('Possible bias', 'B1', 'd'), finding('Possible bias', 'B2', 'd')]);
  click($('next-biases'));
  click($('next-fallacies'));
  assert.equal($('position-biases').textContent, '2 / 2');
  assert.equal($('position-fallacies').textContent, '2 / 3');
});

test('no timer is started while navigating', async () => {
  const { $ } = await load();
  const realTimeout = globalThis.setTimeout;
  const realInterval = globalThis.setInterval;
  const started = [];
  globalThis.setTimeout = (...args) => { started.push('timeout'); return realTimeout(...args); };
  globalThis.setInterval = (...args) => { started.push('interval'); return realInterval(...args); };
  try {
    click($('next-fallacies'));
    key($('next-fallacies'), 'ArrowRight');
    click($('prev-fallacies'));
    // Wait past any plausible auto-advance and confirm the position stays where the Reader left it.
    await new Promise(resolve => realTimeout(resolve, 50));
  } finally {
    globalThis.setTimeout = realTimeout;
    globalThis.setInterval = realInterval;
  }
  assert.deepEqual(started, []);
  assert.equal($('position-fallacies').textContent, '2 / 3');
});
