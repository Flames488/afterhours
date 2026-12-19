export const MAX_CHAT_MESSAGE_LENGTH = 1000;

export function validateChatMessage(value) {
  const message = typeof value === 'string' ? value.trim() : '';
  if (!message) return 'Write a message before sending.';
  if (message.length > MAX_CHAT_MESSAGE_LENGTH) {
    return `Messages must be ${MAX_CHAT_MESSAGE_LENGTH} characters or fewer.`;
  }
  return '';
}

export function getLocalConversation(messages, firstPlayer, secondPlayer) {
  return messages
    .filter(message => (
      (message.from === firstPlayer && message.to === secondPlayer)
      || (message.from === secondPlayer && message.to === firstPlayer)
    ))
    .sort((left, right) => new Date(left.createdAt) - new Date(right.createdAt));
}
