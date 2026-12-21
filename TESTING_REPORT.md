# AfterHours testing report

## Automated checks

- `npm test` — passed, 18/18 tests. Coverage includes turn wrapping, prompt no-repeat/fallback, empty prompt pools, custom prompts, question/answer validation, room-code validation, 400-question bank validation, local 400-question turn/handoff filtering, recipient-only reply visibility, online question-recipient routing, room screen recovery, and duplicate/missing numbering normalization.
- `npm run build` — passed; Vite emitted only the existing non-fatal 500 kB chunk advisory.
- `npm audit --omit=dev --json` — 0 production vulnerabilities.
- `npm run build` — passed. Vite emitted a non-fatal advisory because the minified main JavaScript chunk is 542.73 kB (500 kB advisory threshold); no warning was suppressed.
- `git diff --check` — passed before the final report edits; rerun before commit.
- No migration files changed in the latest UI fixes. Live API behavior confirms room chat and numbered-question RPCs are available, but this run did not inspect the Supabase migration ledger.

## Browser and live-backend checks

- A live Supabase API test used two anonymous guest identities to create and join a room; the host observed both members and the test room was ended.
- In the current UI test, a real room was created and the host reached the lobby.
- Pass & Play was exercised in Chrome at offline network settings: cached app reload, prompt selection, skip/turn changes, custom prompt, local chat/reply handoffs, restart, and confirmed exit. No Supabase request was observed during the offline local gameplay flow.
- Chat privacy was checked on the shared device: the message body was hidden on the handoff screen until the intended recipient accepted the phone.
- Emulated responsive widths of 320, 375, 430, 768, 1024, and 1366 px showed no horizontal overflow in the tested screens. Small-screen game/chat views were also checked.

## Not verified

- A complete rendered 400-question answer/reply exchange across two independent online browser profiles was not completed in this run.
- Realtime chat delivery was not rerun in this turn. Live API checks did verify persistence, sender content, and cross-room isolation.
- Exact applied state of migrations 002 and 003. The owner previously reported 002 was awaiting manual application; migration 003 may already have been manually applied. A SQL Editor run may not appear in the CLI migration ledger.
- Physical-device rendering, PWA installation, and explicit service-worker update acceptance.
- A prior interrupted UI test may have left a test room active; its identity/state is unknown.
- The approved 400-question bank is present and validates as 400 unique, contiguous entries. Pass & Play question→answer→reply and local restart recovery were exercised in Chrome.
- Online answer/reply persistence was verified against live Supabase, but rendered two-device recipient delivery remains unverified.
- Live Supabase: anonymous auth worked; migration 005 tables were present. Two anonymous identities created/joined/started a real room, selected question 1, submitted an answer and reply, and read the expected state/messages. The test room was ended. This verifies live migration 005 and two-user 400-question RPC flow, not physical browsers or UI Realtime rendering.
- Importer strict CLI audit: valid 400-line fixture imported exactly 400 entries/1–400; missing-number and duplicate fixtures were rejected and wrote no output.
- Real Chrome PWA audit: manifest and `/sw.js` were available, Chrome registered and activated the worker, the cache contained the app shell, and offline navigation to `/` returned 200 from the service worker. The 400 Questions collection-not-loaded state was observed.
- Real Chrome viewport audit: 320×568, 360×800, 375×812, 390×844, 430×932, 768×1024, 1024×768 and 1440×900 returned no horizontal overflow or clipped primary buttons on both the home/game-choice screen and 400 Questions screen. Observed home scroll widths matched viewport widths except 360×800 (345/360) and 375×812 (360/375), both with no overflow; 400 Questions matched each viewport width.
- 400-question JSON bank verification: 400 questions loaded, 400 unique texts, numbers 1–400 contiguous.
- Live custom-prompt audit: a real anonymous host added a custom truth prompt; an immediate duplicate submission was rejected by the Supabase RPC.
- Answer UI implementation: production build and unit tests pass. Browser DOM inspection of the answer textarea at 320px/390px was attempted but did not complete; no visual pass is claimed.
- Production connectivity: homepage returned HTTP 200 in 5.11 seconds, JavaScript asset in 1.57 seconds, manifest HTTP 200, and Supabase REST in 0.97 seconds. The historical timeout is not reproduced as a server-outage; Vercel cache/security headers and SPA rewrites are included in `vercel.json`.
- Live leave audit: a real anonymous guest successfully called `leave_game_room`; the host was then able to end the test room.
- Migration 006 skip RPC: a live authenticated probe now resolves it and returns `P0001` “Room is not active or has expired” for a nonexistent room. Migration 006 is therefore deployed and required for Skip.
- Live cross-system RPC audit: two anonymous players plus an outsider were tested. Chat persistence and sender content passed, chat cross-room isolation passed, 400 question/answer/reply persistence passed, and 400 cross-room isolation passed.
- Independent Chrome profiles: real room create, join, lobby/start, bidirectional chat send/reply, and refresh recovery passed. 400 question 1 was sent to the guest and an answer box appeared in a separate browser pass. The guest-to-host answer UI assertion and full physical-device reconnect/notification matrix remain unverified.
- Final state fix verification: staged 400 selection now survives reopening and is cleared only by success, cancel or restart; answer/reply/send operations have in-flight guards. Live cross-system RPC audit passed messaging persistence, cross-room isolation, 400 answer/reply persistence and Migration 006 resolution.
- Real Chrome directory/selection audit: rebuilt 390×844 Pass & Play flow opened 400 Questions repeatedly, loaded the numbered directory, searched/staged question 1, sent it and reached the private handoff with no horizontal overflow. This is a real rendered-browser pass.
- Real two-player Supabase 400 audit: two anonymous identities created/joined/started a room, question 1 was selected for the guest, the guest answer and host reply were stored for question 1, and the test room was ended. This verifies RPC delivery and answer/reply persistence, not a complete rendered browser UI across two physical devices.
- Pass & Play restart regression: in an isolated headless Chrome profile, staged a numbered question, exited, started a fresh local game, reopened the directory, and confirmed 400 questions were present with no stale selection. This verifies the UI reset behavior; it does not exercise online multiplayer.
- 400 reply delivery regression: automated suite passed 15/15. In isolated Chrome, completed a Pass & Play round (select question, hand off to answerer, submit answer, hand off to asker, submit reply, hand off to next player); the answer and reply controls appeared for the right players and the recipient saw the exact reply alongside all 400 questions. Online reply recipient/session filtering is covered by a focused unit test. A rendered two-device answer/reply round was not completed in this run.
- Previous audit run: 15/15 tests and production build passed (existing non-fatal bundle-size warning). Live cross-system script passed chat persistence/content/isolation, 400 answer/reply persistence/isolation, and Migration 006 availability. Two independent profiles reached a real online game; the full 400-question UI exchange was not completed. Pass & Play restored a deliberately mismatched active-player index and correctly showed the selector for the numbered-session asker.
- Earlier two-profile chat UI attempt: both players reached the real game, but that automation did not complete opening chat or sending a message. The temporary room was ended and the browser profiles were cleaned up. A later production-browser pass below did complete the messaging check.
- Current production-browser verification: two independent Chrome profiles on `https://afterhours-ebon-sigma.vercel.app/` started a room with one click, sent Question 1, displayed the answer form to the selected guest, showed that answer and reply to the original asker, and delivered the reply to its intended guest. A chat message generated an unread in-app notice while the guest remained outside chat. The Sound on/off control toggled both states; question routing and chat unread notice remained visible. The test room was ended. This confirms in-app behavior, not browser push notifications.
- Current automated verification: `npm test` passed 18/18, including role-specific question/answer/reply notifications and room-screen recovery. Production build passed with the existing non-fatal chunk-size advisory. The send-confirmation error-path refinement is in the local checkout; its failure path was not fault-injected in a browser.
- Mobile home-screen follow-up: the provided 375×900 screenshot showed the feature list beginning too low, with most items pushed below the fold. Reduced mobile hero spacing and art height, allowed the eyebrow to wrap, and constrained the hero column so buttons cannot overflow. Rendered Chrome checks at 320, 360, 375, 390, 420, 760, and 1024 CSS px confirmed the visible content and primary buttons remain within the viewport; a 375×900 capture showed all three feature rows visible.
- Two-player question recipient follow-up: on the local updated UI backed by the live Supabase project, two independent Chrome profiles created and joined a room; the host saw the guest as the automatic recipient with no player selector, sent Question 1, and the guest received the answer form. The disposable room was ended. The three-player/manual-recipient path remains covered by the explicit-choice UI but was not re-tested in this pass.

## Required manual Supabase actions

1. Check the project's migration history and manually executed SQL records. Do not rerun migration 001. Apply only missing migrations 002 and 003, if applicable, then apply `20261219000400_room_chat_messages.sql` once.
2. Run `supabase/VERIFY_AFTER_MIGRATION.sql`; verify RLS is enabled, chat direct writes are revoked, only authenticated members can read, authenticated users can call the send RPC, cleanup is privileged, and the chat table is in `supabase_realtime`.
3. Use separate browser profiles/devices to test create, join, shared lobby/game state, ongoing chat and replies, and inability of another room's member to read chat.
4. Schedule `cleanup_expired_room_chat_messages()` and, if migration 003 is active, `cleanup_expired_room_questions()`. Confirm and end or allow expiry of any orphaned test room.
