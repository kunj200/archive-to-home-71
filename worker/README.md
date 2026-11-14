# Karni SweetBox Manager — Phase 3 Worker (local only)

This is a separate Worker implementation of API Plan v4 and Schema v5. It contains no real business records, real user UUID, real Google subject, production database ID, or live application changes.

## Safety boundary

- Use only the commands below with `--local`, `npm test`, or `npm run dev`.
- Do **not** run `wrangler deploy`, `wrangler versions upload`, or any `wrangler d1 execute ... --remote` command.
- The all-zero database ID is intentional. Replace it only during a later approved staging/deployment phase.
- `karni-sweetbox-db` is named for the eventual binding, but local commands use isolated local storage and do not connect to the remote database.
- The existing Lovable Cloud integration and application are not part of this source folder and remain unchanged.

## Included

- Worker static-assets binding plus API routing.
- Auth.js Google OAuth with CSRF/state/PKCE handling, secure production cookies, same-origin redirect checks, and explicit immutable Google `sub` mapping.
- Original UUID preservation through `auth_users`; no email matching, automatic account creation, or owner supplied by request bodies.
- Session-version checks for revocation and disabled-account enforcement.
- Owner-scoped document reads and ordered change feeds with deletion tombstones.
- Ordered `set`, `update`, `delete`, and exact `{ "__inc": ... }` simulation.
- One D1 batch containing the idempotency insert, SQL-failing guards, writes, and change events.
- Exact decimal-string arithmetic and lossless JSON numeric lexemes; no new rounding.
- Canonical six-digit UTC timestamp validation in TypeScript and Schema v5.

## Install and test locally

Requires Node.js 22 or later.

```bash
npm ci
npm run typecheck
npm test
```

Tests run inside the local Cloudflare workerd test environment with isolated local D1. They use synthetic identities and records only; no Cloudflare login is needed.

## Run an isolated local development server

1. Create the local-only secret file:

   ```bash
   cp .dev.vars.example .dev.vars
   ```

   Replace `AUTH_SECRET` with a random local value. Synthetic Google values are sufficient for API tests; a real browser OAuth round trip requires separately configured local Google credentials.

2. Apply both migrations to **local** D1 only:

   ```bash
   npx wrangler d1 execute karni-sweetbox-db --local --file=migrations/0001_schema_v5.sql
   npx wrangler d1 execute karni-sweetbox-db --local --file=migrations/0002_auth.sql
   npx wrangler d1 execute karni-sweetbox-db --local --file=test/local-synthetic-auth.sql
   ```

3. Start local mode:

   ```bash
   npm run dev -- --port 8787
   ```

4. Verify the public health and static-assets routes:

   ```text
   http://localhost:8787/api/health
   http://localhost:8787/phase3-local-status.txt
   ```

Authenticated APIs return `401` until a valid synthetic test session or completed Google sign-in exists. Do not use the synthetic identity fixture in staging or production.

## Google callback for a later local OAuth check

Use exactly:

```text
http://localhost:8787/api/auth/callback/google
```

For a later staging deployment, configure a separate Google OAuth client and its exact HTTPS callback. Never reuse local secrets. An unmapped Google identity is denied even when its email matches the existing user.

## Integrated frontend

The package root now contains the preserved SweetBox static frontend. Run `npm run build --prefix frontend` from the package root to place its generated assets in this Worker's `public/` directory. Existing screens, calculations, business modules, manifest, and icons are unchanged; only the document/auth transport and static entry packaging were adapted. The source archive excludes generated assets and retains `public/phase3-local-status.txt` only as a placeholder binding check.

## Deliberate stop points

The included source does not insert the original user mapping, export/import records, apply remote SQL, deploy a Worker, configure DNS, or switch the live application. Those require separate approval and synthetic remote-staging verification first.
