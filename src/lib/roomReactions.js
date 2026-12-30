export const roomReactionEmojis = Object.freeze(['💜', '😂', '🔥', '👏', '😮', '🙌']);

export function isRoomReaction(value) {
  return typeof value === 'string' && roomReactionEmojis.includes(value);
}
