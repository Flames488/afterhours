export function mergeRoomChatMessages(current, incoming) {
  const messages = new Map(current.map(message => [message.id, message]));
  for (const message of incoming) {
    const previous = messages.get(message.id);
    const merged = { ...previous, ...message };
    if (message.deleted_at || (previous?.media_path && previous.media_path !== message.media_path)) {
      merged.media_url = null;
    }
    messages.set(message.id, merged);
  }
  return [...messages.values()].sort((left, right) => {
    const timeDifference = Date.parse(left.created_at) - Date.parse(right.created_at);
    if (Number.isFinite(timeDifference) && timeDifference !== 0) return timeDifference;
    return left.id.localeCompare(right.id);
  });
}

export function mergeRoomChatReadReceipts(current, incoming) {
  const receipts = new Map(current.map(receipt => [
    `${receipt.message_id}:${receipt.reader_user_id}`,
    receipt,
  ]));
  for (const receipt of incoming) {
    receipts.set(`${receipt.message_id}:${receipt.reader_user_id}`, receipt);
  }
  return [...receipts.values()];
}
