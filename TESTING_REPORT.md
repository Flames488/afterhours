# Testing Report

## Executed locally
- `npm ci` — passed from the lockfile; npm reported 0 vulnerabilities.
- `npm test` — passed, 5 tests.
- `npm run build` — passed.

Updated prompt library contains 119 truths and 83 dares. The additional content is a small safe subset of the list supplied by the owner; explicit, coercive, privacy-invasive and intimate-image prompts were not added.

Build note: Vite reported that the main JavaScript chunk is 505.95 kB, slightly above its 500 kB advisory threshold. The build completed successfully.

## Automated coverage
- 2–10 player turn wrapping.
- Prompt no-repeat selection.
- Category exhaustion fallback.
- Empty category handling.
- Custom prompt length validation.

## Live checks from the latest audit
- Frontend bundle references `https://utdwawlwfotfgodxyhfd.supabase.co`.
- Anonymous sign-in succeeded after the project setting reported enabled. The check created one anonymous Auth record and did not create room/game records.
- Vercel homepage and its frontend bundle returned successfully (HTTP 200); the earlier timeout was not reproduced during that check.

## Not executed / unverified
- Migration 002 has not been applied to the live Supabase project; no live schema or RLS check has been run after it.
- The exact applied migration history is unverified; the owner reported migration 001 was run manually.
- Cross-device room synchronization, host removal, reconnect/host departure, simultaneous actions and expired-room cleanup have not been tested against live Supabase.
- The historical cause of the Vercel timeout and behavior from the owner's network remain unverified.

Those checks require applying migration 002 in Supabase and using at least two separate browser/device sessions.
