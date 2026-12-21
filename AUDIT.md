# AfterHours implementation audit

## Scope and evidence

This audit covers the current source, Supabase migrations, local automated tests, and observed browser/API checks. It distinguishes verified behavior from behavior that still requires the owner's Supabase configuration or a separate player identity.

## Findings and implementation status

| Area | Finding / change | Evidence and status |
|---|---|---|
| Room entry | Fixed nested avatar/settings controls in the create/join form so they do not submit the form accidentally. Added room-code normalization/validation, explicit request states, disabled in-flight actions, and visible operation errors. | Two isolated browser profiles created/joined a real room, both marked ready, and entered the game. The test room was ended. |
| Pass & Play | Added private local chat threads with recipient selection and a handoff gate; message bodies are hidden until the intended recipient accepts the phone. Exit and Restart are distinct confirmed actions; Exit clears the active local game and chat. | Browser testing covered local turns/prompts, skip, custom prompt, private chat/reply handoffs, restart, exit, and offline operation. No Supabase request was needed in the offline local flow. |
| Online room chat | In-room chat uses authenticated RPC writes, room-scoped reads, Realtime updates and polling recovery. Migration 004 defines message expiry and membership policies. | Live checks in this run confirmed bidirectional persistence, correct sender content, and cross-room isolation. Earlier independent-browser checks covered send/reply and refresh recovery. Realtime delivery was not rerun in this turn. |
| Responsive UI and images | Added narrow-screen, tablet, landscape, modal, chat, and image sizing rules while preserving the existing visual style. | Emulated widths 320, 375, 430, 768, 1024, and 1366 px showed no horizontal overflow in the tested screens. This is not a physical-device compatibility claim. |
| Existing game and PWA | Existing Pass & Play, Supabase room flows, and PWA configuration remain in place. | Automated tests (18/18) and the production build pass. Offline app-shell and local-play behavior were exercised in Chrome; installation and service-worker update acceptance were not separately verified. |
| Numbered 1–400 session | Local and online flows use validated session state, no-repeat tracking, answer/reply handoffs, restart, reconnect polling and Realtime subscriptions. Migrations 005–006 provide server-authoritative sessions and skip behavior. | The 400-entry bank is present and validated. Live Supabase RPC tests confirmed question, answer and reply persistence plus cross-room isolation. Pass & Play question→answer→reply was verified in Chrome. A complete rendered 400-question exchange across two online browsers remains unverified. |
| Numbered 1–400 collection | Recovered and normalized the approved supplied collection into 400 contiguous, unique entries. Duplicate source numbering and missing markers were resolved by sequential renumbering without adding replacement questions. | Verified at source level: 400 entries, 400 unique texts, numbers 1–400. Browser visibility and custom-prompt interaction remain subject to final browser test completion. |

## Database and security

- Migrations 001, 002, and 003 are unchanged in this working diff. Migration 004 is a new, separately numbered file; it does not edit existing game rows.
- The owner previously reported migration 002 was awaiting manual application. Migration 003 may have been run manually. The exact live migration history cannot be inferred reliably from the repository and remains unverified.
- Do not rerun migration 001. Verify the applied state of migrations 002–006 before making any change. Live message and numbered-question RPC checks confirm the relevant tables/functions are operational, but do not establish the exact migration ledger history.
- Frontend configuration uses only the public Supabase URL and publishable/anon key; no service-role or secret key is included in the browser app.
- Migration 004's policy limits reads to authenticated members of the same active room; message insertion is through an authenticated RPC that derives sender identity from `auth.uid()`. Direct table writes are revoked.
- Expired chat rows become unreadable at expiry but remain stored until `cleanup_expired_room_chat_messages()` is scheduled.
- Migration 005 provides room-scoped question sessions/messages and membership-validated RPCs. The live RPC audit passed answer/reply persistence and cross-room isolation.
- Migration 006 adds the authenticated skip RPC. A live probe resolved `skip_room_400_question`; its expected “Room is not active or has expired” response for an intentionally nonexistent room confirmed the function is deployed.

## Messaging and 400-directory confirmed bugs

- **Room create/join ambiguity:** `handleRoomEntrySubmit` inferred the action from `event.nativeEvent.submitter.value`. Create and Join are now separate button actions with explicit `makeRoom()`/`enterRoom()` handlers, eliminating submitter ambiguity.
- **Online refresh recovery:** refreshing the browser previously returned to the app home even though `afterhours-online-room` still held the room ID. Initial App hydration now detects that key and mounts the online room screen.
- **Duplicate chat notifications:** chat and 400 notifications were not deduplicated by event ID and could repeat after polling/Realtime reloads. Incoming messages now use per-room and per-400-message ID sets, while initial history is seeded without a sound.
- **Double question send:** the 400 send path now has an in-flight guard and selection remains staged until the RPC succeeds. A failed send leaves the exact question and recipient retryable.
- **Staged selection reopening:** reopening 400 Questions no longer clears an unsent staged question or recipient. A successful send clears it immediately before fetching state, and Cancel/Restart clear it explicitly.
- **Duplicate answer/reply submissions:** online 400 answer and reply paths now have separate in-flight guards, and server state/RLS prevents unauthorized or duplicate phase transitions.
- **Local 400 restart player mismatch:** restarting the numbered session reset `nextAskerIndex` but left the app's active player unchanged. The local view now syncs the active player to the numbered session while selecting; Chrome recovery verification confirmed that the correct player sees the question picker.
- **Notification auth race:** chat/400 polling effects could keep a stale `userId` captured before anonymous authentication completed, misclassifying the sender's own later messages as incoming. The effects now restart when the authenticated user ID resolves.
- **400 screen closed during refresh:** the room polling handler preserved only the chat screen and forced every other screen back to the game. A 7-second room refresh could therefore close the 400 question/answer screen before a player finished. Room-state refresh now preserves chat, 400 Questions, and category screens while still routing lobby/game/finished transitions.
- **400 question delivery depended on manual navigation:** question-state subscriptions only ran while that client was already on the 400 screen. The selected answerer and original asker could miss the updated question/answer state while on the room screen. The state watcher now runs for active rooms and routes the addressed player to 400 Questions when it is their turn; role-specific notifications are tested.
- **Chat notifications were only checked inside chat:** the chat subscription and polling stopped whenever a player left the chat screen, so incoming messages produced no notice while they were in the game. Room-scoped message monitoring now continues in the room, shows an in-app notice and unread count, and suppresses unread counts while chat is open.
- **Start-game feedback lagged server success:** the start action waited for a general room refresh that did not itself switch the host out of the lobby. The handler now verifies the returned room is `playing` and moves to the game screen immediately after the successful RPC.
- **Question send confirmation could look like a failed send:** after the authoritative selection RPC succeeded, a subsequent state-read failure surfaced as a generic request error even though the question was already sent. The UI now shows `Sending…`, distinguishes RPC failure from refresh failure, confirms successful sends, and warns players not to resend when only the follow-up read failed.
- **Repeated recipient selection in two-player rooms:** the 400 Questions directory required selecting the only other player for every question. In rooms with exactly two authenticated members, the app now identifies the other member and targets them automatically; larger rooms still require an explicit choice.

## Remaining risks / owner actions

1. Confirm migration history for 002–006 in Supabase; do not blindly rerun migrations. The current live RPC checks confirm chat and 400-question operations are available.
2. Run `supabase/VERIFY_AFTER_MIGRATION.sql` and review RLS, function privileges, and Realtime publication results.
3. The deployed Vercel UI has now been exercised with two independent Chrome profiles: one-click start, Question 1 delivery, guest answer, asker reply, reply receipt, chat unread notice outside chat, and sound toggle all passed; the disposable room was ended. Repeat on physical devices and test reconnect/background cases before release.
4. Configure scheduled cleanup for expired questions and chat messages. Add CAPTCHA/Turnstile and abuse monitoring before public launch; current database throttles do not cover failed attempts or IP-based abuse.
5. The latest UI-created room was explicitly ended; the live API harness attempted cleanup of its disposable rooms. Confirm no audit rooms remain if desired.

## Security review

### Passed
- Supabase browser configuration contains only the public URL/publishable key.
- Migration 005 direct table grants are revoked; select access is granted only to `authenticated`, and write operations use `security definer` RPCs.
- All numbered-question mutation RPCs require `auth.uid()`, an active unexpired room, and current room membership.
- Selection, answer and reply roles are enforced by server-side session fields.
- Numbered-question question text is not stored in Supabase; only session state and participant messages are stored.
- Answer/reply text is constrained to 1–1000 characters and each session/question message kind is unique.

### Remaining weaknesses
- Anonymous guest abuse can still create many auth identities; migration 002 has creation throttles but no IP/CAPTCHA protection.
- Supabase Realtime and polling are used, but high-volume abuse monitoring and alerting are not configured.
- Chat and numbered-question answer/reply messages remain stored until scheduled cleanup.
- The 400-question text contains sensitive adult content supplied by the owner; access and gameplay depend on the existing room-adult and respectful-play controls, but this is not age verification.

## Answer and deployment audit

- Pass & Play Truth/Dare challenge cards now include an answer text area, Submit Answer state, Done and Skip controls.
- Pass & Play 400 Questions shows the selected question and a private answer form after phone handoff.
- Online 400 Questions shows the answer form immediately below the selected question for the designated answerer.
- Online room prompt cards include an answer box for the current player, while authoritative answer delivery remains implemented for the dedicated 400-question session.
- The 400-question directory includes number/text search and scrollable number navigation.
- Vercel receives `/sw.js`, asset cache and SPA rewrite configuration in `vercel.json`. Live homepage and API probes returned successful HTTP responses; no production server process is required for this static Vite app.

## 400-directory root-cause findings

- **Button inconsistency:** the previous 400 button logic changed screen state without an explicit event guard or selected-directory state. It could be retriggered or appear to cancel during rerenders. The button now calls `preventDefault`/`stopPropagation`, resets only directory-owned state, and leaves the page only on a deliberate back or exit action.
- **Selection/send bug:** question cards previously invoked the send/selection transition directly, so recipient choice and question identity were coupled to rapid click timing. The directory now stages an exact question ID/text, requires recipient choice, shows a Send/Cancel confirmation, persists an unsent online/local selection, disables duplicate sends while loading, and clears it only after a successful RPC or explicit cancellation.
- **Stale Pass & Play selection after restart:** the main game Exit and Restart paths reset the numbered-question session but did not clear the separately persisted staged question. A question selected before leaving could therefore appear preselected in a new game. These paths now clear both the staged question and answerer state; an isolated Chrome run confirmed that a staged question is absent after exit and starting a fresh game.
- **400 reply not visible to recipient:** the Pass & Play handoff accepted a new answerer/asker but did not update the app's active player index, so the matching answer/reply form remained hidden. Separately, online reply RPCs persisted the reply and moved the session to `selecting`, but the recipient view did not render that message. Handoff acceptance now syncs the local player index; both modes render the reply for the addressed next player. Online reply rendering checks active session and recipient identity.
