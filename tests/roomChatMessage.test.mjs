import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { canEditRoomChatMessage, roomChatEditWindowMs } from '../src/lib/roomChatMessage.js';

const migration = await readFile(
  new URL('../supabase/migrations/20261231001000_room_chat_message_edits.sql', import.meta.url),
  'utf8',
);
const deletionMigration = await readFile(
  new URL('../supabase/migrations/20261231001100_room_chat_message_deletions.sql', import.meta.url),
  'utf8',
);
const editGuardMigration = await readFile(
  new URL('../supabase/migrations/20261231001200_prevent_editing_deleted_messages.sql', import.meta.url),
  'utf8',
);

const message = overrides => ({
  message_type: 'text',
  sender_user_id: 'player-a',
  created_at: new Date(1_000_000).toISOString(),
  ...overrides,
});

test('only the author can edit a text message within the edit window', () => {
  const sentMessage = message({});
  assert.equal(canEditRoomChatMessage(sentMessage, 'player-a', 1_000_000 + roomChatEditWindowMs), true);
  assert.equal(canEditRoomChatMessage(sentMessage, 'player-a', 1_000_001 + roomChatEditWindowMs), false);
  assert.equal(canEditRoomChatMessage(sentMessage, 'player-a', 999_999), false);
  assert.equal(canEditRoomChatMessage(sentMessage, 'player-b', 1_000_001), false);
});

test('attachments and invalid timestamps are not editable', () => {
  assert.equal(canEditRoomChatMessage(message({ message_type: 'image' }), 'player-a', 1_000_001), false);
  assert.equal(canEditRoomChatMessage(message({ deleted_at: new Date(1_000_001).toISOString() }), 'player-a', 1_000_001), false);
  assert.equal(canEditRoomChatMessage(message({ created_at: 'invalid' }), 'player-a', 1_000_001), false);
});

test('database edit RPC enforces active membership, author, type, time, and authenticated access', () => {
  assert.match(migration, /if v_uid is null then raise exception/i);
  assert.match(migration, /where room_id = v_room_id and user_id = v_uid/i);
  assert.match(migration, /v_message\.sender_user_id <> v_uid/i);
  assert.match(migration, /v_message\.message_type <> 'text'/i);
  assert.match(migration, /v_message\.created_at > now\(\)[\s\S]*v_message\.created_at < now\(\) - interval '15 minutes'/i);
  assert.match(migration, /revoke execute on function public\.edit_room_chat_message\(uuid, text\) from public, anon/i);
  assert.match(migration, /grant execute on function public\.edit_room_chat_message\(uuid, text\) to authenticated/i);
});

test('database deletion RPC retains a tombstone, clears content, and restricts deletion to the author', () => {
  assert.match(deletionMigration, /if v_uid is null then raise exception/i);
  assert.match(deletionMigration, /where room_id = v_room_id and user_id = v_uid/i);
  assert.match(deletionMigration, /v_message\.sender_user_id <> v_uid/i);
  assert.match(deletionMigration, /message_text = 'This message was deleted\.'/i);
  assert.match(deletionMigration, /media_path = null[\s\S]*media_mime_type = null[\s\S]*media_size_bytes = null/i);
  assert.match(deletionMigration, /deleted_at = now\(\)/i);
  assert.match(deletionMigration, /returns text/i);
  assert.match(deletionMigration, /revoke execute on function public\.delete_room_chat_message\(uuid\) from public, anon/i);
  assert.match(deletionMigration, /grant execute on function public\.delete_room_chat_message\(uuid\) to authenticated/i);
});

test('database rejects edits to deleted messages', () => {
  assert.match(editGuardMigration, /v_message\.deleted_at is not null[\s\S]*Deleted messages cannot be edited/i);
});
