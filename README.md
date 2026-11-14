# Karni Productions SweetBox Manager — Cloudflare integration

This package combines the preserved SweetBox frontend with the Phase 3 Cloudflare Worker, static assets, and D1 API. It is a **local source package only**. It contains no real business records, real user UUID, real Google subject, real database ID, or OAuth secret.

## Safety boundary

- The live Lovable Cloud application is not part of this package and was not modified.
- Use only `--local` D1 commands and local Worker commands below.
- Do not run `wrangler deploy`, `wrangler versions upload`, or any `wrangler d1 execute ... --remote` command during this phase.
- The all-zero database ID in `worker/wrangler.jsonc` is intentional. Replace it only in a separately approved staging/deployment phase.
- `worker/test/local-synthetic-auth.sql` contains synthetic identities only. Never use it in staging or production.

## Package layout

- `frontend/src/app/`: existing screens, modules, calculations, styles, and business logic.
- `frontend/src/app/lib/docstore.ts`: Firestore-shaped Worker transport with atomic same-ID retries and deletion-aware refreshes.
- `frontend/src/app/lib/workerClient.ts`: same-origin JSON, error, CSRF, and authentication-event helpers.
- `frontend/src/app/context/AuthContext.tsx`: Auth.js session, Google redirect, logout, and original UUID handling.
- `frontend/public/`: original manifest, icons, logo, and other public assets.
- `worker/`: Phase 3 Worker, Schema v5/auth migrations, and local Worker tests.

## Install and verify

Requires Node.js 22 or later. From this directory:

```bash
npm ci --prefix frontend
npm ci --prefix worker
npm run typecheck
npm test
npm run build
```

The frontend build writes static files to `worker/public/`. The Worker serves them through its existing `ASSETS` binding. The source archive deliberately excludes those generated files.

## Run the integrated app locally

1. Create a local-only secret file:

   ```bash
   cp worker/.dev.vars.example worker/.dev.vars
   ```

   Replace `AUTH_SECRET` with a random local value. The synthetic Google values are enough for API tests. A real browser OAuth round trip requires separately configured local Google credentials.

2. Apply migrations to **local D1 only**:

   ```bash
   cd worker
   npx wrangler d1 execute karni-sweetbox-db --local --file=migrations/0001_schema_v5.sql
   npx wrangler d1 execute karni-sweetbox-db --local --file=migrations/0002_auth.sql
   npx wrangler d1 execute karni-sweetbox-db --local --file=test/local-synthetic-auth.sql
   ```

3. Start the local Worker:

   ```bash
   npm run dev -- --port 8787
   ```

4. Open:

   ```text
   http://localhost:8787/
   http://localhost:8787/api/health
   http://localhost:8787/manifest.json
   ```

Authenticated screens require either a valid synthetic test session or a completed local Google sign-in. The synthetic fixture does not bypass Google by itself.

For a real local Google OAuth check, configure the exact callback:

```text
http://localhost:8787/api/auth/callback/google
```

Only a Google `sub` already mapped to an active original user UUID can sign in. Matching email addresses are not accepted as a fallback.

## Behavior preserved

- Existing `App.tsx`, every business module, `DataContext.tsx`, formulas, calculations, and UI components are unchanged.
- Existing document IDs and `userId` values are sent unchanged; the Worker stamps and enforces the session owner.
- One batch commit uses one request UUID. Network, 409, 429, and 5xx retries reuse the identical body and UUID.
- Writes refresh affected collections. Visible tabs poll change events every four seconds and then fetch authoritative lists, so edits and deletions propagate without applying stale event JSON.
- Cached documents and cursors are cleared on sign-out/session teardown; stale slow responses cannot populate a later session.
- Auth.js's session cookie remains HttpOnly and is never read or stored by frontend JavaScript.
- The original PWA manifest, icons, `start_url`, standalone display, theme, and static logo are preserved. No service worker existed in the supplied frontend, so this patch does not add offline caching or cache authenticated API responses.

## Deliberate limitation: email/password

Phase 3 implements Google authentication only. The existing email/register controls remain visually unchanged, but their handlers display a bilingual unavailable message and never transmit the password to an unsupported endpoint. Secure password registration, verification, recovery, hashing, rate limiting, and original password-hash import require a separately reviewed Worker auth extension. The known existing Google-only account does not require that extension.

## Later approved steps—not performed

- Correct the remaining Phase 3 review findings, including operation/resource limits and permanent-versus-retryable errors.
- Provision the actual original UUID and immutable Google subject mapping.
- Import and reconcile the 52 real records in staging.
- Test every purchase, production, sales, payment, ledger, report, and settings workflow with staging data.
- Configure real OAuth secrets, the real database ID, production origin, deployment, DNS, and cutover.
