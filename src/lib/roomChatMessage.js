export const roomChatEditWindowMs = 15 * 60 * 1000;

export function canEditRoomChatMessage(message, userId, now = Date.now()) {
  if (!message || message.deleted_at || message.message_type !== 'text' || message.sender_user_id !== userId) return false;
  const createdAt = new Date(message.created_at).getTime();
  const elapsed = now - createdAt;
  return Number.isFinite(createdAt) && elapsed >= 0 && elapsed <= roomChatEditWindowMs;
}
