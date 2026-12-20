-- Add authorized skip support for 400-question answer turns.
-- This migration only adds a new RPC; it does not alter migrations 001–005 or existing rows.

create or replace function public.skip_room_400_question(p_room_id uuid)
returns void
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

  select * into v_session
  from public.room_400_question_sessions
  where room_id = p_room_id and is_active and expires_at > now()
  for update;
  if not found then raise exception 'Question session not found or expired'; end if;

  if v_session.state = 'answering' then
    if v_session.answerer_user_id <> v_uid then
      raise exception 'Only the selected answerer can skip this question';
    end if;
  elsif v_session.state = 'replying' then
    if v_session.asker_user_id <> v_uid then
      raise exception 'Only the original asker can finish or skip this question';
    end if;
  else
    raise exception 'There is no question waiting for a skip';
  end if;

  update public.room_400_question_sessions
  set state = 'selecting',
      next_user_id = answerer_user_id,
      current_question_number = null,
      asker_user_id = null,
      answerer_user_id = null,
      updated_at = now()
  where id = v_session.id;
end;
$$;

revoke execute on function public.skip_room_400_question(uuid) from public, anon;
grant execute on function public.skip_room_400_question(uuid) to authenticated;
