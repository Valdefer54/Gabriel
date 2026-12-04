import test from 'node:test';
import assert from 'node:assert/strict';
import { SECTIONS, sectionFor, partitionFindings, firstNonEmptySection } from './src/sections.js';

const CATEGORIES = ['Possible bias', 'Opinion', 'Possible ragebait', 'Possible fallacy', 'Insufficient evidence',
  'News', 'Meme or humor', 'Possible sarcasm', 'Possible hate speech', undefined];
const EXPECTED = {
  'Possible bias': 'Biases', 'Opinion': 'Biases', 'Possible ragebait': 'Biases',
  'Possible fallacy': 'Fallacies'
};
const ITERATIONS = 200;
const rnd = n => Math.floor(Math.random() * n);

// Feature: panel-session-cache-carousels, Property 8: Partition invariant with order preservation
test('Property 8: partition places each finding once, keeps order, matches category mapping', () => {
  for (let i = 0; i < ITERATIONS; i += 1) {
    const findings = Array.from({ length: rnd(25) }, (_, id) => {
      const category = CATEGORIES[rnd(CATEGORIES.length)];
      return category === undefined ? { id } : { id, category };
    });
    const label = `input=${JSON.stringify(findings)}`;
    const partition = partitionFindings(findings);
    assert.deepEqual(Object.keys(partition).sort(), [...SECTIONS].sort(), label);
    const total = SECTIONS.reduce((sum, name) => sum + partition[name].length, 0);
    assert.equal(total, findings.length, label);
    const seen = SECTIONS.flatMap(name => partition[name].map(f => f.id)).sort((a, b) => a - b);
    assert.deepEqual(seen, findings.map(f => f.id), `each finding exactly once; ${label}`);
    for (const name of SECTIONS) {
      const expected = findings.filter(f => (EXPECTED[f.category] || 'Other points') === name);
      assert.deepEqual(partition[name], expected, `section ${name}; ${label}`);
      for (const f of partition[name]) assert.equal(sectionFor(f.category), name, label);
    }
  }
});

// Feature: panel-session-cache-carousels, Property 9: Section selection follows non-empty priority
test('Property 9: firstNonEmptySection returns first non-empty Section, else Biases', () => {
  for (let i = 0; i < ITERATIONS; i += 1) {
    const partition = {};
    for (const name of SECTIONS) partition[name] = Array.from({ length: Math.random() < 0.5 ? 0 : 1 + rnd(4) }, (_, k) => ({ k }));
    const expected = SECTIONS.find(name => partition[name].length > 0) || 'Biases';
    assert.equal(firstNonEmptySection(partition), expected, `input=${JSON.stringify(partition)}`);
  }
});
