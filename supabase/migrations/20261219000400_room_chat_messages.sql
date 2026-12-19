-- Authenticated, private chat for participants in an active room.
-- This migration is independent of migration 003 and does not change existing rows.

create table if not exists public.room_chat_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  sender_user_id uuid not null references auth.users(id) on delete cascade,
  message_text text not null check (char_length(btrim(message_text)) between 1 and 1000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists room_chat_messages_room_created_idx
  on public.room_chat_messages(room_id, created_at);

alter table public.room_chat_messages enable row level security;
revoke all on public.room_chat_messages from anon, authenticated;
grant select on public.room_chat_messages to authenticated;

drop policy if exists "active room members can read chat" on public.room_chat_messages;
create policy "active room members can read chat" on public.room_chat_messages
for select to authenticated
using (
  expires_at > now()
  and private.is_room_member(room_id)
  and exists (
    select 1
    from public.game_rooms r
    where r.id = room_id
      and r.status in ('waiting', 'playing')
      and r.expires_at > now()
  )
);

create or replace function public.send_room_chat_message(
  p_room_id uuid,
  p_message_text text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_room public.game_rooms%rowtype;
  v_message_id uuid;
begin
  if v_uid is null then raise exception 'Sign in required'; end if;
  if char_length(btrim(coalesce(p_message_text, ''))) not between 1 and 1000 then
    raise exception 'Message must be 1–1000 characters';
  end if;

  select * into v_room
  from public.game_rooms
  where id = p_room_id
    and status in ('waiting', 'playing')
    and expires_at > now()
  for update;
  if not found then raise exception 'Room is not active or has expired'; end if;
  if not exists (
    select 1 from public.game_players
    where room_id = p_room_id and user_id = v_uid
  ) then
    raise exception 'You are not a member of this room';
  end if;
  if (
    select count(*) from public.room_chat_messages
    where room_id = p_room_id and sender_user_id = v_uid
      and created_at > now() - interval '1 minute'
  ) >= 30 then
    raise exception 'Too many messages sent recently. Wait before sending another.';
  end if;

  insert into public.room_chat_messages(
    room_id, sender_user_id, message_text, expires_at
  ) values (
    p_room_id, v_uid, btrim(p_message_text),
    least(v_room.expires_at, now() + interval '24 hours')
  )
  returning id into v_message_id;

  return v_message_id;
end;
$$;

create or replace function public.cleanup_expired_room_chat_messages()
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  delete from public.room_chat_messages where expires_at <= now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.send_room_chat_message(uuid, text) from public, anon;
revoke execute on function public.cleanup_expired_room_chat_messages() from public, anon, authenticated;
grant execute on function public.send_room_chat_message(uuid, text) to authenticated;
grant execute on function public.cleanup_expired_room_chat_messages() to service_role;

do $$
begin
  alter publication supabase_realtime add table public.room_chat_messages;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;
