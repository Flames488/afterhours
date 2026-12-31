-- Allow authors to edit their own text messages briefly after sending.

alter table public.room_chat_messages
  add column if not exists edited_at timestamptz;

create or replace function public.edit_room_chat_message(
  p_message_id uuid,
  p_message_text text
) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_room_id uuid;
  v_room public.game_rooms%rowtype;
  v_message public.room_chat_messages%rowtype;
  v_edited_at timestamptz;
begin
  if v_uid is null then raise exception 'Sign in required'; end if;
  if char_length(btrim(coalesce(p_message_text, ''))) not between 1 and 1000 then
    raise exception 'Message must be 1–1000 characters';
  end if;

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
    raise exception 'You can only edit your own messages';
  end if;
  if v_message.message_type <> 'text' then
    raise exception 'Only text messages can be edited';
  end if;
  if v_message.created_at > now()
    or v_message.created_at < now() - interval '15 minutes' then
    raise exception 'Messages can only be edited for 15 minutes after sending';
  end if;

  update public.room_chat_messages
  set message_text = btrim(p_message_text),
      edited_at = now()
  where id = p_message_id
  returning edited_at into v_edited_at;

  return v_edited_at;
end;
$$;

revoke execute on function public.edit_room_chat_message(uuid, text) from public, anon;
grant execute on function public.edit_room_chat_message(uuid, text) to authenticated;
