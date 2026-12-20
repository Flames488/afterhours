# Supabase setup — do these steps yourself

You do **not** need to create tables manually. The migration file creates them and installs the RLS policies and RPC functions.

## A. Create project
1. Go to https://supabase.com/dashboard and create a new project.
2. Wait until its database is ready.
3. Open **Authentication → Sign In / Providers** and enable **Anonymous Sign-Ins**.
4. For a public launch, configure CAPTCHA/Cloudflare Turnstile in Supabase Auth and monitor anonymous-user rate limits. Anonymous Auth can be abused to create many guest users.

## B. Run the migration
1. Open **SQL Editor** in your Supabase project.
2. Click **New query**.
3. If this is a new project, run `20261218000100_create_truth_dare_rooms.sql`, then `20261218000200_harden_truth_dare_room_rpcs.sql`, `20261218000300_room_questions.sql`, and `20261219000400_room_chat_messages.sql`.
4. If migration 001 has already been run, **do not rerun or edit it**. Check each later migration's applied state and run only missing migrations in numerical order. Migration 003 may already have been applied manually; do not rerun it blindly. Migration 004 is new for room chat.
5. To inspect Supabase CLI migration history, run:

   ```sql
   select version, name from supabase_migrations.schema_migrations order by version;
   ```

   Manually running SQL in the SQL Editor may not register it in that ledger; confirm manual execution records separately.
6. Confirm these tables exist under Table Editor: `game_rooms`, `game_players`, `game_custom_prompts`, `room_questions`, and `room_chat_messages`.
7. Confirm RLS is enabled for all five tables. The relevant migrations enable it.
8. Confirm those tables are included in the `supabase_realtime` publication (Database → Publications). The migrations attempt to add them automatically.
9. Schedule `public.cleanup_expired_room_questions()` and `public.cleanup_expired_room_chat_messages()` (for example, daily with Supabase Cron) so expired private messages are deleted. Until scheduled, expired rows are inaccessible through RLS but remain stored.
10. For Migration 005, confirm `room_400_question_sessions` and `room_400_question_messages` exist, RLS is enabled, direct table writes remain revoked, and the five numbered-question RPCs are granted only to `authenticated`. Schedule `cleanup_expired_room_400_question_sessions()` for expired session cleanup.
11. Apply Migration 006 only after Migration 005. It grants `skip_room_400_question` to `authenticated` and does not alter existing 400-question rows.

## C. Set local environment variables
1. Copy `.env.example` to `.env` in the project root.
2. In Supabase open **Project Settings → API**.
3. Copy **Project URL** into `VITE_SUPABASE_URL`.
4. Copy the **publishable** key (or legacy `anon` key) into `VITE_SUPABASE_ANON_KEY`.
5. Save `.env` and restart `npm run dev`.

Example only — replace both values with your own:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_your_public_key
```

**Never use `service_role`, `sb_secret_...`, database passwords, or JWT secrets in `.env` for this browser app.** The publishable/anon key is designed for frontend use; RLS is what protects the data.

## D. Deploy to Vercel
1. Push the project to GitHub.
2. Import the repository into Vercel.
3. In Vercel → Project → Settings → Environment Variables, add the same two variables above.
4. Add them for Production (and Preview if needed).
5. Redeploy after saving environment variables.

## E. Test with two devices
1. Open the deployed site in Browser A and create a room.
2. Copy the eight-character room code.
3. Open the site in Browser B (ideally another device/browser) and join using that code.
4. Both players click **I am ready**.
5. Host starts the game.
6. Confirm the current player sees Truth/Dare choices and the other device sees the same turn state.
7. Select a prompt and confirm it appears on both devices.
8. Complete/skip the turn and confirm the next player updates on both devices.
9. Test a custom prompt and test 18+ only after every player has opted in.
10. Open room chat on both devices, exchange messages, and verify that a guest in another room cannot read them.

If a room update does not arrive immediately, the app also refreshes room state every seven seconds. If the browser loses its network, restore the same browser session; anonymous guest identity is not recoverable after site data is cleared or on a different device.

## F. Optional scheduled cleanup
1. Use Supabase Cron (or pg_cron) to call `select public.cleanup_expired_game_rooms();` hourly.
2. Run `supabase/VERIFY_AFTER_MIGRATION.sql` in the SQL Editor after each required migration and review the returned results, especially the RLS, RPC privilege, and Realtime publication checks for `room_chat_messages`.
