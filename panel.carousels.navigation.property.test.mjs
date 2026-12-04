// Feature: panel-stacked-carousels, Property 2: Navigation wrap-around and bounds
// **Validates: Requirements 2.5, 2.6, 2.7, 2.12**
import test from 'node:test';
import assert from 'node:assert/strict';
import { runProperty, loadPanel, entryWith, finding, click, key, text, WINDOW_ID, TAB_ID } from './panel.harness.mjs';
import { cacheKey } from './src/cache.js';

const SECTIONS = [
  { name: 'Fallacies', key: 'fallacies', label: 'Possible fallacies', category: 'Possible fallacy' },
  { name: 'Biases', key: 'biases', label: 'Possible biases', category: 'Opinion' },
  { name: 'Other points', key: 'other', label: 'Other points', category: undefined }
];

test('Property 2: Navigation wrap-around and bounds', async () => {
  await runProperty('Property 2', async rng => {
    // Each section gets M findings (1 to 6) and a random stored starting position.
    const sizes = {}, pos = {}, findings = [], positions = {};
    for (const s of SECTIONS) {
      sizes[s.key] = rng.int(1, 6);
      pos[s.key] = rng.int(1, sizes[s.key]);
      positions[s.name] = pos[s.key];
      for (let i = 0; i < sizes[s.key]; i++) findings.push(finding(s.category, `${s.key} ${i}`, `Detail ${i}`));
    }
    const storage = { [cacheKey(WINDOW_ID, TAB_ID)]: await entryWith(rng.shuffle(findings), positions) };
    const env = await loadPanel(storage);

    const assertShown = s => {
      const m = sizes[s.key], n = pos[s.key];
      assert.ok(n >= 1 && n <= m, `${s.key}: position ${n} outside 1..${m}`);
      assert.equal(text(env.$('position-' + s.key)), `${n} / ${m}`);
      assert.equal(text(env.$('position-text-' + s.key)), `Finding ${n} of ${m}`);
    };
    const move = (s, how, dir) => {
      const id = (dir === 'next' ? 'next-' : 'prev-') + s.key;
      if (how === 'click') click(env.$(id));
      else key(env.$(id), dir === 'next' ? 'ArrowRight' : 'ArrowLeft');
      if (sizes[s.key] > 1) pos[s.key] = ((pos[s.key] - 1 + (dir === 'next' ? 1 : -1) + sizes[s.key]) % sizes[s.key]) + 1;
      return sizes[s.key] > 1;
    };

    for (const s of SECTIONS) assertShown(s);

    // Random sequence of clicks and arrow keys across the three carousels.
    for (let step = rng.int(1, 25); step > 0; step--) {
      const s = rng.pick(SECTIONS);
      const moved = move(s, rng.pick(['click', 'key']), rng.pick(['next', 'previous']));
      assertShown(s);
      if (moved) assert.equal(text(env.$('carousel-live')), `${s.label}: Finding ${pos[s.key]} of ${sizes[s.key]}`);
    }
    for (const s of SECTIONS) assertShown(s);

    // N next then N previous returns to the start, for any N from 1 to M.
    const s = rng.pick(SECTIONS);
    const n = rng.int(1, sizes[s.key]);
    const start = pos[s.key];
    for (let i = 0; i < n; i++) move(s, rng.pick(['click', 'key']), 'next');
    for (let i = 0; i < n; i++) move(s, rng.pick(['click', 'key']), 'previous');
    assert.equal(pos[s.key], start);
    assert.equal(text(env.$('position-' + s.key)), `${start} / ${sizes[s.key]}`);
    assert.equal(text(env.$('position-text-' + s.key)), `Finding ${start} of ${sizes[s.key]}`);
  }, { iterations: 100 });
});
