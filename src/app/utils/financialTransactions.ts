import type { CustomerPayment, Expense, PaymentEntry, Purchase, Sale, SupplierPayment, WageRecord } from '../types';
import { receiptForEntry } from './customerLedgerTransactions';

export type FinancialDirection = 'IN' | 'OUT' | 'DISCOUNT_GIVEN' | 'DISCOUNT_RECEIVED';
export type FinancialChannel = 'CASH' | 'BANK' | 'NON_CASH';

export interface FinancialTransaction {
  id: string;
  date: string;
  direction: FinancialDirection;
  channel: FinancialChannel;
  mode: string;
  amount: number;
  partyName: string;
  category: string;
  referenceNo?: string | undefined;
  notes?: string | undefined;
  sourceId: string;
}

const active = (record: unknown) => {
  const status = (record as { status?: string } | undefined)?.status;
  return status !== 'REVERSED' && status !== 'CANCELLED';
};
const amount = (value: unknown) => Number(value) || 0;
const channel = (mode: unknown): FinancialChannel => mode === 'CASH' ? 'CASH' : 'BANK';

export function buildFinancialTransactions({
  sales,
  purchases,
  customerPayments,
  supplierPayments,
  wages,
  expenses,
}: {
  sales: Sale[];
  purchases: Purchase[];
  customerPayments: CustomerPayment[];
  supplierPayments: SupplierPayment[];
  wages: WageRecord[];
  expenses: Expense[];
}): FinancialTransaction[] {
  const result: FinancialTransaction[] = [];
  const receipts = customerPayments.filter(active);
  const supplierRecords = supplierPayments.filter(active);
  const supplierIds = new Set(supplierRecords.map((payment) => payment.id));
  const add = (entry: FinancialTransaction) => {
    if (entry.amount > 0 && entry.date) result.push(entry);
  };

  for (const sale of sales.filter(active)) {
    const payments: PaymentEntry[] = sale.payments?.length ? sale.payments : (amount(sale.amountPaid) > 0 ? [{
      id: `${sale.id}_legacy_payment`, date: sale.date, amount: sale.amountPaid,
      paymentMode: sale.paymentMode === 'CREDIT' || sale.paymentMode === 'SPLIT' ? 'OTHER' as const : sale.paymentMode,
      createdAt: sale.createdAt,
    }] : []);
    for (const payment of payments.filter(active)) {
      if (receiptForEntry(payment, sale, receipts)) continue;
      add({ id: `sale:${sale.id}:payment:${payment.id}`, date: payment.date || sale.date, direction: 'IN', channel: channel(payment.paymentMode), mode: payment.paymentMode || 'OTHER', amount: amount(payment.amount), partyName: sale.customerName, category: 'Customer Sale', referenceNo: payment.referenceNo, notes: payment.notes, sourceId: sale.id });
    }
    add({ id: `sale:${sale.id}:discount`, date: sale.date, direction: 'DISCOUNT_GIVEN', channel: 'NON_CASH', mode: 'DISCOUNT', amount: amount(sale.totalDiscount ?? sale.discount), partyName: sale.customerName, category: 'Sales Discount', referenceNo: sale.invoiceNo, sourceId: sale.id });
    for (const discount of (sale.settlementDiscounts || []).filter(active)) {
      if (receiptForEntry(discount, sale, receipts)) continue;
      add({ id: `sale:${sale.id}:settlement:${discount.id}`, date: discount.date || sale.date, direction: 'DISCOUNT_GIVEN', channel: 'NON_CASH', mode: 'DISCOUNT', amount: amount(discount.amount), partyName: sale.customerName, category: 'Settlement Discount', referenceNo: sale.invoiceNo, notes: discount.reason, sourceId: sale.id });
    }
  }

  for (const receipt of receipts) {
    add({ id: `customer-receipt:${receipt.id}`, date: receipt.date, direction: 'IN', channel: channel(receipt.paymentMode), mode: receipt.paymentMode, amount: amount(receipt.amount), partyName: receipt.customerName, category: 'Customer Receipt', referenceNo: receipt.referenceNo || receipt.invoiceNo, notes: receipt.notes, sourceId: receipt.id });
    add({ id: `customer-receipt:${receipt.id}:discount`, date: receipt.date, direction: 'DISCOUNT_GIVEN', channel: 'NON_CASH', mode: 'DISCOUNT', amount: amount(receipt.settlementDiscount), partyName: receipt.customerName, category: 'Settlement Discount', referenceNo: receipt.referenceNo || receipt.invoiceNo, notes: receipt.notes, sourceId: receipt.id });
  }

  for (const purchase of purchases.filter(active)) {
    const linkedStandalone = supplierRecords.some((payment) => payment.purchaseId === purchase.id || payment.allocatedBills?.some((allocation) => allocation.purchaseId === purchase.id));
    const payments: PaymentEntry[] = purchase.payments?.length ? purchase.payments : (!linkedStandalone && amount(purchase.amountPaid) > 0 ? [{
      id: `${purchase.id}_legacy_payment`, date: purchase.date, amount: purchase.amountPaid,
      paymentMode: purchase.paymentMode === 'CREDIT' || purchase.paymentMode === 'SPLIT' ? 'OTHER' as const : (purchase.paymentMode || 'OTHER'),
      createdAt: purchase.createdAt,
    }] : []);
    for (const payment of payments.filter(active)) {
      if (payment.supplierPaymentId && supplierIds.has(payment.supplierPaymentId)) continue;
      add({ id: `purchase:${purchase.id}:payment:${payment.id}`, date: payment.date || purchase.date, direction: 'OUT', channel: channel(payment.paymentMode), mode: payment.paymentMode || 'OTHER', amount: amount(payment.amount), partyName: purchase.vendorName, category: 'Purchase Payment', referenceNo: payment.referenceNo || purchase.billNo, notes: payment.notes, sourceId: purchase.id });
    }
    add({ id: `purchase:${purchase.id}:discount`, date: purchase.date, direction: 'DISCOUNT_RECEIVED', channel: 'NON_CASH', mode: 'DISCOUNT', amount: amount(purchase.totalDiscount), partyName: purchase.vendorName, category: 'Purchase Discount', referenceNo: purchase.billNo, sourceId: purchase.id });
    for (const discount of (purchase.settlementDiscounts || []).filter(active)) {
      if (discount.supplierPaymentId && supplierIds.has(discount.supplierPaymentId)) continue;
      add({ id: `purchase:${purchase.id}:settlement:${discount.id}`, date: discount.date || purchase.date, direction: 'DISCOUNT_RECEIVED', channel: 'NON_CASH', mode: 'DISCOUNT', amount: amount(discount.amount), partyName: purchase.vendorName, category: 'Settlement Discount', referenceNo: purchase.billNo, notes: discount.reason, sourceId: purchase.id });
    }
  }

  for (const payment of supplierRecords) {
    add({ id: `supplier-payment:${payment.id}`, date: payment.date, direction: 'OUT', channel: channel(payment.paymentMode), mode: payment.paymentMode, amount: amount(payment.amount), partyName: payment.supplierName, category: 'Supplier Payment', referenceNo: payment.referenceNo || payment.billNo, notes: payment.notes, sourceId: payment.id });
    add({ id: `supplier-payment:${payment.id}:discount`, date: payment.date, direction: 'DISCOUNT_RECEIVED', channel: 'NON_CASH', mode: 'DISCOUNT', amount: amount(payment.settlementDiscount), partyName: payment.supplierName, category: 'Settlement Discount', referenceNo: payment.referenceNo || payment.billNo, notes: payment.notes, sourceId: payment.id });
  }

  for (const wage of wages.filter((record) => record.status === 'PAID' && active(record))) {
    add({ id: `wage:${wage.id}`, date: wage.date, direction: 'OUT', channel: channel(wage.paymentMode || 'CASH'), mode: wage.paymentMode || 'CASH', amount: amount(wage.amount), partyName: wage.workerName, category: wage.type === 'ADVANCE' ? 'Labour Advance' : 'Labour Wages', notes: wage.remarks, sourceId: wage.id });
  }
  for (const expense of expenses.filter(active)) {
    add({ id: `expense:${expense.id}`, date: expense.date, direction: 'OUT', channel: channel(expense.paymentMode), mode: expense.paymentMode, amount: amount(expense.amount), partyName: expense.paidTo || 'Factory Expense', category: expense.category, notes: expense.notes, sourceId: expense.id });
  }
  return result;
}

export function cashBankBalances(transactions: FinancialTransaction[]) {
  const totals = { cashIn: 0, cashOut: 0, bankIn: 0, bankOut: 0 };
  for (const transaction of transactions) {
    if (transaction.channel === 'CASH' && transaction.direction === 'IN') totals.cashIn += transaction.amount;
    if (transaction.channel === 'CASH' && transaction.direction === 'OUT') totals.cashOut += transaction.amount;
    if (transaction.channel === 'BANK' && transaction.direction === 'IN') totals.bankIn += transaction.amount;
    if (transaction.channel === 'BANK' && transaction.direction === 'OUT') totals.bankOut += transaction.amount;
  }
  return { ...totals, cashInHand: totals.cashIn - totals.cashOut, bankBalance: totals.bankIn - totals.bankOut };
}
