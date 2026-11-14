import { applyD1Migrations, env, SELF } from 'cloudflare:test';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { encode } from '@auth/core/jwt';
import syntheticAuthSql from './local-synthetic-auth.sql?raw';
import { createAuthConfig, resolveGoogleIdentity } from '../src/auth';
import { isCanonicalTimestamp } from '../src/time';
import { exactDecimalAdd, parseLossless } from '../src/lossless';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const R1 = '10000000-0000-4000-8000-000000000001';
const R2 = '10000000-0000-4000-8000-000000000002';
const R3 = '10000000-0000-4000-8000-000000000003';
const T0 = '2026-01-01T00:00:00.000000Z';

async function session(user = A, version = 1): Promise<string> {
  return encode({
    token: { sub: user, sweetboxSessionVersion: version },
    secret: env.AUTH_SECRET,
    salt: 'authjs.session-token',
    maxAge: 3600,
  });
}

async function request(path: string, options: {
  method?: string;
  body?: string;
  token?: string;
  origin?: string;
  fetchSite?: string;
} = {}): Promise<Response> {
  const headers = new Headers();
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  if (options.token) headers.set('Cookie', `authjs.session-token=${options.token}`);
  if (options.origin) headers.set('Origin', options.origin);
  if (options.fetchSite) headers.set('Sec-Fetch-Site', options.fetchSite);
  return SELF.fetch(`http://worker.test${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body,
  });
}

async function apply(body: string, token?: string): Promise<Response> {
  return request('/api/documents/apply', {
    method: 'POST',
    body,
    token: token ?? await session(),
    origin: 'http://worker.test',
    fetchSite: 'same-origin',
  });
}

async function insertDocument(collection: string, id: string, owner: string, data: string): Promise<void> {
  await env.DB.prepare(
    'INSERT INTO app_documents(collection,id,user_id,data,created_at,updated_at,revision) VALUES(?,?,?,?,?,?,1)',
  ).bind(collection, id, owner, data, T0, T0).run();
}

async function document(collection: string, id: string): Promise<Record<string, unknown> | null> {
  const row = await env.DB.prepare(
    'SELECT data FROM app_documents WHERE collection = ? AND id = ?',
  ).bind(collection, id).first<{ data: string }>();
  return row ? parseLossless(row.data) as Record<string, unknown> : null;
}

async function count(table: string): Promise<number> {
  const allowed = ['app_documents', 'mutation_requests', 'mutation_guards', 'document_changes'];
  if (!allowed.includes(table)) throw new Error('Invalid test table');
  const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>();
  return row?.n ?? 0;
}

function incrementOps(amount = '0.20', ledger = 'L1'): string {
  return JSON.stringify([
    { op: 'update', col: 'materials', id: 'M1', data: { currentStock: { __inc: Number(amount) } } },
    { op: 'set', col: 'stock_ledger', id: ledger, data: { quantity: Number(amount), type: 'PURCHASE' } },
  ]);
}

beforeAll(async () => {
  await applyD1Migrations(env.DB, __D1_MIGRATIONS__);
});

beforeEach(async () => {
  await env.DB.exec(`
    DELETE FROM mutation_guards;
    DELETE FROM document_changes;
    DELETE FROM mutation_requests;
    DELETE FROM app_documents;
    DELETE FROM auth_identity_map;
    DELETE FROM auth_users;
  `);
  const fixtureStatements = syntheticAuthSql.split(';').map((sql) => sql.trim()).filter(Boolean);
  await env.DB.batch(fixtureStatements.map((sql) => env.DB.prepare(sql)));
});

describe('public routes and static assets', () => {
  it('serves health and the unchanged-frontend asset boundary', async () => {
    const health = await request('/api/health');
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true });
    const asset = await request('/phase3-local-status.txt');
    expect(asset.status).toBe(200);
    expect(await asset.text()).toContain('static-assets binding is working');
  });
});

describe('authentication and original identity', () => {
  it('rejects missing and malformed sessions', async () => {
    expect((await request('/api/documents/materials')).status).toBe(401);
    expect((await request('/api/documents/materials', { token: 'malformed' })).status).toBe(401);
  });

  it('maps immutable Google sub to the original UUID without email fallback', async () => {
    const account = { provider: 'google', providerAccountId: 'synthetic-google-sub-A-only', type: 'oidc' } as never;
    const profile = { sub: 'synthetic-google-sub-A-only', email: 'same@example.test', email_verified: true };
    const identity = await resolveGoogleIdentity(env, account, profile);
    expect(identity).toEqual({ id: A, sessionVersion: 1 });
    expect(await resolveGoogleIdentity(env, {
      provider: 'google', providerAccountId: 'different-sub', type: 'oidc',
    } as never, { sub: 'different-sub', email: 'same@example.test', email_verified: true })).toBeNull();

    const config = createAuthConfig(env);
    expect(await config.callbacks!.signIn!({ user: {}, account, profile })).toBe(true);
    const token = await config.callbacks!.jwt!({ token: {}, user: {}, account, profile, trigger: 'signIn' });
    expect(token?.sub).toBe(A);
    expect(token?.sweetboxSessionVersion).toBe(1);
    expect(token?.email).toBeUndefined();
  });

  it('rejects revoked session versions', async () => {
    await env.DB.prepare('UPDATE auth_users SET session_version = 2 WHERE id = ?').bind(A).run();
    expect((await request('/api/documents/materials', { token: await session(A, 1) })).status).toBe(401);
    expect((await request('/api/documents/materials', { token: await session(A, 2) })).status).toBe(200);
  });

  it('uses secure cookies for HTTPS production configuration', () => {
    const config = createAuthConfig({ ...env, APP_ORIGIN: 'https://sweetbox.example' });
    expect(config.useSecureCookies).toBe(true);
    expect(config.session?.strategy).toBe('jwt');
    expect(config.trustHost).toBe(true);
  });
});

describe('owner-scoped reads and request protection', () => {
  it('lists only the authenticated owner and hides cross-owner reads', async () => {
    await insertDocument('materials', 'A1', A, '{"id":"A1","userId":"' + A + '","name":"A"}');
    await insertDocument('materials', 'B1', B, '{"id":"B1","userId":"' + B + '","name":"B"}');
    const response = await request('/api/documents/materials', { token: await session() });
    const body = await response.text();
    expect(body).toContain('A1');
    expect(body).not.toContain('B1');
    expect((await request('/api/documents/materials/B1', { token: await session() })).status).toBe(404);
    await expect((await request('/api/documents/materials', { token: await session(B) })).text()).resolves.not.toContain('A1');
  });

  it('requires same-origin mutation headers and rejects owner overrides', async () => {
    const body = JSON.stringify({ requestId: R1, ops: [{ op: 'set', col: 'customers', id: 'C1', data: { name: 'C' } }] });
    expect((await request('/api/documents/apply', { method: 'POST', body, token: await session() })).status).toBe(403);
    const override = JSON.stringify({ requestId: R1, ops: [{ op: 'set', col: 'customers', id: 'C1', data: { userId: B } }] });
    expect((await apply(override)).status).toBe(400);
    expect(await count('mutation_requests')).toBe(0);
  });
});

describe('atomic mutations, idempotency, and exact values', () => {
  it('applies stock and ledger together with ordered events', async () => {
    await insertDocument('materials', 'M1', A, `{"id":"M1","userId":"${A}","currentStock":10.10}`);
    const response = await apply(JSON.stringify({ requestId: R1, ops: JSON.parse(incrementOps()) }));
    expect(response.status).toBe(200);
    expect((await document('materials', 'M1'))?.currentStock?.toString()).toBe('10.30');
    expect(await document('stock_ledger', 'L1')).not.toBeNull();
    expect(await count('document_changes')).toBe(2);
    expect(await count('mutation_guards')).toBe(2);
  });

  it('keeps IDEM-05 at exactly 99.99 across two replays', async () => {
    await insertDocument('suppliers', 'S1', A, `{"id":"S1","userId":"${A}","balanceDue":100.01}`);
    const body = JSON.stringify({ requestId: R2, ops: [
      { op: 'set', col: 'supplier_payments', id: 'P1', data: { amount: 0.02 } },
      { op: 'update', col: 'suppliers', id: 'S1', data: { balanceDue: { __inc: -0.02 } } },
    ] });
    expect((await apply(body)).status).toBe(200);
    expect((await apply(body)).status).toBe(200);
    expect((await apply(body)).status).toBe(200);
    expect((await document('suppliers', 'S1'))?.balanceDue?.toString()).toBe('99.99');
    expect(await count('mutation_requests')).toBe(1);
    expect(await count('document_changes')).toBe(2);
  });

  it('rejects changed payload reuse without another write', async () => {
    await insertDocument('materials', 'M1', A, `{"id":"M1","userId":"${A}","currentStock":10.10}`);
    expect((await apply(JSON.stringify({ requestId: R1, ops: JSON.parse(incrementOps()) }))).status).toBe(200);
    const before = (await document('materials', 'M1'))?.currentStock?.toString();
    expect((await apply(JSON.stringify({ requestId: R1, ops: JSON.parse(incrementOps('0.30')) }))).status).toBe(409);
    expect((await document('materials', 'M1'))?.currentStock?.toString()).toBe(before);
    expect(await count('document_changes')).toBe(2);
  });

  it('rolls back every table after an injected final-event failure', async () => {
    await insertDocument('materials', 'M1', A, `{"id":"M1","userId":"${A}","currentStock":10.10}`);
    await env.DB.prepare(`CREATE TRIGGER fail_l2 BEFORE INSERT ON document_changes
      WHEN NEW.collection = 'stock_ledger' AND NEW.id = 'L2'
      BEGIN SELECT RAISE(ABORT, 'injected final event'); END;`).run();
    try {
      const response = await apply(JSON.stringify({ requestId: R1, ops: [
        { op: 'set', col: 'purchases', id: 'PB1', data: { totalAmount: 1.25 } },
        { op: 'update', col: 'materials', id: 'M1', data: { currentStock: { __inc: 1.25 } } },
        { op: 'set', col: 'stock_ledger', id: 'L2', data: { quantity: 1.25 } },
      ] }));
      expect(response.status).toBe(409);
      expect(await document('purchases', 'PB1')).toBeNull();
      expect(await document('stock_ledger', 'L2')).toBeNull();
      expect((await document('materials', 'M1'))?.currentStock?.toString()).toBe('10.10');
      expect(await count('mutation_requests')).toBe(0);
      expect(await count('mutation_guards')).toBe(0);
      expect(await count('document_changes')).toBe(0);
    } finally {
      await env.DB.prepare('DROP TRIGGER fail_l2').run();
    }
  });

  it('preserves large and unrelated numeric lexemes without rounding', async () => {
    await insertDocument('materials', 'M1', A, `{"id":"M1","userId":"${A}","currentStock":9007199254740991.01,"untouched":12345678901234567890.12345678901234567890}`);
    const body = `{"requestId":"${R1}","ops":[{"op":"update","col":"materials","id":"M1","data":{"currentStock":{"__inc":0.01},"name":"Exact"}}]}`;
    expect((await apply(body)).status).toBe(200);
    const row = await env.DB.prepare("SELECT data FROM app_documents WHERE collection='materials' AND id='M1'").first<{ data: string }>();
    expect(row?.data).toContain('"currentStock":9007199254740991.02');
    expect(row?.data).toContain('"untouched":12345678901234567890.12345678901234567890');
    expect(exactDecimalAdd('0.1', '0.2')).toBe('0.3');
    expect(exactDecimalAdd('1.25e3', '2.5e-3')).toBe('1250.0025');
  });

  it('rejects invalid increments without idempotency or business writes', async () => {
    await insertDocument('materials', 'M1', A, `{"id":"M1","userId":"${A}","currentStock":true}`);
    const body = JSON.stringify({ requestId: R1, ops: [{ op: 'update', col: 'materials', id: 'M1', data: { currentStock: { __inc: 0.1 } } }] });
    expect((await apply(body)).status).toBe(400);
    expect(await count('mutation_requests')).toBe(0);
    expect(await count('document_changes')).toBe(0);
  });
});

describe('concurrency, deletion, and change tracking', () => {
  it('lands concurrent increments once with same-ID retry', async () => {
    await insertDocument('materials', 'M1', A, `{"id":"M1","userId":"${A}","currentStock":1.01}`);
    const one = JSON.stringify({ requestId: R1, ops: [{ op: 'update', col: 'materials', id: 'M1', data: { currentStock: { __inc: 0.02 } } }] });
    const two = JSON.stringify({ requestId: R2, ops: [{ op: 'update', col: 'materials', id: 'M1', data: { currentStock: { __inc: 0.03 } } }] });
    const responses = await Promise.all([apply(one), apply(two)]);
    expect(responses.map((r) => r.status)).toContain(200);
    expect(responses.map((r) => r.status).every((s) => s === 200 || s === 409)).toBe(true);
    if (responses.some((r) => r.status === 409)) expect((await apply(two)).status).toBe(200);
    expect((await document('materials', 'M1'))?.currentStock?.toString()).toBe('1.06');
    expect(await count('mutation_requests')).toBe(2);
    expect(await count('document_changes')).toBe(2);
  });

  it('keeps deletion tombstones and owner-scoped change feeds', async () => {
    await insertDocument('customers', 'C1', A, `{"id":"C1","userId":"${A}","name":"C1"}`);
    const deletion = JSON.stringify({ requestId: R3, ops: [{ op: 'delete', col: 'customers', id: 'C1' }] });
    expect((await apply(deletion)).status).toBe(200);
    expect(await document('customers', 'C1')).toBeNull();
    const feed = await request('/api/changes/customers?after=0&limit=100', { token: await session() });
    const body = parseLossless(await feed.text()) as never as { events: Array<Record<string, unknown>> };
    expect(body.events).toHaveLength(1);
    expect(body.events[0]?.kind).toBe('delete');
    expect(body.events[0]?.id).toBe('C1');
    expect(body.events[0]?.data).toBeNull();
    const otherFeed = await request('/api/changes/customers?after=0', { token: await session(B) });
    expect(await otherFeed.text()).toContain('"events":[]');
  });

  it('commits missing deletes as idempotent no-ops without false tombstones', async () => {
    await insertDocument('materials', 'B-owned', B, `{"id":"B-owned","userId":"${B}"}`);
    const body = JSON.stringify({ requestId: R3, ops: [
      { op: 'delete', col: 'materials', id: 'missing' },
      { op: 'delete', col: 'materials', id: 'B-owned' },
    ] });
    expect((await apply(body)).status).toBe(200);
    expect(await count('mutation_requests')).toBe(1);
    expect(await count('document_changes')).toBe(0);
    expect(await document('materials', 'B-owned')).not.toBeNull();
  });

  it('rejects cross-owner set and rolls back an earlier ledger insert', async () => {
    await insertDocument('materials', 'shared', B, `{"id":"shared","userId":"${B}","secret":"B-only"}`);
    const body = JSON.stringify({ requestId: R1, ops: [
      { op: 'set', col: 'stock_ledger', id: 'LX', data: { quantity: 1 } },
      { op: 'set', col: 'materials', id: 'shared', data: { secret: 'attack' } },
    ] });
    const response = await apply(body);
    expect(response.status).toBe(409);
    expect(await response.text()).not.toContain('B-only');
    expect(await document('stock_ledger', 'LX')).toBeNull();
    expect((await document('materials', 'shared'))?.secret).toBe('B-only');
    expect(await count('mutation_requests')).toBe(0);
  });
});

describe('strict timestamp checks', () => {
  it('rejects month 13, hour 24, minute 60, second 60, and invalid calendar dates', async () => {
    const invalid = [
      '2026-02-30T00:00:00.000000Z',
      '2026-13-01T00:00:00.000000Z',
      '2026-01-01T24:00:00.000000Z',
      '2026-01-01T00:60:00.000000Z',
      '2026-01-01T00:00:60.000000Z',
    ];
    for (const [index, value] of invalid.entries()) {
      expect(isCanonicalTimestamp(value)).toBe(false);
      const result = await env.DB.prepare(
        'INSERT INTO app_documents(collection,id,user_id,data,created_at,updated_at,revision) VALUES(?,?,?,?,?,?,1)',
      ).bind('materials', `BAD${index}`, A, '{}', value, value).run().then(() => true).catch(() => false);
      expect(result).toBe(false);
    }
    expect(isCanonicalTimestamp('2024-02-29T23:59:59.999999Z')).toBe(true);
  });
});
