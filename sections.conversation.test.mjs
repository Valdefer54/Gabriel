import test from 'node:test';
import assert from 'node:assert/strict';
import { conversationRegionState } from './src/sections.js';

// Feature: panel-session-cache-carousels, Property 12: Conversation region gating by turn count
// Validates: Requirements 6.8, 6.9, 6.10, 6.11, 6.13
test('Conversation_Region scrolls only with at least one turn; Analysis_View never scrolls', () => {
  for (let i = 0; i < 200; i++) {
    const bucket = i % 3;
    const turnCount = bucket === 0 ? 0 : bucket === 1 ? 1 : 2 + Math.floor(Math.random() * 500);
    const state = conversationRegionState(turnCount);
    assert.equal(state.conversationScrolls, turnCount >= 1, `turnCount=${turnCount}`);
    assert.equal(state.analysisViewScrolls, false, `turnCount=${turnCount}`);
  }
});
