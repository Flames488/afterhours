# AfterHours testing report

## Automated checks

- `npm test` — passed, 12/12 tests. Coverage includes turn wrapping, prompt no-repeat/fallback, empty prompt pools, custom prompts, question/answer validation, room-code validation, 400-question bank validation, and local 400-question turn/handoff filtering.
- `npm run build` — passed. Vite emitted a non-fatal advisory because the minified main JavaScript chunk is 542.73 kB (500 kB advisory threshold); no warning was suppressed.
- `git diff --check` — passed before the final report edits; rerun before commit.
- Migrations 001–003 — confirmed unchanged in the working diff. Migration 004 is new.

## Browser and live-backend checks

- A live Supabase API test used two anonymous guest identities to create and join a room; the host observed both members and the test room was ended.
- In the current UI test, a real room was created and the host reached the lobby.
- Pass & Play was exercised in Chrome at offline network settings: cached app reload, prompt selection, skip/turn changes, custom prompt, local chat/reply handoffs, restart, and confirmed exit. No Supabase request was observed during the offline local gameplay flow.
- Chat privacy was checked on the shared device: the message body was hidden on the handoff screen until the intended recipient accepted the phone.
- Emulated responsive widths of 320, 375, 430, 768, 1024, and 1366 px showed no horizontal overflow in the tested screens. Small-screen game/chat views were also checked.

## Not verified

- UI joining and lobby synchronization with two independent browser profiles/devices. A prior two-tab attempt shared the same browser profile and guest identity, so it was not a valid two-player UI check.
- Online chat delivery, Realtime behavior, and room-isolation RLS after deployment: migration 004 has not been applied to the live Supabase project.
- Exact applied state of migrations 002 and 003. The owner previously reported 002 was awaiting manual application; migration 003 may already have been manually applied. A SQL Editor run may not appear in the CLI migration ledger.
- Physical-device rendering, PWA installation, and explicit service-worker update acceptance.
- A prior interrupted UI test may have left a test room active; its identity/state is unknown.
- The approved 400-question collection was not imported because the supplied text contains duplicate numbering and duplicate/omitted source markers. The UI therefore displays a clear collection-not-loaded state rather than fabricated questions.
- Local and online 400-question flows were implemented and unit-tested, but real phone handoffs and two-device answer/reply synchronization were not executed.

## Required manual Supabase actions

1. Check the project's migration history and manually executed SQL records. Do not rerun migration 001. Apply only missing migrations 002 and 003, if applicable, then apply `20261219000400_room_chat_messages.sql` once.
2. Run `supabase/VERIFY_AFTER_MIGRATION.sql`; verify RLS is enabled, chat direct writes are revoked, only authenticated members can read, authenticated users can call the send RPC, cleanup is privileged, and the chat table is in `supabase_realtime`.
3. Use separate browser profiles/devices to test create, join, shared lobby/game state, ongoing chat and replies, and inability of another room's member to read chat.
4. Schedule `cleanup_expired_room_chat_messages()` and, if migration 003 is active, `cleanup_expired_room_questions()`. Confirm and end or allow expiry of any orphaned test room.
