import { describe, it, expect } from 'vitest';
import { compareEntryDesc, compareInvoiceEntryDesc } from './entrySort';

describe('compareEntryDesc', () => {
  it('puts the latest entry date first, ignoring invoice number and updatedAt', () => {
    const rows = [
      { id: 'a', invoiceNo: 'KP-09', date: '2026-11-01', createdAt: '2026-11-01T10:00:00Z', updatedAt: '2026-11-16T00:00:00Z' },
      { id: 'b', invoiceNo: 'KP-02', date: '2026-11-10', createdAt: '2026-11-10T10:00:00Z' },
    ];
    expect(rows.sort(compareEntryDesc).map(r => r.id)).toEqual(['b', 'a']);
  });
  it('breaks same-date ties by original creation time, then id', () => {
    const rows = [
      { id: 'x1', date: '2026-11-10', createdAt: '2026-11-10T08:00:00Z' },
      { id: 'x3', date: '2026-11-10', createdAt: '2026-11-10T09:00:00Z' },
      { id: 'x2', date: '2026-11-10', createdAt: '2026-11-10T09:00:00Z' },
    ];
    expect(rows.sort(compareEntryDesc).map(r => r.id)).toEqual(['x3', 'x2', 'x1']);
  });
});
