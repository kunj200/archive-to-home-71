// @ts-nocheck -- imported as-is from the original project (written for a looser TypeScript config)
/**
 * Small document-store layer backed by Lovable Cloud (table app_documents).
 * Mirrors the subset of the Firestore API the app used, so business logic stays unchanged.
 * Writes go through the apply_doc_ops RPC (atomic, RLS-scoped to the signed-in user).
 */
import { supabase } from '@/integrations/supabase/client';

export const db = { __docstore: true } as const;
type Db = typeof db;

export interface CollectionRef { col: string }
export interface DocRef { col: string; id: string }
export interface Query { col: string }
type Inc = { __inc: number };

export const collection = (_db: Db, col: string): CollectionRef => ({ col });
export const doc = (_db: Db, col: string, id: string): DocRef => ({ col, id });
// Ownership filtering is enforced server-side by row-level security.
export const where = (_field: string, _op: string, _value: unknown) => null;
export const query = (ref: CollectionRef, ..._filters: unknown[]): Query => ({ col: ref.col });
export const increment = (n: number): Inc => ({ __inc: n });

type Op = { op: 'set' | 'update' | 'delete' | 'check'; col: string; id: string; data?: unknown };

const clean = (v: unknown) => JSON.parse(JSON.stringify(v ?? {}));

export class SaveConfirmationError extends Error {
  constructor() {
    super('The server did not confirm the request.');
    this.name = 'SaveConfirmationError';
  }
}

export const isSaveConfirmationError = (error: unknown) =>
  error instanceof SaveConfirmationError || (error as any)?.name === 'SaveConfirmationError';

const isNetworkFailure = (error: unknown) => {
  const message = (error as any)?.message ?? String(error);
  return error instanceof TypeError || /failed to fetch|networkerror|network request failed|load failed/i.test(message);
};

export function refreshCollections(cols: Iterable<string>) {
  for (const col of cols) scheduleRefresh(col, 0);
}

async function apply(ops: Op[]) {
  if (!ops.length) return;
  let result: { error: any };
  try {
    result = await supabase.rpc('apply_doc_ops', { ops: clean(ops) });
  } catch (error) {
    if (isNetworkFailure(error)) throw new SaveConfirmationError();
    throw error;
  }
  if (result.error) {
    if (isNetworkFailure(result.error)) throw new SaveConfirmationError();
    throw new Error(result.error.message);
  }
  const cols = new Set(ops.map((o) => o.col));
  // The write is already confirmed. Realtime triggers the prompt refresh; this slower
  // fallback is cancelled when that event arrives, preventing duplicate downloads.
  cols.forEach((c) => scheduleRefresh(c, 1200, true));
}

export const setDoc = (ref: DocRef, data: object) => apply([{ op: 'set', col: ref.col, id: ref.id, data }]);
export const updateDoc = (ref: DocRef, data: object) => apply([{ op: 'update', col: ref.col, id: ref.id, data }]);
export const deleteDoc = (ref: DocRef) => apply([{ op: 'delete', col: ref.col, id: ref.id }]);

export async function getDoc(ref: DocRef) {
  const { data, error } = await supabase
    .from('app_documents')
    .select('id,data')
    .eq('collection', ref.col)
    .eq('id', ref.id)
    .maybeSingle();
  if (error) throw error;
  return {
    id: ref.id,
    exists: () => !!data,
    data: () => data ? ({ ...data.data, id: data.id }) : undefined,
  };
}

export function writeBatch(_db: Db) {
  const ops: Op[] = [];
  return {
    check(ref: DocRef, data: object) { ops.push({ op: 'check', col: ref.col, id: ref.id, data }); return this; },
    set(ref: DocRef, data: object) { ops.push({ op: 'set', col: ref.col, id: ref.id, data }); return this; },
    update(ref: DocRef, data: object) { ops.push({ op: 'update', col: ref.col, id: ref.id, data }); return this; },
    delete(ref: DocRef) { ops.push({ op: 'delete', col: ref.col, id: ref.id }); return this; },
    commit: () => apply(ops),
  };
}

// ---------- live snapshots ----------
interface Snapshot {
  empty: boolean;
  docs: { id: string; data: () => any }[];
  forEach: (cb: (d: { id: string; data: () => any }) => void) => void;
}
type Listener = { next: (s: Snapshot) => void; error?: (e: unknown) => void };
const listeners = new Map<string, Set<Listener>>();
const pending = new Map<string, Promise<void>>();
let channel: ReturnType<typeof supabase.channel> | null = null;
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const fallbackTimers = new Set<string>();
const refreshAgain = new Set<string>();

function scheduleRefresh(col: string, delay = 300, isFallback = false) {
  const set = listeners.get(col);
  if (!set || !set.size || timers.has(col)) return;
  if (pending.has(col)) {
    refreshAgain.add(col);
    return;
  }
  timers.set(col, setTimeout(() => {
    timers.delete(col);
    fallbackTimers.delete(col);
    void refresh(col);
  }, delay));
  if (isFallback) fallbackTimers.add(col);
}

async function fetchAll(col: string) {
  const rows: { id: string; data: any }[] = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await supabase
      .from('app_documents')
      .select('id,data')
      .eq('collection', col)
      .order('created_at', { ascending: true })
      .range(from, from + page - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < page) break;
  }
  return rows;
}

export async function getDocs(q: Query): Promise<Snapshot> {
  const rows = await fetchAll(q.col);
  const docs = rows.map((r) => ({ id: r.id, data: () => ({ ...r.data, id: r.id }) }));
  return { empty: docs.length === 0, docs, forEach: (cb) => docs.forEach(cb) };
}

function refresh(col: string): Promise<void> {
  const set = listeners.get(col);
  if (!set || !set.size) return Promise.resolve();
  if (pending.has(col)) return pending.get(col)!;
  const p = fetchAll(col)
    .then((rows) => {
      const docs = rows.map((r) => ({ id: r.id, data: () => ({ ...r.data, id: r.id }) }));
      const snap: Snapshot = { empty: docs.length === 0, docs, forEach: (cb) => docs.forEach(cb) };
      if (listeners.get(col) !== set) return;
      set.forEach((l) => { if (listeners.get(col)?.has(l)) l.next(snap); });
    })
    .catch((e) => listeners.get(col)?.forEach((l) => l.error?.(e)))
    .finally(() => {
      pending.delete(col);
      if (refreshAgain.delete(col)) scheduleRefresh(col, 0);
    });
  pending.set(col, p);
  return p;
}

function ensureChannel() {
  if (channel) return;
  channel = supabase
    .channel(`app-docs-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'app_documents' }, (payload: any) => {
      const col = payload.new?.collection ?? payload.old?.collection;
      const cols = col ? [col] : [...listeners.keys()];
      cols.forEach((c) => {
        // A confirmed realtime event cancels this write's slower no-realtime fallback.
        if (fallbackTimers.delete(c)) {
          clearTimeout(timers.get(c));
          timers.delete(c);
        }
        scheduleRefresh(c);
      });
    })
    .subscribe((status: string) => {
      if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        // Reconnect catch-up prevents missed realtime events from leaving stale screens.
        for (const col of listeners.keys()) scheduleRefresh(col, 0);
      }
    });
}

export function onSnapshot(q: Query, next: (s: Snapshot) => void, error?: (e: unknown) => void) {
  const l: Listener = { next, error };
  let active = true;
  if (!listeners.has(q.col)) listeners.set(q.col, new Set());
  listeners.get(q.col)!.add(l);
  ensureChannel();
  void fetchAll(q.col)
    .then((rows) => {
      if (!active || !listeners.get(q.col)?.has(l)) return;
      const docs = rows.map((r) => ({ id: r.id, data: () => ({ ...r.data, id: r.id }) }));
      next({ empty: docs.length === 0, docs, forEach: (cb) => docs.forEach(cb) });
    })
    .catch((e) => { if (active && listeners.get(q.col)?.has(l)) error?.(e); });
  return () => {
    active = false;
    listeners.get(q.col)?.delete(l);
    const total = [...listeners.values()].reduce((n, s) => n + s.size, 0);
    if (total === 0 && channel) { void supabase.removeChannel(channel); channel = null; }
  };
}

// ---------- error helpers kept from the original app ----------
export enum OperationType {
  CREATE = 'create', UPDATE = 'update', DELETE = 'delete', LIST = 'list', GET = 'get', WRITE = 'write',
}
export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const msg = error instanceof Error ? error.message : (error as any)?.message ?? String(error);
  console.error('Data error:', JSON.stringify({ error: msg, operationType, path }));
  throw new Error(msg);
}
