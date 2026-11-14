import type { AuthUser } from './auth';
import { COLLECTIONS, primarySession, type Env } from './env';
import { HttpError, rawJson } from './http';
import {
  assertSafeJson,
  cloneLossless,
  exactDecimalAdd,
  isObject,
  losslessNumber,
  MAX_JSON_BYTES,
  numericText,
  parseLossless,
  stringifyLossless,
  type JsonObject,
} from './lossless';
import { canonicalNow } from './time';

const REQUEST_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SUCCESS_RESPONSE = '{"ok":true}';
const MAX_OPERATIONS = 25;

type OperationKind = 'set' | 'update' | 'delete';
interface Operation {
  op: OperationKind;
  col: string;
  id: string;
  data?: JsonObject;
}

interface MutationBody {
  requestId: string;
  ops: Operation[];
}

interface DocumentState {
  exists: boolean;
  owner: string | null;
  data: JsonObject | null;
  createdAt: string | null;
  updatedAt: string | null;
  revision: number;
}

interface DocumentRow {
  user_id: string;
  data: string;
  created_at: string;
  updated_at: string;
  revision: number;
}

interface BasePlan {
  index: number;
  col: string;
  id: string;
  before: DocumentState;
}

interface NoopPlan extends BasePlan {
  kind: 'noop';
}

interface WritePlan extends BasePlan {
  kind: OperationKind;
  after: DocumentState;
  data?: JsonObject;
}

type Plan = NoopPlan | WritePlan;

interface ReplayRow {
  request_hash: string;
  response_json: string;
}

function textBytes(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

async function requestHash(body: MutationBody): Promise<string> {
  const canonical = stringifyLossless(body.ops, true);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function parseBody(text: string): MutationBody {
  if (!text || textBytes(text) > MAX_JSON_BYTES) throw new HttpError(400, 'Invalid or oversized request');
  let value: unknown;
  try {
    value = parseLossless(text);
    assertSafeJson(value);
  } catch {
    throw new HttpError(400, 'Invalid JSON request');
  }
  if (!isObject(value) || typeof value.requestId !== 'string' || !REQUEST_UUID.test(value.requestId)) {
    throw new HttpError(400, 'A valid requestId is required');
  }
  if (!Array.isArray(value.ops) || value.ops.length < 1 || value.ops.length > MAX_OPERATIONS) {
    throw new HttpError(400, `Between 1 and ${MAX_OPERATIONS} operations are required`);
  }
  const ops: Operation[] = [];
  for (const candidate of value.ops) {
    if (!isObject(candidate)) throw new HttpError(400, 'Invalid operation');
    const { op, col, id, data } = candidate;
    if (
      (op !== 'set' && op !== 'update' && op !== 'delete') ||
      typeof col !== 'string' || !COLLECTIONS.has(col) ||
      typeof id !== 'string' || id.length < 1 || id.length > 200
    ) {
      throw new HttpError(400, 'Invalid operation, collection, or document ID');
    }
    if (op !== 'delete' && !isObject(data)) throw new HttpError(400, 'Operation data must be an object');
    if (isObject(data)) {
      if ('id' in data && data.id !== id) throw new HttpError(400, 'Document ID mismatch');
      if ('user_id' in data && typeof data.user_id !== 'string') throw new HttpError(400, 'Invalid owner field');
    }
    ops.push({ op, col, id, ...(isObject(data) ? { data } : {}) });
  }
  return { requestId: value.requestId, ops };
}

function validateOwnerFields(user: AuthUser, ops: Operation[]): void {
  for (const op of ops) {
    if (!op.data) continue;
    if ('userId' in op.data && op.data.userId !== user.id) throw new HttpError(400, 'Owner override rejected');
    if ('user_id' in op.data && op.data.user_id !== user.id) throw new HttpError(400, 'Owner override rejected');
  }
}

async function replay(db: D1DatabaseSession, user: AuthUser, requestId: string, hash: string): Promise<Response | null> {
  const row = await db.prepare(
    'SELECT request_hash,response_json FROM mutation_requests WHERE user_id = ? AND request_id = ?',
  ).bind(user.id, requestId).first<ReplayRow>();
  if (!row) return null;
  if (row.request_hash !== hash) throw new HttpError(409, 'Request ID already used for another payload');
  return rawJson(row.response_json);
}

function absentState(): DocumentState {
  return { exists: false, owner: null, data: null, createdAt: null, updatedAt: null, revision: 0 };
}

function cloneState(state: DocumentState): DocumentState {
  return {
    ...state,
    data: state.data === null ? null : cloneLossless(state.data),
  };
}

function stampedData(user: AuthUser, op: Operation): JsonObject {
  const data = cloneLossless(op.data ?? {});
  data.id = op.id;
  data.userId = user.id;
  return data;
}

function incrementedValue(current: unknown, increment: unknown): JsonObject[string] {
  const normalizedCurrent = current === undefined || current === null || current === '' ? '0' : numericText(current);
  const normalizedIncrement = numericText(increment);
  if (normalizedCurrent === null || normalizedIncrement === null) throw new HttpError(400, 'Invalid numeric increment');
  try {
    return losslessNumber(exactDecimalAdd(normalizedCurrent, normalizedIncrement));
  } catch {
    throw new HttpError(400, 'Invalid or oversized numeric increment');
  }
}

async function compilePlans(
  db: D1DatabaseSession,
  user: AuthUser,
  ops: Operation[],
  timestamp: string,
): Promise<Plan[]> {
  const states = new Map<string, DocumentState>();

  async function load(collection: string, id: string): Promise<DocumentState> {
    const key = `${collection}\u0000${id}`;
    const known = states.get(key);
    if (known) return cloneState(known);
    const row = await db.prepare(
      'SELECT user_id,data,created_at,updated_at,revision FROM app_documents WHERE collection = ? AND id = ?',
    ).bind(collection, id).first<DocumentRow>();
    const state: DocumentState = row ? {
      exists: true,
      owner: row.user_id,
      data: parseLossless(row.data) as JsonObject,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      revision: row.revision,
    } : absentState();
    states.set(key, cloneState(state));
    return cloneState(state);
  }

  function save(collection: string, id: string, state: DocumentState): void {
    states.set(`${collection}\u0000${id}`, cloneState(state));
  }

  const plans: Plan[] = [];
  for (let index = 0; index < ops.length; index += 1) {
    const op = ops[index]!;
    const before = await load(op.col, op.id);
    if (op.op === 'delete') {
      if (!before.exists || before.owner !== user.id) {
        plans.push({ index, kind: 'noop', col: op.col, id: op.id, before });
        continue;
      }
      const after = { ...absentState(), updatedAt: timestamp };
      plans.push({ index, kind: 'delete', col: op.col, id: op.id, before, after });
      save(op.col, op.id, after);
      continue;
    }

    const incoming = stampedData(user, op);
    if (op.op === 'set') {
      const after: DocumentState = before.exists && before.owner === user.id ? {
        exists: true,
        owner: user.id,
        data: incoming,
        createdAt: before.createdAt,
        updatedAt: timestamp,
        revision: before.revision + 1,
      } : {
        exists: true,
        owner: user.id,
        data: incoming,
        createdAt: timestamp,
        updatedAt: timestamp,
        revision: 1,
      };
      plans.push({ index, kind: 'set', col: op.col, id: op.id, before, after, data: incoming });
      // A cross-owner row deliberately retains its before revision so the SQL guard fails.
      if (!before.exists || before.owner === user.id) save(op.col, op.id, after);
      continue;
    }

    if (!before.exists || before.owner !== user.id || !before.data) {
      throw new HttpError(404, 'Update target not found');
    }
    const merged = cloneLossless(before.data);
    for (const [field, value] of Object.entries(incoming)) {
      if (isObject(value) && Object.keys(value).length === 1 && '__inc' in value) {
        merged[field] = incrementedValue(merged[field], value.__inc);
      } else {
        merged[field] = value;
      }
    }
    const after: DocumentState = {
      exists: true,
      owner: user.id,
      data: merged,
      createdAt: before.createdAt,
      updatedAt: timestamp,
      revision: before.revision + 1,
    };
    plans.push({ index, kind: 'update', col: op.col, id: op.id, before, after, data: merged });
    save(op.col, op.id, after);
  }
  return plans;
}

function guardStatement(db: D1DatabaseSession, user: AuthUser, requestId: string, plan: WritePlan): D1PreparedStatement {
  if (plan.before.exists) {
    return db.prepare(
      `INSERT INTO mutation_guards(user_id,request_id,op_index,ok)
       SELECT ?,?,?,(
         SELECT 1 FROM app_documents
         WHERE collection = ? AND id = ? AND user_id = ? AND revision = ?
       )`,
    ).bind(user.id, requestId, plan.index, plan.col, plan.id, user.id, plan.before.revision);
  }
  return db.prepare(
    `INSERT INTO mutation_guards(user_id,request_id,op_index,ok)
     SELECT ?,?,?,(
       SELECT 1 WHERE NOT EXISTS(
         SELECT 1 FROM app_documents WHERE collection = ? AND id = ?
       )
     )`,
  ).bind(user.id, requestId, plan.index, plan.col, plan.id);
}

function upsertEventStatement(db: D1DatabaseSession, user: AuthUser, requestId: string, plan: WritePlan): D1PreparedStatement {
  return db.prepare(
    `INSERT INTO document_changes
       (user_id,request_id,op_index,collection,id,kind,data,document_created_at,changed_at,revision)
     SELECT
       (SELECT user_id FROM app_documents WHERE collection = ? AND id = ? AND user_id = ? AND revision = ?),
       ?,?,?,?,'upsert',?,
       (SELECT created_at FROM app_documents WHERE collection = ? AND id = ? AND user_id = ? AND revision = ?),
       ?,?`,
  ).bind(
    plan.col, plan.id, user.id, plan.after.revision,
    requestId, plan.index, plan.col, plan.id, stringifyLossless(plan.after.data),
    plan.col, plan.id, user.id, plan.after.revision,
    plan.after.updatedAt, plan.after.revision,
  );
}

function deleteEventStatement(db: D1DatabaseSession, user: AuthUser, requestId: string, plan: WritePlan): D1PreparedStatement {
  return db.prepare(
    `INSERT INTO document_changes
       (user_id,request_id,op_index,collection,id,kind,data,document_created_at,changed_at,revision)
     SELECT
       (SELECT user_id FROM app_documents WHERE collection = ? AND id = ? AND user_id = ? AND revision = ?),
       ?,?,?,?,'delete',NULL,
       (SELECT created_at FROM app_documents WHERE collection = ? AND id = ? AND user_id = ? AND revision = ?),
       ?,?`,
  ).bind(
    plan.col, plan.id, user.id, plan.before.revision,
    requestId, plan.index, plan.col, plan.id,
    plan.col, plan.id, user.id, plan.before.revision,
    plan.after.updatedAt, plan.before.revision,
  );
}

function mutationStatement(db: D1DatabaseSession, user: AuthUser, plan: WritePlan): D1PreparedStatement | null {
  if (plan.kind === 'set') {
    return db.prepare(
      `INSERT INTO app_documents(collection,id,user_id,data,created_at,updated_at,revision)
       VALUES(?,?,?,?,?,?,1)
       ON CONFLICT(collection,id) DO UPDATE SET
         data = excluded.data,
         updated_at = excluded.updated_at,
         revision = app_documents.revision + 1
       WHERE app_documents.user_id = ? AND app_documents.revision = ?`,
    ).bind(
      plan.col, plan.id, user.id, stringifyLossless(plan.after.data),
      plan.after.createdAt, plan.after.updatedAt, user.id, plan.before.revision,
    );
  }
  if (plan.kind === 'update') {
    return db.prepare(
      `UPDATE app_documents SET data = ?,updated_at = ?,revision = revision + 1
       WHERE collection = ? AND id = ? AND user_id = ? AND revision = ?`,
    ).bind(
      stringifyLossless(plan.after.data), plan.after.updatedAt,
      plan.col, plan.id, user.id, plan.before.revision,
    );
  }
  if (plan.kind === 'delete') {
    return db.prepare(
      'DELETE FROM app_documents WHERE collection = ? AND id = ? AND user_id = ? AND revision = ?',
    ).bind(plan.col, plan.id, user.id, plan.before.revision);
  }
  return null;
}

export async function applyMutation(request: Request, env: Env, user: AuthUser): Promise<Response> {
  const body = parseBody(await request.text());
  validateOwnerFields(user, body.ops);
  const hash = await requestHash(body);
  const db = primarySession(env);
  const existing = await replay(db, user, body.requestId, hash);
  if (existing) return existing;

  const timestamp = canonicalNow();
  const plans = await compilePlans(db, user, body.ops, timestamp);
  const statements: D1PreparedStatement[] = [
    db.prepare(
      `INSERT INTO mutation_requests(user_id,request_id,request_hash,response_json,created_at)
       VALUES(?,?,?,?,?)`,
    ).bind(user.id, body.requestId, hash, SUCCESS_RESPONSE, timestamp),
  ];

  // No application code executes between these statements. D1 commits or rolls back
  // this complete statement sequence as one batch.
  for (const plan of plans) {
    if (plan.kind === 'noop') continue;
    statements.push(guardStatement(db, user, body.requestId, plan));
    if (plan.kind === 'delete') statements.push(deleteEventStatement(db, user, body.requestId, plan));
    const mutation = mutationStatement(db, user, plan);
    if (mutation) statements.push(mutation);
    if (plan.kind === 'set' || plan.kind === 'update') {
      statements.push(upsertEventStatement(db, user, body.requestId, plan));
    }
  }

  try {
    await db.batch(statements);
    return rawJson(SUCCESS_RESPONSE);
  } catch {
    // A concurrent identical request may have committed. Return its result only when
    // both owner and request hash match; otherwise require a safe same-ID retry.
    const afterFailure = await replay(db, user, body.requestId, hash);
    if (afterFailure) return afterFailure;
    throw new HttpError(409, 'Atomic batch failed; retry with the same request ID', true);
  }
}
