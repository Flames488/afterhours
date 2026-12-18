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

## Feature audit and implementation status

| Requirement | Codebase finding / implementation | Verification status |
|---|---|---|
| Ask Anything | Added an online-room screen for sending a private question to a selected room member, answering received questions, and showing replies to the asker. New `room_questions` table, participant-only RLS reads, authenticated RPCs, row-locked single-answer handling, per-room send throttling, and Realtime subscription are in migration 003. | Frontend build and validation unit tests pass. **Not live-verified:** migration 003 has not been applied; two-device delivery and RLS still require owner testing. |
| Separate numbered 1–400 session | No such mode or complete 400-item source existed in the project. The integrated library remains 119 truths and 83 dares. The supplied 402-item text has duplicate numbers and an incomplete final prompt, so it cannot safely be treated as a complete 400-question bank. | **Not implemented / blocked** until the owner supplies the promised safe, complete, numbered question file. |
| Responsive layouts and readable typography | Existing responsive styles are retained. Added a 16px base, larger supporting text, improved form type sizes and minimum touch targets, plus tablet/mobile adjustments in `src/accessibility.css`. | Production bundle builds. No device/browser viewport matrix or visual regression test was run; layout behavior across real phones/tablets/desktops remains unverified. |
| PWA, install and offline Pass & Play | Added manifest/icons, build-generated service worker and asset precache, same-origin-only app-shell caching, install controls, offline navigation fallback, and an explicit user-approved update action. Pass & Play's game data remains local and does not call Supabase. | Build output contains expanded service worker, manifest and icons; local production preview returned HTTP 200 for `/`, manifest, worker and a PNG icon. **Not browser-verified:** installation, airplane-mode Pass & Play, and update activation. |
| Preserve Pass & Play and Online Multiplayer | Existing local game and Supabase-backed room paths remain in place; Ask Anything is additive and its question fetch starts only when opened. Existing migrations 001 and 002 were not edited. | Existing unit tests pass and production build succeeds. Prior Supabase checks established anonymous sign-in and the configured project reference, but this turn did not retest live rooms, reconnects, or two-device multiplayer. |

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
- Migration 003 is a new, unapplied migration. Apply it only after confirming migration 002 is applied; it does not change migration 001 or existing game rows. Schedule `cleanup_expired_room_questions()` to delete expired Q&A rows; without that schedule, expired rows are hidden by RLS but remain stored.
- Ask Anything is implemented in source but cannot be declared operational across devices until migration 003 is applied and verified with separate guest sessions.
- The new PWA shell is build-verified, not yet tested in a browser's install flow or with the device offline.
- The separate 1–400-question session remains unimplemented pending the owner's complete approved data file.
