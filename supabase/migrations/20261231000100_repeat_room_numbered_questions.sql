-- Keep a per-question timestamp for the room deck, while allowing repeats.
alter table public.room_400_question_sessions
  add column if not exists asked_question_at jsonb not null default '{}'::jsonb;

update public.room_400_question_sessions session
set asked_question_at = coalesce((
  select jsonb_object_agg(asked.question_number::text, to_jsonb(session.updated_at))
  from unnest(session.used_question_numbers) as asked(question_number)
), '{}'::jsonb)
where session.asked_question_at = '{}'::jsonb
  and cardinality(session.used_question_numbers) > 0;

do $$
declare
  v_constraint name;
begin
  select constraint_row.conname into v_constraint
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
  limit 1;

  if v_constraint is not null then
    execute format('alter table public.room_400_question_messages drop constraint %I', v_constraint);
  end if;
end;
$$;

create or replace function public.select_room_400_question(
  p_room_id uuid,
  p_question_number integer,
  p_answerer_user_id uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_session public.room_400_question_sessions%rowtype;
begin
  if v_uid is null then raise exception 'Sign in required'; end if;
  if not exists (
    select 1 from public.game_rooms
    where id = p_room_id and status = 'playing' and expires_at > now()
  ) then raise exception 'Room is not active or has expired'; end if;
  if not exists (
    select 1 from public.game_players where room_id = p_room_id and user_id = v_uid
  ) then raise exception 'You are not a member of this room'; end if;
  if p_question_number is null or p_question_number not between 1 and 400 then
    raise exception 'Choose a question numbered 1–400';
  end if;
  if p_answerer_user_id is null or p_answerer_user_id = v_uid then
    raise exception 'Choose another player to answer';
  end if;

  select * into v_session from public.room_400_question_sessions
  where room_id = p_room_id and is_active and expires_at > now()
  for update;
  if not found or v_session.state <> 'selecting' then
    raise exception 'The question session is not ready for a selection';
  end if;
  if v_session.next_user_id <> v_uid then raise exception 'It is not your turn to choose'; end if;
  if not exists (
    select 1 from public.game_players
    where room_id = p_room_id and user_id = p_answerer_user_id
  ) then raise exception 'The answerer is not a member of this room'; end if;

  update public.room_400_question_sessions
  set state = 'answering',
      used_question_numbers = case
        when p_question_number = any(used_question_numbers) then used_question_numbers
        else array_append(used_question_numbers, p_question_number)
      end,
      asked_question_at = jsonb_set(
        asked_question_at,
        array[p_question_number::text],
        to_jsonb(now()),
        true
      ),
      current_question_number = p_question_number,
      asker_user_id = v_uid,
      answerer_user_id = p_answerer_user_id,
      updated_at = now()
  where id = v_session.id;
end;
$$;

revoke execute on function public.select_room_400_question(uuid, integer, uuid) from public, anon;
grant execute on function public.select_room_400_question(uuid, integer, uuid) to authenticated;
