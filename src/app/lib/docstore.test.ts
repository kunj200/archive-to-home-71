import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  channel: vi.fn(),
  removeChannel: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: mocks.rpc,
    from: mocks.from,
    channel: mocks.channel,
    removeChannel: mocks.removeChannel,
  },
}));

import { collection, db, doc, onSnapshot, query, writeBatch } from './docstore';

describe('docstore edit-save refresh coordination', () => {
  let realtimeCallback: ((payload: unknown) => void) | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rpc.mockResolvedValue({ error: null });
    mocks.from.mockImplementation(() => {
      const builder: any = {
        select: vi.fn(() => builder),
        eq: vi.fn(() => builder),
        order: vi.fn(() => builder),
        range: vi.fn().mockResolvedValue({ data: [], error: null }),
      };
      return builder;
    });
    const channel: any = {
      on: vi.fn((_event, _filter, callback) => {
        realtimeCallback = callback;
        return channel;
      }),
      subscribe: vi.fn(() => channel),
    };
    mocks.channel.mockReturnValue(channel);
    mocks.removeChannel.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses one atomic RPC and coalesces local and realtime refreshes into one read', async () => {
    const next = vi.fn();
    const unsubscribe = onSnapshot(query(collection(db, 'sales')), next);
    await vi.waitFor(() => expect(next).toHaveBeenCalledTimes(1));
    mocks.from.mockClear();

    const batch = writeBatch(db);
    batch.check(doc(db, 'sales', 'sale-1'), { equals: { amountPaid: 700 } });
    batch.update(doc(db, 'sales', 'sale-1'), { amountPaid: 0 });
    await batch.commit();

    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc.mock.calls[0]?.[0]).toBe('apply_doc_ops');
    expect(mocks.from).not.toHaveBeenCalled();

    realtimeCallback?.({ new: { collection: 'sales' } });
    await new Promise((resolve) => setTimeout(resolve, 350));
    await vi.waitFor(() => expect(mocks.from).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mocks.from).toHaveBeenCalledTimes(1);
    unsubscribe();

    const fallbackNext = vi.fn();
    const fallbackUnsubscribe = onSnapshot(query(collection(db, 'sales')), fallbackNext);
    await vi.waitFor(() => expect(fallbackNext).toHaveBeenCalledTimes(1));
    mocks.from.mockClear();
    await writeBatch(db).update(doc(db, 'sales', 'sale-1'), { notes: 'fallback' }).commit();
    await new Promise((resolve) => setTimeout(resolve, 1250));
    await vi.waitFor(() => expect(mocks.from).toHaveBeenCalledTimes(1));
    fallbackUnsubscribe();
  });

  it('classifies a failed fetch as an unconfirmed save without refreshing or claiming success', async () => {
    const next = vi.fn();
    const unsubscribe = onSnapshot(query(collection(db, 'sales')), next);
    await vi.waitFor(() => expect(next).toHaveBeenCalledTimes(1));
    mocks.from.mockClear();
    mocks.rpc.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(writeBatch(db).set(doc(db, 'sales', 'sale-network'), { invoiceNo: 'KP-30' }).commit())
      .rejects.toMatchObject({ name: 'SaveConfirmationError' });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.from).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
    unsubscribe();
  });
});
