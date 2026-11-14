# Local integration verification

All verification used the separate `/tmp` integration workspace and isolated local services. No remote D1 connection, Worker deployment, data export, or live application modification occurred.

## Automated checks

- Frontend clean lockfile install: passed with `npm ci`.
- Frontend TypeScript: passed.
- Frontend tests: **13/13 passed**.
  - Existing material grouping: 5.
  - Worker mutation transport and stale-session protection: 4.
  - Worker AuthContext and identity/race handling: 4.
- Worker TypeScript: passed.
- Worker tests in isolated workerd/D1: **18/18 passed**.
- Frontend static production build: passed.
- Total automated tests: **31/31 passed**.
- Vite reports a non-fatal large-chunk warning for the preserved single-bundle frontend; code splitting was not introduced because this task preserves the application structure.

## Real browser checks against local Worker and local D1

Using only the synthetic UUID `00000000-0000-4000-8000-00000000000a` and synthetic records:

1. Integrated dashboard rendered with the preserved layout, navigation, logo, colors, and modules.
2. `/manifest.json` returned 200 and matched the source manifest.
3. `/api/auth/session` restored the exact synthetic UUID.
4. A synthetic customer was created through the existing UI and appeared after the atomic Worker write.
5. The customer was deleted through the existing UI and disappeared; the change feed contained both `upsert` and `delete` events.
6. A second open tab observed an API-created customer through change-feed polling and then observed its deletion.
7. The Auth.js Google sign-in request returned 200 and a trusted `https://accounts.google.com/` authorization URL; no Google page was contacted.
8. The session cookie was not visible to `document.cookie`.
9. Logout through the existing UI returned to the sign-in screen and cleared the Auth.js session.
10. No browser page errors occurred in these flows.

## Not verified / remaining blockers

- No real Google callback, Google account, original production UUID, or original Google subject was used.
- No email/password sign-in or registration exists in Phase 3; the preserved controls show an explicit unavailable message.
- No real record, including any of the 52 business documents, was exported, imported, or read by this package.
- No remote D1 behavior, remote concurrency, production cookies, DNS, HTTPS deployment, or static-assets deployment was tested.
- Every business module remains source-preserved, but not every purchase, production, sales, wage, expense, payment, accounting, report, and settings workflow was exercised end to end.
- The previously reported Phase 3 limits remain: 25-operation cap, late request-size enforcement, unpaginated list responses, JSON/resource bounds, and retryable-409 classification of permanent batch failures. They must be addressed before staging with real data.
- The PWA manifest is preserved; no offline service worker or offline business-data capability was added or verified.
