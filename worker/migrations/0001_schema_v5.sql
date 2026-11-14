-- Karni Productions SweetBox Manager
-- Phase 2: Cloudflare D1 schema migration (v5 — strict timestamp validation)
-- Target database: karni-sweetbox-db
-- Supersedes: karni-sweetbox-phase2-d1-schema_v4.sql (earlier files kept unchanged)
--
-- SCHEMA ONLY: no business records, auth users, seeds, exports, or imports.
-- Nothing in this file runs automatically. It has not been applied to D1.
--
-- IMPORTANT: this is a fresh, empty-database schema, not an in-place upgrade from v3/v4.
-- CREATE ... IF NOT EXISTS cannot repair an existing app_documents table. If an earlier
-- version was already applied, stop and prepare a separate reviewed rebuild/ALTER migration.
-- After any later approved application, inspect sqlite_master and PRAGMA table_info.
--
-- Companion design: karni-sweetbox-phase2-worker-api-plan_v4.md
-- Synthetic acceptance cases: karni-sweetbox-phase2-synthetic-tests_v2.md
-- Local-only runner: karni-sweetbox-phase2-synthetic-test-runner_v2.py

-- ============================================================================
-- 1. Business documents
-- ============================================================================

CREATE TABLE IF NOT EXISTS app_documents (
  collection TEXT NOT NULL CHECK (length(collection) > 0 AND length(collection) <= 100),
  id TEXT NOT NULL CHECK (length(id) > 0 AND length(id) <= 200),

  -- Preserve the existing user's original lowercase UUID as TEXT.
  user_id TEXT NOT NULL CHECK (
    length(user_id) = 36
    AND user_id = lower(user_id)
    AND substr(user_id, 9, 1) = '-'
    AND substr(user_id, 14, 1) = '-'
    AND substr(user_id, 19, 1) = '-'
    AND substr(user_id, 24, 1) = '-'
    AND length(replace(user_id, '-', '')) = 32
    AND replace(user_id, '-', '') NOT GLOB '*[^0-9a-f]*'
  ),

  -- JSON is bound and stored as TEXT. Do not pass business payloads through SQLite
  -- numeric casts or json(), and do not parse/re-serialize them with ordinary JS Number.
  data TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(data) AND json_type(data) = 'object'),

  -- Canonical ISO-8601 UTC with exactly six fractional digits. PostgreSQL timestamptz
  -- has microsecond precision, so this preserves source instants without v3's lossy
  -- conversion to milliseconds. Lexicographic order equals chronological order.
  -- Explicit component ranges reject invalid months, hours, minutes and seconds even
  -- when strftime returns NULL (a NULL CHECK result would otherwise pass). IS NOT NULL
  -- rejects failed conversion, and exact round-trip equality rejects impossible dates
  -- or normalization. The Worker/importer applies the same ranges and calendar rules.
  created_at TEXT NOT NULL DEFAULT (
    substr(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1, 23) || '000Z'
  ) CHECK (
    length(created_at) = 27
    AND substr(created_at, 5, 1) = '-'
    AND substr(created_at, 8, 1) = '-'
    AND substr(created_at, 11, 1) = 'T'
    AND substr(created_at, 14, 1) = ':'
    AND substr(created_at, 17, 1) = ':'
    AND substr(created_at, 20, 1) = '.'
    AND substr(created_at, 27, 1) = 'Z'
    AND (
      substr(created_at, 1, 4) || substr(created_at, 6, 2) ||
      substr(created_at, 9, 2) || substr(created_at, 12, 2) ||
      substr(created_at, 15, 2) || substr(created_at, 18, 2) ||
      substr(created_at, 21, 6)
    ) NOT GLOB '*[^0-9]*'
    AND substr(created_at, 1, 4) BETWEEN '0001' AND '9999'
    AND substr(created_at, 6, 2) BETWEEN '01' AND '12'
    AND substr(created_at, 9, 2) BETWEEN '01' AND '31'
    AND substr(created_at, 12, 2) BETWEEN '00' AND '23'
    AND substr(created_at, 15, 2) BETWEEN '00' AND '59'
    AND substr(created_at, 18, 2) BETWEEN '00' AND '59'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS NOT NULL
    AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at) =
        (substr(created_at, 1, 23) || 'Z')
  ),
  updated_at TEXT NOT NULL DEFAULT (
    substr(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1, 23) || '000Z'
  ) CHECK (
    length(updated_at) = 27
    AND substr(updated_at, 5, 1) = '-'
    AND substr(updated_at, 8, 1) = '-'
    AND substr(updated_at, 11, 1) = 'T'
    AND substr(updated_at, 14, 1) = ':'
    AND substr(updated_at, 17, 1) = ':'
    AND substr(updated_at, 20, 1) = '.'
    AND substr(updated_at, 27, 1) = 'Z'
    AND (
      substr(updated_at, 1, 4) || substr(updated_at, 6, 2) ||
      substr(updated_at, 9, 2) || substr(updated_at, 12, 2) ||
      substr(updated_at, 15, 2) || substr(updated_at, 18, 2) ||
      substr(updated_at, 21, 6)
    ) NOT GLOB '*[^0-9]*'
    AND substr(updated_at, 1, 4) BETWEEN '0001' AND '9999'
    AND substr(updated_at, 6, 2) BETWEEN '01' AND '12'
    AND substr(updated_at, 9, 2) BETWEEN '01' AND '31'
    AND substr(updated_at, 12, 2) BETWEEN '00' AND '23'
    AND substr(updated_at, 15, 2) BETWEEN '00' AND '59'
    AND substr(updated_at, 18, 2) BETWEEN '00' AND '59'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) IS NOT NULL
    AND strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) =
        (substr(updated_at, 1, 23) || 'Z')
  ),

  -- Internal optimistic-concurrency version. It is not a business field.
  -- Every existing document imports with revision 1; every set/update/delete sequence
  -- uses expected revisions so a stale Worker calculation cannot overwrite newer data.
  revision INTEGER NOT NULL DEFAULT 1 CHECK (
    revision >= 1 AND revision <= 9007199254740991
  ),

  -- Match the current backend identity exactly: unique within a collection globally,
  -- not separately per owner. user_id remains an authorization/ownership column.
  CONSTRAINT pk_app_documents_collection_id PRIMARY KEY (collection, id)
);

CREATE INDEX IF NOT EXISTS idx_app_documents_owner_collection_created
  ON app_documents (user_id, collection, created_at, id);

-- updated_at is intentionally not a synchronization cursor. Timestamps can tie and
-- updates cannot represent deletions. Use document_changes.seq below instead.

-- ============================================================================
-- 2. Idempotency records (committed in the same D1 batch as business mutations)
-- ============================================================================

CREATE TABLE IF NOT EXISTS mutation_requests (
  user_id TEXT NOT NULL CHECK (
    length(user_id) = 36
    AND user_id = lower(user_id)
    AND substr(user_id, 9, 1) = '-'
    AND substr(user_id, 14, 1) = '-'
    AND substr(user_id, 19, 1) = '-'
    AND substr(user_id, 24, 1) = '-'
    AND replace(user_id, '-', '') NOT GLOB '*[^0-9a-f]*'
  ),
  request_id TEXT NOT NULL CHECK (
    length(request_id) = 36
    AND request_id = lower(request_id)
    AND substr(request_id, 9, 1) = '-'
    AND substr(request_id, 14, 1) = '-'
    AND substr(request_id, 19, 1) = '-'
    AND substr(request_id, 24, 1) = '-'
    AND replace(request_id, '-', '') NOT GLOB '*[^0-9a-f]*'
  ),
  request_hash TEXT NOT NULL CHECK (
    length(request_hash) = 64
    AND request_hash = lower(request_hash)
    AND request_hash NOT GLOB '*[^0-9a-f]*'
  ),
  -- The current RPC returns void, so the HTTP result can be deterministic ({\"ok\":true})
  -- and known before the batch starts. Never store secrets or full business payloads.
  response_json TEXT NOT NULL CHECK (
    json_valid(response_json) AND json_type(response_json) = 'object'
  ),
  created_at TEXT NOT NULL CHECK (
    length(created_at) = 27
    AND substr(created_at, 5, 1) = '-'
    AND substr(created_at, 8, 1) = '-'
    AND substr(created_at, 11, 1) = 'T'
    AND substr(created_at, 14, 1) = ':'
    AND substr(created_at, 17, 1) = ':'
    AND substr(created_at, 20, 1) = '.'
    AND substr(created_at, 27, 1) = 'Z'
    AND (
      substr(created_at, 1, 4) || substr(created_at, 6, 2) ||
      substr(created_at, 9, 2) || substr(created_at, 12, 2) ||
      substr(created_at, 15, 2) || substr(created_at, 18, 2) ||
      substr(created_at, 21, 6)
    ) NOT GLOB '*[^0-9]*'
    AND substr(created_at, 1, 4) BETWEEN '0001' AND '9999'
    AND substr(created_at, 6, 2) BETWEEN '01' AND '12'
    AND substr(created_at, 9, 2) BETWEEN '01' AND '31'
    AND substr(created_at, 12, 2) BETWEEN '00' AND '23'
    AND substr(created_at, 15, 2) BETWEEN '00' AND '59'
    AND substr(created_at, 18, 2) BETWEEN '00' AND '59'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS NOT NULL
    AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at) =
        (substr(created_at, 1, 23) || 'Z')
  ),
  PRIMARY KEY (user_id, request_id)
);

-- Keep these records indefinitely unless a later replay-retention design proves that
-- old request IDs can never be retried. Premature deletion removes duplicate protection.

-- ============================================================================
-- 3. SQL-failing preconditions
-- ============================================================================

CREATE TABLE IF NOT EXISTS mutation_guards (
  user_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  op_index INTEGER NOT NULL CHECK (op_index >= 0),
  ok INTEGER NOT NULL CHECK (ok = 1),
  PRIMARY KEY (user_id, request_id, op_index)
);

-- The Worker inserts ok with a scalar SELECT that yields 1 only when ownership,
-- existence, absence, and expected-revision conditions hold. A failed condition yields
-- NULL, violating NOT NULL and rolling back the entire D1 batch. A zero-row UPDATE or
-- DELETE is never accepted as proof that its precondition succeeded.

-- ============================================================================
-- 4. Ordered create/update/delete change feed
-- ============================================================================

CREATE TABLE IF NOT EXISTS document_changes (
  -- Global, monotonically allocated cursor. Gaps are allowed after rolled-back batches;
  -- clients must compare seq values, never assume that every integer is present.
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  op_index INTEGER NOT NULL CHECK (op_index >= 0),
  collection TEXT NOT NULL,
  id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('upsert', 'delete')),

  -- Upserts carry the complete post-operation object. Deletes carry NULL and therefore
  -- remain detectable after the app_documents row has physically disappeared.
  data TEXT,
  document_created_at TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision >= 1),

  CHECK (
    (kind = 'upsert' AND data IS NOT NULL AND json_valid(data) AND json_type(data) = 'object')
    OR
    (kind = 'delete' AND data IS NULL)
  ),
  CHECK (
    length(document_created_at) = 27
    AND substr(document_created_at, 5, 1) = '-'
    AND substr(document_created_at, 8, 1) = '-'
    AND substr(document_created_at, 11, 1) = 'T'
    AND substr(document_created_at, 14, 1) = ':'
    AND substr(document_created_at, 17, 1) = ':'
    AND substr(document_created_at, 20, 1) = '.'
    AND substr(document_created_at, 27, 1) = 'Z'
    AND (
      substr(document_created_at, 1, 4) || substr(document_created_at, 6, 2) ||
      substr(document_created_at, 9, 2) || substr(document_created_at, 12, 2) ||
      substr(document_created_at, 15, 2) || substr(document_created_at, 18, 2) ||
      substr(document_created_at, 21, 6)
    ) NOT GLOB '*[^0-9]*'
    AND substr(document_created_at, 1, 4) BETWEEN '0001' AND '9999'
    AND substr(document_created_at, 6, 2) BETWEEN '01' AND '12'
    AND substr(document_created_at, 9, 2) BETWEEN '01' AND '31'
    AND substr(document_created_at, 12, 2) BETWEEN '00' AND '23'
    AND substr(document_created_at, 15, 2) BETWEEN '00' AND '59'
    AND substr(document_created_at, 18, 2) BETWEEN '00' AND '59'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', document_created_at) IS NOT NULL
    AND strftime('%Y-%m-%dT%H:%M:%fZ', document_created_at) =
        (substr(document_created_at, 1, 23) || 'Z')
  ),
  CHECK (
    length(changed_at) = 27
    AND substr(changed_at, 5, 1) = '-'
    AND substr(changed_at, 8, 1) = '-'
    AND substr(changed_at, 11, 1) = 'T'
    AND substr(changed_at, 14, 1) = ':'
    AND substr(changed_at, 17, 1) = ':'
    AND substr(changed_at, 20, 1) = '.'
    AND substr(changed_at, 27, 1) = 'Z'
    AND (
      substr(changed_at, 1, 4) || substr(changed_at, 6, 2) ||
      substr(changed_at, 9, 2) || substr(changed_at, 12, 2) ||
      substr(changed_at, 15, 2) || substr(changed_at, 18, 2) ||
      substr(changed_at, 21, 6)
    ) NOT GLOB '*[^0-9]*'
    AND substr(changed_at, 1, 4) BETWEEN '0001' AND '9999'
    AND substr(changed_at, 6, 2) BETWEEN '01' AND '12'
    AND substr(changed_at, 9, 2) BETWEEN '01' AND '31'
    AND substr(changed_at, 12, 2) BETWEEN '00' AND '23'
    AND substr(changed_at, 15, 2) BETWEEN '00' AND '59'
    AND substr(changed_at, 18, 2) BETWEEN '00' AND '59'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', changed_at) IS NOT NULL
    AND strftime('%Y-%m-%dT%H:%M:%fZ', changed_at) =
        (substr(changed_at, 1, 23) || 'Z')
  )
);

CREATE INDEX IF NOT EXISTS idx_document_changes_owner_collection_seq
  ON document_changes (user_id, collection, seq);

CREATE INDEX IF NOT EXISTS idx_document_changes_owner_seq
  ON document_changes (user_id, seq);

-- Every Worker mutation and every future importer must write these events in the same
-- D1 batch as its app_documents write. There are deliberately no triggers: direct SQL
-- could otherwise bypass ownership and precision rules. Operational direct writes must
-- therefore be prohibited; any approved import tool needs the same event behavior.
--
-- Initial sync replays retained events from cursor 0. Incremental sync asks for events
-- with seq > cursor, ordered by seq, bounded by a committed high-water mark. Do not
-- compact this log until a separate snapshot/checkpoint design is implemented and tested.

-- ============================================================================
-- 5. Import requirements for a later, separately approved phase
-- ============================================================================
-- 1. Bind collection, id, user_id, created_at, updated_at and the original JSON text.
--    Set revision = 1. Preserve original collection names, IDs and owner UUID verbatim.
-- 2. Convert source timestamps to UTC with exactly six fractional digits. Pad missing
--    fractional digits on the right; do not round or truncate any of the six source
--    digits. Reject more than six digits rather than silently reducing precision.
--    Example: 2026-11-10 08:12:33.123456+00 becomes
--             2026-11-10T08:12:33.123456Z (same instant and microsecond value).
-- 3. Do not use JavaScript Date for imported timestamp conversion: Date has only
--    millisecond precision. Parse and convert the timestamp text with a lossless method.
-- 4. Do not use json(data), SQLite numeric casts, ordinary JSON.parse/JSON.stringify,
--    or any new money/quantity rounding. Bind exported JSON text as-is after validating
--    that it is an object and that data.userId, when present, equals user_id.
-- 5. Source JSONB may already have normalized key order and number formatting. Compare
--    parsed numeric values and fields, not original pre-PostgreSQL bytes. Within the
--    exported JSON text, preserve every numeric lexeme exactly during D1 insertion.
-- 6. Insert one 'upsert' document_changes event for every imported document in the same
--    atomic unit as that document. Do not import mutation_requests or mutation_guards.
--    A schema-only run leaves every table empty.
-- 7. Verify counts by collection, original IDs, owner UUIDs, parsed JSON values, exact
--    microsecond timestamps, revision = 1, and one change event per imported document.
-- 8. If the source contains a timestamp outside SQLite's supported date range or any
--    invalid source value, stop the import; do not coerce it to a different instant.

-- ============================================================================
-- 6. Worker invariants not expressible as DDL
-- ============================================================================
-- - Derive user_id only from a verified server-side session on every request.
-- - Preserve created_at and user_id on overwrite; stamp one canonical updated_at for
--   the ordered batch and increment revision on each set/update.
-- - Validate real calendar dates in the Worker/importer as well as in SQL.
-- - Use lossless JSON plus exact arbitrary-precision decimal addition for __inc.
--   Do not use SQLite REAL/INTEGER casts, JS Number arithmetic, toFixed rounding,
--   decimal quantize, or any new money/quantity rounding rule.
-- - Insert mutation_requests as the first statement of every new mutation batch.
--   All guards, document writes, and document_changes events share that same batch.
-- - Any failed precondition must produce a SQL constraint error, not merely zero rows.
-- - A failed batch leaves no business write, idempotency record, guard, or change event.
-- - A replay returns the stored result without reapplying stock, payment, or ledger ops.
-- - Lists sort by canonical created_at, id; change feeds sort only by seq.
-- - No INSERT statements, demo data, auth tables, PostgreSQL RLS, RPCs, or triggers.
