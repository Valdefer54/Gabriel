// Feature: panel-stacked-carousels, Property 5: Restore clamps positions
// **Validates: Requirements 4.4, 4.8, 4.10, 4.11, 4.12, 4.15**
import test from 'node:test';
import assert from 'node:assert/strict';
import { cacheKey } from './src/cache.js';
import { partitionFindings, SECTION_DISPLAY } from './src/sections.js';
import { entryWith, loadPanel, runProperty, text, TAB_ID, WINDOW_ID } from './panel.harness.mjs';

const key = cacheKey(WINDOW_ID, TAB_ID);
const NAMES = SECTION_DISPLAY.map(section => section.name);

test('Property 5: restore clamps positions', async () => {
  await runProperty('Property 5', async rng => {
    const findings = rng.findings(10).map((item, i) => ({ ...item, title: `U${i} ${item.title}` }));
    const expected = partitionFindings(findings);
    // Integers >= 1, often above the carousel length.
    const positions = {};
    for (const name of NAMES) positions[name] = rng.bool(0.5) ? rng.int(1, 12) : rng.int(1, 1000);
    const selectedSection = rng.pick(NAMES);

    const env = await loadPanel({ [key]: await entryWith(findings, positions, { selectedSection }) });
    const { $ } = env;

    // selectedSection does not change which carousels appear.
    assert.deepEqual($('carousels').children.map(node => node.attrs.id), SECTION_DISPLAY.map(s => 'carousel-' + s.key));

    for (const { name, key: k } of SECTION_DISPLAY) {
      const length = expected[name].length;
      const cards = $('slide-' + k).children.filter(node => node.dataset.finding);
      assert.equal(cards.length, length, `${name} cards`);
      if (!length) continue;

      const shown = positions[name] <= length ? positions[name] : length;
      assert.ok(shown >= 1 && shown <= length);
      assert.equal(text($('position-' + k)), `${shown} / ${length}`, `${name} position`);
      assert.equal(text($('position-text-' + k)), `Finding ${shown} of ${length}`, `${name} position text`);
      const visible = cards.map((card, index) => (card.hidden ? 0 : index + 1)).filter(Boolean);
      assert.deepEqual(visible, [shown], `${name} visible slide`);
    }
  }, { iterations: 100 });
});
