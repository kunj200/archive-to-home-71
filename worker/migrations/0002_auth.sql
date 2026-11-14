-- Phase 3 authentication mapping: schema only, no users or identity records.
-- The original UUID and immutable Google sub are inserted only in a later approved step.

CREATE TABLE IF NOT EXISTS auth_users (
  id TEXT NOT NULL PRIMARY KEY CHECK (
    length(id) = 36
    AND id = lower(id)
    AND substr(id, 9, 1) = '-'
    AND substr(id, 14, 1) = '-'
    AND substr(id, 19, 1) = '-'
    AND substr(id, 24, 1) = '-'
    AND replace(id, '-', '') NOT GLOB '*[^0-9a-f]*'
  ),
  session_version INTEGER NOT NULL DEFAULT 1 CHECK (
    session_version >= 1 AND session_version <= 9007199254740991
  ),
  disabled_at TEXT,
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
    AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = substr(created_at, 1, 23) || 'Z'
  )
);

CREATE TABLE IF NOT EXISTS auth_identity_map (
  provider TEXT NOT NULL CHECK (provider = 'google'),
  provider_subject TEXT NOT NULL CHECK (
    length(provider_subject) >= 1
    AND length(provider_subject) <= 512
    AND provider_subject = trim(provider_subject)
  ),
  user_id TEXT NOT NULL UNIQUE REFERENCES auth_users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (provider, provider_subject)
);
