-- Follow-up to 20261218000100_create_truth_dare_rooms.sql.
-- Replaces RPC implementations only; it does not alter or delete game records.

create or replace function public.create_game_room(
  p_name text,
  p_avatar text default '🦊',
  p_allow_adult boolean default false,
  p_allow_custom boolean default true
) returns table(room_id uuid, room_code text)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_code text;
  v_random bytea;
  v_try integer := 0;
  v_char_index integer;
begin
  if v_uid is null then raise exception 'Sign in required'; end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 18 then
    raise exception 'Name must be 1–18 characters';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_uid::text, 0)
  );
  if (select count(*) from public.game_rooms
      where host_user_id = v_uid and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'Too many rooms created recently. Wait before creating another room.';
  end if;

  loop
    v_random := uuid_send(gen_random_uuid());
    v_code := '';
    for v_char_index in 0..7 loop
      v_code := v_code || substr(
        'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
        1 + mod(get_byte(v_random, v_char_index), 32),
        1
      );
    end loop;
    begin
      insert into public.game_rooms(code, host_user_id, allow_adult, allow_custom)
      values (v_code, v_uid, coalesce(p_allow_adult, false), coalesce(p_allow_custom, true))
      returning id into v_id;
      exit;
    exception when unique_violation then
      v_try := v_try + 1;
      if v_try > 5 then raise exception 'Could not generate a room code. Try again.'; end if;
    end;
  end loop;

  insert into public.game_players(room_id, user_id, display_name, avatar, is_host, is_ready)
  values (v_id, v_uid, trim(p_name), coalesce(nullif(p_avatar, ''), '🦊'), true, true);
  return query select v_id, v_code;
end;
$$;

create or replace function public.remove_game_player(p_room_id uuid, p_player_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_room public.game_rooms%rowtype;
  v_removed uuid;
begin
  select * into v_room from public.game_rooms where id = p_room_id for update;
  if not found or v_room.host_user_id <> auth.uid() then
    raise exception 'Only the host can remove a player';
  end if;
  select user_id into v_removed from public.game_players
  where id = p_player_id and room_id = p_room_id;
  if v_removed is null then raise exception 'Player not found'; end if;
  if v_removed = auth.uid() then raise exception 'The host cannot remove themselves'; end if;

  delete from public.game_players where id = p_player_id;
  if v_room.current_player_id = p_player_id then
    update public.game_rooms
    set current_player_id = (
          select id from public.game_players
          where room_id = p_room_id order by joined_at, id limit 1
        ),
        current_prompt = null,
        current_type = null,
        current_category = null,
        turn_number = turn_number + 1,
        updated_at = now()
    where id = p_room_id;
  end if;
end;
$$;

create or replace function public.end_game_room(p_room_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.game_rooms
  set status = 'finished', current_prompt = null, current_type = null,
      current_category = null, updated_at = now()
  where id = p_room_id and host_user_id = auth.uid();
  if not found then raise exception 'Only the host can end this room'; end if;
end;
$$;

create or replace function public.cleanup_expired_game_rooms()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  update public.game_rooms
  set status = 'finished', current_prompt = null, current_type = null,
      current_category = null, updated_at = now()
  where expires_at <= now() and status in ('waiting', 'playing');
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.join_game_room(p_code text, p_name text, p_avatar text default '🦊')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_room public.game_rooms%rowtype;
  v_count integer;
  v_code text := upper(trim(coalesce(p_code, '')));
begin
  if v_uid is null then raise exception 'Sign in required'; end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 18 then
    raise exception 'Name must be 1–18 characters';
  end if;
  if v_code !~ '^[A-HJ-NP-Z2-9]{8}$' then raise exception 'Invalid room code'; end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_uid::text, 0)
  );
  if (select count(*) from public.game_players
      where user_id = v_uid and joined_at > now() - interval '1 minute') >= 10 then
    raise exception 'Too many room joins recently. Wait before joining another room.';
  end if;

  select * into v_room
  from public.game_rooms
  where code = v_code and status = 'waiting' and expires_at > now()
  for update;
  if not found then raise exception 'Room not found, already started, or expired'; end if;
  if exists (
    select 1 from public.game_players where room_id = v_room.id and user_id = v_uid
  ) then
    return v_room.id;
  end if;

  select count(*) into v_count from public.game_players where room_id = v_room.id;
  if v_count >= 10 then raise exception 'This room is full (10 players maximum)'; end if;
  insert into public.game_players(room_id, user_id, display_name, avatar)
  values (v_room.id, v_uid, trim(p_name), coalesce(nullif(p_avatar, ''), '🦊'));
  return v_room.id;
end;
$$;

create or replace function public.update_game_room_settings(
  p_room_id uuid, p_allow_adult boolean, p_allow_custom boolean
) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.game_rooms
  set allow_adult = coalesce(p_allow_adult, false),
      allow_custom = coalesce(p_allow_custom, true),
      updated_at = now()
  where id = p_room_id and host_user_id = auth.uid()
    and status in ('waiting', 'playing') and expires_at > now();
  if not found then raise exception 'Only the host can change settings for an active room'; end if;
end;
$$;

create or replace function public.leave_game_room(p_room_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_room public.game_rooms%rowtype;
  v_player uuid;
  v_next uuid;
begin
  select * into v_room from public.game_rooms where id = p_room_id for update;
  if not found then return; end if;
  select id into v_player from public.game_players
  where room_id = p_room_id and user_id = auth.uid();
  if v_player is null then return; end if;

  if v_room.host_user_id = auth.uid() then
    update public.game_rooms
    set status = 'finished', current_prompt = null, current_type = null,
        current_category = null, updated_at = now()
    where id = p_room_id;
  else
    delete from public.game_players where id = v_player;
    if v_room.current_player_id = v_player then
      select id into v_next from public.game_players
      where room_id = p_room_id order by joined_at, id limit 1;
      update public.game_rooms
      set current_player_id = v_next, current_prompt = null, current_type = null,
          current_category = null, updated_at = now()
      where id = p_room_id;
    end if;
  end if;
end;
$$;

create or replace function public.set_player_ready(p_room_id uuid, p_ready boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.game_players gp
  set is_ready = coalesce(p_ready, false)
  from public.game_rooms r
  where gp.room_id = p_room_id and gp.user_id = auth.uid()
    and r.id = gp.room_id and r.status = 'waiting' and r.expires_at > now();
  if not found then raise exception 'You are not a member of a waiting room'; end if;
end;
$$;

create or replace function public.set_player_adult_consent(p_room_id uuid, p_opt_in boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.game_players gp
  set adult_opt_in = coalesce(p_opt_in, false)
  from public.game_rooms r
  where gp.room_id = p_room_id and gp.user_id = auth.uid()
    and r.id = gp.room_id and r.status in ('waiting', 'playing') and r.expires_at > now();
  if not found then raise exception 'You are not a member of an active room'; end if;
end;
$$;

create or replace function public.start_game_room(p_room_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_host uuid;
  v_count integer;
  v_not_ready integer;
  v_first uuid;
begin
  select host_user_id into v_host from public.game_rooms
  where id = p_room_id and status = 'waiting' and expires_at > now()
  for update;
  if not found then raise exception 'Room is not waiting or has expired'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can start the game'; end if;

  select count(*), count(*) filter (where not is_ready)
  into v_count, v_not_ready
  from public.game_players where room_id = p_room_id;
  if v_count < 2 then raise exception 'At least 2 players are required'; end if;
  if v_count > 10 then raise exception 'A maximum of 10 players is allowed'; end if;
  if v_not_ready > 0 then raise exception 'Wait until every player is ready'; end if;

  select id into v_first from public.game_players
  where room_id = p_room_id order by joined_at, id limit 1;
  update public.game_rooms
  set status = 'playing', current_player_id = v_first, turn_number = 1, updated_at = now()
  where id = p_room_id;
end;
$$;

drop function if exists public.select_game_prompt(uuid, text, text, text);
create or replace function public.select_game_prompt(
  p_room_id uuid, p_type text, p_category text, p_prompt text, p_expected_turn integer default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_room public.game_rooms%rowtype;
  v_current_user uuid;
begin
  if p_type is null or p_type not in ('truth', 'dare')
    or length(trim(coalesce(p_category, ''))) not between 1 and 60
    or length(trim(coalesce(p_prompt, ''))) not between 5 and 300 then
    raise exception 'Invalid prompt';
  end if;

  select * into v_room from public.game_rooms
  where id = p_room_id and status = 'playing' and expires_at > now()
  for update;
  if not found then raise exception 'Game is not active'; end if;
  if p_expected_turn is not null and p_expected_turn <> v_room.turn_number then
    raise exception 'This turn has already changed';
  end if;
  if v_room.current_prompt is not null then
    raise exception 'A prompt has already been selected for this turn';
  end if;
  select user_id into v_current_user from public.game_players
  where id = v_room.current_player_id and room_id = p_room_id;
  if v_current_user is distinct from auth.uid() then raise exception 'It is not your turn'; end if;

  if lower(p_category) like '%18+%' then
    if not v_room.allow_adult then raise exception 'Adult prompts are disabled for this room'; end if;
    if exists (
      select 1 from public.game_players where room_id = p_room_id and not adult_opt_in
    ) then
      raise exception 'Every player must opt in before adult prompts are enabled';
    end if;
  end if;
  if trim(p_prompt) = any(v_room.used_prompts) then raise exception 'That prompt has already been used'; end if;

  update public.game_rooms
  set current_type = p_type, current_category = left(trim(p_category), 60),
      current_prompt = trim(p_prompt), used_prompts = array_append(used_prompts, trim(p_prompt)),
      updated_at = now()
  where id = p_room_id;
end;
$$;

drop function if exists public.advance_game_turn(uuid);
create or replace function public.advance_game_turn(p_room_id uuid, p_expected_turn integer default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_room public.game_rooms%rowtype;
  v_user uuid;
  v_next uuid;
begin
  select * into v_room from public.game_rooms
  where id = p_room_id and status = 'playing' and expires_at > now()
  for update;
  if not found then raise exception 'Game is not active'; end if;
  if p_expected_turn is not null and p_expected_turn <> v_room.turn_number then
    raise exception 'This turn has already changed';
  end if;
  select user_id into v_user from public.game_players
  where id = v_room.current_player_id and room_id = p_room_id;
  if v_user is distinct from auth.uid() and v_room.host_user_id <> auth.uid() then
    raise exception 'Only the current player or host can advance the turn';
  end if;

  select id into v_next from public.game_players
  where room_id = p_room_id
    and (joined_at, id) > (
      select joined_at, id from public.game_players where id = v_room.current_player_id
    )
  order by joined_at, id limit 1;
  if v_next is null then
    select id into v_next from public.game_players
    where room_id = p_room_id order by joined_at, id limit 1;
  end if;
  update public.game_rooms
  set current_player_id = v_next, current_type = null, current_category = null,
      current_prompt = null, turn_number = turn_number + 1, updated_at = now()
  where id = p_room_id;
end;
$$;

create or replace function public.add_room_custom_prompt(
  p_room_id uuid, p_type text, p_category text, p_prompt text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_room public.game_rooms%rowtype;
  v_id uuid;
begin
  select * into v_room from public.game_rooms
  where id = p_room_id and status in ('waiting', 'playing') and expires_at > now()
  for update;
  if not found or not private.is_room_member(p_room_id) then raise exception 'Room not found'; end if;
  if not v_room.allow_custom then raise exception 'Custom prompts are disabled by the host'; end if;
  if p_type is null or p_type not in ('truth', 'dare')
    or length(trim(coalesce(p_category, ''))) not between 1 and 60
    or length(trim(coalesce(p_prompt, ''))) not between 5 and 180 then
    raise exception 'Invalid custom prompt';
  end if;
  if exists (
    select 1 from public.game_custom_prompts
    where room_id = p_room_id and prompt_type = p_type
      and category = trim(p_category) and prompt = trim(p_prompt)
  ) then
    raise exception 'This custom prompt has already been added';
  end if;
  if lower(p_category) like '%18+%' then
    if not v_room.allow_adult then raise exception 'Adult prompts are disabled'; end if;
    if exists (
      select 1 from public.game_players where room_id = p_room_id and not adult_opt_in
    ) then
      raise exception 'Every player must opt in before adding adult prompts';
    end if;
  end if;

  insert into public.game_custom_prompts(room_id, author_user_id, prompt_type, category, prompt)
  values (p_room_id, auth.uid(), p_type, trim(p_category), trim(p_prompt))
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.create_game_room(text, text, boolean, boolean) from public, anon;
revoke execute on function public.join_game_room(text, text, text) from public, anon;
revoke execute on function public.set_player_ready(uuid, boolean) from public, anon;
revoke execute on function public.update_game_room_settings(uuid, boolean, boolean) from public, anon;
revoke execute on function public.leave_game_room(uuid) from public, anon;
revoke execute on function public.start_game_room(uuid) from public, anon;
revoke execute on function public.set_player_adult_consent(uuid, boolean) from public, anon;
revoke execute on function public.select_game_prompt(uuid, text, text, text, integer) from public, anon;
revoke execute on function public.advance_game_turn(uuid, integer) from public, anon;
revoke execute on function public.add_room_custom_prompt(uuid, text, text, text) from public, anon;
revoke execute on function public.remove_game_player(uuid, uuid) from public, anon;
revoke execute on function public.end_game_room(uuid) from public, anon;
revoke execute on function public.cleanup_expired_game_rooms() from public, anon, authenticated;

grant execute on function public.create_game_room(text, text, boolean, boolean) to authenticated;
grant execute on function public.join_game_room(text, text, text) to authenticated;
grant execute on function public.set_player_ready(uuid, boolean) to authenticated;
grant execute on function public.update_game_room_settings(uuid, boolean, boolean) to authenticated;
grant execute on function public.leave_game_room(uuid) to authenticated;
grant execute on function public.start_game_room(uuid) to authenticated;
grant execute on function public.set_player_adult_consent(uuid, boolean) to authenticated;
grant execute on function public.select_game_prompt(uuid, text, text, text, integer) to authenticated;
grant execute on function public.advance_game_turn(uuid, integer) to authenticated;
grant execute on function public.add_room_custom_prompt(uuid, text, text, text) to authenticated;
grant execute on function public.remove_game_player(uuid, uuid) to authenticated;
grant execute on function public.end_game_room(uuid) to authenticated;
