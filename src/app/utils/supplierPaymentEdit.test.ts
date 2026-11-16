import { describe, expect, it } from 'vitest';
import type { Purchase, Supplier, SupplierPayment } from '../types';
import { planSupplierPaymentDelete, planSupplierPaymentEdit } from './supplierPaymentEdit';

const NOW = '2026-11-16T16:00:00.000Z';
const CREATED = '2026-11-01T08:00:00.000Z';

const supplier: Supplier = {
  id: 'supplier-1', userId: 'owner', name: 'Test Supplier', totalPurchased: 1000,
  totalPaid: 500, balanceDue: 500, totalDiscountsReceived: 0, advanceBalance: 0, createdAt: CREATED,
};

const purchases: Purchase[] = [
  {
    id: 'bill-1', userId: 'owner', supplierId: 'supplier-1', vendorName: 'Test Supplier', billNo: 'B-01', date: '2026-11-01',
    taxPercent: 0, totalAmount: 600, finalPayable: 600, amountPaid: 200, balanceDue: 400, paymentStatus: 'PARTIAL', createdAt: CREATED,
    payments: [{ id: 'embedded-1', date: '2026-11-02', amount: 200, paymentMode: 'UPI', referenceNo: 'OLD-REF', notes: 'Old note', createdAt: CREATED }],
    settlementDiscounts: [],
  },
  {
    id: 'bill-2', userId: 'owner', supplierId: 'supplier-1', vendorName: 'Test Supplier', billNo: 'B-02', date: '2026-11-02',
    taxPercent: 0, totalAmount: 400, finalPayable: 400, amountPaid: 300, balanceDue: 100, paymentStatus: 'PARTIAL', createdAt: CREATED,
    payments: [{ id: 'embedded-2', date: '2026-11-02', amount: 300, paymentMode: 'UPI', referenceNo: 'OLD-REF', notes: 'Old note', createdAt: CREATED }],
    settlementDiscounts: [],
  },
];

const billOne = purchases[0]!;
const billTwo = purchases[1]!;

const multiPayment: SupplierPayment = {
  id: 'payment-1', userId: 'owner', supplierId: 'supplier-1', supplierName: 'Test Supplier', billNo: 'B-01',
  amount: 500, settlementDiscount: 0, date: '2026-11-02', paymentMode: 'UPI', referenceNo: 'OLD-REF', notes: 'Old note',
  allocatedBills: [
    { purchaseId: 'bill-1', billNo: 'B-01', allocatedAmount: 200, settlementDiscount: 0 },
    { purchaseId: 'bill-2', billNo: 'B-02', allocatedAmount: 300, settlementDiscount: 0 },
  ],
  isAdvance: false, status: 'ACTIVE', createdAt: CREATED,
};

function plan(existing: SupplierPayment, overrides: Record<string, unknown> = {}, bills = purchases, allPayments = [existing]) {
  return planSupplierPaymentEdit({
    existing,
    updatedData: {
      amount: existing.amount,
      paymentMode: existing.paymentMode,
      date: existing.date,
      referenceNo: existing.referenceNo,
      notes: existing.notes,
      settlementDiscount: existing.settlementDiscount || 0,
      preserveExistingAllocations: Boolean(existing.allocatedBills && existing.allocatedBills.length > 1),
      ...overrides,
    },
    correctionReason: 'Focused edit test', now: NOW, editedBy: 'tester', supplier,
    purchases: bills, supplierPayments: allPayments,
  });
}

describe('supplier payment edit plan', () => {
  it('edits every multi-bill embedded entry without changing links, IDs, totals or original creation time', () => {
    const result = plan(multiPayment, { date: '2026-11-10', paymentMode: 'BANK_TRANSFER', referenceNo: 'NEW-REF', notes: 'Corrected note' });
    expect(result.payment.id).toBe('payment-1');
    expect(result.payment.createdAt).toBe(CREATED);
    expect(result.payment.allocatedBills).toHaveLength(2);
    expect(result.payment.auditTrail).toHaveLength(1);
    expect(result.purchases).toHaveLength(2);
    for (const changed of result.purchases) {
      expect(changed.data.payments).toHaveLength(1);
      expect(changed.data.payments?.[0]).toMatchObject({
        supplierPaymentId: 'payment-1', date: '2026-11-10', paymentMode: 'BANK_TRANSFER',
        referenceNo: 'NEW-REF', notes: 'Corrected note', createdAt: CREATED,
      });
    }
    expect(result.purchases[0]!.data.amountPaid).toBe(200);
    expect(result.purchases[1]!.data.amountPaid).toBe(300);
    expect(result.supplier).toMatchObject({ totalPaid: 500, balanceDue: 500, advanceBalance: 0 });
  });

  it('requires an explicit single bill before changing a multi-bill amount', () => {
    expect(() => plan(multiPayment, { amount: 650 })).toThrow('Choose one linked purchase bill');
  });

  it('moves a multi-bill payment to one bill and reverses each old allocation exactly once', () => {
    const result = plan(multiPayment, {
      amount: 650, purchaseId: 'bill-1', preserveExistingAllocations: false,
      date: '2026-11-12', referenceNo: 'RELINKED', notes: 'Moved to B-01', paymentMode: 'CASH',
    });
    const first = result.purchases.find((purchase) => purchase.id === 'bill-1')!.data;
    const second = result.purchases.find((purchase) => purchase.id === 'bill-2')!.data;
    expect(first).toMatchObject({ amountPaid: 650, balanceDue: 0, paymentStatus: 'PAID' });
    expect(first.payments).toHaveLength(1);
    expect(first.payments?.[0]).toMatchObject({ amount: 650, supplierPaymentId: 'payment-1', referenceNo: 'RELINKED' });
    expect(second).toMatchObject({ amountPaid: 0, balanceDue: 400, paymentStatus: 'CREDIT', payments: [] });
    expect(result.payment).toMatchObject({ id: 'payment-1', purchaseId: 'bill-1', billNo: 'B-01', amount: 650, isAdvance: false });
    expect(result.payment.allocatedBills).toBeUndefined();
    expect(result.supplier).toMatchObject({ totalPaid: 650, balanceDue: 350, advanceBalance: 0 });
  });

  it('updates a single-bill amount without duplicating the embedded payment', () => {
    const single: SupplierPayment = { ...multiPayment, amount: 200, purchaseId: 'bill-1' };
    delete single.allocatedBills;
    const singleBills: Purchase[] = [{ ...billOne }, { ...billTwo, amountPaid: 0, balanceDue: 400, paymentStatus: 'CREDIT', payments: [] }];
    const result = plan(single, { amount: 250, purchaseId: 'bill-1', preserveExistingAllocations: false }, singleBills);
    expect(result.purchases).toHaveLength(1);
    expect(result.purchases[0]!.data.amountPaid).toBe(250);
    expect(result.purchases[0]!.data.balanceDue).toBe(350);
    expect(result.purchases[0]!.data.payments).toHaveLength(1);
    expect(result.purchases[0]!.data.payments?.[0]?.id).toBe('embedded-1');
    expect(result.supplier).toMatchObject({ totalPaid: 250, balanceDue: 750 });
  });

  it('recalculates overpayment as advance without losing the excess', () => {
    const single: SupplierPayment = { ...multiPayment, amount: 200, purchaseId: 'bill-1' };
    delete single.allocatedBills;
    const singleBills: Purchase[] = [{ ...billOne }, { ...billTwo, amountPaid: 0, balanceDue: 400, paymentStatus: 'CREDIT', payments: [] }];
    const result = plan(single, { amount: 1050, purchaseId: 'bill-1', preserveExistingAllocations: false }, singleBills);
    expect(result.supplier).toMatchObject({ totalPaid: 1050, balanceDue: 0, advanceBalance: 50 });
  });

  it('keeps an on-account payment out of bill history while updating supplier summaries', () => {
    const onAccount: SupplierPayment = { ...multiPayment, amount: 100 };
    delete onAccount.purchaseId;
    delete onAccount.billNo;
    delete onAccount.allocatedBills;
    const directBills: Purchase[] = [{ ...billOne }, { ...billTwo, amountPaid: 0, balanceDue: 400, paymentStatus: 'CREDIT', payments: [] }];
    const result = plan(onAccount, { amount: 120, purchaseId: null, preserveExistingAllocations: false }, directBills);
    expect(result.purchases).toEqual([]);
    expect(result.payment.purchaseId).toBeUndefined();
    expect(result.supplier).toMatchObject({ totalPaid: 320, balanceDue: 680, advanceBalance: 0 });
  });

  it('fails safely when the original embedded payment cannot be identified', () => {
    const missing: Purchase[] = [{ ...billOne, payments: [] }, billTwo];
    expect(() => plan(multiPayment, { date: '2026-11-11' }, missing)).toThrow('Original payment was not found');
  });
});

function deletePlan(existing: SupplierPayment, bills = purchases, allPayments = [existing], currentSupplier = supplier) {
  return planSupplierPaymentDelete({
    existing,
    reason: 'Incorrect test payment',
    now: NOW,
    deletedBy: 'tester',
    supplier: currentSupplier,
    purchases: bills,
    supplierPayments: allPayments,
  });
}

describe('supplier payment deletion plan', () => {
  it('reverses every multi-bill allocation once and retains a dated deletion audit on the same ID', () => {
    const result = deletePlan(multiPayment);
    expect(result.payment).toMatchObject({
      id: 'payment-1', amount: 500, createdAt: CREATED, updatedAt: NOW, status: 'REVERSED',
    });
    expect(result.payment.auditTrail).toHaveLength(1);
    expect(result.payment.auditTrail?.[0]).toMatchObject({
      action: 'DELETION', timestamp: NOW, previousAmount: 500, newAmount: 0,
      previousMode: 'UPI', newMode: 'DELETED', previousDate: '2026-11-02',
      previousReferenceNo: 'OLD-REF', reason: 'Incorrect test payment', editedBy: 'tester',
    });
    expect(result.purchases).toHaveLength(2);
    expect(result.purchases[0]!.data).toMatchObject({ amountPaid: 0, balanceDue: 600, paymentStatus: 'CREDIT', payments: [] });
    expect(result.purchases[1]!.data).toMatchObject({ amountPaid: 0, balanceDue: 400, paymentStatus: 'CREDIT', payments: [] });
    expect(result.supplier).toMatchObject({ totalPaid: 0, balanceDue: 1000, advanceBalance: 0 });
  });

  it('reverses settlement discounts as well as the linked payment without touching another bill', () => {
    const discounted: SupplierPayment = {
      ...multiPayment,
      amount: 180,
      settlementDiscount: 20,
      purchaseId: 'bill-1',
    };
    delete discounted.allocatedBills;
    const discountedBills: Purchase[] = [
      {
        ...billOne,
        amountPaid: 180,
        balanceDue: 400,
        settlementDiscountTotal: 20,
        payments: [{ ...billOne.payments![0]!, amount: 180 }],
        settlementDiscounts: [{
          id: 'discount-1', supplierPaymentId: 'payment-1', date: '2026-11-02', amount: 20,
          discountType: 'FIXED', stage: 'SETTLEMENT', reason: 'Settlement', createdAt: CREATED,
        }],
      },
      { ...billTwo, amountPaid: 0, balanceDue: 400, paymentStatus: 'CREDIT', payments: [] },
    ];
    const result = deletePlan(discounted, discountedBills);
    expect(result.purchases).toHaveLength(1);
    expect(result.purchases[0]!.data).toMatchObject({
      amountPaid: 0, settlementDiscountTotal: 0, balanceDue: 600,
      paymentStatus: 'CREDIT', payments: [], settlementDiscounts: [],
    });
    expect(result.supplier).toMatchObject({ totalPaid: 0, totalDiscountsReceived: 0, balanceDue: 1000 });
  });

  it('deletes an on-account payment without writing any purchase bill', () => {
    const onAccount: SupplierPayment = { ...multiPayment, amount: 100 };
    delete onAccount.purchaseId;
    delete onAccount.billNo;
    delete onAccount.allocatedBills;
    const directBills: Purchase[] = [billOne, { ...billTwo, amountPaid: 0, balanceDue: 400, paymentStatus: 'CREDIT', payments: [] }];
    const result = deletePlan(onAccount, directBills);
    expect(result.purchases).toEqual([]);
    expect(result.supplier).toMatchObject({ totalPaid: 200, balanceDue: 800, advanceBalance: 0 });
  });

  it('deletes an advance without changing bill outstanding', () => {
    const advance: SupplierPayment = { ...multiPayment, amount: 100, isAdvance: true };
    delete advance.purchaseId;
    delete advance.billNo;
    delete advance.allocatedBills;
    const advanceSupplier: Supplier = { ...supplier, totalPurchased: 0, totalPaid: 100, balanceDue: 0, advanceBalance: 100 };
    const result = deletePlan(advance, [], [advance], advanceSupplier);
    expect(result.purchases).toEqual([]);
    expect(result.supplier).toMatchObject({ totalPaid: 0, balanceDue: 0, advanceBalance: 0 });
  });

  it('blocks repeated deletion or deletion when the original bill entry cannot be identified', () => {
    expect(() => deletePlan({ ...multiPayment, status: 'REVERSED' })).toThrow('already been deleted or reversed');
    const missing: Purchase[] = [{ ...billOne, payments: [] }, billTwo];
    expect(() => deletePlan(multiPayment, missing)).toThrow('Original payment was not found');
  });
});

const staleMb05: Purchase = {
  id: 'bill-mb05', userId: 'owner', supplierId: 'supplier-1', vendorName: 'Test Supplier', billNo: 'MB-05', date: '2026-11-08',
  taxPercent: 0, totalAmount: 7320, finalPayable: 7320, amountPaid: 1000, balanceDue: 6320,
  paymentStatus: 'PARTIAL', createdAt: CREATED,
  payments: [
    { id: 'initial-1000', date: '2026-11-08', amount: 1000, paymentMode: 'CASH', notes: 'Initial payment at bill creation', createdAt: CREATED },
    { id: 'allocated-5000', date: '2026-11-11', amount: 5000, paymentMode: 'UPI', referenceNo: '', notes: 'Allocated payment', createdAt: CREATED },
  ],
  settlementDiscountTotal: 0,
  settlementDiscounts: [],
};

const mb05Payment: SupplierPayment = {
  id: 'payment-mb05', userId: 'owner', supplierId: 'supplier-1', supplierName: 'Test Supplier', billNo: 'MB-05',
  amount: 5000, settlementDiscount: 0, date: '2026-11-11', paymentMode: 'UPI', referenceNo: '', notes: '',
  allocatedBills: [{ purchaseId: 'bill-mb05', billNo: 'MB-05', allocatedAmount: 5000, settlementDiscount: 0 }],
  isAdvance: false, status: 'ACTIVE', auditTrail: [], createdAt: CREATED,
};

describe('MB-05 stale calculated totals regression', () => {
  it('deletes ₹5,000 without subtracting it from the stale ₹1,000 cache and preserves the genuine ₹1,000 initial payment', () => {
    const otherStaleBill: Purchase = {
      ...billTwo,
      id: 'other-stale-bill',
      totalAmount: 500,
      finalPayable: 500,
      amountPaid: 100,
      balanceDue: 400,
      payments: [{ ...billTwo.payments![0]!, id: 'other-actual-150', amount: 150 }],
    };
    const result = deletePlan(mb05Payment, [staleMb05, otherStaleBill]);
    expect(result.purchases).toHaveLength(1);
    expect(result.purchases[0]).toMatchObject({ id: 'bill-mb05' });
    expect(result.purchases[0]!.data).toMatchObject({
      amountPaid: 1000, balanceDue: 6320, paymentStatus: 'PARTIAL',
    });
    expect(result.purchases[0]!.data.payments).toHaveLength(1);
    expect(result.purchases[0]!.data.payments?.[0]).toMatchObject({ id: 'initial-1000', amount: 1000 });
    // Supplier summaries use actual entries on unchanged bills too, but only MB-05 is written.
    expect(result.supplier).toMatchObject({ totalPaid: 1150, balanceDue: 6670, advanceBalance: 0 });
    expect(result.payment.auditTrail?.[0]).toMatchObject({ action: 'DELETION', previousAmount: 5000, newAmount: 0 });
  });

  it('edits the same stale bill to ₹6,000 with two unique entries and matching supplier totals', () => {
    const result = plan(mb05Payment, {
      amount: 6000,
      purchaseId: 'bill-mb05',
      preserveExistingAllocations: true,
      referenceNo: 'MB05-EDITED',
    }, [staleMb05]);
    expect(result.purchases).toHaveLength(1);
    expect(result.purchases[0]!.data).toMatchObject({ amountPaid: 7000, balanceDue: 320, paymentStatus: 'PARTIAL' });
    expect(result.purchases[0]!.data.payments).toHaveLength(2);
    expect(result.purchases[0]!.data.payments?.map((entry) => entry.id)).toEqual(['initial-1000', 'allocated-5000']);
    expect(result.purchases[0]!.data.payments?.[1]).toMatchObject({ amount: 6000, supplierPaymentId: 'payment-mb05', referenceNo: 'MB05-EDITED' });
    expect(result.supplier).toMatchObject({ totalPaid: 7000, balanceDue: 320, advanceBalance: 0 });
  });
});
