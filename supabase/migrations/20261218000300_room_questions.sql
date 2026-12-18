-- Private, room-scoped Ask Anything messages.
-- Apply after the existing game-room schema migrations.

create table if not exists public.room_questions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  asker_user_id uuid not null references auth.users(id) on delete cascade,
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  question_text text not null check (char_length(btrim(question_text)) between 1 and 300),
  answer_text text check (answer_text is null or char_length(btrim(answer_text)) between 1 and 1000),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  expires_at timestamptz not null,
  check (asker_user_id <> recipient_user_id),
  check ((answer_text is null) = (answered_at is null))
);

create index if not exists room_questions_room_created_idx
  on public.room_questions(room_id, created_at desc);
create index if not exists room_questions_recipient_created_idx
  on public.room_questions(recipient_user_id, created_at desc);

alter table public.room_questions enable row level security;
revoke all on public.room_questions from anon, authenticated;
grant select on public.room_questions to authenticated;

drop policy if exists "question participants can read their messages" on public.room_questions;
create policy "question participants can read their messages" on public.room_questions
for select to authenticated
using (
  expires_at > now()
  and private.is_room_member(room_id)
  and (
    asker_user_id = (select auth.uid())
    or recipient_user_id = (select auth.uid())
  )
);

create or replace function public.ask_room_question(
  p_room_id uuid,
  p_recipient_user_id uuid,
  p_question_text text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_room public.game_rooms%rowtype;
  v_question_id uuid;
begin
  if v_uid is null then raise exception 'Sign in required'; end if;
  if length(btrim(coalesce(p_question_text, ''))) not between 1 and 300 then
    raise exception 'Question must be 1–300 characters';
  end if;
  if p_recipient_user_id is null or p_recipient_user_id = v_uid then
    raise exception 'Choose another player in this room';
  end if;

  select * into v_room
  from public.game_rooms
  where id = p_room_id and status in ('waiting', 'playing') and expires_at > now()
  for update;
  if not found then raise exception 'Room is not active or has expired'; end if;
  if not exists (
    select 1 from public.game_players
    where room_id = p_room_id and user_id = v_uid
  ) then
    raise exception 'You are not a member of this room';
  end if;
  if not exists (
    select 1 from public.game_players
    where room_id = p_room_id and user_id = p_recipient_user_id
  ) then
    raise exception 'The recipient is not a member of this room';
  end if;
  if (
    select count(*) from public.room_questions
    where room_id = p_room_id and asker_user_id = v_uid
      and created_at > now() - interval '1 minute'
  ) >= 5 then
    raise exception 'Too many questions sent recently. Wait before sending another.';
  end if;

  insert into public.room_questions(
    room_id, asker_user_id, recipient_user_id, question_text, expires_at
  ) values (
    p_room_id, v_uid, p_recipient_user_id, btrim(p_question_text),
    least(v_room.expires_at, now() + interval '24 hours')
  )
  returning id into v_question_id;

  return v_question_id;
end;
$$;

create or replace function public.answer_room_question(
  p_question_id uuid,
  p_answer_text text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_question public.room_questions%rowtype;
begin
  if v_uid is null then raise exception 'Sign in required'; end if;
  if length(btrim(coalesce(p_answer_text, ''))) not between 1 and 1000 then
    raise exception 'Answer must be 1–1000 characters';
  end if;

  select * into v_question
  from public.room_questions
  where id = p_question_id and expires_at > now()
  for update;
  if not found then raise exception 'Question not found or expired'; end if;
  if v_question.recipient_user_id <> v_uid then
    raise exception 'Only the chosen recipient can answer this question';
  end if;
  if v_question.answered_at is not null then
    raise exception 'This question has already been answered';
  end if;
  if not private.is_room_member(v_question.room_id) then
    raise exception 'You are no longer a member of this room';
  end if;

  update public.room_questions
  set answer_text = btrim(p_answer_text), answered_at = now()
  where id = p_question_id;
end;
$$;

create or replace function public.cleanup_expired_room_questions()
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  delete from public.room_questions where expires_at <= now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.ask_room_question(uuid, uuid, text) from public, anon;
revoke execute on function public.answer_room_question(uuid, text) from public, anon;
revoke execute on function public.cleanup_expired_room_questions() from public, anon, authenticated;
grant execute on function public.ask_room_question(uuid, uuid, text) to authenticated;
grant execute on function public.answer_room_question(uuid, text) to authenticated;
grant execute on function public.cleanup_expired_room_questions() to service_role;

do $$
begin
  alter publication supabase_realtime add table public.room_questions;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;
