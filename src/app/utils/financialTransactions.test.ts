import { describe, expect, it } from 'vitest';
import type { CustomerPayment, Expense, Purchase, Sale, SupplierPayment, WageRecord } from '../types';
import { buildFinancialTransactions, cashBankBalances } from './financialTransactions';

const sale: Sale = {
  id: 'sale-1', userId: 'u', invoiceNo: 'KP-01', date: '2026-01-01', customerId: 'c1', customerName: 'Customer',
  items: [], subtotal: 1000, discount: 0, taxAmount: 0, totalAmount: 1000, amountPaid: 400, balanceDue: 600,
  paymentMode: 'CASH', paymentStatus: 'PARTIAL', createdAt: '2026-01-01',
  payments: [{ id: 'receipt-1_sale-1', customerPaymentId: 'receipt-1', date: '2026-02-01', amount: 400, paymentMode: 'CASH', createdAt: '2026-02-01' }],
};
const receipt: CustomerPayment = {
  id: 'receipt-1', userId: 'u', customerId: 'c1', customerName: 'Customer', saleId: 'sale-1', amount: 400,
  date: '2026-02-01', paymentMode: 'CASH', createdAt: '2026-02-01', status: 'ACTIVE',
};
const purchase: Purchase = {
  id: 'purchase-1', userId: 'u', billNo: 'B-1', date: '2026-01-03', vendorName: 'Supplier', taxPercent: 0,
  totalAmount: 500, amountPaid: 200, balanceDue: 300, paymentStatus: 'PARTIAL', paymentMode: 'CASH', createdAt: '2026-01-03',
};
const supplierPayment: SupplierPayment = {
  id: 'supplier-payment-1', userId: 'u', supplierId: 's1', supplierName: 'Supplier', purchaseId: 'purchase-1',
  amount: 200, date: '2026-02-03', paymentMode: 'CASH', status: 'ACTIVE', createdAt: '2026-02-03',
};
const empty = { sales: [], purchases: [], customerPayments: [], supplierPayments: [], wages: [], expenses: [] };

describe('shared financial transactions', () => {
  it('deduplicates a no-reference receipt mirror by its deterministic ID and retains the payment date', () => {
    const rows = buildFinancialTransactions({ ...empty, sales: [sale], customerPayments: [receipt] });
    const cash = rows.filter((row) => row.direction === 'IN');
    expect(cash).toHaveLength(1);
    expect(cash[0]).toMatchObject({ id: 'customer-receipt:receipt-1', date: '2026-02-01', amount: 400 });
  });

  it('includes an unallocated customer advance exactly once', () => {
    const { saleId: _saleId, ...withoutSale } = receipt;
    const advance = { ...withoutSale, id: 'advance-1', amount: 250 };
    const rows = buildFinancialTransactions({ ...empty, customerPayments: [advance] });
    expect(rows.filter((row) => row.direction === 'IN')).toHaveLength(1);
    expect(cashBankBalances(rows).cashInHand).toBe(250);
  });

  it('excludes reversed supplier payments and avoids legacy purchase duplication', () => {
    const activeRows = buildFinancialTransactions({ ...empty, purchases: [purchase], supplierPayments: [supplierPayment] });
    expect(activeRows.filter((row) => row.direction === 'OUT')).toHaveLength(1);
    const reversedRows = buildFinancialTransactions({ ...empty, purchases: [purchase], supplierPayments: [{ ...supplierPayment, status: 'REVERSED' }] });
    expect(reversedRows.filter((row) => row.direction === 'OUT')).toHaveLength(1);
    expect(reversedRows.find((row) => row.direction === 'OUT')?.id).toContain('legacy_payment');
  });

  it('counts only paid wages and respects their payment mode', () => {
    const wages: WageRecord[] = [
      { id: 'w1', userId: 'u', workerId: 'worker', workerName: 'Worker', date: '2026-01-01', type: 'WAGE_PAYMENT', amount: 100, status: 'PAID', paymentMode: 'BANK_TRANSFER', createdAt: '2026-01-01' },
      { id: 'w2', userId: 'u', workerId: 'worker', workerName: 'Worker', date: '2026-01-01', type: 'WAGE_PAYMENT', amount: 999, status: 'PENDING', paymentMode: 'CASH', createdAt: '2026-01-01' },
    ];
    const balances = cashBankBalances(buildFinancialTransactions({ ...empty, wages }));
    expect(balances.bankOut).toBe(100);
    expect(balances.cashOut).toBe(0);
  });

  it('excludes reversed expenses and reports a real cash deficit without clamping', () => {
    const expenses: Expense[] = [
      { id: 'e1', userId: 'u', date: '2026-01-01', category: 'RENT', title: 'Rent', amount: 500, paymentMode: 'CASH', createdAt: '2026-01-01' },
      { id: 'e2', userId: 'u', date: '2026-01-01', category: 'RENT', title: 'Reversed', amount: 900, paymentMode: 'CASH', createdAt: '2026-01-01', status: 'REVERSED' } as Expense,
    ];
    expect(cashBankBalances(buildFinancialTransactions({ ...empty, expenses })).cashInHand).toBe(-500);
  });
});
