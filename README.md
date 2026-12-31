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
4. For a new Supabase project, run the migrations in `supabase/migrations/` in numerical order. Migration 008 adds chat read receipts, migration 009 adds private room-chat image and voice-note storage, migration 010 adds author-only text message edits, migration 011 adds message deletion tombstones, and migration 012 prevents editing tombstones.
   If migration 001 has already been run, **do not rerun or edit it**. Check the applied state of each later migration first; apply only missing migrations in numerical order. Migration 003 may already have been applied manually.
5. In **Project Settings → API**, copy the Project URL and the **publishable key** (or legacy anon key). Put them in `.env`:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
```

6. Save `.env`, restart Vite (`Ctrl+C`, then `npm run dev`). Never use a `service_role` or secret key in this frontend.
7. Deploy the frontend with the same two environment variables configured in your hosting provider (Vercel → Project → Settings → Environment Variables), then redeploy.

Migration 001 creates the rooms, players and custom prompt tables, enables RLS, and adds the tables to the `supabase_realtime` publication. Migration 002 replaces RPC implementations and grants only; it does not alter or delete existing game records. Migration 003 adds private room-scoped question-and-answer messages. Migration 004 adds expiring private room chat. Migration 008 adds room-scoped read receipts. Migration 009 creates a private media bucket with room-member access policies. Migration 010 enables text-message edits by the author for 15 minutes after sending. Migration 011 adds author-only soft deletion and tombstones; deleted text and media references are removed from the chat row, and attachment cleanup is attempted through Storage. If Storage cleanup fails, the app warns the sender. Migration 012 prevents the edit RPC from changing deleted tombstones. Apply migrations 010–012 before deploying a frontend version that selects `edited_at` and `deleted_at`. If the publication is unavailable, enable Realtime for the tables used by the migrations in Database → Publications.

Migration 011 is additive and can remain applied if the frontend is rolled back. Deleted message content and removed attachments cannot be recovered through the app; restore them only from a database/storage backup if needed.

## Build and preview

```bash
npm run build
npm run preview
```

## Automated tests

```bash
npm test
```

The test suite covers turn rotation, prompt no-repeat/fallback behavior, empty categories, custom prompt validation, room-code and invite-link validation, Ask Anything input validation, and local-chat validation/thread filtering.

## Features
- **Pass & Play:** local-only game flow, 2–10 players, handoff, categories, prompt no-repeat protection, skip, custom prompts and optional adult content.
- **Room chat:** live member presence and typing indicators, read receipts, author-only text edits for 15 minutes, sender-only deletion with a visible tombstone for everyone, quick turn reactions, camera snaps, photo and voice-note sharing, capture-shortcut alerts, live updates, and polling recovery. Requires migrations 004, 008, 009, 010, and 011. Media is stored privately, photos are limited to 5 MB, and voice notes are limited to 60 seconds and 8 MB. Camera access depends on browser/device support and permission. Web browsers cannot reliably detect operating-system screenshots or screen recordings, so capture alerts are best-effort and may not appear.
- **Pass & Play chat:** compose a local message for a selected player, use a private handoff gate, and reply in a thread without Supabase.
- **Pass & Play controls:** Exit and Restart are distinct and require confirmation. Active local state and chat are cleared on exit.
- **Online:** private rooms support up to 10 players, with room joins serialized and capped by the server. Join using the existing code, a shareable invite link, or scan the in-lobby QR invite; guests choose a name before joining. Includes a ready lobby, host start, synchronized turns/prompts, custom room prompts, room settings, realtime updates, and polling recovery. Ten-player live load testing is still needed before treating this as verified production capacity.
- **Prompt content:** integrated curated library (now 119 truths and 83 dares); the new truths are a safe subset of the additional list supplied by the owner.
- **PWA:** production builds include an installable manifest, icons, offline app-shell caching for Pass & Play, and user-approved service-worker updates. Offline behavior is still subject to the browser verification documented in `TESTING_REPORT.md`.
- **Numbered 400 Questions:** available after the host starts gameplay. The host asks first, then asker/answerer turns alternate through question, answer, and optional reply.

## Important limitations / launch checklist
- Guest identity is stored in the browser's Supabase Auth session. Clearing site data or changing browser/device loses that guest identity. Players should keep the same browser session to reconnect.
- The app currently uses Postgres Changes for room synchronization. It is suitable for an initial small launch; Supabase recommends Broadcast for higher-scale realtime systems.
- A room's 24-hour expiry blocks new joins. `supabase/SCHEDULE_CLEANUP.sql` optionally registers hourly cleanup jobs when pg_cron and the executing role's permissions are available. Room cleanup only marks expired rooms finished; it does not delete rooms, players, or game records.
- Adult consent is a per-device UI opt-in and cannot prove a player's age. Do not present it as age verification. Keep adult mode off unless all participants are adults.
- Custom prompts have length/type validation but no human moderation queue. The host should review prompts and players can skip anything.
- SQL throttles room creation and successful joins per authenticated guest; it does not limit failed attempts or requests by IP. Configure CAPTCHA/Turnstile and abuse monitoring before public launch.
- Room chat and question/reply messages are stored in Supabase until expiry. RLS limits chat reads and private attachment access to active room members; images and audio uploads use the private `room-chat-media` bucket.
- Before public launch, test with two separate browsers/devices and verify RLS in Supabase. Add CAPTCHA/Turnstile, rate-limit/abuse monitoring, cleanup scheduling, and load testing.

## Project structure
- `src/main.jsx` — app shell and local Pass & Play flow
- `src/OnlineGame.jsx` — online room/lobby/game screens
- `src/lib/localChat.js` — local message validation and private thread filtering
- `src/PwaControls.jsx` and `src/service-worker.js` — install/update controls and offline app shell
- `src/accessibility.css` — larger baseline typography and responsive adjustments
- `src/lib/supabase.js` — Supabase client and guest session
- `src/lib/onlineApi.js` — RPC, reads and realtime subscriptions
- `src/data/prompts.json` — curated prompt library
- `supabase/migrations/` — ordered SQL migrations; never rerun migration 001 on a database where it has already been applied
- `supabase/VERIFY_AFTER_MIGRATION.sql` — optional SQL checks after migration
- `supabase/SCHEDULE_CLEANUP.sql` — optional, guarded Cron setup; review before running
- `SUPABASE_SETUP_CHECKLIST.md` — step-by-step dashboard and deployment checklist
- `.env.example` — required frontend environment variables
\n+## 400 Questions collection\n+The implementation does not contain fabricated questions. Add an approved plain-text file with one numbered question per line, then run:\n+\n+```bash\n+npm run import:400 -- C:\\path\\to\\approved-400-questions.txt\n+```\n+\n+The importer requires 400 distinct lines, writes `src/data/questions400.json`, and rejects incomplete or duplicate collections instead of inventing content. Migration 005 is a separate database addition for server-authoritative online session progress and answer/reply delivery; it must not be applied until migrations 001–004 are confirmed.
Migration 006 adds the authenticated `skip_room_400_question` RPC for Done/Skip answer turns. Apply only after Migration 005 is confirmed.
\r\n