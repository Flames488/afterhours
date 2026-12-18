# Testing Report

## Executed locally
- `npm install` — passed.
- `npm test` — 5 game-engine tests passed.
- `npm run build` — passed.

Build result:
- Vite production bundle created successfully.
- Vite reported one bundle-size advisory (the main JavaScript bundle exceeds 500 kB). It does not block the build.

## Automated coverage
- 2–10 player turn wrapping.
- Prompt no-repeat selection.
- Category exhaustion fallback.
- Empty category handling.
- Custom prompt length validation.

## Not executed
- Live Supabase migrations.
- Live anonymous-auth sign-in.
- Database RLS verification.
- Cross-device room synchronization.
- Host removal, reconnect and host-departure behavior on real devices.
- Expired-room cleanup on a live project.

Those checks require Supabase project credentials and at least two physical browsers/devices.
