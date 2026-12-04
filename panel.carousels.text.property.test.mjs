// Feature: panel-stacked-carousels, Property 3: Text fidelity
// Validates: Requirements 4.2
// Runs the real src/panel.js on the shared fake-DOM harness with findings whose strings are adversarial.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cacheKey } from './src/cache.js';
import { partitionFindings, SECTION_DISPLAY } from './src/sections.js';
import { click, entryWith, finding, loadPanel, MODEL_CATEGORIES, runProperty, TAB_ID, WINDOW_ID } from './panel.harness.mjs';

const key = cacheKey(WINDOW_ID, TAB_ID);

const FRAGMENTS = [
  '0', '42', '3.5%', '$1.500', '€2,000.50', '1.500.000', '-7', '1,5',
  'not', 'never', 'no', "isn't", 'cannot', 'nunca', 'sin', 'No es cierto',
  '"', "'", '“quoted”', '«comillas»', '`', '\\', '\\n',
  '.', ',', ';', ':', '!', '?', '…', '—', '(', ')', '[', ']', '{', '}', '/', '&', '&amp;', '&lt;', '%', '#', '*',
  '<b>x</b>', '<script>alert(1)</script>', '<img src=x onerror=1>', '</p>', '<!-- c -->',
  'ñ', 'á', 'ü', 'é', '¿Qué?', '¡Sí!', '日本語', 'Ελληνικά', 'العربية', '😀', 'e\u0301', '\u00a0', '\u200b',
  ' ', '  ', '\t', '\n', '\r\n', '\n\n',
  'Whether the claim holds', 'argues one side'
];

function randomText(rng) {
  const parts = Array.from({ length: rng.int(1, 14) }, () => rng.pick(FRAGMENTS));
  if (rng.bool(0.2)) parts.push('lorem ipsum '.repeat(rng.int(10, 60)));
  const joined = parts.join(rng.bool(0.5) ? ' ' : '');
  // The server never returns an empty string, so keep at least one visible character.
  return joined.trim() ? joined : joined + 'x';
}

const cardsOf = $ => SECTION_DISPLAY.flatMap(({ key: k }) => $('slide-' + k).children.filter(node => node.dataset.finding));

function assertText(env, findings, label) {
  const { $ } = env;
  const expected = partitionFindings(findings);
  for (const { name, key: k } of SECTION_DISPLAY) {
    const cards = $('slide-' + k).children.filter(node => node.dataset.finding);
    assert.equal(cards.length, expected[name].length, `${label} ${name} card count`);
    cards.forEach((card, i) => {
      const want = expected[name][i];
      assert.equal(card.querySelector('.title').textContent, want.title, `${label} title`);
      assert.equal(card.querySelector('.detail').textContent, want.detail, `${label} detail`);
      assert.equal(card.querySelector('.suggestion').textContent, want.question, `${label} suggestion`);
      if (want.category) assert.equal(card.querySelector('.cat').textContent, want.category, `${label} category`);
      else assert.equal(card.querySelector('.cat'), null, `${label} no category`);
      // The head is the category, the separator and the title, with no other text.
      const head = card.querySelector('.card-head').textContent;
      assert.equal(head, (want.category ? want.category + ' · ' : '') + want.title, `${label} head`);
    });
  }
}

test('Property 3: text fidelity (100 random findings with adversarial strings)', async () => {
  await runProperty('Property 3: Text fidelity', async rng => {
    const findings = Array.from({ length: rng.int(1, 8) }, () => finding(
      rng.bool(0.15) ? undefined : rng.pick(MODEL_CATEGORIES), randomText(rng), randomText(rng), { question: randomText(rng) }));
    const snapshot = structuredClone(findings);
    const env = await loadPanel({ [key]: await entryWith(findings) });
    const { $, storage } = env;
    const stored = () => storage[key].findings;

    assertText(env, findings, 'render');
    assert.deepEqual(stored(), snapshot, 'stored findings after render');

    // Expand and collapse each carousel that has findings, and each card's own Show more button.
    for (const { key: k } of SECTION_DISPLAY) {
      if ($('more-' + k).hidden) continue;
      click($('more-' + k));
      assert.equal($('more-' + k).getAttribute('aria-expanded'), 'true', 'expanded');
      assertText(env, findings, 'expanded');
      for (const card of $('slide-' + k).children.filter(node => node.dataset.finding)) {
        for (const button of card.querySelectorAll('.show-more')) { button.hidden = false; click(button); }
      }
      assertText(env, findings, 'detail expanded');
      assert.deepEqual(stored(), snapshot, 'stored findings while expanded');
      for (const card of $('slide-' + k).children.filter(node => node.dataset.finding)) {
        for (const button of card.querySelectorAll('.show-more')) click(button);
      }
      click($('more-' + k));
      assert.equal($('more-' + k).getAttribute('aria-expanded'), 'false', 'collapsed');
      assertText(env, findings, 'collapsed');
    }

    assert.equal(cardsOf($).length, findings.length);
    assert.deepEqual(stored(), snapshot, 'stored findings after collapse');
    assert.deepEqual(findings, snapshot, 'input findings unchanged');
  }, { iterations: 100 });
});
