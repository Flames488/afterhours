-- Durable, room-scoped state for the optional 1–400 question session.
-- Question text stays in the client data file; no question content is invented here.

create table if not exists public.room_400_question_sessions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  is_active boolean not null default true,
  state text not null default 'selecting'
    check (state in ('selecting', 'answering', 'replying', 'completed')),
  used_question_numbers integer[] not null default '{}',
  next_user_id uuid not null references auth.users(id) on delete cascade,
  current_question_number integer,
  asker_user_id uuid references auth.users(id) on delete cascade,
  answerer_user_id uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (
    (state in ('selecting', 'completed')
      and current_question_number is null
      and asker_user_id is null
      and answerer_user_id is null)
    or
    (state in ('answering', 'replying')
      and current_question_number between 1 and 400
      and asker_user_id is not null
      and answerer_user_id is not null
      and asker_user_id <> answerer_user_id)
  )
);

create unique index if not exists room_400_question_sessions_one_active_idx
  on public.room_400_question_sessions(room_id) where is_active;
create index if not exists room_400_question_sessions_expiry_idx
  on public.room_400_question_sessions(expires_at);

create table if not exists public.room_400_question_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.room_400_question_sessions(id) on delete cascade,
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  question_number integer not null check (question_number between 1 and 400),
  sender_user_id uuid not null references auth.users(id) on delete cascade,
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  message_kind text not null check (message_kind in ('answer', 'reply')),
  message_text text not null check (char_length(btrim(message_text)) between 1 and 1000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (sender_user_id <> recipient_user_id),
  unique(session_id, question_number, message_kind)
);

create index if not exists room_400_question_messages_session_idx
  on public.room_400_question_messages(session_id, created_at);

alter table public.room_400_question_sessions enable row level security;
alter table public.room_400_question_messages enable row level security;
revoke all on public.room_400_question_sessions, public.room_400_question_messages from anon, authenticated;
grant select on public.room_400_question_sessions, public.room_400_question_messages to authenticated;

drop policy if exists "active room members can read numbered question sessions"
  on public.room_400_question_sessions;
create policy "active room members can read numbered question sessions"
on public.room_400_question_sessions
for select to authenticated
using (
  is_active
  and expires_at > now()
  and private.is_room_member(room_id)
  and exists (
    select 1 from public.game_rooms r
    where r.id = room_id and r.status = 'playing' and r.expires_at > now()
  )
);

drop policy if exists "question participants can read numbered question messages"
  on public.room_400_question_messages;
create policy "question participants can read numbered question messages"
on public.room_400_question_messages
for select to authenticated
using (
  expires_at > now()
  and private.is_room_member(room_id)
  and (sender_user_id = (select auth.uid()) or recipient_user_id = (select auth.uid()))
  and exists (
    select 1 from public.room_400_question_sessions s
    where s.id = session_id and s.room_id = room_id and s.is_active and s.expires_at > now()
  )
  and exists (
    select 1 from public.game_rooms r
    where r.id = room_id and r.status = 'playing' and r.expires_at > now()
  )
);

create or replace function public.get_or_create_room_400_question_session(p_room_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_room public.game_rooms%rowtype;
  v_session_id uuid;
begin
  if v_uid is null then raise exception 'Sign in required'; end if;

  select * into v_room from public.game_rooms
  where id = p_room_id and status = 'playing' and expires_at > now()
  for update;
  if not found then raise exception 'Room is not active or has expired'; end if;
  if not exists (
    select 1 from public.game_players where room_id = p_room_id and user_id = v_uid
  ) then raise exception 'You are not a member of this room'; end if;

  select id into v_session_id
  from public.room_400_question_sessions
  where room_id = p_room_id and is_active and expires_at > now();
  if v_session_id is not null then return v_session_id; end if;

  insert into public.room_400_question_sessions(room_id, next_user_id, expires_at)
  values (p_room_id, v_room.host_user_id, least(v_room.expires_at, now() + interval '24 hours'))
  returning id into v_session_id;
  return v_session_id;
end;
$$;

create or replace function public.restart_room_400_question_session(p_room_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_room public.game_rooms%rowtype;
  v_session_id uuid;
begin
  if v_uid is null then raise exception 'Sign in required'; end if;
  select * into v_room from public.game_rooms
  where id = p_room_id and status = 'playing' and expires_at > now()
  for update;
  if not found then raise exception 'Room is not active or has expired'; end if;
  if not exists (
    select 1 from public.game_players where room_id = p_room_id and user_id = v_uid
  ) then raise exception 'You are not a member of this room'; end if;
  if v_room.host_user_id <> v_uid then raise exception 'Only the host can restart this session'; end if;

  update public.room_400_question_sessions
  set is_active = false, updated_at = now()
  where room_id = p_room_id and is_active;

  insert into public.room_400_question_sessions(room_id, next_user_id, expires_at)
  values (p_room_id, v_room.host_user_id, least(v_room.expires_at, now() + interval '24 hours'))
  returning id into v_session_id;
  return v_session_id;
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
  if p_question_number = any(v_session.used_question_numbers) then
    raise exception 'That question was already used in this session';
  end if;
  if not exists (
    select 1 from public.game_players
    where room_id = p_room_id and user_id = p_answerer_user_id
  ) then raise exception 'The answerer is not a member of this room'; end if;

  update public.room_400_question_sessions
  set state = 'answering',
      used_question_numbers = array_append(used_question_numbers, p_question_number),
      current_question_number = p_question_number,
      asker_user_id = v_uid,
      answerer_user_id = p_answerer_user_id,
      updated_at = now()
  where id = v_session.id;
end;
$$;

create or replace function public.submit_room_400_answer(p_room_id uuid, p_answer_text text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_session public.room_400_question_sessions%rowtype;
  v_message_id uuid;
begin
  if v_uid is null then raise exception 'Sign in required'; end if;
  if char_length(btrim(coalesce(p_answer_text, ''))) not between 1 and 1000 then
    raise exception 'Answer must be 1–1000 characters';
  end if;
  if not exists (
    select 1 from public.game_rooms
    where id = p_room_id and status = 'playing' and expires_at > now()
  ) then raise exception 'Room is not active or has expired'; end if;
  if not exists (
    select 1 from public.game_players where room_id = p_room_id and user_id = v_uid
  ) then raise exception 'You are not a member of this room'; end if;

  select * into v_session from public.room_400_question_sessions
  where room_id = p_room_id and is_active and expires_at > now()
  for update;
  if not found or v_session.state <> 'answering' then raise exception 'This question is not waiting for an answer'; end if;
  if v_session.answerer_user_id <> v_uid then raise exception 'Only the selected player can answer'; end if;
  if (
    select count(*) from public.room_400_question_messages
    where room_id = p_room_id and sender_user_id = v_uid and created_at > now() - interval '1 minute'
  ) >= 30 then raise exception 'Too many answers or replies sent recently'; end if;

  insert into public.room_400_question_messages(
    session_id, room_id, question_number, sender_user_id, recipient_user_id,
    message_kind, message_text, expires_at
  ) values (
    v_session.id, p_room_id, v_session.current_question_number, v_uid, v_session.asker_user_id,
    'answer', btrim(p_answer_text), least(v_session.expires_at, now() + interval '24 hours')
  ) returning id into v_message_id;

  update public.room_400_question_sessions
  set state = 'replying', updated_at = now()
  where id = v_session.id;
  return v_message_id;
end;
$$;

create or replace function public.submit_room_400_reply(p_room_id uuid, p_reply_text text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_session public.room_400_question_sessions%rowtype;
  v_message_id uuid;
begin
  if v_uid is null then raise exception 'Sign in required'; end if;
  if char_length(btrim(coalesce(p_reply_text, ''))) not between 1 and 1000 then
    raise exception 'Reply must be 1–1000 characters';
  end if;
  if not exists (
    select 1 from public.game_rooms
    where id = p_room_id and status = 'playing' and expires_at > now()
  ) then raise exception 'Room is not active or has expired'; end if;
  if not exists (
    select 1 from public.game_players where room_id = p_room_id and user_id = v_uid
  ) then raise exception 'You are not a member of this room'; end if;

  select * into v_session from public.room_400_question_sessions
  where room_id = p_room_id and is_active and expires_at > now()
  for update;
  if not found or v_session.state <> 'replying' then raise exception 'This question is not waiting for a reply'; end if;
  if v_session.asker_user_id <> v_uid then raise exception 'Only the original asker can reply'; end if;
  if (
    select count(*) from public.room_400_question_messages
    where room_id = p_room_id and sender_user_id = v_uid and created_at > now() - interval '1 minute'
  ) >= 30 then raise exception 'Too many answers or replies sent recently'; end if;

  insert into public.room_400_question_messages(
    session_id, room_id, question_number, sender_user_id, recipient_user_id,
    message_kind, message_text, expires_at
  ) values (
    v_session.id, p_room_id, v_session.current_question_number, v_uid, v_session.answerer_user_id,
    'reply', btrim(p_reply_text), least(v_session.expires_at, now() + interval '24 hours')
  ) returning id into v_message_id;

  update public.room_400_question_sessions
  set state = case when cardinality(used_question_numbers) >= 400 then 'completed' else 'selecting' end,
      next_user_id = answerer_user_id,
      current_question_number = null,
      asker_user_id = null,
      answerer_user_id = null,
      updated_at = now()
  where id = v_session.id;
  return v_message_id;
end;
$$;

create or replace function public.cleanup_expired_room_400_question_sessions()
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  delete from public.room_400_question_sessions where expires_at <= now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.get_or_create_room_400_question_session(uuid) from public, anon;
revoke execute on function public.restart_room_400_question_session(uuid) from public, anon;
revoke execute on function public.select_room_400_question(uuid, integer, uuid) from public, anon;
revoke execute on function public.submit_room_400_answer(uuid, text) from public, anon;
revoke execute on function public.submit_room_400_reply(uuid, text) from public, anon;
revoke execute on function public.cleanup_expired_room_400_question_sessions() from public, anon, authenticated;
grant execute on function public.get_or_create_room_400_question_session(uuid) to authenticated;
grant execute on function public.restart_room_400_question_session(uuid) to authenticated;
grant execute on function public.select_room_400_question(uuid, integer, uuid) to authenticated;
grant execute on function public.submit_room_400_answer(uuid, text) to authenticated;
grant execute on function public.submit_room_400_reply(uuid, text) to authenticated;
grant execute on function public.cleanup_expired_room_400_question_sessions() to service_role;

do $$
begin
  alter publication supabase_realtime add table public.room_400_question_sessions;
  alter publication supabase_realtime add table public.room_400_question_messages;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;
