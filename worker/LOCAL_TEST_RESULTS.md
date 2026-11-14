# Phase 3 local verification

**Verified locally: TypeScript typecheck passed and 18/18 Worker integration tests passed.**

Environment: Cloudflare's local Vitest/workerd integration with isolated local D1. No remote D1 connection, deployment, real Google OAuth request, real record, or live application modification was used.

Coverage includes:

- Public health and static-assets serving.
- Missing/malformed session rejection and session-version revocation.
- Immutable Google subject to original UUID mapping; same-email/different-sub denial.
- Secure HTTPS cookie configuration.
- Owner-only lists/reads and same-origin mutation enforcement.
- Atomic stock plus ledger writes and change events.
- IDEM-05 exact `99.99` result across duplicate replays.
- Changed-payload request-ID conflict without another write.
- Injected final-event failure with complete D1 batch rollback across all four mutation tables.
- Large-number and unrelated numeric-lexeme preservation without rounding.
- Invalid increment rejection before writes.
- Concurrent stock increments with same-request-ID retry.
- Delete tombstones, no-op deletes, and owner-scoped feeds.
- Cross-owner set failure with earlier-operation rollback.
- Strict invalid date/time rejection, including month 13, hour 24, minute 60, and second 60.

## Still unverified

- Remote D1 behavior and remote concurrency.
- A real Google browser OAuth round trip and production callback/secrets.
- The unchanged SweetBox frontend's transport adapter and full browser workflows.
- Real original-UUID/Google-sub provisioning and the 52-record import.
- The complete 43-case Phase 2 acceptance suite has not been ported wholesale to this Worker; these are 18 new Worker integration tests, not a claim of remote or full acceptance.

Stop before remote migration. Apply the included SQL and use synthetic remote staging only after separate approval.
