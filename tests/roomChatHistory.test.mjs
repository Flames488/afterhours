import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeRoomChatMessages, mergeRoomChatReadReceipts } from '../src/lib/roomChatHistory.js';

const message = (id, createdAt, overrides = {}) => ({
  id,
  created_at: createdAt,
  message_text: id,
  ...overrides,
});

test('message pages merge without duplicates and apply newer edits in chronological order', () => {
  const first = message('first', '2026-01-01T10:00:00.000Z');
  const second = message('second', '2026-01-01T10:01:00.000Z');
  const merged = mergeRoomChatMessages([second], [
    message('first', first.created_at),
    message('second', second.created_at, { message_text: 'Updated' }),
  ]);

  assert.deepEqual(merged.map(item => item.id), ['first', 'second']);
  assert.equal(merged[1].message_text, 'Updated');
});

test('message deletion updates remove previously signed media URLs', () => {
  const photo = message('photo', '2026-01-01T10:00:00.000Z', {
    media_path: 'room/photo.webp',
    media_url: 'https://signed.example/photo.webp',
  });
  const deleted = message('photo', photo.created_at, {
    message_text: 'This message was deleted.',
    media_path: null,
    deleted_at: '2026-01-01T10:01:00.000Z',
  });

  assert.equal(mergeRoomChatMessages([photo], [deleted])[0].media_url, null);
});

test('read-receipt pages merge by message and reader without dropping existing receipts', () => {
  const existing = [{ message_id: 'one', reader_user_id: 'reader-a', read_at: 'old' }];
  const merged = mergeRoomChatReadReceipts(existing, [
    { message_id: 'one', reader_user_id: 'reader-a', read_at: 'new' },
    { message_id: 'two', reader_user_id: 'reader-b', read_at: 'new' },
  ]);

  assert.equal(merged.length, 2);
  assert.equal(merged[0].read_at, 'new');
});
