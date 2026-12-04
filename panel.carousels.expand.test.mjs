// Expand, collapse and related interactions of the stacked carousels (panel-stacked-carousels,
// requirements 4.4, 4.6, 4.8, 4.10, 4.11, 4.13, 4.14, 7.4, 10.2). Runs the real src/panel.js on the shared harness.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cacheKey } from './src/cache.js';
import { click, entryWith, finding, key, loadPanel, TAB_ID, until, WINDOW_ID } from './panel.harness.mjs';

const storeKey = cacheKey(WINDOW_ID, TAB_ID);
const KEYS = ['fallacies', 'biases', 'other'];

const sample = () => [
  finding('Possible fallacy', 'Hasty claim', 'First detail.', { question: 'Is it hasty?' }),
  finding('Possible fallacy', 'False dilemma', 'Second detail.', { question: 'Is it a dilemma?' }),
  finding('Possible bias', 'Loaded wording', 'Bias detail.'),
  finding(undefined, 'Missing context', 'Other detail.')
];

async function load(extras = {}) {
  const storage = { [storeKey]: await entryWith(sample(), {}, extras) };
  const env = await loadPanel(storage);
  return env;
}

const visibleCard = (env, k) => env.$('slide-' + k).children.find(card => card.dataset.finding && !card.hidden);

test('Show more, Show less, Show more toggles text and aria-expanded', async () => {
  const env = await load();
  const { $ } = env;
  const more = $('more-fallacies');
  assert.equal(more.hidden, false);
  assert.equal(more.textContent, 'Show more');
  assert.equal(more.getAttribute('aria-expanded'), 'false');

  click(more);
  assert.equal(more.textContent, 'Show less');
  assert.equal(more.getAttribute('aria-expanded'), 'true');
  assert.equal($('carousel-fallacies').classList.contains('is-expanded'), true);

  click(more);
  assert.equal(more.textContent, 'Show more');
  assert.equal(more.getAttribute('aria-expanded'), 'false');
  assert.equal($('carousel-fallacies').classList.contains('is-expanded'), false);

  click(more);
  assert.equal(more.textContent, 'Show less');
  assert.equal(more.getAttribute('aria-expanded'), 'true');
});

test('changing the card collapses the carousel and resets the toggle to Show more', async () => {
  const env = await load();
  const { $ } = env;
  click($('more-fallacies'));
  assert.equal($('more-fallacies').getAttribute('aria-expanded'), 'true');

  click($('next-fallacies'));
  assert.equal($('more-fallacies').textContent, 'Show more');
  assert.equal($('more-fallacies').getAttribute('aria-expanded'), 'false');
  assert.equal($('carousel-fallacies').classList.contains('is-expanded'), false);
  assert.equal($('position-fallacies').textContent, '2 / 2');
  for (const k of KEYS) assert.equal($('carousel-' + k).inert, false);
});

test('other carousels are inert and aria-hidden while one is expanded, and cleared on collapse', async () => {
  const env = await load();
  const { $ } = env;
  click($('more-biases'));
  for (const k of ['fallacies', 'other']) {
    assert.equal($('carousel-' + k).inert, true, k + ' inert');
    assert.equal($('carousel-' + k).getAttribute('aria-hidden'), 'true', k + ' aria-hidden');
  }
  assert.equal($('carousel-biases').inert, false);
  assert.equal($('carousel-biases').hasAttribute('aria-hidden'), false);

  click($('more-biases'));
  for (const k of KEYS) {
    assert.equal($('carousel-' + k).inert, false, k + ' inert cleared');
    assert.equal($('carousel-' + k).hasAttribute('aria-hidden'), false, k + ' aria-hidden cleared');
  }
});

test('Escape collapses the expanded carousel and focuses its toggle', async () => {
  const env = await load();
  const { $ } = env;
  click($('more-fallacies'));
  env.focus.reset();

  const event = key($('carousel-fallacies'), 'Escape');
  assert.equal(event.defaultPrevented, true);
  assert.equal($('more-fallacies').getAttribute('aria-expanded'), 'false');
  assert.equal($('more-fallacies').textContent, 'Show more');
  assert.equal(env.focus.last, $('more-fallacies'));
  assert.equal(env.focus.active, $('more-fallacies'));
  for (const k of KEYS) assert.equal($('carousel-' + k).inert, false);
});

test('Escape does nothing while the carousel is collapsed', async () => {
  const env = await load();
  env.focus.reset();
  const event = key(env.$('carousel-biases'), 'Escape');
  assert.equal(event.defaultPrevented, false);
  assert.equal(env.focus.log.length, 0);
});

test('clicking a suggested question fills #question and focuses it', async () => {
  const env = await load();
  const { $ } = env;
  const card = visibleCard(env, 'fallacies');
  const suggestion = card.querySelector('.suggestion');
  assert.equal(suggestion.textContent, 'Is it hasty?');
  env.focus.reset();
  click(suggestion);
  assert.equal($('question').value, 'Is it hasty?');
  assert.equal(env.focus.last, $('question'));
  assert.equal(env.focus.active, $('question'));
  assert.equal($('send').disabled, false);
});

test('the cache entry written after moving a carousel has no expanded field and a valid selectedSection', async () => {
  const env = await load({ selectedSection: 'Fallacies' });
  const { $ } = env;
  env.sets.length = 0;
  click($('more-fallacies'));
  click($('next-fallacies'));
  await until(() => env.sets.some(set => set[storeKey]), 'the view state write');

  const written = env.sets.filter(set => set[storeKey]).at(-1)[storeKey];
  const stored = env.storage[storeKey];
  for (const entry of [written, stored]) {
    assert.ok(!('expanded' in entry));
    assert.ok(!('expanded' in entry.viewState));
    assert.ok(!JSON.stringify(entry).includes('expanded'));
    assert.ok(['Biases', 'Fallacies', 'Other points'].includes(entry.viewState.selectedSection));
    assert.equal(entry.viewState.positions.Fallacies, 2);
  }
});

test('"Show passage on page" appears inside the evidence details for a page with a documentId', async () => {
  const env = await load();
  const card = visibleCard(env, 'fallacies');
  const details = card.querySelector('details.evidence');
  assert.ok(details, 'evidence details exists');
  const links = details.querySelectorAll('button.quote-link');
  assert.equal(links.length, 1);
  assert.equal(links[0].textContent, 'Show passage on page');
  assert.equal(card.querySelectorAll('.quote-link').length, 1);
});
