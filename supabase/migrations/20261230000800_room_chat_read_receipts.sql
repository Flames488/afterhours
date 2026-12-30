create table if not exists public.room_chat_read_receipts (
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  message_id uuid not null references public.room_chat_messages(id) on delete cascade,
  reader_user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (message_id, reader_user_id)
);

create index if not exists room_chat_read_receipts_room_idx
  on public.room_chat_read_receipts(room_id);

alter table public.room_chat_read_receipts enable row level security;
revoke all on public.room_chat_read_receipts from anon, authenticated;
grant select on public.room_chat_read_receipts to authenticated;

drop policy if exists "active room members can read chat receipts" on public.room_chat_read_receipts;
create policy "active room members can read chat receipts" on public.room_chat_read_receipts
for select to authenticated
using (
  private.is_room_member(room_chat_read_receipts.room_id)
  and exists (
    select 1 from public.game_rooms r
    where r.id = room_chat_read_receipts.room_id and r.status in ('waiting', 'playing')
      and r.expires_at > now()
  )
  and exists (
    select 1 from public.room_chat_messages m
    where m.id = room_chat_read_receipts.message_id
      and m.room_id = room_chat_read_receipts.room_id
      and m.expires_at > now()
  )
);

create or replace function public.mark_room_chat_messages_read(
  p_room_id uuid,
  p_message_ids uuid[]
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null then raise exception 'Sign in required'; end if;
  if coalesce(array_length(p_message_ids, 1), 0) > 500 then
    raise exception 'Too many messages to mark as read';
  end if;
  if not exists (
    select 1 from public.game_players
    where room_id = p_room_id and user_id = v_uid
  ) then
    raise exception 'You are not a member of this room';
  end if;
  if not exists (
    select 1 from public.game_rooms
    where id = p_room_id and status in ('waiting', 'playing')
      and expires_at > now()
  ) then
    raise exception 'Room is not active or has expired';
  end if;

  insert into public.room_chat_read_receipts(room_id, message_id, reader_user_id)
  select p_room_id, m.id, v_uid
  from public.room_chat_messages m
  where m.room_id = p_room_id
    and m.id = any(coalesce(p_message_ids, array[]::uuid[]))
    and m.sender_user_id <> v_uid
    and m.expires_at > now()
  on conflict (message_id, reader_user_id) do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.mark_room_chat_messages_read(uuid, uuid[]) from public, anon;
grant execute on function public.mark_room_chat_messages_read(uuid, uuid[]) to authenticated;

drop policy if exists "room members can receive chat realtime" on realtime.messages;
create policy "room members can receive chat realtime"
on realtime.messages for select to authenticated
using (
  exists (
    select 1
    from public.game_players p
    join public.game_rooms r on r.id = p.room_id
    where p.user_id = auth.uid()
      and realtime.topic() = 'room-chat-' || p.room_id::text
      and r.status in ('waiting', 'playing')
      and r.expires_at > now()
  )
);

drop policy if exists "room members can send chat realtime" on realtime.messages;
create policy "room members can send chat realtime"
on realtime.messages for insert to authenticated
with check (
  exists (
    select 1
    from public.game_players p
    join public.game_rooms r on r.id = p.room_id
    where p.user_id = auth.uid()
      and realtime.topic() = 'room-chat-' || p.room_id::text
      and r.status in ('waiting', 'playing')
      and r.expires_at > now()
  )
);

do $$
begin
  alter publication supabase_realtime add table public.room_chat_read_receipts;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;
