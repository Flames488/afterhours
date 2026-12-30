-- AfterHours cleanup scheduling for Supabase Cron.
-- This file does not create pg_cron, change grants, or run cleanup immediately.
-- Review the preview below, then execute only after confirming the migrations
-- and the database role used by the SQL Editor.

-- Read-only preview: these are the rooms cleanup_expired_game_rooms() will
-- mark finished on its next run. It does not delete rooms or player/game data.
select id, status, expires_at
from public.game_rooms
where expires_at <= now()
  and status in ('waiting', 'playing')
order by expires_at;

do $$
declare
  v_job record;
  v_existing record;
  v_cleanup_function regprocedure;
  v_schedule_function regprocedure;
begin
  -- Do not enable extensions or broaden privileges automatically.
  if not exists (
    select 1
    from pg_catalog.pg_extension
    where extname = 'pg_cron'
  ) then
    raise exception 'pg_cron is not installed; no cleanup jobs were scheduled';
  end if;

  if pg_catalog.to_regclass('cron.job') is null then
    raise exception 'cron.job is unavailable; no cleanup jobs were scheduled';
  end if;

  v_schedule_function := pg_catalog.to_regprocedure('cron.schedule(text,text,text)');
  if v_schedule_function is null
    or not pg_catalog.has_function_privilege(current_user, v_schedule_function, 'EXECUTE') then
    raise exception 'Current role cannot call cron.schedule; no cleanup jobs were scheduled';
  end if;

  -- Serialize concurrent runs before inspecting or adding named jobs.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('afterhours-cleanup-schedule')
  );

  -- Preflight all routines and any existing named jobs before creating jobs.
  for v_job in
    select *
    from (values
      (
        'afterhours-expired-rooms',
        '17 * * * *',
        'select public.cleanup_expired_game_rooms();',
        'public.cleanup_expired_game_rooms()'
      ),
      (
        'afterhours-expired-room-questions',
        '37 * * * *',
        'select public.cleanup_expired_room_questions();',
        'public.cleanup_expired_room_questions()'
      ),
      (
        'afterhours-expired-room-chat',
        '47 * * * *',
        'select public.cleanup_expired_room_chat_messages();',
        'public.cleanup_expired_room_chat_messages()'
      ),
      (
        'afterhours-expired-400-sessions',
        '57 * * * *',
        'select public.cleanup_expired_room_400_question_sessions();',
        'public.cleanup_expired_room_400_question_sessions()'
      )
    ) as configured_jobs(job_name, schedule, command, function_signature)
  loop
    v_cleanup_function := pg_catalog.to_regprocedure(v_job.function_signature);
    if v_cleanup_function is null then
      raise exception 'Required cleanup function % is missing; no cleanup jobs were scheduled',
        v_job.function_signature;
    end if;
    if not pg_catalog.has_function_privilege(current_user, v_cleanup_function, 'EXECUTE') then
      raise exception 'Current role cannot execute %; no cleanup jobs were scheduled',
        v_job.function_signature;
    end if;

    select jobname, schedule, command, username, active
    into v_existing
    from cron.job
    where jobname = v_job.job_name;

    if found then
      if v_existing.schedule is distinct from v_job.schedule
        or v_existing.command is distinct from v_job.command
        or not v_existing.active then
        raise exception 'Cron job % already exists with different or inactive settings; inspect it manually. No jobs were changed.',
          v_job.job_name;
      end if;
      if not pg_catalog.has_function_privilege(
        v_existing.username,
        v_cleanup_function,
        'EXECUTE'
      ) then
        raise exception 'Cron job % owner cannot execute %; no jobs were changed.',
          v_job.job_name,
          v_job.function_signature;
      end if;
    end if;
  end loop;

  for v_job in
    select *
    from (values
      (
        'afterhours-expired-rooms',
        '17 * * * *',
        'select public.cleanup_expired_game_rooms();'
      ),
      (
        'afterhours-expired-room-questions',
        '37 * * * *',
        'select public.cleanup_expired_room_questions();'
      ),
      (
        'afterhours-expired-room-chat',
        '47 * * * *',
        'select public.cleanup_expired_room_chat_messages();'
      ),
      (
        'afterhours-expired-400-sessions',
        '57 * * * *',
        'select public.cleanup_expired_room_400_question_sessions();'
      )
    ) as configured_jobs(job_name, schedule, command)
  loop
    if not exists (
      select 1
      from cron.job
      where jobname = v_job.job_name
    ) then
      perform cron.schedule(v_job.job_name, v_job.schedule, v_job.command);
    end if;
  end loop;
end;
$$;

-- Review the four job definitions and the role that will execute them.
select jobname, schedule, command, username, active
from cron.job
where jobname like 'afterhours-expired-%'
order by jobname;
