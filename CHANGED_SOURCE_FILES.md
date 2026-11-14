# Changed source files

## Frontend transport patch

1. `frontend/src/app/lib/docstore.ts` — replaced the Lovable Cloud RPC/Realtime transport with Worker document, mutation, and change-feed APIs. Public Firestore-shaped functions used by business modules are preserved.
2. `frontend/src/app/context/AuthContext.tsx` — replaced Lovable authentication with Auth.js session restoration, Google redirect, CSRF-protected logout, session revocation handling, and original UUID mapping.
3. `frontend/src/app/lib/workerClient.ts` — new same-origin request, response-error, CSRF, and auth-required utilities.
4. `frontend/src/app/lib/docstore.test.ts` — new request-retry, idempotency, permanent-error, and stale-session tests.
5. `frontend/src/app/context/AuthContext.test.tsx` — new UUID, malformed-identity, revocation-race, and unsupported-email tests.

## Static frontend packaging

6. `frontend/src/main.tsx` — static React entry for the existing `App.tsx`.
7. `frontend/src/styles.css` — existing design stylesheet, unchanged.
8. `frontend/index.html` — original SPA/PWA head metadata and font links.
9. `frontend/package.json` and `frontend/package-lock.json` — standalone frontend dependencies and commands; no Firebase, Supabase, or Lovable SDK.
10. `frontend/tsconfig.json`, `frontend/vite.config.ts`, and `frontend/vitest.config.ts` — static build, local API proxy, aliases, and tests.
11. `frontend/src/test/setup.ts` — test matcher setup.
12. `worker/wrangler.jsonc` — added single-page-application not-found handling for static assets. Worker TypeScript, migrations, and API logic are unchanged.
13. Root `package.json`, `.gitignore`, `README.md`, `LOCAL_TEST_RESULTS.md`, and this manifest — integration commands and documentation.

## Deliberately unchanged

- `frontend/src/app/App.tsx`
- `frontend/src/app/context/DataContext.tsx`
- Every file under `frontend/src/app/components/`
- `frontend/src/app/types/`, business utilities, calculations, and module workflows
- `frontend/public/manifest.json`, logo, favicon, and other PWA assets
- `worker/src/`, `worker/migrations/`, and the original Worker test logic

No real business data or identity records are included.
