import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  SECTIONS, sectionFor, partitionFindings, firstNonEmptySection, carouselReducer, collapsedText, conversationRegionState
} from './src/sections.js';

// server/analysis.mjs does not export its category arrays, so they are copied here.
const tweetCategories = ['News', 'Opinion', 'Meme or humor', 'Possible sarcasm', 'Possible ragebait', 'Possible hate speech', 'Possible fallacy'];
const newsCategories = ['Possible bias', 'Possible fallacy', 'Insufficient evidence'];

test('SECTIONS lists the three Sections in display order', () => {
  assert.deepEqual(SECTIONS, ['Biases', 'Fallacies', 'Other points']);
});

test('sectionFor maps every server category to a Section', () => {
  assert.equal(sectionFor('Possible bias'), 'Biases');
  assert.equal(sectionFor('Opinion'), 'Biases');
  assert.equal(sectionFor('Possible ragebait'), 'Biases');
  assert.equal(sectionFor('Possible fallacy'), 'Fallacies');
  for (const category of ['News', 'Meme or humor', 'Possible sarcasm', 'Possible hate speech', 'Insufficient evidence']) {
    assert.equal(sectionFor(category), 'Other points');
  }
  for (const category of [...tweetCategories, ...newsCategories]) assert.ok(SECTIONS.includes(sectionFor(category)));
});

test('sectionFor falls back to Other points for absent or unknown categories', () => {
  for (const value of [undefined, null, '', 'Unknown', 'possible bias', 42, {}]) assert.equal(sectionFor(value), 'Other points');
});

test('partitionFindings keeps every finding once, in order, without altering it', () => {
  const findings = [
    { category: 'Possible fallacy', quote: 'No se cobra $1.500.' },
    { category: 'Possible bias', quote: 'a' },
    { category: 'News', quote: 'b' },
    { category: 'Opinion', quote: 'c' },
    { quote: 'no category' },
    null
  ];
  const partition = partitionFindings(findings);
  assert.deepEqual(Object.keys(partition), SECTIONS);
  assert.deepEqual(partition.Biases.map(f => f.quote), ['a', 'c']);
  assert.deepEqual(partition.Fallacies.map(f => f.quote), ['No se cobra $1.500.']);
  assert.equal(partition['Other points'].length, 3);
  assert.equal(partition.Biases[0], findings[1]);
  assert.equal(SECTIONS.reduce((n, s) => n + partition[s].length, 0), findings.length);
});

test('partitionFindings returns empty Sections for non-array input', () => {
  for (const value of [undefined, null, 'x', {}, []]) {
    assert.deepEqual(partitionFindings(value), { 'Biases': [], 'Fallacies': [], 'Other points': [] });
  }
});

test('firstNonEmptySection picks the first populated Section or Biases', () => {
  assert.equal(firstNonEmptySection({ 'Biases': [1], 'Fallacies': [2], 'Other points': [3] }), 'Biases');
  assert.equal(firstNonEmptySection({ 'Biases': [], 'Fallacies': [2], 'Other points': [3] }), 'Fallacies');
  assert.equal(firstNonEmptySection({ 'Biases': [], 'Fallacies': [], 'Other points': [3] }), 'Other points');
  assert.equal(firstNonEmptySection({ 'Biases': [], 'Fallacies': [], 'Other points': [] }), 'Biases');
  assert.equal(firstNonEmptySection(undefined), 'Biases');
});

test('carouselReducer wraps in both directions', () => {
  assert.equal(carouselReducer(1, 3, 'next'), 2);
  assert.equal(carouselReducer(3, 3, 'next'), 1);
  assert.equal(carouselReducer(2, 3, 'previous'), 1);
  assert.equal(carouselReducer(1, 3, 'previous'), 3);
  assert.equal(carouselReducer(1, 1, 'next'), 1);
  assert.equal(carouselReducer(1, 1, 'previous'), 1);
});

test('carouselReducer clamps invalid positions and lengths', () => {
  assert.equal(carouselReducer(1, 0, 'next'), 1);
  assert.equal(carouselReducer(5, -2, 'previous'), 1);
  assert.equal(carouselReducer(1, NaN, 'next'), 1);
  assert.equal(carouselReducer(9, 3, 'next'), 2);
  assert.equal(carouselReducer(0, 3, 'previous'), 3);
  assert.equal(carouselReducer(2, 3, 'other'), 2);
  assert.equal(carouselReducer(undefined, 3, undefined), 1);
});

test('collapsedText never alters the text and flags long text only while collapsed', () => {
  const long = 'No se cobra $1.500. '.repeat(20).trim();
  const collapsed = collapsedText(long, false);
  assert.equal(collapsed.visible, long);
  assert.equal(collapsed.isTruncated, true);
  assert.deepEqual(collapsedText(long, true), { visible: long, isTruncated: false });
});

test('collapsedText treats short text and bad input as not truncated', () => {
  assert.deepEqual(collapsedText('Short.', false), { visible: 'Short.', isTruncated: false });
  assert.deepEqual(collapsedText(undefined, false), { visible: '', isTruncated: false });
  assert.deepEqual(collapsedText(null, true), { visible: '', isTruncated: false });
});

test('collapsedText counts line breaks and respects maxLines', () => {
  assert.equal(collapsedText('a\nb\nc\nd', false).isTruncated, true);
  assert.equal(collapsedText('a\r\nb\r\nc', false).isTruncated, false);
  assert.equal(collapsedText('a\nb\nc\nd', false, 4).isTruncated, false);
  assert.equal(collapsedText('x'.repeat(121), false).isTruncated, true);
  assert.equal(collapsedText('x'.repeat(120), false).isTruncated, false);
});

test('conversationRegionState scrolls only the conversation and only with turns', () => {
  assert.deepEqual(conversationRegionState(0), { conversationScrolls: false, analysisViewScrolls: false });
  assert.deepEqual(conversationRegionState(1), { conversationScrolls: true, analysisViewScrolls: false });
  assert.deepEqual(conversationRegionState(7), { conversationScrolls: true, analysisViewScrolls: false });
  assert.deepEqual(conversationRegionState(undefined), { conversationScrolls: false, analysisViewScrolls: false });
  assert.deepEqual(conversationRegionState(-1), { conversationScrolls: false, analysisViewScrolls: false });
});
