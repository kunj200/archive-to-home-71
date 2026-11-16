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

describe('compareInvoiceEntryDesc', () => {
  it('keeps an edited invoice in its original creation order regardless of date or updatedAt edits', () => {
    const rows = [
      { id: 'older', invoiceNo: 'KP-01', date: '2026-11-01', createdAt: '2026-11-01T10:00:00Z' },
      { id: 'newer', invoiceNo: 'KP-02', date: '2026-11-02', createdAt: '2026-11-02T10:00:00Z' },
    ];
    const edited = rows.map((row) => row.id === 'older'
      ? { ...row, date: '2026-12-31', updatedAt: '2027-01-01T00:00:00Z' }
      : row);
    expect(edited.sort(compareInvoiceEntryDesc).map((row) => row.id)).toEqual(['newer', 'older']);
    expect(edited.find((row) => row.id === 'older')?.createdAt).toBe('2026-11-01T10:00:00Z');
  });

  it('uses entry date only for legacy invoices without createdAt', () => {
    const rows = [
      { id: 'a', date: '2026-11-01' },
      { id: 'b', date: '2026-11-03' },
    ];
    expect(rows.sort(compareInvoiceEntryDesc).map((row) => row.id)).toEqual(['b', 'a']);
  });
});
