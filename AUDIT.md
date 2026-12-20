# AfterHours implementation audit

## Scope and evidence

This audit covers the current source, Supabase migrations, local automated tests, and observed browser/API checks. It distinguishes verified behavior from behavior that still requires the owner's Supabase configuration or a separate player identity.

## Findings and implementation status

| Area | Finding / change | Evidence and status |
|---|---|---|
| Room entry | Fixed nested avatar/settings controls in the create/join form so they do not submit the form accidentally. Added room-code normalization/validation, explicit request states, disabled in-flight actions, and visible operation errors. | A real create/join RPC round trip with two anonymous users succeeded previously and the RPC test room was ended. The current UI create reached a real lobby. A separate-identity UI join and synchronized two-device lobby were not verified. |
| Pass & Play | Added private local chat threads with recipient selection and a handoff gate; message bodies are hidden until the intended recipient accepts the phone. Exit and Restart are distinct confirmed actions; Exit clears the active local game and chat. | Browser testing covered local turns/prompts, skip, custom prompt, private chat/reply handoffs, restart, exit, and offline operation. No Supabase request was needed in the offline local flow. |
| Online room chat | Added in-room chat UI, sender/timestamp presentation, message validation, pending/error feedback, RPC sending, Realtime updates and polling recovery. Migration 004 adds expiring messages, active-room membership RLS, authenticated sender validation, and a per-user send limit. | Source and build verified. Migration 004 has not been applied to Supabase, so live chat, RLS enforcement, and cross-device delivery are not verified. |
| Responsive UI and images | Added narrow-screen, tablet, landscape, modal, chat, and image sizing rules while preserving the existing visual style. | Emulated widths 320, 375, 430, 768, 1024, and 1366 px showed no horizontal overflow in the tested screens. This is not a physical-device compatibility claim. |
| Existing game and PWA | Existing Pass & Play, Supabase room flows, and PWA configuration remain in place. | Ten unit tests and the production build pass. Offline app-shell and local-play behavior were exercised in Chrome; installation and service-worker update acceptance were not separately verified. |
| Numbered 1–400 session | Added validated local and online session state, numbering grid, no-repeat tracking, answer/reply handoffs, restart, reconnect polling and Realtime subscriptions. Migration 005 supplies server-authoritative 400-question session state and privacy RLS. | UI and state logic build successfully. The supplied text was not imported into `questions400.json` because duplicate/missing numbering makes it necessary to normalize an approved 400-line source; no fabricated questions were inserted. Live Supabase and two-device testing remain blocked until migration 005 is applied. |
| Numbered 1–400 collection | Recovered and normalized the approved supplied collection into 400 contiguous, unique entries. Duplicate source numbering and missing markers were resolved by sequential renumbering without adding replacement questions. | Verified at source level: 400 entries, 400 unique texts, numbers 1–400. Browser visibility and custom-prompt interaction remain subject to final browser test completion. |

## Database and security

- Migrations 001, 002, and 003 are unchanged in this working diff. Migration 004 is a new, separately numbered file; it does not edit existing game rows.
- The owner previously reported migration 002 was awaiting manual application. Migration 003 may have been run manually. The exact live migration history cannot be inferred reliably from the repository and remains unverified.
- Do not rerun migration 001. Verify the applied state of 002 and 003 before applying missing migrations, then apply 004 once the preceding migration state is confirmed.
- Frontend configuration uses only the public Supabase URL and publishable/anon key; no service-role or secret key is included in the browser app.
- Migration 004's policy limits reads to authenticated members of the same active room; message insertion is through an authenticated RPC that derives sender identity from `auth.uid()`. Direct table writes are revoked.
- Expired chat rows become unreadable at expiry but remain stored until `cleanup_expired_room_chat_messages()` is scheduled.
- Migration 005 is new and unapplied. It adds room-scoped numbered-session state and answer/reply messages with authenticated RPC writes and participant/member RLS. 001–004 remain unchanged.
- Migration 005 is hardened to require an active, unexpired room and current room membership for all numbered-question mutations. It remains untested until it is applied, but the live project now returned the new tables and a real two-user RPC flow passed after 005 was present.
- Migration 006 adds only the authenticated skip RPC for numbered-question turns. It is not applied in the live project and must be deployed separately after Migration 005.
- Migration 006 is live in the connected project. A live authenticated RPC probe resolved `skip_room_400_question`; the nonexistent-room response was `P0001` “Room is not active or has expired,” confirming the RPC exists and is callable by authenticated users.

## Messaging and 400-directory confirmed bugs

- **Room create/join ambiguity:** `handleRoomEntrySubmit` inferred the action from `event.nativeEvent.submitter.value`. Create and Join are now separate button actions with explicit `makeRoom()`/`enterRoom()` handlers, eliminating submitter ambiguity.
- **Online refresh recovery:** refreshing the browser previously returned to the app home even though `afterhours-online-room` still held the room ID. Initial App hydration now detects that key and mounts the online room screen.
- **Duplicate chat notifications:** chat and 400 notifications were not deduplicated by event ID and could repeat after polling/Realtime reloads. Incoming messages now use per-room and per-400-message ID sets, while initial history is seeded without a sound.
- **Double question send:** the 400 send path now has an in-flight guard and selection remains staged until the RPC succeeds. A failed send leaves the exact question and recipient retryable.
- **Staged selection reopening:** reopening 400 Questions no longer clears an unsent staged question or recipient. A successful send clears it immediately before fetching state, and Cancel/Restart clear it explicitly.
- **Duplicate answer/reply submissions:** online 400 answer and reply paths now have separate in-flight guards, and server state/RLS prevents unauthorized or duplicate phase transitions.

## Remaining risks / owner actions

1. Confirm migration 002 and 003 execution in the Supabase project; run only missing migrations. Apply migration 004 once the existing schema state is confirmed.
2. Run `supabase/VERIFY_AFTER_MIGRATION.sql` and review RLS, function privileges, and Realtime publication results.
3. Use two independent browser profiles/devices to verify join, synchronized lobby/game state, Realtime chat, replies, and isolation from a different room. Two tabs sharing one profile are not independent guest identities.
4. Configure scheduled cleanup for expired questions and chat messages. Add CAPTCHA/Turnstile and abuse monitoring before public launch; current database throttles do not cover failed attempts or IP-based abuse.
5. The previous interrupted two-tab UI check may have left a test room active; its identity/state could not be recovered in this audit. Check Supabase for that temporary room and let it expire or end it through its host.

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
