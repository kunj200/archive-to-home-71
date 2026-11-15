import { describe, expect, it } from 'vitest';
import type { Sale } from '../types';
import { invoiceOutstanding, planCustomerReceipt } from './customerReceipts';

const sale = (id: string, date: string, total: number, paid: number): Sale => ({
  id,
  userId: 'owner',
  invoiceNo: id,
  date,
  customerId: 'customer-1',
  customerName: 'Customer',
  items: [],
  subtotal: total,
  discount: 0,
  taxAmount: 0,
  totalAmount: total,
  amountPaid: paid,
  balanceDue: total - paid,
  paymentMode: 'CASH',
  paymentStatus: paid ? 'PARTIAL' : 'UNPAID',
  payments: [],
  settlementDiscounts: [],
  createdAt: `${date}T00:00:00.000Z`,
});

describe('customer receipt invoice linking', () => {
  it('applies a general receipt oldest-first and updates the exact outstanding amount', () => {
    const plan = planCustomerReceipt([
      sale('KP-03', '2026-10-24', 7400, 4000),
      sale('KP-02', '2026-10-19', 500, 500),
    ], 'customer-1', 3400, 0);

    expect(plan.allocations).toHaveLength(1);
    expect(plan.allocations[0]!.sale.id).toBe('KP-03');
    expect(plan.allocations[0]!.paidAmount).toBe(3400);
    expect(plan.surplusPayment).toBe(0);
  });

  it('spreads a general receipt across invoices without inflating paid totals', () => {
    const plan = planCustomerReceipt([
      sale('KP-03', '2026-10-24', 1000, 0),
      sale('KP-02', '2026-10-19', 500, 0),
    ], 'customer-1', 1800, 0);

    expect(plan.allocations.map((allocation) => [allocation.sale.id, allocation.paidAmount])).toEqual([
      ['KP-02', 500],
      ['KP-03', 1000],
    ]);
    expect(plan.surplusPayment).toBe(300);
  });

  it('keeps a selected bank receipt on its linked invoice', () => {
    const plan = planCustomerReceipt([
      sale('KP-02', '2026-10-19', 500, 0),
      sale('KP-03', '2026-10-24', 7400, 4000),
    ], 'customer-1', 3400, 0, 'KP-03');

    expect(plan.allocations.map((allocation) => allocation.sale.id)).toEqual(['KP-03']);
    expect(invoiceOutstanding({ ...plan.allocations[0]!.sale, amountPaid: 7400 })).toBe(0);
  });

  it('rejects an invoice linked to a different customer', () => {
    expect(() => planCustomerReceipt([
      { ...sale('KP-03', '2026-10-24', 7400, 4000), customerId: 'another-customer' },
    ], 'customer-1', 100, 0, 'KP-03')).toThrow('another customer');
  });
});
