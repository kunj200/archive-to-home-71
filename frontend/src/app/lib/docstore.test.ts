import { beforeEach, describe, expect, it, vi } from 'vitest';
import { collection, db, doc, onSnapshot, query, setDoc, writeBatch } from './docstore';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

describe('Cloudflare Worker document transport', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it('retries an atomic write with the identical request UUID and body', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ error: 'Atomic batch failed; retry with the same request ID' }, 409))
      .mockResolvedValueOnce(json({ error: 'temporary' }, 500))
      .mockResolvedValueOnce(json({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await setDoc(doc(db, 'materials', 'M1'), { name: 'Synthetic', currentStock: 1.25 });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    const bodies = fetchMock.mock.calls.map((call) => (call[1] as RequestInit).body as string);
    expect(new Set(bodies).size).toBe(1);
    const payload = JSON.parse(bodies[0]!);
    expect(payload.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(payload.ops).toEqual([{
      op: 'set', col: 'materials', id: 'M1',
      data: { name: 'Synthetic', currentStock: 1.25 },
    }]);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/documents/apply');
  });

  it('does not retry permanent validation failures', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ error: 'Owner override rejected' }, 400));
    vi.stubGlobal('fetch', fetchMock);

    await expect(setDoc(doc(db, 'materials', 'M1'), { userId: 'other' }))
      .rejects.toMatchObject({ status: 400, retryable: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reuses the batch request UUID if the same commit is retried by a caller', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    const batch = writeBatch(db);
    batch.set(doc(db, 'customers', 'C1'), { name: 'Synthetic' });
    batch.delete(doc(db, 'customers', 'OLD'));

    await batch.commit();
    await batch.commit();

    const payloads = fetchMock.mock.calls.map((call) => JSON.parse((call[1] as RequestInit).body as string));
    expect(payloads).toHaveLength(2);
    expect(payloads[0].requestId).toBe(payloads[1].requestId);
    expect(payloads[0].ops).toEqual(payloads[1].ops);
    expect(payloads[0].ops[1]).toEqual({ op: 'delete', col: 'customers', id: 'OLD' });
  });

  it('never emits a previous session’s slow list response into a new subscription', async () => {
    const resolvers: Array<(response: Response) => void> = [];
    const fetchMock = vi.fn().mockImplementation((path: string) => {
      if (path.startsWith('/api/documents/')) {
        return new Promise<Response>((resolve) => resolvers.push(resolve));
      }
      return Promise.resolve(json({ events: [], nextCursor: 0, hasMore: false, highWater: 0 }));
    });
    vi.stubGlobal('fetch', fetchMock);
    const firstNext = vi.fn();
    const secondNext = vi.fn();
    const q = query(collection(db, 'customers'));

    const unsubscribeFirst = onSnapshot(q, firstNext);
    unsubscribeFirst();
    const unsubscribeSecond = onSnapshot(q, secondNext);
    expect(resolvers).toHaveLength(2);

    resolvers[0]!(json({ documents: [{ id: 'OLD', data: { name: 'Previous owner' }, created_at: '2026-01-01', updated_at: '2026-01-01', revision: 1 }] }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(secondNext).not.toHaveBeenCalled();

    resolvers[1]!(json({ documents: [{ id: 'NEW', data: { name: 'Current owner' }, created_at: '2026-01-01', updated_at: '2026-01-01', revision: 1 }] }));
    await vi.waitFor(() => expect(secondNext).toHaveBeenCalled());
    expect(secondNext.mock.calls[0]?.[0].docs[0].id).toBe('NEW');
    unsubscribeSecond();
  });
});
