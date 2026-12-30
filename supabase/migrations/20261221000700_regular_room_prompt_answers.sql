-- Link online Truth/Dare prompts to the existing private room Q&A flow.
-- Apply only after migrations 001-006 have been verified.

alter table public.room_questions
  add column if not exists game_turn_number integer;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'room_questions_game_turn_number_check'
      and conrelid = 'public.room_questions'::regclass
  ) then
    alter table public.room_questions
      add constraint room_questions_game_turn_number_check
      check (game_turn_number is null or game_turn_number > 0);
  end if;
end;
$$;

create unique index if not exists room_questions_one_game_prompt_per_turn_idx
  on public.room_questions(room_id, game_turn_number)
  where game_turn_number is not null;

create or replace function public.update_game_room_settings(
  p_room_id uuid,
  p_allow_adult boolean,
  p_allow_custom boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_room public.game_rooms%rowtype;
begin
  if p_allow_adult is null or p_allow_custom is null then
    raise exception 'Both room settings must be true or false';
  end if;

  select * into v_room
  from public.game_rooms
  where id = p_room_id
    and status in ('waiting', 'playing')
    and expires_at > now()
  for update;
  if not found or v_room.host_user_id <> auth.uid() then
    raise exception 'Only the host can change settings for an active room';
  end if;

  update public.game_rooms
  set allow_adult = p_allow_adult,
      allow_custom = p_allow_custom,
      updated_at = now()
  where id = p_room_id;
end;
$$;

create or replace function public.select_game_prompt_with_answerer(
  p_room_id uuid,
  p_type text,
  p_category text,
  p_prompt text,
  p_answerer_user_id uuid,
  p_expected_turn integer default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_room public.game_rooms%rowtype;
  v_current_user uuid;
  v_question_id uuid;
  v_question public.room_questions%rowtype;
  v_existing_prompt boolean := false;
begin
  if v_uid is null then raise exception 'Sign in required'; end if;
  if p_type is null or p_type not in ('truth', 'dare')
    or length(btrim(coalesce(p_category, ''))) not between 1 and 60
    or length(btrim(coalesce(p_prompt, ''))) not between 5 and 300 then
    raise exception 'Invalid prompt';
  end if;
  if p_answerer_user_id is null then
    raise exception 'Choose a player to answer this prompt';
  end if;

  select * into v_room
  from public.game_rooms
  where id = p_room_id and status = 'playing' and expires_at > now()
  for update;
  if not found then raise exception 'Game is not active'; end if;
  if p_expected_turn is not null and p_expected_turn <> v_room.turn_number then
    raise exception 'This turn has already changed';
  end if;

  select user_id into v_current_user
  from public.game_players
  where id = v_room.current_player_id and room_id = p_room_id;
  if v_current_user is distinct from v_uid then
    raise exception 'It is not your turn';
  end if;
  if p_answerer_user_id = v_uid or not exists (
    select 1 from public.game_players
    where room_id = p_room_id and user_id = p_answerer_user_id
  ) then
    raise exception 'The answerer must be another player in this room';
  end if;

  if v_room.current_prompt is not null then
    select * into v_question
    from public.room_questions
    where room_id = p_room_id
      and game_turn_number = v_room.turn_number;
    if found then
      if v_question.asker_user_id = v_uid
        and v_question.recipient_user_id = p_answerer_user_id
        and v_question.question_text = btrim(p_prompt)
        and v_room.current_type = p_type
        and v_room.current_category = btrim(p_category)
        and v_room.current_prompt = btrim(p_prompt) then
        return v_question.id;
      end if;
      raise exception 'An answerer is already assigned for this turn';
    end if;
    if v_room.current_type is distinct from p_type
      or v_room.current_category is distinct from btrim(p_category)
      or v_room.current_prompt is distinct from btrim(p_prompt) then
      raise exception 'A prompt has already been selected for this turn';
    end if;
    v_existing_prompt := true;
  end if;

  if lower(btrim(p_category)) like '%18+%' then
    if not v_room.allow_adult then
      raise exception 'Adult prompts are disabled for this room';
    end if;
    if exists (
      select 1 from public.game_players
      where room_id = p_room_id and not adult_opt_in
    ) then
      raise exception 'Every player must opt in before adult prompts are enabled';
    end if;
  end if;
  if not v_existing_prompt and btrim(p_prompt) = any(v_room.used_prompts) then
    raise exception 'That prompt has already been used';
  end if;

  if not v_existing_prompt then
    update public.game_rooms
    set current_type = p_type,
        current_category = btrim(p_category),
        current_prompt = btrim(p_prompt),
        used_prompts = array_append(used_prompts, btrim(p_prompt)),
        updated_at = now()
    where id = p_room_id;
  end if;

  insert into public.room_questions(
    room_id, asker_user_id, recipient_user_id, question_text,
    game_turn_number, expires_at
  ) values (
    p_room_id, v_uid, p_answerer_user_id, btrim(p_prompt),
    v_room.turn_number, least(v_room.expires_at, now() + interval '24 hours')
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
  v_room public.game_rooms%rowtype;
begin
  if v_uid is null then raise exception 'Sign in required'; end if;
  if length(btrim(coalesce(p_answer_text, ''))) not between 1 and 1000 then
    raise exception 'Answer must be 1–1000 characters';
  end if;

  select * into v_question
  from public.room_questions
  where id = p_question_id and expires_at > now();
  if not found then raise exception 'Question not found or expired'; end if;

  if v_question.game_turn_number is not null then
    select * into v_room
    from public.game_rooms
    where id = v_question.room_id
      and status = 'playing'
      and expires_at > now()
      and turn_number = v_question.game_turn_number
    for update;
    if not found then raise exception 'This prompt turn is no longer active'; end if;
  end if;

  select * into v_question
  from public.room_questions
  where id = p_question_id and expires_at > now()
  for update;
  if not found then raise exception 'Question not found or expired'; end if;
  if v_question.recipient_user_id <> v_uid then
    raise exception 'Only the chosen recipient can answer this question';
  end if;
  if not private.is_room_member(v_question.room_id) then
    raise exception 'You are no longer a member of this room';
  end if;
  if v_question.answered_at is not null then
    if v_question.game_turn_number is not null
      and v_question.answer_text = btrim(p_answer_text) then
      return;
    end if;
    raise exception 'This question has already been answered';
  end if;

  update public.room_questions
  set answer_text = btrim(p_answer_text),
      answered_at = now()
  where id = p_question_id;
end;
$$;

revoke execute on function public.select_game_prompt_with_answerer(uuid, text, text, text, uuid, integer)
  from public, anon;
revoke execute on function public.answer_room_question(uuid, text) from public, anon;
revoke execute on function public.update_game_room_settings(uuid, boolean, boolean)
  from public, anon;
grant execute on function public.select_game_prompt_with_answerer(uuid, text, text, text, uuid, integer)
  to authenticated;
grant execute on function public.answer_room_question(uuid, text) to authenticated;
grant execute on function public.update_game_room_settings(uuid, boolean, boolean)
  to authenticated;
