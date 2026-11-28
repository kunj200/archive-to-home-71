import { describe, it, expect } from 'vitest';
import type { Customer, CustomerPayment, Sale } from '../types';
import { buildCustomerLedger, planCustomerLedgerMutation, type LedgerEditValues, type LedgerTarget } from './customerLedgerTransactions';

const customer: Customer = { id: 'cust', userId: 'owner', name: 'Test customer', phone: '9999999999', totalBilled: 2000, totalPaid: 700, balanceDue: 1300, createdAt: '2026-11-01T00:00:00Z' };
const invoice = (id: string, date: string): Sale => ({ id, invoiceNo: id, userId: 'owner', customerId: 'cust', customerName: 'Test customer', date,
  items: [{ productId: 'box', productName: 'Box', quantity: 10, rate: 100, total: 1000 }], subtotal: 1000, discount: 0, taxAmount: 0,
  totalAmount: 1000, finalPayable: 1000, amountPaid: 0, balanceDue: 1000, paymentMode: 'CREDIT', paymentStatus: 'UNPAID', payments: [], settlementDiscounts: [], createdAt: `${date}T00:00:00Z` });
const receipt: CustomerPayment = { id: 'receipt', userId: 'owner', customerId: 'cust', customerName: customer.name, amount: 700, date: '2026-11-03', paymentMode: 'CASH', settlementDiscount: 0, createdAt: '2026-11-03T00:00:00Z' };
const sales: Sale[] = [{ ...invoice('KP-01', '2026-11-01'), amountPaid: 700, balanceDue: 300,
  payments: [{ id: 'receipt_KP-01', date: receipt.date, amount: 700, paymentMode: 'CASH', createdAt: receipt.createdAt }] }, invoice('KP-02', '2026-11-02')];
const values: LedgerEditValues = { date: '2026-11-04', saleId: '', amount: 500, settlementDiscount: 0, paymentMode: 'BANK_TRANSFER', referenceNo: 'TEST-REF', description: 'Corrected receipt', notes: 'Test remarks' };
function plan(target: LedgerTarget = { type: 'RECEIPT', id: receipt.id }, patch: Partial<LedgerEditValues> = {}, action: 'EDIT' | 'DELETE' = 'EDIT', sourceSales = sales, receipts = [receipt]) {
  return planCustomerLedgerMutation({ target, values: { ...values, ...patch }, action, reason: 'Wrong amount', customer, sales: sourceSales, receipts, now: '2026-11-28T10:00:00Z', by: 'owner' });
}

describe('customer ledger transaction corrections', () => {
  it('edits a ₹700 receipt to ₹500 under the original ID and updates invoice and customer totals', () => {
    const result = plan();
    expect(result.receipt?.id).toBe('receipt'); expect(result.receipt?.createdAt).toBe(receipt.createdAt);
    expect(result.receipt?.amount).toBe(500); expect(result.receipt?.paymentMode).toBe('BANK_TRANSFER');
    expect(result.receipt?.date).toBe('2026-11-04'); expect(result.sales[0]?.amountPaid).toBe(500);
    expect(result.sales[0]?.balanceDue).toBe(500); expect(result.customer.totalPaid).toBe(500); expect(result.customer.balanceDue).toBe(1500);
    expect(result.sales[0]?.payments?.[0]?.id).toBe('receipt_KP-01');
    expect(result.receipt?.auditHistory?.[0]?.previous['amount']).toBe(700);
    expect(sales[0]?.amountPaid).toBe(700); expect(receipt.amount).toBe(700);
  });
  it('moves a receipt allocation to the selected invoice without duplicate credit', () => {
    const result = plan(undefined, { saleId: 'KP-02', amount: 700 });
    expect(result.sales.find((s) => s.id === 'KP-01')?.amountPaid).toBe(0);
    expect(result.sales.find((s) => s.id === 'KP-02')?.amountPaid).toBe(700);
    const rows = buildCustomerLedger(result.sales, result.receipt ? [result.receipt] : [], 'cust');
    expect(rows.reduce((n, r) => n + r.credit, 0)).toBe(700);
  });
  it('deletes a payment exactly once, retains its ID and audit, and restores outstanding', () => {
    const result = plan(undefined, {}, 'DELETE');
    expect(result.receipt?.id).toBe('receipt'); expect(result.receipt?.status).toBe('REVERSED');
    expect(result.receipt?.auditHistory?.[0]?.action).toBe('DELETE');
    expect(result.customer.totalPaid).toBe(0); expect(result.customer.balanceDue).toBe(2000);
    expect(result.sales[0]?.amountPaid).toBe(0);
    expect(() => plan(undefined, {}, 'DELETE', [...result.sales, sales[1] as Sale], result.receipt ? [result.receipt] : [])).toThrow('already deleted');
  });
  it('keeps stock, quantities, invoice numbers and original creation timestamps unchanged', () => {
    const result = plan();
    expect(result.sales[0]?.items).toEqual(sales[0]?.items); expect(result.sales[0]?.invoiceNo).toBe('KP-01');
    expect(result.sales[0]?.createdAt).toBe(sales[0]?.createdAt); expect(Object.keys(result)).not.toContain('stockMovements');
  });
  it('deduplicates multi-invoice mirrors and includes the unallocated advance once', () => {
    const bigReceipt = { ...receipt, amount: 2500 };
    const split = sales.map((s) => ({ ...s, payments: [{ id: `receipt_${s.id}`, amount: 1000, date: receipt.date, paymentMode: 'CASH' as const, createdAt: receipt.createdAt }] }));
    const rows = buildCustomerLedger(split, [bigReceipt], 'cust');
    expect(rows.filter((r) => r.type === 'PAYMENT')).toHaveLength(1);
    expect(rows.reduce((n, r) => n + r.credit, 0)).toBe(2500);
    const result = plan(undefined, { amount: 2500 }, 'EDIT', split, [bigReceipt]);
    expect(result.customer.advanceBalance).toBe(500); expect(result.customer.balanceDue).toBe(0);
  });
  it('recomputes all dated running balances with stable tie breaks while retaining original display order', () => {
    const rows = buildCustomerLedger(sales, [{ ...receipt, date: '2026-11-01' }], 'cust');
    expect(rows.find((r) => r.id === 'inv_KP-01')?.runningBalance).toBe(1000);
    expect(rows.find((r) => r.id === 'receipt_receipt')?.runningBalance).toBe(300);
    expect(rows.find((r) => r.id === 'inv_KP-02')?.runningBalance).toBe(1300);
    expect(rows[0]?.id).toBe('receipt_receipt');
  });
  it('corrects and deletes a standalone settlement discount under its existing ID', () => {
    const discounted = [{ ...invoice('KP-01', '2026-11-01'), settlementDiscountTotal: 15, balanceDue: 985,
      settlementDiscounts: [{ id: 'disc', date: '2026-11-03', amount: 15, discountType: 'FIXED' as const, stage: 'SETTLEMENT' as const, createdAt: receipt.createdAt }] }];
    const target = { type: 'DISCOUNT' as const, id: 'disc', saleId: 'KP-01' };
    const edited = plan(target, { amount: 0, settlementDiscount: 20, saleId: 'KP-01' }, 'EDIT', discounted, []);
    expect(edited.sales[0]?.settlementDiscountTotal).toBe(20); expect(edited.customer.balanceDue).toBe(980);
    const deleted = plan(target, { amount: 0, settlementDiscount: 20 }, 'DELETE', edited.sales, []);
    expect(deleted.sales[0]?.settlementDiscountTotal).toBe(0); expect(deleted.customer.balanceDue).toBe(1000);
    expect(deleted.sales[0]?.settlementDiscounts?.[0]?.id).toBe('disc');
  });
  it('corrects an initial embedded receipt without creating a second payment', () => {
    const source = [{ ...invoice('KP-01', '2026-11-01'), amountPaid: 700, balanceDue: 300,
      payments: [{ id: 'initial', amount: 700, date: '2026-11-01', paymentMode: 'CASH' as const, createdAt: receipt.createdAt }] }];
    const result = plan({ type: 'PAYMENT', id: 'initial', saleId: 'KP-01' }, { amount: 600, saleId: 'KP-01' }, 'EDIT', source, []);
    expect(result.sales[0]?.payments).toHaveLength(1); expect(result.sales[0]?.payments?.[0]?.id).toBe('initial');
    expect(result.customer.totalPaid).toBe(600); expect(result.customer.balanceDue).toBe(400);
  });
  it('recognizes the audited legacy KP-03 receipt link without amount/date guessing', () => {
    const legacyReceipt = { ...receipt, saleId: 'KP-01' };
    const source = [{ ...sales[0] as Sale, payments: [{ id: 'receipt_payment', amount: 700, date: receipt.date, paymentMode: 'CASH' as const, createdAt: receipt.createdAt }] }];
    expect(buildCustomerLedger(source, [legacyReceipt], 'cust').filter((r) => r.type === 'PAYMENT')).toHaveLength(1);
  });
  it('rejects cross-customer allocations and invoice deletion', () => {
    expect(() => plan(undefined, { saleId: 'another-customer' })).toThrow('belonging');
    expect(() => plan({ type: 'INVOICE', id: 'KP-01' }, {}, 'DELETE')).toThrow('not enabled');
  });
  it('edits invoice date and description without changing number or payment history', () => {
    const result = plan({ type: 'INVOICE', id: 'KP-01' }, { description: 'Corrected invoice' });
    expect(result.sales[0]?.date).toBe('2026-11-04'); expect(result.sales[0]?.ledgerDescription).toBe('Corrected invoice');
    expect(result.sales[0]?.payments).toEqual(sales[0]?.payments); expect(result.sales[0]?.invoiceNo).toBe('KP-01');
  });
  it('calculates ₹100.01 minus ₹0.02 at monetary precision', () => {
    const result = plan(undefined, { amount: 100.01, settlementDiscount: 0.02 });
    expect(result.sales[0]?.balanceDue).toBe(899.97); expect(result.customer.balanceDue).toBe(1899.97);
  });
  it('rejects invalid dates, negative receipt amounts and reused references', () => {
    expect(() => plan(undefined, { date: '2026-02-30' })).toThrow('valid transaction date');
    expect(() => plan(undefined, { amount: -1 })).toThrow('negative');
    expect(() => plan(undefined, {}, 'EDIT', sales, [receipt, { ...receipt, id: 'other', referenceNo: 'test-ref' }])).toThrow('already exists');
  });
  it('rejects a reference reused from another embedded initial receipt', () => {
    const initial = { ...sales[1] as Sale, payments: [{ id: 'initial-other', amount: 100, date: '2026-11-02', paymentMode: 'CASH' as const, referenceNo: 'TEST-REF', createdAt: receipt.createdAt }] };
    expect(() => plan(undefined, {}, 'EDIT', [sales[0] as Sale, initial])).toThrow('already exists');
  });
  it('does not permit deletion of a positive receipt that would leave unmatched negative adjustments', () => {
    const source = [{ ...invoice('KP-01', '2026-11-01'), payments: [
      { id: 'initial', amount: 700, date: '2026-11-01', paymentMode: 'CASH' as const, createdAt: receipt.createdAt },
      { id: 'adjustment', amount: -700, date: '2026-11-03', paymentMode: 'OTHER' as const, createdAt: receipt.createdAt },
    ] }];
    expect(() => plan({ type: 'PAYMENT', id: 'initial', saleId: 'KP-01' }, {}, 'DELETE', source, [])).toThrow('negative payment totals');
  });
});