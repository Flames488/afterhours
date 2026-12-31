import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getAutomaticQuestionRecipient,
  getNumberedQuestionNotification,
  getRoomBackScreen,
  getRoomPresenceUsers,
  getRoomScreenAfterRefresh,
} from '../src/lib/onlineRoomState.js';

test('room presence reports distinct connected members and other typists', () => {
  const result = getRoomPresenceUsers({
    tabA: [
      { user_id: 'player-a', typing: false },
      { user_id: 'player-b', typing: true },
    ],
    tabB: [{ user_id: 'player-b', typing: true }],
    tabC: [{ typing: true }],
  }, 'player-a');

  assert.deepEqual(result, {
    onlineUserIds: ['player-a', 'player-b'],
    typingUserIds: ['player-b'],
  });
});

test('two-player rooms automatically target the other room member', () => {
  const players = [
    { user_id: 'player-a' },
    { user_id: 'player-b' },
  ];

  assert.equal(getAutomaticQuestionRecipient(players, 'player-a'), 'player-b');
  assert.equal(getAutomaticQuestionRecipient(players, 'player-b'), 'player-a');
  assert.equal(getAutomaticQuestionRecipient(players, null), null);
  assert.equal(getAutomaticQuestionRecipient(players, 'outsider'), null);
  assert.equal(getAutomaticQuestionRecipient([...players, { user_id: 'player-c' }], 'player-a'), null);
});

test('room refresh preserves active screens and moves the lobby into the game', () => {
  assert.equal(getRoomScreenAfterRefresh('lobby', 'playing'), 'game');
  assert.equal(getRoomScreenAfterRefresh('400', 'playing'), '400');
  assert.equal(getRoomScreenAfterRefresh('chat', 'playing'), 'chat');
  assert.equal(getRoomScreenAfterRefresh('truth-categories', 'playing'), 'truth-categories');
  assert.equal(getRoomScreenAfterRefresh('400', 'finished'), 'finished');
});

test('room Back navigation stays on the finished screen after the host ends the room', () => {
  assert.equal(getRoomBackScreen('waiting'), 'lobby');
  assert.equal(getRoomBackScreen('playing'), 'game');
  assert.equal(getRoomBackScreen('finished'), 'finished');
});

test('only the selected answerer receives the question notification', () => {
  const session = {
    id: 'session-1',
    state: 'answering',
    current_question_number: 42,
    asker_user_id: 'player-a',
    answerer_user_id: 'player-b',
    next_user_id: 'player-a',
  };

  assert.deepEqual(getNumberedQuestionNotification(session, [], 'player-b'), {
    key: 'session-1:answering:42',
    text: 'Question 42 is waiting for your answer.',
  });
  assert.equal(getNumberedQuestionNotification(session, [], 'player-a'), null);
  assert.equal(getNumberedQuestionNotification(session, [], 'outsider'), null);
});

test('the asker is notified when the answer arrives and only the recipient sees the reply', () => {
  const replying = {
    id: 'session-1',
    state: 'replying',
    current_question_number: 42,
    asker_user_id: 'player-a',
    answerer_user_id: 'player-b',
    next_user_id: 'player-a',
  };
  const answer = {
    id: 'answer-1',
    session_id: 'session-1',
    question_number: 42,
    message_kind: 'answer',
    sender_user_id: 'player-b',
    recipient_user_id: 'player-a',
    message_text: 'Answer',
  };

  assert.deepEqual(getNumberedQuestionNotification(replying, [answer], 'player-a'), {
    key: 'session-1:replying:42',
    text: 'An answer to Question 42 is ready for you.',
  });
  assert.equal(getNumberedQuestionNotification(replying, [answer], 'player-b'), null);

  const selecting = {
    id: 'session-1',
    state: 'selecting',
    next_user_id: 'player-b',
  };
  const reply = {
    id: 'reply-1',
    session_id: 'session-1',
    question_number: 42,
    message_kind: 'reply',
    sender_user_id: 'player-a',
    recipient_user_id: 'player-b',
    message_text: 'Reply',
  };

  assert.deepEqual(getNumberedQuestionNotification(selecting, [answer, reply], 'player-b'), {
    key: 'session-1:reply:reply-1',
    text: 'A reply to Question 42 is ready for you.',
  });
  assert.equal(getNumberedQuestionNotification(selecting, [answer, reply], 'player-a'), null);
});
