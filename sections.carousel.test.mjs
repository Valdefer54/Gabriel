import test from 'node:test';
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { carouselReducer } from './src/sections.js';

const iterations = 200;

// Feature: panel-session-cache-carousels, Property 10: Carousel bounds and round trip
// Validates: Requirements 5.14, 5.6, 5.7
test('Property 10: position stays within [1, M] for any next/previous sequence', () => {
  for (let i = 0; i < iterations; i++) {
    const length = randomInt(1, 7);
    const start = randomInt(1, length + 1);
    const actions = Array.from({ length: randomInt(0, 40) }, () => (randomInt(2) ? 'next' : 'previous'));
    let position = start;
    actions.forEach((action, step) => {
      position = carouselReducer(position, length, action);
      assert.ok(
        Number.isInteger(position) && position >= 1 && position <= length,
        `out of bounds: ${JSON.stringify({ length, start, actions, step, position })}`
      );
    });
  }
});

// Feature: panel-session-cache-carousels, Property 10: Carousel bounds and round trip
test('Property 10: N next then N previous returns to the starting position', () => {
  for (let i = 0; i < iterations; i++) {
    const length = randomInt(1, 7);
    const start = randomInt(1, length + 1);
    const n = randomInt(0, 20);
    let position = start;
    for (let k = 0; k < n; k++) position = carouselReducer(position, length, 'next');
    for (let k = 0; k < n; k++) position = carouselReducer(position, length, 'previous');
    assert.equal(position, start, `round trip failed: ${JSON.stringify({ length, start, n, position })}`);
  }
});

// Feature: panel-session-cache-carousels, Property 10: Carousel bounds and round trip
test('Property 10: N previous then N next also returns to the starting position', () => {
  for (let i = 0; i < iterations; i++) {
    const length = randomInt(1, 7);
    const start = randomInt(1, length + 1);
    const n = randomInt(0, 20);
    let position = start;
    for (let k = 0; k < n; k++) position = carouselReducer(position, length, 'previous');
    for (let k = 0; k < n; k++) position = carouselReducer(position, length, 'next');
    assert.equal(position, start, `reverse round trip failed: ${JSON.stringify({ length, start, n, position })}`);
  }
});
