-- Add private image and voice-note attachments to room chat.

alter table public.room_chat_messages
  add column if not exists message_type text not null default 'text',
  add column if not exists media_path text,
  add column if not exists media_mime_type text,
  add column if not exists media_size_bytes bigint;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'room_chat_messages_type_check'
      and conrelid = 'public.room_chat_messages'::regclass
  ) then
    alter table public.room_chat_messages
      add constraint room_chat_messages_type_check
      check (message_type in ('text', 'image', 'audio'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'room_chat_messages_media_check'
      and conrelid = 'public.room_chat_messages'::regclass
  ) then
    alter table public.room_chat_messages
      add constraint room_chat_messages_media_check
      check (
        (message_type = 'text' and media_path is null and media_mime_type is null and media_size_bytes is null)
        or (
          message_type in ('image', 'audio')
          and media_path is not null
          and media_mime_type is not null
          and media_size_bytes between 1 and 8388608
        )
      );
  end if;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'room-chat-media',
  'room-chat-media',
  false,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "room members can upload room chat media" on storage.objects;
create policy "room members can upload room chat media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'room-chat-media'
  and (storage.foldername(name))[2] = auth.uid()::text
  and case
    when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then private.is_room_member(((storage.foldername(name))[1])::uuid)
      and exists (
        select 1 from public.game_rooms r
        where r.id::text = (storage.foldername(name))[1]
          and r.status in ('waiting', 'playing')
          and r.expires_at > now()
      )
    else false
  end
);

drop policy if exists "room members can read room chat media" on storage.objects;
create policy "room members can read room chat media"
on storage.objects for select to authenticated
using (
  bucket_id = 'room-chat-media'
  and case
    when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then private.is_room_member(((storage.foldername(name))[1])::uuid)
      and exists (
        select 1 from public.game_rooms r
        where r.id::text = (storage.foldername(name))[1]
          and r.status in ('waiting', 'playing')
          and r.expires_at > now()
      )
    else false
  end
);

drop policy if exists "members can remove own room chat uploads" on storage.objects;
create policy "members can remove own room chat uploads"
on storage.objects for delete to authenticated
using (
  bucket_id = 'room-chat-media'
  and (storage.foldername(name))[2] = auth.uid()::text
  and case
    when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then private.is_room_member(((storage.foldername(name))[1])::uuid)
    else false
  end
);

create or replace function public.send_room_chat_media_message(
  p_room_id uuid,
  p_message_type text,
  p_media_path text,
  p_media_mime_type text,
  p_media_size_bytes bigint
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_room public.game_rooms%rowtype;
  v_message_id uuid;
begin
  if v_uid is null then raise exception 'Sign in required'; end if;
  if p_message_type is null
    or p_media_mime_type is null
    or p_message_type not in ('image', 'audio')
    or p_media_path is null
    or p_media_path not like p_room_id::text || '/' || v_uid::text || '/%'
    or p_media_size_bytes is null
    or p_media_size_bytes < 1
    or (p_message_type = 'image' and p_media_size_bytes > 5242880)
    or (p_message_type = 'audio' and p_media_size_bytes > 8388608)
    or (p_message_type = 'image' and p_media_mime_type not in ('image/jpeg', 'image/png', 'image/webp', 'image/gif'))
    or (p_message_type = 'audio' and p_media_mime_type not in ('audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav')) then
    raise exception 'Invalid room chat attachment';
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
  ) then raise exception 'You are not a member of this room'; end if;
  if not exists (
    select 1 from storage.objects
    where bucket_id = 'room-chat-media'
      and name = p_media_path
      and owner_id::text = v_uid::text
  ) then raise exception 'Attachment upload was not found'; end if;
  if (
    select count(*) from public.room_chat_messages
    where room_id = p_room_id and sender_user_id = v_uid
      and created_at > now() - interval '1 minute'
  ) >= 30 then
    raise exception 'Too many messages sent recently. Wait before sending another.';
  end if;

  insert into public.room_chat_messages(
    room_id, sender_user_id, message_text, message_type,
    media_path, media_mime_type, media_size_bytes, expires_at
  ) values (
    p_room_id, v_uid, case when p_message_type = 'image' then 'Photo' else 'Voice note' end,
    p_message_type, p_media_path, p_media_mime_type, p_media_size_bytes,
    least(v_room.expires_at, now() + interval '24 hours')
  )
  returning id into v_message_id;

  return v_message_id;
end;
$$;

revoke execute on function public.send_room_chat_media_message(uuid, text, text, text, bigint) from public, anon;
grant execute on function public.send_room_chat_media_message(uuid, text, text, text, bigint) to authenticated;
