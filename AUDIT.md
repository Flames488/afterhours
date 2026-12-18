# Repository Audit

## Existing implementation
- React 19 + Vite frontend with a preserved dark-purple/neon visual system.
- Pass & Play setup, avatars, handoff, truth/dare categories, challenge reveal, skipping and custom prompts.
- Online entry/lobby/game UI backed by Supabase guest auth, RPCs, RLS and Realtime.
- Integrated curated library: 119 truth prompts and 83 dare prompts in `src/data/prompts.json` after adding nine safe prompts from the owner's supplied list.
- Existing migration 001 plus a new follow-up migration 002 and verification SQL.

## Completed in this pass
- Added pure game-engine helpers and unit tests for turn wrapping, no-repeat/fallback selection and custom prompt validation.
- Added Pass & Play `localStorage` recovery for active local sessions.
- Removed the local prompt pool reset bug: exhausted categories now use a clear fallback instead of silently changing the used set.
- Added eight-character room-code alphabet generation and join/create rate limits.
- Added turn-number guards to prompt selection and turn advancement.
- Added host-only player removal and room ending RPCs.
- Added duplicate custom-prompt protection and expired-room checks.
- Added expired-room cleanup SQL function and verification checks.
- Added migration 002 to replace database RPC implementations without modifying or deleting existing game records. It uses cryptographically generated room codes and validates room-code format, expiry and expected turn state.
- Kept migration 001 unchanged in this implementation.

## Security findings addressed
- Browser code uses only public Supabase URL/publishable key values.
- Direct table writes remain revoked; game mutations use authenticated RPCs.
- RPC authorization derives membership and host status from authenticated `auth.uid()` and server-side tables.
- Room joins enforce status, expiry and 10-player capacity.
- Prompt selection validates 18+ opt-in and room settings server-side.
- Turn and prompt mutations are guarded by row locks and turn-number checks.
- The new RPC definitions are prepared locally but are not active in Supabase until the owner runs migration 002.
- Creation/join throttles are account-level checks based on successful database rows, not IP or failed-attempt rate limiting. CAPTCHA/Turnstile and abuse monitoring remain required for a public launch.

## Remaining limitations
- The frontend and production bundle were confirmed to target `https://utdwawlwfotfgodxyhfd.supabase.co`; anonymous sign-in succeeded during the latest audit after the project setting reported enabled. This test created one anonymous Auth user and no room/game records.
- Vercel returned HTTP 200 and served the expected frontend bundle during the latest audit. The earlier timeout is not currently reproducible there; its historical cause and the owner's network-specific behavior remain unverified.
- Exact migration history is unverified. The owner reported migration 001 was manually run, but SQL Editor execution is not proven by a migration ledger. Migration 002 has not been run against the live database.
- Cross-device online gameplay and live RLS verification still require the owner to apply migration 002 and test with at least two browser/device sessions.
- The approved visual reference image was not available as a separate repository asset. The existing concept-matched UI is preserved rather than redesigned.
- Realtime and polling are implemented, but network interruption and two-device behavior require live Supabase testing.
- Cleanup is manual unless the owner adds a scheduled database job (pg_cron or Supabase cron).
