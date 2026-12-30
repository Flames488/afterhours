import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getPromptAnswerView,
  getRoomQuestionForTurn,
} from '../src/lib/roomPromptAnswers.js';

const question = {
  id: 'question-1',
  room_id: 'room-1',
  game_turn_number: 4,
  asker_user_id: 'player-a',
  recipient_user_id: 'player-b',
  question_text: 'What is something you are proud of?',
  answer_text: null,
  answered_at: null,
};

test('finds only the room question linked to the active turn', () => {
  const rows = [
    { ...question, id: 'old', game_turn_number: 3 },
    { ...question, id: 'other-room', room_id: 'room-2' },
    question,
  ];

  assert.equal(getRoomQuestionForTurn(rows, 'room-1', 4), question);
  assert.equal(getRoomQuestionForTurn(rows, 'room-1', 5), null);
});

test('shows an unanswered prompt only to its asker and selected answerer', () => {
  assert.deepEqual(getPromptAnswerView(question, 'player-a'), {
    role: 'asker',
    hasAnswer: false,
    canSeeAnswer: false,
    answerText: null,
  });
  assert.deepEqual(getPromptAnswerView(question, 'player-b'), {
    role: 'answerer',
    hasAnswer: false,
    canSeeAnswer: false,
    answerText: null,
  });
  assert.equal(getPromptAnswerView(question, 'player-c'), null);
});

test('reveals the persisted answer only to the asker and selected answerer', () => {
  const answered = {
    ...question,
    answer_text: 'I kept going through a difficult year.',
    answered_at: '2026-12-21T18:00:00.000Z',
  };

  const expectedAnswer = {
    hasAnswer: true,
    canSeeAnswer: true,
    answerText: 'I kept going through a difficult year.',
  };
  assert.deepEqual(getPromptAnswerView(answered, 'player-a'), {
    role: 'asker',
    ...expectedAnswer,
  });
  assert.deepEqual(getPromptAnswerView(answered, 'player-b'), {
    role: 'answerer',
    ...expectedAnswer,
  });
  assert.equal(getPromptAnswerView(answered, 'player-c'), null);
});
