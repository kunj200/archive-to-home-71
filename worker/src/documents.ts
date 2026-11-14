import { COLLECTIONS, primarySession, type Env } from './env';
import { HttpError, rawJson } from './http';
import type { AuthUser } from './auth';

interface DocumentRow {
  collection: string;
  id: string;
  user_id: string;
  data: string;
  created_at: string;
  updated_at: string;
  revision: number;
}

interface ChangeRow {
  seq: number;
  collection: string;
  id: string;
  kind: 'upsert' | 'delete';
  data: string | null;
  document_created_at: string;
  changed_at: string;
  revision: number;
}

function quoted(value: string): string {
  return JSON.stringify(value);
}

function documentJson(row: DocumentRow): string {
  return `{"collection":${quoted(row.collection)},"id":${quoted(row.id)},"data":${row.data},"created_at":${quoted(row.created_at)},"updated_at":${quoted(row.updated_at)},"revision":${row.revision}}`;
}

function requireCollection(collection: string): void {
  if (!COLLECTIONS.has(collection)) throw new HttpError(400, 'Unknown collection');
}

export async function listDocuments(env: Env, user: AuthUser, collection: string): Promise<Response> {
  requireCollection(collection);
  const { results } = await primarySession(env).prepare(
    `SELECT collection,id,user_id,data,created_at,updated_at,revision
     FROM app_documents WHERE user_id = ? AND collection = ?
     ORDER BY created_at,id`,
  ).bind(user.id, collection).all<DocumentRow>();
  return rawJson(`{"documents":[${results.map(documentJson).join(',')}]}`);
}

export async function getDocument(env: Env, user: AuthUser, collection: string, id: string): Promise<Response> {
  requireCollection(collection);
  const row = await primarySession(env).prepare(
    `SELECT collection,id,user_id,data,created_at,updated_at,revision
     FROM app_documents WHERE user_id = ? AND collection = ? AND id = ?`,
  ).bind(user.id, collection, id).first<DocumentRow>();
  if (!row) throw new HttpError(404, 'Document not found');
  return rawJson(documentJson(row));
}

export async function getChanges(
  request: Request,
  env: Env,
  user: AuthUser,
  collection: string,
): Promise<Response> {
  requireCollection(collection);
  const url = new URL(request.url);
  const after = Number(url.searchParams.get('after') ?? '0');
  const limit = Number(url.searchParams.get('limit') ?? '100');
  if (!Number.isSafeInteger(after) || after < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    throw new HttpError(400, 'Invalid change cursor or limit');
  }
  const db = primarySession(env);
  const highWaterRow = await db.prepare(
    'SELECT COALESCE(MAX(seq),0) AS high_water FROM document_changes WHERE user_id = ? AND collection = ?',
  ).bind(user.id, collection).first<{ high_water: number }>();
  const highWater = highWaterRow?.high_water ?? 0;
  const { results } = await db.prepare(
    `SELECT seq,collection,id,kind,data,document_created_at,changed_at,revision
     FROM document_changes
     WHERE user_id = ? AND collection = ? AND seq > ? AND seq <= ?
     ORDER BY seq LIMIT ?`,
  ).bind(user.id, collection, after, highWater, limit).all<ChangeRow>();
  const events = results.map((row: ChangeRow) =>
    `{"seq":${row.seq},"collection":${quoted(row.collection)},"id":${quoted(row.id)},"kind":${quoted(row.kind)},"data":${row.data ?? 'null'},"document_created_at":${quoted(row.document_created_at)},"changed_at":${quoted(row.changed_at)},"revision":${row.revision}}`,
  );
  const fullPage = results.length === limit;
  const last = results.at(-1);
  const nextCursor = fullPage && last ? last.seq : highWater;
  const hasMore = fullPage && nextCursor < highWater;
  return rawJson(`{"events":[${events.join(',')}],"nextCursor":${nextCursor},"hasMore":${hasMore},"highWater":${highWater}}`);
}
