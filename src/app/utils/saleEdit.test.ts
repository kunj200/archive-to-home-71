import { describe, expect, it } from 'vitest';
import type { Sale, StockLedger } from '../types';
import { hasSaleStockChanges, planSaleEdit, planSaleStockEdit } from './saleEdit';

const original: Sale = {
  id: 'sale-1', userId: 'user-1', invoiceNo: 'KP-02', date: '2026-11-01',
  customerId: 'customer-a', customerName: 'Old Customer',
  items: [{ productId: 'box-a', productName: 'Box A', quantity: 10, rate: 10, total: 100 }],
  subtotal: 100, discount: 0, taxAmount: 0, totalAmount: 100, amountPaid: 40,
  balanceDue: 60, paymentMode: 'CASH', paymentStatus: 'PARTIAL', createdAt: '2026-11-01T00:00:00.000Z',
  payments: [{ id: 'payment-1', date: '2026-11-01', amount: 40, paymentMode: 'CASH', createdAt: '2026-11-01T00:00:00.000Z' }],
};
const originalItem = original.items[0]!;
const products = [{ id: 'box-a', name: 'Box A', currentStock: 20 }, { id: 'box-b', name: 'Box B', currentStock: 3 }];
const customers = [{ id: 'customer-a' }, { id: 'customer-b' }];

const saleLedger = (sale: Sale, omitSaleId = false): StockLedger[] => sale.items.map((item, index) => ({
  id: `ledger-${index}`,
  userId: sale.userId,
  itemType: 'BOX',
  itemId: item.productId,
  itemName: item.productName,
  date: sale.date,
  type: 'OUT',
  quantity: item.quantity,
  unit: 'PCS',
  balanceAfter: 0,
  referenceNo: sale.invoiceNo,
  ...(omitSaleId ? {} : { saleId: sale.id }),
  createdAt: sale.createdAt,
}));

const edit = (
  draft: Sale,
  productRows = products,
  ledger: StockLedger[] = saleLedger(original),
  reason = 'Correct invoice',
) => planSaleEdit(original, draft, productRows, ledger, customers, reason, '2026-11-15T10:00:00.000Z');

describe('sales invoice edit planning', () => {
  it('preserves invoice identity and payment history while recording reason and exact changes', () => {
    const plan = edit({ ...original, date: '2026-11-02', notes: 'Corrected dispatch' }, products, saleLedger(original), 'Wrong date');
    expect(plan.sale.id).toBe('sale-1');
    expect(plan.sale.invoiceNo).toBe('KP-02');
    expect(plan.sale.createdAt).toBe(original.createdAt);
    expect(plan.sale.payments).toEqual(original.payments);
    expect(plan.sale.editHistory?.at(-1)).toMatchObject({ reason: 'Wrong date', editedAt: '2026-11-15T10:00:00.000Z' });
    expect(plan.sale.editHistory?.at(-1)?.changes).toEqual([
      { field: 'date', previous: '2026-11-01', current: '2026-11-02' },
      { field: 'notes', previous: null, current: 'Corrected dispatch' },
    ]);
    expect(original.editHistory).toBeUndefined();
  });

  it('reverses original quantities before applying edited products and allows negative finished stock', () => {
    const draft = { ...original, items: [{ productId: 'box-b', productName: 'Box B', quantity: 12, rate: 10, total: 120 }], totalAmount: 120, finalPayable: 120, subtotal: 120, balanceDue: 80 };
    const plan = edit(draft, products.map(p => p.id === 'box-b' ? { ...p, currentStock: 20 } : p));
    expect(plan.stockMovements).toEqual([
      { productId: 'box-a', productName: 'Box A', stockDelta: 10, quantity: 10, type: 'IN', balanceAfter: 30 },
      { productId: 'box-b', productName: 'Box B', stockDelta: -12, quantity: 12, type: 'OUT', balanceAfter: 8 },
    ]);
    const negativePlan = edit(draft, products.map(p => p.id === 'box-b' ? { ...p, currentStock: 2 } : p));
    expect(negativePlan.stockMovements.find((movement) => movement.productId === 'box-b')).toMatchObject({ stockDelta: -12, balanceAfter: -10 });
    expect(negativePlan.stockBreakdown.find((row) => row.productId === 'box-b')).toMatchObject({ finalStock: -10, shortBy: 10 });
  });

  it('moves exact billed, paid, discount and due deltas when the customer changes', () => {
    const draft = { ...original, customerId: 'customer-b', customerName: 'New Customer', totalAmount: 80, finalPayable: 80, subtotal: 90, discount: 10, totalDiscount: 10, amountPaid: 50, balanceDue: 30 };
    const plan = edit(draft, products, saleLedger(original), 'Wrong customer');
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
    const plan = planSaleEdit(settled, { ...settled, totalAmount: 90, finalPayable: 90, subtotal: 90 }, products, saleLedger(settled), customers, 'Reduce bill', '2026-11-15T10:00:00.000Z');
    expect(plan.sale.balanceDue).toBe(40);
    expect(plan.sale.settlementDiscountTotal).toBe(10);
    expect(() => planSaleEdit(settled, { ...settled, totalAmount: 45, finalPayable: 45, subtotal: 45 }, products, saleLedger(settled), customers, 'Invalid total', '2026-11-15T10:00:00.000Z')).toThrow('cannot exceed');
  });
});

describe('sales invoice edit stock validation', () => {
  it('deducts only the increased difference after reversing the original sale once', () => {
    const draft = { ...original, items: [{ ...originalItem, quantity: 25, total: 250 }], subtotal: 250, totalAmount: 250, finalPayable: 250 };
    const plan = edit(draft);
    expect(plan.stockBreakdown[0]).toMatchObject({
      currentStock: 20,
      ledgerQuantity: 10,
      originalQuantity: 10,
      availableAfterReversal: 30,
      revisedQuantity: 25,
      finalStock: 5,
      netStockDelta: -15,
      shortBy: 0,
    });
    expect(plan.stockMovements).toEqual([
      { productId: 'box-a', productName: 'Box A', stockDelta: -15, quantity: 15, type: 'OUT', balanceAfter: 5 },
    ]);
  });

  it('does not inspect stock or its ledger for an unchanged-quantity detail edit', () => {
    const detailDraft = { ...original, notes: 'Customer detail correction' };
    expect(hasSaleStockChanges(original, detailDraft)).toBe(false);
    const plan = edit(detailDraft, [], []);
    expect(plan.stockMovements).toEqual([]);
    expect(plan.stockBreakdown).toEqual([]);
  });

  it('returns only the reduced difference and improves but does not hide negative stock', () => {
    const negativeProducts = [{ id: 'box-a', name: 'Box A', currentStock: -20 }];
    const draft = { ...original, items: [{ ...originalItem, quantity: 8, total: 80 }], subtotal: 80, totalAmount: 80, finalPayable: 80 };
    const plan = edit(draft, negativeProducts);
    expect(plan.stockMovements).toEqual([
      { productId: 'box-a', productName: 'Box A', stockDelta: 2, quantity: 2, type: 'IN', balanceAfter: -18 },
    ]);
    expect(plan.stockBreakdown[0]).toMatchObject({ currentStock: -20, finalStock: -18, shortBy: 0 });
  });

  it('applies an increased sale quantity when it worsens a historical negative balance', () => {
    const negativeProducts = [{ id: 'box-a', name: 'Box A', currentStock: -20 }];
    const draft = { ...original, items: [{ ...originalItem, quantity: 12, total: 120 }], subtotal: 120, totalAmount: 120, finalPayable: 120 };
    const plan = edit(draft, negativeProducts);
    expect(plan.stockMovements).toEqual([
      { productId: 'box-a', productName: 'Box A', stockDelta: -2, quantity: 2, type: 'OUT', balanceAfter: -22 },
    ]);
    expect(plan.stockBreakdown[0]).toMatchObject({ currentStock: -20, availableAfterReversal: -10, finalStock: -22, shortBy: 2 });
  });

  it('aggregates duplicate invoice lines and all their ledger rows before validation', () => {
    const duplicated: Sale = {
      ...original,
      items: [
        { ...originalItem, quantity: 4, total: 40 },
        { ...originalItem, quantity: 6, total: 60 },
      ],
    };
    const draft = { ...duplicated, items: [{ ...originalItem, quantity: 12, total: 120 }] };
    const plan = planSaleStockEdit(duplicated, draft, products, saleLedger(duplicated));
    expect(plan.errors).toEqual([]);
    expect(plan.breakdown[0]).toMatchObject({ ledgerQuantity: 10, originalQuantity: 10, finalStock: 18 });
    expect(plan.movements[0]).toMatchObject({ stockDelta: -2, balanceAfter: 18 });
  });

  it('accepts legacy ledger rows matched by invoice number when quantity changes', () => {
    const draft = { ...original, items: [{ ...originalItem, quantity: 11, total: 110 }], subtotal: 110, totalAmount: 110, finalPayable: 110 };
    const plan = edit(draft, products, saleLedger(original, true));
    expect(plan.stockMovements).toEqual([
      { productId: 'box-a', productName: 'Box A', stockDelta: -1, quantity: 1, type: 'OUT', balanceAfter: 19 },
    ]);
  });

  it('blocks missing or mismatched original ledger movements only for product or quantity edits', () => {
    const draft = { ...original, items: [{ ...originalItem, quantity: 11, total: 110 }], subtotal: 110, totalAmount: 110, finalPayable: 110 };
    expect(() => edit(draft, products, [])).toThrow('Stock ledger mismatch');
    const duplicatedLedger = [...saleLedger(original), { ...saleLedger(original)[0]!, id: 'duplicate-ledger', quantity: 5 }];
    expect(() => edit(draft, products, duplicatedLedger)).toThrow('invoice contains 10 PCS, but its linked ledger movements total 15 PCS outward');
  });
});

describe('payment-only sales invoice editing', () => {
  const paid700: Sale = {
    ...original,
    id: 'sale-700',
    invoiceNo: 'KP-700',
    items: [{ ...originalItem, quantity: 7, rate: 100, total: 700 }],
    subtotal: 700,
    totalAmount: 700,
    finalPayable: 700,
    amountPaid: 700,
    balanceDue: 0,
    paymentStatus: 'PAID',
    payments: [{ id: 'receipt-700', date: '2026-11-01', amount: 700, paymentMode: 'CASH', referenceNo: 'RCPT-700', createdAt: '2026-11-01T00:00:00.000Z' }],
  };

  it('changes a ₹700 paid invoice to full credit without any stock plan or duplicate receipt', () => {
    const draft: Sale = { ...paid700, amountPaid: 0, balanceDue: 700, paymentMode: 'CREDIT', paymentStatus: 'UNPAID' };
    expect(hasSaleStockChanges(paid700, draft)).toBe(false);
    const plan = planSaleEdit(paid700, draft, [], [], customers, 'Changed to full credit', '2026-11-15T14:00:00.000Z');

    expect(plan.stockMovements).toEqual([]);
    expect(plan.stockBreakdown).toEqual([]);
    expect(plan.sale).toMatchObject({ amountPaid: 0, balanceDue: 700, paymentMode: 'CREDIT', paymentStatus: 'UNPAID' });
    expect(plan.sale.payments).toHaveLength(2);
    expect(plan.sale.payments?.[0]).toEqual(paid700.payments?.[0]);
    expect(plan.sale.payments?.[1]).toMatchObject({ amount: -700, paymentMode: 'OTHER', notes: 'Invoice edit payment adjustment: Changed to full credit' });
    expect(plan.sale.payments?.reduce((sum, payment) => sum + payment.amount, 0)).toBe(0);
    expect(new Set(plan.sale.payments?.map((payment) => payment.id)).size).toBe(2);
    expect(plan.customerAdjustments).toEqual([
      { customerId: 'customer-a', totalBilled: 0, totalPaid: -700, balanceDue: 700, totalDiscountsAllowed: 0 },
    ]);
  });

  it('changes only payment mode without adding another payment or requiring stock records', () => {
    const plan = planSaleEdit(paid700, { ...paid700, paymentMode: 'BANK_TRANSFER' }, [], [], customers, 'Correct payment mode', '2026-11-15T14:01:00.000Z');
    expect(plan.stockMovements).toEqual([]);
    expect(plan.sale.payments).toEqual(paid700.payments);
    expect(plan.sale.amountPaid).toBe(700);
    expect(plan.sale.balanceDue).toBe(0);
    expect(plan.customerAdjustments).toEqual([]);
  });

  it('ignores rate, discount and date changes for stock but still detects a real product or quantity change', () => {
    const detailDraft = { ...paid700, date: '2026-11-02', items: [{ ...paid700.items[0]!, rate: 90, total: 630 }] };
    expect(hasSaleStockChanges(paid700, detailDraft)).toBe(false);
    expect(hasSaleStockChanges(paid700, { ...paid700, items: [{ ...paid700.items[0]!, quantity: 8, total: 800 }] })).toBe(true);
    expect(hasSaleStockChanges(paid700, { ...paid700, items: [{ ...paid700.items[0]!, productId: 'box-b' }] })).toBe(true);
  });
});
