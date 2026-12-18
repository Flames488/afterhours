# AfterHours — Truth or Dare

Mobile-first React + Vite app for 2–10 players. Pass & Play works locally without Supabase. Online rooms use Supabase Anonymous Auth, Postgres RPCs, RLS and Realtime.

## Requirements
- Node.js 20.19+ or 22.12+
- A Supabase project for online multiplayer (local mode does not need it)

## Install and run

```bash
npm install
cp .env.example .env
npm run dev
```

On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp`.

## Supabase setup — you must do this once

1. Create a Supabase project at https://supabase.com/dashboard.
2. Open **Authentication → Sign In / Providers → Anonymous Sign-Ins** and enable anonymous sign-ins. This game uses temporary guest identities; no email/password is collected. Supabase recommends CAPTCHA/Turnstile and rate-limit monitoring for public anonymous sign-in endpoints.
3. Open **SQL Editor → New query**.
4. For a new Supabase project, run migrations in order: first `20261218000100_create_truth_dare_rooms.sql`, then `20261218000200_harden_truth_dare_room_rpcs.sql`.
   If migration 001 has already been run on your existing project, **do not rerun or edit it**; run only migration 002.
5. In **Project Settings → API**, copy the Project URL and the **publishable key** (or legacy anon key). Put them in `.env`:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
```

6. Save `.env`, restart Vite (`Ctrl+C`, then `npm run dev`). Never use a `service_role` or secret key in this frontend.
7. Deploy the frontend with the same two environment variables configured in your hosting provider (Vercel → Project → Settings → Environment Variables), then redeploy.

Migration 001 creates the rooms, players and custom prompt tables, enables RLS, and adds the tables to the `supabase_realtime` publication. Migration 002 replaces RPC implementations and grants only; it does not alter or delete existing game records. If the publication is unavailable in a new project, enable Realtime for `game_rooms`, `game_players` and `game_custom_prompts` in Database → Publications.

## Build and preview

```bash
npm run build
npm run preview
```

## Automated tests

```bash
npm test
```

The test suite covers turn rotation, prompt no-repeat/fallback behavior, empty categories and custom prompt validation.

## Features
- **Pass & Play:** local-only game flow, 2–10 players, handoff, categories, prompt no-repeat protection, skip, custom prompts and optional adult content.
- **Online:** create/join private 8-character rooms, guest names/avatars, ready lobby, host start, synchronized turn/prompt state, custom room prompts, room-level adult/custom settings, realtime updates and polling fallback for reconnects.
- **Prompt content:** integrated curated library (now 119 truths and 83 dares); the new truths are a safe subset of the additional list supplied by the owner.

## Important limitations / launch checklist
- Guest identity is stored in the browser's Supabase Auth session. Clearing site data or changing browser/device loses that guest identity. Players should keep the same browser session to reconnect.
- The app currently uses Postgres Changes for room synchronization. It is suitable for an initial small launch; Supabase recommends Broadcast for higher-scale realtime systems.
- A room's 24-hour expiry blocks new joins. The migration includes `cleanup_expired_game_rooms()`; add an hourly scheduled job before significant public usage.
- Adult consent is a per-device UI opt-in and cannot prove a player's age. Do not present it as age verification. Keep adult mode off unless all participants are adults.
- Custom prompts have length/type validation but no human moderation queue. The host should review prompts and players can skip anything.
- SQL throttles room creation and successful joins per authenticated guest; it does not limit failed attempts or requests by IP. Configure CAPTCHA/Turnstile and abuse monitoring before public launch.
- No answers, images, audio or video are stored. Do not add those without a separate privacy/security review.
- Before public launch, test with two separate browsers/devices and verify RLS in Supabase. Add CAPTCHA/Turnstile, rate-limit/abuse monitoring, cleanup scheduling, and load testing.

## Project structure
- `src/main.jsx` — app shell and local Pass & Play flow
- `src/OnlineGame.jsx` — online room/lobby/game screens
- `src/lib/supabase.js` — Supabase client and guest session
- `src/lib/onlineApi.js` — RPC, reads and realtime subscriptions
- `src/data/prompts.json` — curated prompt library
- `supabase/migrations/` — ordered SQL migrations; existing projects that ran 001 should run only 002
- `supabase/VERIFY_AFTER_MIGRATION.sql` — optional SQL checks after migration
- `SUPABASE_SETUP_CHECKLIST.md` — step-by-step dashboard and deployment checklist
- `.env.example` — required frontend environment variables
\r\n