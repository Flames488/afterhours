import test from 'node:test';
import assert from 'node:assert/strict';
import { nextPlayerIndex, pickUnusedPrompt, validateCustomPrompt } from '../src/lib/gameEngine.js';
import { validateRoomAnswer, validateRoomQuestion } from '../src/lib/roomQuestions.js';

test('player rotation wraps from the last player', () => {
  assert.equal(nextPlayerIndex(0, 10), 1);
  assert.equal(nextPlayerIndex(9, 10), 0);
});

test('prompt selection excludes used prompts', () => {
  assert.equal(
    pickUnusedPrompt({ bank: ['A', 'B', 'C'], used: ['A', 'B'], random: () => 0 }),
    'C'
  );
});

test('prompt selection falls back clearly when a pool is exhausted', () => {
  assert.equal(
    pickUnusedPrompt({ bank: ['A', 'B'], used: ['A', 'B'], random: () => 0 }),
    'A'
  );
});

test('returns no prompt when a category has no prompts', () => {
  assert.equal(pickUnusedPrompt({ bank: [], used: [], random: () => 0 }), null);
});

test('custom prompts require a 5-180 character body', () => {
  assert.equal(validateCustomPrompt('  Ask a question  '), '');
  assert.match(validateCustomPrompt('test'), /5/);
  assert.match(validateCustomPrompt('x'.repeat(181)), /180/);
});

test('Ask Anything questions enforce non-empty text and the server length limit', () => {
  assert.match(validateRoomQuestion('  '), /question/i);
  assert.equal(validateRoomQuestion('  What is your favourite song?  '), '');
  assert.match(validateRoomQuestion('x'.repeat(301)), /300/);
});

test('Ask Anything answers enforce non-empty text and the server length limit', () => {
  assert.match(validateRoomAnswer('  '), /answer/i);
  assert.equal(validateRoomAnswer('  I would choose jazz.  '), '');
  assert.match(validateRoomAnswer('x'.repeat(1001)), /1000/);
});
