/**
 * Firestore-shaped frontend adapter for the Phase 3 Cloudflare Worker API.
 * Business modules keep their existing API; ownership and atomicity are enforced by D1.
 */
import { apiJson, responseError, workerFetch, WorkerApiError } from './workerClient';

export const db = { __docstore: true } as const;
type Db = typeof db;

export interface CollectionRef { col: string }
export interface DocRef { col: string; id: string }
export interface Query { col: string }
type Inc = { __inc: number };
type Op = { op: 'set' | 'update' | 'delete'; col: string; id: string; data?: unknown };

interface WorkerDocument {
  id: string;
  data: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  revision: number;
}

interface ChangePage {
  events: unknown[];
  nextCursor: number;
  hasMore: boolean;
  highWater: number;
}

interface SnapshotDocument {
  id: string;
  data: () => Record<string, unknown>;
}

interface Snapshot {
  empty: boolean;
  docs: SnapshotDocument[];
  forEach: (cb: (d: SnapshotDocument) => void) => void;
}

type Listener = { next: (s: Snapshot) => void; error?: (e: unknown) => void };

export const collection = (_db: Db, col: string): CollectionRef => ({ col });
export const doc = (_db: Db, col: string, id: string): DocRef => ({ col, id });
// The existing app filters locally. The Worker always filters ownership server-side.
export const where = (_field: string, _op: string, _value: unknown) => null;
export const query = (ref: CollectionRef, ..._filters: unknown[]): Query => ({ col: ref.col });
export const increment = (n: number): Inc => ({ __inc: n });

const clean = (value: unknown): Record<string, unknown> =>
  JSON.parse(JSON.stringify(value ?? {})) as Record<string, unknown>;
const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const newRequestId = (): string => crypto.randomUUID();

const MAX_ATTEMPTS = 5;

async function apply(ops: Op[], requestId = newRequestId()) {
  if (!ops.length) return;
  const body = JSON.stringify({
    requestId,
    ops: ops.map((op) => ({
      op: op.op,
      col: op.col,
      id: op.id,
      ...(op.op === 'delete' ? {} : { data: clean(op.data) }),
    })),
  });

  try {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      try {
        const response = await workerFetch('/api/documents/apply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
        });
        if (response.ok) {
          await Promise.all([...new Set(ops.map((op) => op.col))].map(refresh));
          return;
        }
        const error = await responseError(response);
        if (!error.retryable || attempt === MAX_ATTEMPTS - 1) throw error;
      } catch (error) {
        const retryable = !(error instanceof WorkerApiError) || error.retryable;
        if (!retryable || attempt === MAX_ATTEMPTS - 1) throw error;
      }
      // The exact body and request UUID are reused, so a lost response cannot double-apply.
      await delay(250 * (2 ** attempt));
    }
  } catch (error) {
    throw error instanceof Error ? error : new Error(String(error));
  }
}

export const setDoc = (ref: DocRef, data: object) =>
  apply([{ op: 'set', col: ref.col, id: ref.id, data }]);
export const updateDoc = (ref: DocRef, data: object) =>
  apply([{ op: 'update', col: ref.col, id: ref.id, data }]);
export const deleteDoc = (ref: DocRef) =>
  apply([{ op: 'delete', col: ref.col, id: ref.id }]);

export function writeBatch(_db: Db) {
  const ops: Op[] = [];
  let requestId: string | null = null;
  return {
    set(ref: DocRef, data: object) {
      ops.push({ op: 'set', col: ref.col, id: ref.id, data });
      return this;
    },
    update(ref: DocRef, data: object) {
      ops.push({ op: 'update', col: ref.col, id: ref.id, data });
      return this;
    },
    delete(ref: DocRef) {
      ops.push({ op: 'delete', col: ref.col, id: ref.id });
      return this;
    },
    commit: () => {
      requestId ??= newRequestId();
      return apply(ops, requestId);
    },
  };
}

const listeners = new Map<string, Set<Listener>>();
const cache = new Map<string, WorkerDocument[]>();
const cursors = new Map<string, number>();
const pending = new Map<string, Promise<void>>();
let pollTimer: number | null = null;
let polling = false;
let listeningStarted = false;
let storeGeneration = 0;

function snapshot(rows: WorkerDocument[]): Snapshot {
  const docs = rows.map((row) => ({
    id: row.id,
    data: () => ({ ...row.data, id: row.data.id ?? row.id }),
  }));
  return { empty: docs.length === 0, docs, forEach: (cb) => docs.forEach(cb) };
}

function emit(col: string, listener?: Listener) {
  const rows = cache.get(col);
  if (!rows) return;
  const snap = snapshot(rows);
  if (listener) listener.next(snap);
  else listeners.get(col)?.forEach((item) => item.next(snap));
}

async function fetchAll(col: string): Promise<WorkerDocument[]> {
  const body = await apiJson<{ documents: WorkerDocument[] }>(
    `/api/documents/${encodeURIComponent(col)}`,
  );
  if (!Array.isArray(body.documents)) throw new Error('Invalid document-list response');
  return body.documents;
}

function refresh(col: string): Promise<void> {
  const set = listeners.get(col);
  if (!set?.size) return Promise.resolve();
  const existing = pending.get(col);
  if (existing) return existing;
  const generation = storeGeneration;
  const task = fetchAll(col)
    .then((rows) => {
      if (generation !== storeGeneration || !listeners.get(col)?.size) return;
      cache.set(col, rows);
      emit(col);
    })
    .catch((error) => {
      if (generation === storeGeneration) listeners.get(col)?.forEach((item) => item.error?.(error));
    })
    .finally(() => {
      if (pending.get(col) === task) pending.delete(col);
    });
  pending.set(col, task);
  return task;
}

async function pollCollection(col: string): Promise<void> {
  const generation = storeGeneration;
  let changed = false;
  let hasMore = true;
  let cursor = cursors.get(col) ?? 0;
  while (hasMore) {
    const page = await apiJson<ChangePage>(
      `/api/changes/${encodeURIComponent(col)}?after=${cursor}&limit=100`,
    );
    if (!Number.isSafeInteger(page.nextCursor) || !Array.isArray(page.events)) {
      throw new Error('Invalid change-feed response');
    }
    if (generation !== storeGeneration) return;
    changed ||= page.events.length > 0;
    cursor = page.nextCursor;
    cursors.set(col, cursor);
    hasMore = page.hasMore;
  }
  // The feed is an invalidation signal. A fresh authoritative list avoids stale-event
  // ordering problems and includes physical deletions without reconstructing business JSON.
  if (generation === storeGeneration && (changed || !cache.has(col))) await refresh(col);
}

async function pollAll() {
  if (polling || !listeners.size || document.hidden || !navigator.onLine) return;
  polling = true;
  try {
    for (const col of listeners.keys()) {
      if (listeners.get(col)?.size) {
        try {
          await pollCollection(col);
        } catch {
          // Initial reads report errors directly. Background polls retry on the next tick;
          // transient offline/server failures must not erase the last good UI snapshot.
        }
      }
    }
  } finally {
    polling = false;
  }
}

function startPolling() {
  if (listeningStarted) return;
  listeningStarted = true;
  pollTimer = window.setInterval(() => void pollAll(), 4000);
  document.addEventListener('visibilitychange', pollAll);
  window.addEventListener('online', pollAll);
  void pollAll();
}

function stopPollingAndClear() {
  storeGeneration += 1;
  listeningStarted = false;
  polling = false;
  if (pollTimer !== null) window.clearInterval(pollTimer);
  pollTimer = null;
  document.removeEventListener('visibilitychange', pollAll);
  window.removeEventListener('online', pollAll);
  // Never retain one owner's documents for a later session in the same browser tab.
  cache.clear();
  cursors.clear();
  pending.clear();
}

export function onSnapshot(q: Query, next: (s: Snapshot) => void, error?: (e: unknown) => void) {
  const listener: Listener = { next, ...(error ? { error } : {}) };
  if (!listeners.has(q.col)) listeners.set(q.col, new Set());
  listeners.get(q.col)!.add(listener);
  emit(q.col, listener);
  startPolling();
  void refresh(q.col);
  return () => {
    listeners.get(q.col)?.delete(listener);
    if (!listeners.get(q.col)?.size) listeners.delete(q.col);
    const total = [...listeners.values()].reduce((count, set) => count + set.size, 0);
    if (total === 0) stopPollingAndClear();
  };
}

export enum OperationType {
  CREATE = 'create', UPDATE = 'update', DELETE = 'delete', LIST = 'list', GET = 'get', WRITE = 'write',
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const msg = error instanceof Error ? error.message : (error as { message?: string })?.message ?? String(error);
  console.error('Data error:', JSON.stringify({ error: msg, operationType, path }));
  throw new Error(msg);
}
