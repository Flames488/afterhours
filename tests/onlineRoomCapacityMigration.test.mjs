import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const migration = await readFile(
  new URL('../supabase/migrations/20261218000200_harden_truth_dare_room_rpcs.sql', import.meta.url),
  'utf8',
);
const joinFunction = migration.match(/create or replace function public\.join_game_room[\s\S]*?\n\$\$;/i)?.[0] || '';

test('online room joins serialize capacity checks and reject the eleventh player', () => {
  assert.notEqual(joinFunction, '');
  const lockPosition = joinFunction.indexOf('for update');
  const capacityPosition = joinFunction.indexOf('select count(*) into v_count');
  assert.ok(lockPosition >= 0 && capacityPosition > lockPosition);
  assert.match(joinFunction, /if v_count >= 10 then raise exception 'This room is full \(10 players maximum\)'/i);
});
