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
