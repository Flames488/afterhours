import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const migration = await readFile(
  new URL('../supabase/migrations/20261231000100_repeat_room_numbered_questions.sql', import.meta.url),
  'utf8',
);

test('online numbered questions can repeat while preserving unique progress and latest asked time', () => {
  assert.match(migration, /add column if not exists asked_question_at jsonb/i);
  assert.match(migration, /asked_question_at = jsonb_set\([\s\S]*to_jsonb\(now\(\)\)/i);
  assert.match(migration, /when p_question_number = any\(used_question_numbers\) then used_question_numbers/i);
  assert.match(migration, /from pg_constraint[\s\S]*room_400_question_messages[\s\S]*question_number[\s\S]*message_kind/i);
  assert.doesNotMatch(migration, /That question was already used in this session/i);
});

test('repeat-selection RPC retains its room, turn, and recipient authorization checks', () => {
  assert.match(migration, /v_uid is null[\s\S]*Room is not active or has expired/i);
  assert.match(migration, /v_session\.next_user_id <> v_uid/i);
  assert.match(migration, /where room_id = p_room_id and user_id = p_answerer_user_id/i);
  assert.match(migration, /revoke execute on function public\.select_room_400_question\(uuid, integer, uuid\) from public, anon/i);
  assert.match(migration, /grant execute on function public\.select_room_400_question\(uuid, integer, uuid\) to authenticated/i);
});
