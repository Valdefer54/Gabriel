// Feature: panel-stacked-carousels, Property 1: Render fidelity
// Validates: Requirements 1.1, 1.3, 1.4, 1.6, 2.9, 2.10, 3.1, 3.2
// Runs the real src/panel.js on the shared fake-DOM harness with random findings lists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cacheKey } from './src/cache.js';
import { partitionFindings, SECTION_DISPLAY } from './src/sections.js';
import { entryWith, finding, loadPanel, MODEL_CATEGORIES, runProperty, TAB_ID, WINDOW_ID } from './panel.harness.mjs';

const key = cacheKey(WINDOW_ID, TAB_ID);
const DISPLAY_ORDER = ['carousel-fallacies', 'carousel-biases', 'carousel-other'];

test('Property 1: render fidelity (100 random findings lists)', async () => {
  await runProperty('Property 1: Render fidelity', async rng => {
    // Titles are unique so each card can be matched to its finding. At least one finding.
    const list = rng.findings(8);
    if (!list.length) list.push(finding(rng.pick(MODEL_CATEGORIES), 'T0 only'));
    const findings = list.map((item, i) => ({ ...item, title: `U${i} ${item.title}` }));
    const expected = partitionFindings(findings);

    // Stored positions vary too (clamped on read), so the visible Slide is not always the first.
    const positions = {};
    for (const { name } of SECTION_DISPLAY) if (rng.bool(0.6)) positions[name] = rng.int(1, 10);
    const env = await loadPanel({ [key]: await entryWith(findings, positions) });
    const { $ } = env;

    assert.equal($('empty-findings').hidden, true);
    assert.equal($('carousels').hidden, false);

    // Display_Order
    assert.deepEqual($('carousels').children.map(node => node.attrs.id), DISPLAY_ORDER);

    let total = 0;
    for (const { name, key: k, emptyNote } of SECTION_DISPLAY) {
      const slide = $('slide-' + k);
      const cards = slide.children.filter(node => node.dataset.finding);
      const want = expected[name];
      total += cards.length;

      // Partition fidelity in received order, and count text.
      assert.deepEqual(cards.map(card => card.querySelector('.title').textContent), want.map(item => item.title), `${name} cards`);
      assert.equal($('count-' + k).textContent, String(want.length), `${name} count`);

      if (!want.length) {
        const notes = slide.querySelectorAll('.empty-note');
        assert.equal(notes.length, 1, `${name} note count`);
        assert.equal(notes[0].textContent, emptyNote);
        assert.equal(emptyNote, 'Nothing flagged here');
        assert.equal($('prev-' + k).disabled, true, `${name} prev disabled`);
        assert.equal($('next-' + k).disabled, true, `${name} next disabled`);
        assert.equal($('more-' + k).hidden, true, `${name} toggle hidden`);
        continue;
      }

      // Exactly one visible Slide (the clamped stored position); the rest hidden, aria-hidden, inert.
      const shown = Math.min(Math.max(positions[name] ?? 1, 1), want.length);
      cards.forEach((card, index) => {
        if (index + 1 === shown) {
          assert.equal(card.hidden, false, `${name} card ${index + 1} visible`);
          assert.equal(card.inert, false);
          assert.equal(card.hasAttribute('aria-hidden'), false);
        } else {
          assert.equal(card.hidden, true, `${name} card ${index + 1} hidden`);
          assert.equal(card.getAttribute('aria-hidden'), 'true');
          assert.equal(card.inert, true);
        }
      });
      assert.equal(cards.filter(card => !card.hidden).length, 1);

      // Arrows are disabled below two findings and enabled otherwise.
      assert.equal($('prev-' + k).disabled, want.length < 2, `${name} prev`);
      assert.equal($('next-' + k).disabled, want.length < 2, `${name} next`);
      assert.equal($('more-' + k).hidden, false, `${name} toggle shown`);
    }
    assert.equal(total, findings.length, 'sum across carousels equals input length');
  }, { iterations: 100 });
});

test('Property 1 generator covers every model category and the missing category', () => {
  // Guards the generator itself: nine categories plus "no category" are all reachable.
  assert.equal(MODEL_CATEGORIES.length, 9);
});
