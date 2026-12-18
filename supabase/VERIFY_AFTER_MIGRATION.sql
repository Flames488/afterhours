-- Run in Supabase SQL Editor after the migration to verify the core objects.
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in ('game_rooms','game_players','game_custom_prompts')
order by table_name;

select schemaname, tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in ('game_rooms','game_players','game_custom_prompts')
order by tablename;

select routine_name
from information_schema.routines
where routine_schema = 'public'
  and routine_name in (
    'create_game_room','join_game_room','set_player_ready','set_player_adult_consent',
    'start_game_room','select_game_prompt','advance_game_turn','add_room_custom_prompt',
    'update_game_room_settings','leave_game_room'
  )
order by routine_name;

select pubname, schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and schemaname = 'public'
  and tablename in ('game_rooms','game_players','game_custom_prompts')
order by tablename;

-- Verify privileged mutation functions require an authenticated user and do not expose direct writes.
select routine_name, routine_schema
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name in (
    'create_game_room','join_game_room','set_player_ready','set_player_adult_consent',
    'start_game_room','select_game_prompt','advance_game_turn','add_room_custom_prompt',
    'update_game_room_settings','leave_game_room','remove_game_player','end_game_room'
  )
order by routine_name, grantee;

-- These checks should return zero rows for a clean migration:
select 'rooms without a host member' as check_name, count(*) as failures
from public.game_rooms r
where not exists (
  select 1 from public.game_players p
  where p.room_id=r.id and p.user_id=r.host_user_id and p.is_host
)
union all
select 'rooms above 10 players', count(*)
from (
  select room_id from public.game_players group by room_id having count(*) > 10
) too_full
union all
select 'expired rooms still marked active', count(*)
from public.game_rooms
where expires_at <= now() and status in ('waiting','playing');
