import { describe, expect, it } from 'vitest';
import type { Sale } from '../types';
import { planSaleEdit } from './saleEdit';

const original: Sale = {
  id: 'sale-1', userId: 'user-1', invoiceNo: 'KP-02', date: '2026-11-01',
  customerId: 'customer-a', customerName: 'Old Customer',
  items: [{ productId: 'box-a', productName: 'Box A', quantity: 10, rate: 10, total: 100 }],
  subtotal: 100, discount: 0, taxAmount: 0, totalAmount: 100, amountPaid: 40,
  balanceDue: 60, paymentMode: 'CASH', paymentStatus: 'PARTIAL', createdAt: '2026-11-01T00:00:00.000Z',
  payments: [{ id: 'payment-1', date: '2026-11-01', amount: 40, paymentMode: 'CASH', createdAt: '2026-11-01T00:00:00.000Z' }],
};
const products = [{ id: 'box-a', name: 'Box A', currentStock: 20 }, { id: 'box-b', name: 'Box B', currentStock: 3 }];
const customers = [{ id: 'customer-a' }, { id: 'customer-b' }];

describe('sales invoice edit planning', () => {
  it('preserves invoice identity and payment history while recording reason and exact changes', () => {
    const plan = planSaleEdit(original, { ...original, date: '2026-11-02', notes: 'Corrected dispatch' }, products, customers, 'Wrong date', '2026-11-15T10:00:00.000Z');
    expect(plan.sale.id).toBe('sale-1');
    expect(plan.sale.invoiceNo).toBe('KP-02');
    expect(plan.sale.payments).toEqual(original.payments);
    expect(plan.sale.editHistory?.at(-1)).toMatchObject({ reason: 'Wrong date', editedAt: '2026-11-15T10:00:00.000Z' });
    expect(plan.sale.editHistory?.at(-1)?.changes).toEqual([
      { field: 'date', previous: '2026-11-01', current: '2026-11-02' },
      { field: 'notes', previous: null, current: 'Corrected dispatch' },
    ]);
    expect(original.editHistory).toBeUndefined();
  });

  it('reverses original quantities before applying edited products and blocks shortages', () => {
    const draft = { ...original, items: [{ productId: 'box-b', productName: 'Box B', quantity: 12, rate: 10, total: 120 }], totalAmount: 120, finalPayable: 120, subtotal: 120, balanceDue: 80 };
    const plan = planSaleEdit(original, draft, products.map(p => p.id === 'box-b' ? { ...p, currentStock: 20 } : p), customers, 'Wrong box', '2026-11-15T10:00:00.000Z');
    expect(plan.stockMovements).toEqual([
      { productId: 'box-a', productName: 'Box A', stockDelta: 10, quantity: 10, type: 'IN', balanceAfter: 30 },
      { productId: 'box-b', productName: 'Box B', stockDelta: -12, quantity: 12, type: 'OUT', balanceAfter: 8 },
    ]);
    expect(() => planSaleEdit(original, draft, products.map(p => p.id === 'box-b' ? { ...p, currentStock: 2 } : p), customers, 'Wrong box', '2026-11-15T10:00:00.000Z')).toThrow('10 PCS short');
  });

  it('moves exact billed, paid, discount and due deltas when the customer changes', () => {
    const draft = { ...original, customerId: 'customer-b', customerName: 'New Customer', totalAmount: 80, finalPayable: 80, subtotal: 90, discount: 10, totalDiscount: 10, amountPaid: 50, balanceDue: 30 };
    const plan = planSaleEdit(original, draft, products, customers, 'Wrong customer', '2026-11-15T10:00:00.000Z');
    expect(plan.customerAdjustments).toEqual([
      { customerId: 'customer-a', totalBilled: -100, totalPaid: -40, balanceDue: -60, totalDiscountsAllowed: 0 },
      { customerId: 'customer-b', totalBilled: 80, totalPaid: 50, balanceDue: 30, totalDiscountsAllowed: 10 },
    ]);
    expect(plan.sale.payments?.map(p => p.id)).toEqual(['payment-1', 'sale-1_payment_edit_2026-11-15T10:00:00.000Z']);
    expect(plan.sale.payments?.[1]).toMatchObject({ amount: 10, notes: 'Invoice edit payment adjustment: Wrong customer' });
    expect(original.payments).toHaveLength(1);
  });

  it('keeps settlement discounts and recalculates due without exceeding payable', () => {
    const settled = { ...original, settlementDiscountTotal: 10, balanceDue: 50, settlementDiscounts: [{ id: 'discount-1', date: '2026-11-02', amount: 10, discountType: 'FIXED' as const, stage: 'SETTLEMENT' as const, createdAt: '2026-11-02T00:00:00.000Z' }] };
    const plan = planSaleEdit(settled, { ...settled, totalAmount: 90, finalPayable: 90, subtotal: 90 }, products, customers, 'Reduce bill', '2026-11-15T10:00:00.000Z');
    expect(plan.sale.balanceDue).toBe(40);
    expect(plan.sale.settlementDiscountTotal).toBe(10);
    expect(() => planSaleEdit(settled, { ...settled, totalAmount: 45, finalPayable: 45, subtotal: 45 }, products, customers, 'Invalid total', '2026-11-15T10:00:00.000Z')).toThrow('cannot exceed');
  });
});
