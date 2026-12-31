export const NUMBERED_QUESTION_COUNT = 400;
export const MAX_QUESTION_ANSWER_LENGTH = 1000;
export const RECENT_NUMBERED_QUESTION_MS = 5 * 60 * 1000;

export function getNumberedQuestionStatus(askedAt, now = Date.now(), previouslyAsked = false) {
  if (!askedAt) return previouslyAsked ? 'older' : 'unasked';
  const timestamp = typeof askedAt === 'number' ? askedAt : Date.parse(askedAt);
  if (!Number.isFinite(timestamp)) return previouslyAsked ? 'older' : 'unasked';
  return Math.max(0, now - timestamp) < RECENT_NUMBERED_QUESTION_MS ? 'recent' : 'older';
}

export function validateNumberedQuestionBank(source) {
  if (!source || typeof source !== 'object' || source.version !== 1 || !Array.isArray(source.questions)) {
    return { valid: false, questions: [], error: 'The 400 Questions file must use version 1 and contain a questions array.' };
  }
  if (source.questions.length === 0) {
    return { valid: false, questions: [], error: 'The approved 400-question collection has not been added yet.' };
  }
  if (source.questions.length !== NUMBERED_QUESTION_COUNT) {
    return { valid: false, questions: [], error: `Expected exactly ${NUMBERED_QUESTION_COUNT} questions; found ${source.questions.length}.` };
  }

  const questions = [];
  for (let index = 0; index < NUMBERED_QUESTION_COUNT; index += 1) {
    const item = source.questions[index];
    if (!item || item.number !== index + 1 || typeof item.text !== 'string' || !item.text.trim()) {
      return { valid: false, questions: [], error: `Question ${index + 1} must have that exact number and non-empty text.` };
    }
    if (item.text.trim().length > 1000) {
      return { valid: false, questions: [], error: `Question ${index + 1} exceeds the 1000-character limit.` };
    }
    questions.push({ number: item.number, text: item.text.trim() });
  }
  return { valid: true, questions, error: '' };
}

export function createLocalNumberedSession(playerCount) {
  if (!Number.isInteger(playerCount) || playerCount < 2 || playerCount > 10) {
    throw new Error('A numbered-question session requires 2–10 players.');
  }
  return {
    version: 1,
    phase: 'selecting',
    usedQuestionNumbers: [],
    askedQuestionAt: {},
    nextAskerIndex: 0,
    questionNumber: null,
    askerIndex: null,
    answererIndex: null,
    answer: '',
    reply: '',
    handoff: null,
    history: [],
  };
}

export function validateNumberedAnswer(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return 'Write an answer before sending.';
  if (text.length > MAX_QUESTION_ANSWER_LENGTH) return `Answers must be ${MAX_QUESTION_ANSWER_LENGTH} characters or fewer.`;
  return '';
}

export function chooseLocalNumberedQuestion(session, questionNumber, answererIndex, playerCount, askedAt = new Date().toISOString()) {
  if (session?.phase !== 'selecting') throw new Error('This session is not ready for a question.');
  if (!Number.isInteger(questionNumber) || questionNumber < 1 || questionNumber > NUMBERED_QUESTION_COUNT) {
    throw new Error('Choose a question numbered 1–400.');
  }
  if (!Number.isInteger(answererIndex) || answererIndex < 0 || answererIndex >= playerCount || answererIndex === session.nextAskerIndex) {
    throw new Error('Choose a different player to answer.');
  }
  return {
    ...session,
    phase: 'answering',
    usedQuestionNumbers: session.usedQuestionNumbers.includes(questionNumber)
      ? session.usedQuestionNumbers
      : [...session.usedQuestionNumbers, questionNumber],
    askedQuestionAt: { ...(session.askedQuestionAt || {}), [questionNumber]: askedAt },
    questionNumber,
    askerIndex: session.nextAskerIndex,
    answererIndex,
    answer: '',
    reply: '',
    handoff: 'answerer',
  };
}

export function submitLocalNumberedAnswer(session, answer) {
  if (session?.phase !== 'answering') throw new Error('This question is not waiting for an answer.');
  const error = validateNumberedAnswer(answer);
  if (error) throw new Error(error);
  return { ...session, phase: 'replying', answer: answer.trim(), handoff: 'asker' };
}

export function submitLocalNumberedReply(session, reply) {
  if (session?.phase !== 'replying') throw new Error('This question is not waiting for a reply.');
  const error = validateNumberedAnswer(reply);
  if (error) throw new Error(error);
  const history = [...session.history, {
    questionNumber: session.questionNumber,
    askerIndex: session.askerIndex,
    answererIndex: session.answererIndex,
    answer: session.answer,
    reply: reply.trim(),
  }];
  const complete = session.usedQuestionNumbers.length === NUMBERED_QUESTION_COUNT;
  return {
    ...session,
    phase: complete ? 'complete' : 'selecting',
    nextAskerIndex: session.answererIndex,
    questionNumber: null,
    askerIndex: null,
    answererIndex: null,
    answer: '',
    reply: '',
    handoff: complete ? null : 'next',
    history,
  };
}

export function acceptLocalNumberedHandoff(session) {
  if (!['answerer', 'asker', 'next'].includes(session?.handoff)) return session;
  return { ...session, handoff: null };
}

export function getLocalNumberedReplyForNextAsker(session) {
  const latest = session?.history?.at(-1);
  if (
    !['selecting', 'complete'].includes(session?.phase) ||
    session.handoff ||
    latest?.answererIndex !== session.nextAskerIndex
  ) return null;
  return latest;
}

export function getRoomNumberedReplyForRecipient(session, messages, userId) {
  if (!userId || !['selecting', 'completed'].includes(session?.state) || session.next_user_id !== userId) return null;
  const latest = messages.at(-1);
  if (
    latest?.session_id !== session.id ||
    latest.message_kind !== 'reply' ||
    latest.recipient_user_id !== userId
  ) return null;
  return latest;
}
