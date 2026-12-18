# Repository Audit

## Existing implementation
- React 19 + Vite frontend with a preserved dark-purple/neon visual system.
- Pass & Play setup, avatars, handoff, truth/dare categories, challenge reveal, skipping and custom prompts.
- Online entry/lobby/game UI backed by Supabase guest auth, RPCs, RLS and Realtime.
- Integrated curated library: 110 truth prompts and 83 dare prompts in `src/data/prompts.json`.
- Supabase migration and verification SQL.

## Completed in this pass
- Added pure game-engine helpers and unit tests for turn wrapping, no-repeat/fallback selection and custom prompt validation.
- Added Pass & Play `localStorage` recovery for active local sessions.
- Removed the local prompt pool reset bug: exhausted categories now use a clear fallback instead of silently changing the used set.
- Added eight-character room-code alphabet generation and join/create rate limits.
- Added turn-number guards to prompt selection and turn advancement.
- Added host-only player removal and room ending RPCs.
- Added duplicate custom-prompt protection and expired-room checks.
- Added expired-room cleanup SQL function and verification checks.

## Security findings addressed
- Browser code uses only public Supabase URL/publishable key values.
- Direct table writes remain revoked; game mutations use authenticated RPCs.
- RPC authorization derives membership and host status from authenticated `auth.uid()` and server-side tables.
- Room joins enforce status, expiry and 10-player capacity.
- Prompt selection validates 18+ opt-in and room settings server-side.
- Turn and prompt mutations are guarded by row locks and turn-number checks.

## Remaining limitations
- This workspace has no Supabase account/project credentials or database connection, so live migration execution and multi-device online testing cannot be performed.
- The approved visual reference image was not available as a separate repository asset. The existing concept-matched UI is preserved rather than redesigned.
- Realtime and polling are implemented, but network interruption and two-device behavior require live Supabase testing.
- Cleanup is manual unless the owner adds a scheduled database job (pg_cron or Supabase cron).
- Captcha/Turnstile and production abuse monitoring require project-owner configuration.
