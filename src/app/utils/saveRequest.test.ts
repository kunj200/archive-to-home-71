import { describe, expect, it } from 'vitest';
import { createSaveRequestId, fingerprintSaveRequest } from './saveRequest';

describe('invoice save request identity', () => {
  it('is stable when object key order changes', () => {
    expect(fingerprintSaveRequest({ invoiceNo: 'KP-30', amountPaid: 700, items: [{ quantity: 10 }] })).toBe(
      fingerprintSaveRequest({ items: [{ quantity: 10 }], amountPaid: 700, invoiceNo: 'KP-30' }),
    );
  });

  it('changes when invoice content, payment, or edit reason changes', () => {
    const original = fingerprintSaveRequest({ quantity: 10, amountPaid: 700, reason: 'Correction' });
    expect(fingerprintSaveRequest({ quantity: 12, amountPaid: 700, reason: 'Correction' })).not.toBe(original);
    expect(fingerprintSaveRequest({ quantity: 10, amountPaid: 0, reason: 'Correction' })).not.toBe(original);
    expect(fingerprintSaveRequest({ quantity: 10, amountPaid: 700, reason: 'Different reason' })).not.toBe(original);
  });

  it('creates distinct scoped submission IDs', () => {
    expect(createSaveRequestId('sale')).not.toBe(createSaveRequestId('sale'));
    expect(createSaveRequestId('sale-edit')).toMatch(/^sale-edit_/);
  });
});
