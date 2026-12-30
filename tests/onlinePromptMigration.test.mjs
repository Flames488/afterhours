import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const migration = await readFile(
  new URL('../supabase/migrations/20261221000700_regular_room_prompt_answers.sql', import.meta.url),
  'utf8',
);

test('regular online prompts are atomically linked to one room turn', () => {
  assert.match(migration, /add column if not exists game_turn_number integer/i);
  assert.match(migration, /create unique index if not exists room_questions_one_game_prompt_per_turn_idx/i);
  assert.match(migration, /function public\.select_game_prompt_with_answerer/i);
  assert.match(migration, /for update/i);
  assert.match(migration, /insert into public\.room_questions[\s\S]*game_turn_number/i);
  assert.match(migration, /v_existing_prompt := true/i);
  assert.match(migration, /if not v_existing_prompt then[\s\S]*update public\.game_rooms/i);
});

test('prompt selection and answers validate the current player and selected recipient', () => {
  assert.match(migration, /v_current_user is distinct from v_uid/i);
  assert.match(migration, /p_answerer_user_id = v_uid or not exists/i);
  assert.match(migration, /v_question\.recipient_user_id <> v_uid/i);
  assert.match(migration, /private\.is_room_member\(v_question\.room_id\)/i);
  assert.match(migration, /turn_number = v_question\.game_turn_number/i);
});

test('host settings reject null values and enforce host identity', () => {
  assert.match(migration, /p_allow_adult is null or p_allow_custom is null/i);
  assert.match(migration, /v_room\.host_user_id <> auth\.uid\(\)/i);
});

test('new mutation RPCs are unavailable to anonymous users', () => {
  assert.match(migration, /revoke execute on function public\.select_game_prompt_with_answerer[\s\S]*from public, anon/i);
  assert.match(migration, /revoke execute on function public\.answer_room_question\(uuid, text\) from public, anon/i);
  assert.match(migration, /grant execute on function public\.select_game_prompt_with_answerer[\s\S]*to authenticated/i);
});
