import test from 'node:test';
import assert from 'node:assert/strict';
import { nextPlayerIndex, pickUnusedPrompt, validateCustomPrompt } from '../src/lib/gameEngine.js';
import { getLocalConversation, validateChatMessage } from '../src/lib/localChat.js';
import { validateRoomAnswer, validateRoomQuestion } from '../src/lib/roomQuestions.js';
import { normalizeRoomCode, validateRoomCode } from '../src/lib/roomInput.js';
import {
  acceptLocalNumberedHandoff,
  chooseLocalNumberedQuestion,
  createLocalNumberedSession,
  getLocalNumberedReplyForNextAsker,
  getNumberedQuestionStatus,
  getRoomNumberedReplyForRecipient,
  submitLocalNumberedAnswer,
  submitLocalNumberedReply,
  validateNumberedAnswer,
  validateNumberedQuestionBank,
} from '../src/lib/questions400.js';
import { normalizeApproved400QuestionText, parseApproved400QuestionText } from '../src/lib/questionBankImporter.js';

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

test('room codes normalize separators and reject ambiguous alphabet characters', () => {
  assert.equal(normalizeRoomCode('abcd-efgh'), 'ABCDEFGH');
  assert.equal(validateRoomCode('abcd efgh'), '');
  assert.match(validateRoomCode('ABC0EFGH'), /digits 2–9/);
  assert.match(validateRoomCode('ABC'), /8-character/);
});

test('chat messages reject empty and oversized bodies', () => {
  assert.match(validateChatMessage('  '), /message/i);
  assert.equal(validateChatMessage('  Hello there  '), '');
  assert.match(validateChatMessage('x'.repeat(1001)), /1000/);
});

test('local chat threads include only messages exchanged by the selected players', () => {
  const messages = [
    { from: 0, to: 1, text: 'Question', createdAt: '2026-12-19T10:00:00.000Z' },
    { from: 2, to: 1, text: 'Other thread', createdAt: '2026-12-19T10:01:00.000Z' },
    { from: 1, to: 0, text: 'Reply', createdAt: '2026-12-19T10:02:00.000Z' },
  ];
  assert.deepEqual(getLocalConversation(messages, 0, 1).map(message => message.text), ['Question', 'Reply']);
});

test('400 Questions bank rejects missing, misnumbered, duplicate, and incomplete content', () => {
  const fixture = Array.from({ length: 400 }, (_, index) => ({ number: index + 1, text: `Fixture ${index + 1}` }));
  assert.match(validateNumberedQuestionBank({ version: 1, questions: [] }).error, /not been added/i);
  assert.equal(validateNumberedQuestionBank({ version: 1, questions: fixture }).valid, true);
  assert.match(validateNumberedQuestionBank({ version: 1, questions: fixture.slice(0, 399) }).error, /exactly 400/);
  assert.match(validateNumberedQuestionBank({ version: 1, questions: fixture.map((item, index) => index === 1 ? { ...item, number: 1 } : item) }).error, /Question 2/);
  assert.match(validateNumberedQuestionBank({ version: 1, questions: fixture.map((item, index) => index === 5 ? { ...item, text: '  ' } : item) }).error, /Question 6/);
});

test('local numbered questions allow repeats, retain unique progress, and gate answer/reply handoffs', () => {
  let session = createLocalNumberedSession(3);
  session = chooseLocalNumberedQuestion(session, 17, 1, 3, '2026-03-01T10:00:00.000Z');
  assert.deepEqual(session.usedQuestionNumbers, [17]);
  assert.equal(session.handoff, 'answerer');
  session = acceptLocalNumberedHandoff(session);
  session = submitLocalNumberedAnswer(session, 'An answer');
  assert.equal(session.handoff, 'asker');
  session = acceptLocalNumberedHandoff(session);
  session = submitLocalNumberedReply(session, 'A reply');
  assert.equal(session.nextAskerIndex, 1);
  assert.equal(session.history[0].questionNumber, 17);
  assert.equal(session.handoff, 'next');
  session = acceptLocalNumberedHandoff(session);
  session = chooseLocalNumberedQuestion(session, 17, 2, 3, '2026-03-01T10:10:00.000Z');
  assert.deepEqual(session.usedQuestionNumbers, [17]);
  assert.equal(session.askedQuestionAt[17], '2026-03-01T10:10:00.000Z');
  assert.equal(getNumberedQuestionStatus(session.askedQuestionAt[17], Date.parse('2026-03-01T10:10:00.001Z')), 'recent');
  assert.equal(getNumberedQuestionStatus(session.askedQuestionAt[17], Date.parse('2026-03-01T10:15:00.000Z')), 'older');
  assert.equal(validateNumberedAnswer('  '), 'Write an answer before sending.');
});

test('400-question replies become visible only to the intended next player after handoff', () => {
  let local = createLocalNumberedSession(3);
  local = chooseLocalNumberedQuestion(local, 17, 1, 3);
  local = acceptLocalNumberedHandoff(local);
  local = submitLocalNumberedAnswer(local, 'An answer');
  local = acceptLocalNumberedHandoff(local);
  local = submitLocalNumberedReply(local, 'A reply');
  assert.equal(getLocalNumberedReplyForNextAsker(local), null);
  local = acceptLocalNumberedHandoff(local);
  assert.equal(getLocalNumberedReplyForNextAsker(local)?.reply, 'A reply');
  local = chooseLocalNumberedQuestion(local, 18, 2, 3);
  assert.equal(getLocalNumberedReplyForNextAsker(local), null);

  let finalLocal = createLocalNumberedSession(2);
  finalLocal = {
    ...finalLocal,
    usedQuestionNumbers: Array.from({ length: 399 }, (_, index) => index + 1),
  };
  finalLocal = chooseLocalNumberedQuestion(finalLocal, 400, 1, 2);
  finalLocal = acceptLocalNumberedHandoff(finalLocal);
  finalLocal = submitLocalNumberedAnswer(finalLocal, 'Final answer');
  finalLocal = acceptLocalNumberedHandoff(finalLocal);
  finalLocal = submitLocalNumberedReply(finalLocal, 'Final reply');
  assert.equal(finalLocal.phase, 'complete');
  assert.equal(getLocalNumberedReplyForNextAsker(finalLocal)?.reply, 'Final reply');

  const session = { id: 'session-1', state: 'selecting', next_user_id: 'player-b' };
  const message = {
    session_id: 'session-1',
    message_kind: 'reply',
    recipient_user_id: 'player-b',
    sender_user_id: 'player-a',
    message_text: 'A reply',
  };
  assert.equal(getRoomNumberedReplyForRecipient(session, [message], 'player-b'), message);
  assert.equal(getRoomNumberedReplyForRecipient(session, [message], 'player-a'), null);
  assert.equal(getRoomNumberedReplyForRecipient(session, [{ ...message, session_id: 'old-session' }], 'player-b'), null);
  assert.equal(getRoomNumberedReplyForRecipient({ ...session, state: 'completed' }, [message], 'player-b'), message);
});

test('approved 400-question importer requires contiguous numbering and unique text', () => {
  const valid = Array.from({ length: 400 }, (_, index) => `${index + 1}. Approved question ${index + 1}`).join('\n');
  const parsed = parseApproved400QuestionText(valid);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.questions.length, 400);
  assert.equal(parsed.questions[399].number, 400);
  assert.equal(parsed.questions[399].text, 'Approved question 400');

  const missing288 = valid.split('\n').filter(line => !line.startsWith('288.'));
  assert.match(parseApproved400QuestionText(missing288.join('\n')).error, /missing or invalid entries/i);

  const duplicate = valid.replace('400. Approved question 400', '399. Approved question 399');
  assert.match(parseApproved400QuestionText(duplicate).error, /Question 399 appears more than once|Duplicate question text/i);
});

test('supplied duplicate/missing-number collections normalize to exactly 400 unique questions', () => {
  const normalizedSource = [
    ...Array.from({ length: 287 }, (_, index) => `${index + 1}. Unique ${index + 1}`),
    '289. Unique 289',
    ...Array.from({ length: 112 }, (_, index) => `${290 + index}. Extra ${290 + index}`),
  ].join('\n');
  const normalized = normalizeApproved400QuestionText(normalizedSource);
  assert.equal(normalized.valid, true);
  assert.equal(normalized.questions.length, 400);
  assert.equal(normalized.questions[399].number, 400);
  assert.equal(new Set(normalized.questions.map(question => question.text)).size, 400);
});
