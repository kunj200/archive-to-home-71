-- Synthetic local-development identities only. These are not real accounts or records.
INSERT INTO auth_users(id,session_version,disabled_at,created_at)
VALUES('00000000-0000-4000-8000-00000000000a',1,NULL,'2026-01-01T00:00:00.000000Z');
INSERT INTO auth_identity_map(provider,provider_subject,user_id,created_at)
VALUES('google','synthetic-google-sub-A-only','00000000-0000-4000-8000-00000000000a','2026-01-01T00:00:00.000000Z');
INSERT INTO auth_users(id,session_version,disabled_at,created_at)
VALUES('00000000-0000-4000-8000-00000000000b',1,NULL,'2026-01-01T00:00:00.000000Z');
