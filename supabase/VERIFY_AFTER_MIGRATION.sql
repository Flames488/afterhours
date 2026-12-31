-- Run in Supabase SQL Editor after the migration to verify the core objects.
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in ('game_rooms','game_players','game_custom_prompts','room_questions','room_chat_messages','room_400_question_sessions','room_400_question_messages')
order by table_name;

select exists (
  select 1
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'room_400_question_sessions'
    and column_name = 'asked_question_at'
) as numbered_question_timestamps_available;

select exists (
  select 1
  from pg_constraint constraint_row
  where constraint_row.conrelid = 'public.room_400_question_messages'::regclass
    and constraint_row.contype = 'u'
    and (
      select array_agg(attribute_row.attname::text order by key_column.ordinality)
      from unnest(constraint_row.conkey) with ordinality as key_column(attnum, ordinality)
      join pg_attribute attribute_row
        on attribute_row.attrelid = constraint_row.conrelid
       and attribute_row.attnum = key_column.attnum
    ) = array['session_id', 'question_number', 'message_kind']::text[]
) as repeated_question_messages_still_blocked;

select schemaname, tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in ('game_rooms','game_players','game_custom_prompts','room_questions','room_chat_messages','room_400_question_sessions','room_400_question_messages')
order by tablename;

select routine_name
from information_schema.routines
where routine_schema = 'public'
  and routine_name in (
    'create_game_room','join_game_room','set_player_ready','set_player_adult_consent',
    'start_game_room','select_game_prompt','advance_game_turn','add_room_custom_prompt',
    'update_game_room_settings','leave_game_room','remove_game_player','end_game_room',
    'cleanup_expired_game_rooms','ask_room_question','answer_room_question',
    'cleanup_expired_room_questions','send_room_chat_message',
    'send_room_chat_media_message',
    'cleanup_expired_room_chat_messages','get_or_create_room_400_question_session',
    'restart_room_400_question_session','select_room_400_question',
    'submit_room_400_answer','submit_room_400_reply',
    'cleanup_expired_room_400_question_sessions','skip_room_400_question'
  )
order by routine_name;

-- Mutation RPCs should be executable by authenticated users, not anon users.
-- Expired-room cleanup functions are intentionally executable only by privileged operators.
select p.proname,
       pg_get_function_identity_arguments(p.oid) as arguments,
       has_function_privilege('anon', p.oid, 'execute') as anon_can_execute,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_can_execute,
       has_function_privilege('service_role', p.oid, 'execute') as service_role_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'create_game_room','join_game_room','set_player_ready','set_player_adult_consent',
    'start_game_room','select_game_prompt','advance_game_turn','add_room_custom_prompt',
    'update_game_room_settings','leave_game_room','remove_game_player','end_game_room',
    'cleanup_expired_game_rooms','ask_room_question','answer_room_question',
    'cleanup_expired_room_questions','send_room_chat_message',
    'send_room_chat_media_message',
    'cleanup_expired_room_chat_messages','get_or_create_room_400_question_session','restart_room_400_question_session','select_room_400_question','submit_room_400_answer','submit_room_400_reply','cleanup_expired_room_400_question_sessions','skip_room_400_question'
  )
order by p.proname, arguments;

select pubname, schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and schemaname = 'public'
  and tablename in ('game_rooms','game_players','game_custom_prompts','room_questions','room_chat_messages','room_400_question_sessions','room_400_question_messages')
order by tablename;

select schemaname, tablename, policyname, roles, cmd, qual
from pg_policies
where schemaname = 'public' and tablename in ('room_questions','room_chat_messages','room_400_question_sessions','room_400_question_messages')
order by policyname;

select id, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'room-chat-media';

select policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
  and policyname in (
    'room members can upload room chat media',
    'room members can read room chat media',
    'members can remove own room chat uploads'
  )
order by policyname;

select table_name,
       has_table_privilege('anon', format('public.%I', table_name), 'select') as anon_can_read,
       has_table_privilege('authenticated', format('public.%I', table_name), 'select') as authenticated_has_select_grant,
       has_table_privilege('authenticated', format('public.%I', table_name), 'insert') as authenticated_can_insert_directly,
       has_table_privilege('authenticated', format('public.%I', table_name), 'update') as authenticated_can_update_directly,
       has_table_privilege('authenticated', format('public.%I', table_name), 'delete') as authenticated_can_delete_directly
from (values ('room_questions'), ('room_chat_messages'), ('room_400_question_sessions'), ('room_400_question_messages')) as checked_tables(table_name);

-- Verify privileged mutation functions require an authenticated user and do not expose direct writes.
select routine_name, routine_schema
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name in (
    'create_game_room','join_game_room','set_player_ready','set_player_adult_consent',
    'start_game_room','select_game_prompt','advance_game_turn','add_room_custom_prompt',
    'update_game_room_settings','leave_game_room','remove_game_player','end_game_room',
    'ask_room_question','answer_room_question','cleanup_expired_room_questions',
    'send_room_chat_message','cleanup_expired_room_chat_messages',
    'send_room_chat_media_message',
    'get_or_create_room_400_question_session','restart_room_400_question_session',
    'select_room_400_question','submit_room_400_answer','submit_room_400_reply',
    'cleanup_expired_room_400_question_sessions','skip_room_400_question'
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
