-- Preserve a visible tombstone while removing the sender's original content.

alter table public.room_chat_messages
  add column if not exists deleted_at timestamptz;

create or replace function public.delete_room_chat_message(
  p_message_id uuid
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_room_id uuid;
  v_room public.game_rooms%rowtype;
  v_message public.room_chat_messages%rowtype;
  v_media_path text;
begin
  if v_uid is null then raise exception 'Sign in required'; end if;

  select room_id into v_room_id
  from public.room_chat_messages
  where id = p_message_id and expires_at > now();
  if not found then raise exception 'Message not found or expired'; end if;

  select * into v_room
  from public.game_rooms
  where id = v_room_id
    and status in ('waiting', 'playing')
    and expires_at > now()
  for update;
  if not found then raise exception 'Room is not active or has expired'; end if;
  if not exists (
    select 1 from public.game_players
    where room_id = v_room_id and user_id = v_uid
  ) then raise exception 'You are not a member of this room'; end if;

  select * into v_message
  from public.room_chat_messages
  where id = p_message_id and expires_at > now()
  for update;
  if not found then raise exception 'Message not found or expired'; end if;
  if v_message.sender_user_id <> v_uid then
    raise exception 'You can only delete your own messages';
  end if;
  if v_message.deleted_at is not null then return null; end if;

  v_media_path := v_message.media_path;
  update public.room_chat_messages
  set message_text = 'This message was deleted.',
      message_type = 'text',
      media_path = null,
      media_mime_type = null,
      media_size_bytes = null,
      edited_at = null,
      deleted_at = now()
  where id = p_message_id;

  return v_media_path;
end;
$$;

revoke execute on function public.delete_room_chat_message(uuid) from public, anon;
grant execute on function public.delete_room_chat_message(uuid) to authenticated;
