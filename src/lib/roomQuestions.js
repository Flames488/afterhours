export const MAX_ROOM_QUESTION_LENGTH = 300;
export const MAX_ROOM_ANSWER_LENGTH = 1000;

export function validateRoomQuestion(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return 'Write a question first.';
  if (text.length > MAX_ROOM_QUESTION_LENGTH) return `Keep questions to ${MAX_ROOM_QUESTION_LENGTH} characters or fewer.`;
  return '';
}

export function validateRoomAnswer(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return 'Write an answer first.';
  if (text.length > MAX_ROOM_ANSWER_LENGTH) return `Keep answers to ${MAX_ROOM_ANSWER_LENGTH} characters or fewer.`;
  return '';
}
