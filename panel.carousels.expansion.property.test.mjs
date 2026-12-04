// Feature: panel-stacked-carousels, Property 4: Expansion exclusivity
// **Validates: Requirements 4.2, 4.4, 4.6, 4.8**
import test from 'node:test';
import assert from 'node:assert/strict';
import { runProperty, loadPanel, entryWith, finding, click, key, WINDOW_ID, TAB_ID } from './panel.harness.mjs';
import { cacheKey } from './src/cache.js';

const SECTIONS = [
  { key: 'fallacies', category: 'Possible fallacy' },
  { key: 'biases', category: 'Opinion' },
  { key: 'other', category: undefined }
];

test('Property 4: Expansion exclusivity', async () => {
  await runProperty('Property 4', async rng => {
    const sizes = {}, findings = [];
    for (const s of SECTIONS) {
      sizes[s.key] = rng.int(1, 5);
      for (let i = 0; i < sizes[s.key]; i++) findings.push(finding(s.category, `${s.key} ${i}`, `Detail ${i}`));
    }
    const storage = { [cacheKey(WINDOW_ID, TAB_ID)]: await entryWith(rng.shuffle(findings)) };
    const env = await loadPanel(storage);
    const { $ } = env;

    // Model of which carousel is expanded (null when none).
    let expanded = null;

    const check = label => {
      const open = SECTIONS.filter(s => $('carousel-' + s.key).classList.contains('is-expanded'));
      assert.ok(open.length <= 1, `${label}: ${open.length} carousels expanded`);
      assert.equal(open[0]?.key ?? null, expanded, `${label}: expanded carousel differs from model`);
      for (const s of SECTIONS) {
        const carousel = $('carousel-' + s.key), toggle = $('more-' + s.key);
        if (s.key === expanded) {
          assert.equal(toggle.textContent, 'Show less', `${label}: ${s.key} toggle text`);
          assert.equal(toggle.getAttribute('aria-expanded'), 'true', `${label}: ${s.key} aria-expanded`);
          assert.equal(carousel.inert, false, `${label}: expanded ${s.key} inert`);
          assert.equal(carousel.hasAttribute('aria-hidden'), false, `${label}: expanded ${s.key} aria-hidden`);
        } else {
          assert.equal(toggle.textContent, 'Show more', `${label}: ${s.key} toggle text`);
          assert.equal(toggle.getAttribute('aria-expanded'), 'false', `${label}: ${s.key} aria-expanded`);
          if (expanded) {
            assert.equal(carousel.inert, true, `${label}: ${s.key} should be inert`);
            assert.equal(carousel.getAttribute('aria-hidden'), 'true', `${label}: ${s.key} aria-hidden`);
          } else {
            assert.equal(carousel.inert, false, `${label}: ${s.key} should not be inert`);
            assert.equal(carousel.hasAttribute('aria-hidden'), false, `${label}: ${s.key} aria-hidden present`);
          }
        }
      }
    };

    check('initial');
    for (let step = rng.int(1, 30); step > 0; step--) {
      const s = rng.pick(SECTIONS);
      const action = rng.pick(['toggle', 'toggle', 'escape', 'click-arrow', 'key-arrow']);
      let label = `${action} on ${s.key}`;
      if (action === 'toggle') {
        // An inert carousel cannot be reached by a user, so only toggle the expanded or any carousel when none is open.
        const target = expanded ?? s.key;
        label = `toggle ${target}`;
        click($('more-' + target));
        expanded = expanded === target ? null : target;
      } else if (action === 'escape') {
        key($('carousel-' + (expanded ?? s.key)), 'Escape');
        expanded = null;
      } else {
        // Only the expanded carousel is reachable while one is open.
        const target = expanded ?? s.key;
        const dir = rng.pick(['next', 'previous']);
        label = `${action} ${dir} on ${target}`;
        const id = (dir === 'next' ? 'next-' : 'prev-') + target;
        if (action === 'click-arrow') click($(id));
        else key($(id), dir === 'next' ? 'ArrowRight' : 'ArrowLeft');
        // A carousel with a single finding has nowhere to move, so the arrow does nothing (src/panel.js moveFinding).
        if (sizes[target] > 1) {
          if (expanded === target) expanded = null;
          // The user's rule: after an arrow move the moved carousel is collapsed and reads "Show more".
          assert.equal($('carousel-' + target).classList.contains('is-expanded'), false, `${label}: still expanded`);
          assert.equal($('more-' + target).textContent, 'Show more', `${label}: toggle text`);
        }
      }
      check(label);
    }
  }, { iterations: 100 });
});
