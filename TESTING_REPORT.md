# Testing Report

## Executed locally
- `npm ci` — passed from the lockfile; npm reported 0 vulnerabilities.
- `npm test` — passed, 7 tests.
- `npm run build` — passed.
- Generated PWA artifacts verified: service worker placeholders are expanded; manifest, SVG/PNG icons and worker exist in `dist`.
- Production preview HTTP check passed (200) for `/`, `/manifest.webmanifest`, `/sw.js` and `/icons/afterhours-192.png`.
- `git diff --check` — passed.

Updated prompt library contains 119 truths and 83 dares. The additional content is a small safe subset of the list supplied by the owner; explicit, coercive, privacy-invasive and intimate-image prompts were not added.

Build note: Vite reported that the main JavaScript chunk is 514.86 kB, above its 500 kB advisory threshold. The build completed successfully; no build warning was suppressed.

## Automated coverage
- 2–10 player turn wrapping.
- Prompt no-repeat selection.
- Category exhaustion fallback.
- Empty category handling.
- Custom prompt length validation.
- Ask Anything question and answer input validation.

## Live checks from the latest audit
- Frontend bundle references `https://utdwawlwfotfgodxyhfd.supabase.co`.
- Anonymous sign-in succeeded after the project setting reported enabled. The check created one anonymous Auth record and did not create room/game records.
- Vercel homepage and its frontend bundle returned successfully (HTTP 200); the earlier timeout was not reproduced during that check.

## Not executed / unverified
- Migration 003 has not been applied to the live Supabase project; its SQL, RLS policy, publication and RPC behavior have not been verified against a database.
- Migration 002 has not been applied to the live Supabase project (per the latest owner status); no live schema or RLS check has been run after it.
- The exact applied migration history is unverified; the owner reported migration 001 was run manually.
- Cross-device Ask Anything, room synchronization, host removal, reconnect/host departure, simultaneous actions and expired-room cleanup have not been tested against live Supabase.
- The historical cause of the Vercel timeout and behavior from the owner's network remain unverified.
- Actual PWA installation, offline reload/Pass & Play, service-worker update acceptance, and responsive visual checks on real phone/tablet/desktop browsers were not executed.
- The separate numbered 1–400 session is not available until the owner supplies a complete approved file; no placeholder or replacement questions were used.

Live online checks require applying unapplied migrations 002 and 003 in Supabase and using at least two separate browser/device sessions. Migration 001 must not be rerun.
