import type { Customer, CustomerPayment, CustomerTransactionAudit, DiscountEntry, PaymentEntry, PaymentMethod, Sale } from '../types';
import { planCustomerReceipt } from './customerReceipts';

export type LedgerTarget = { type: 'INVOICE' | 'RECEIPT' | 'PAYMENT' | 'DISCOUNT'; id: string; saleId?: string };
export interface LedgerEditValues {
  date: string;
  saleId: string;
  amount: number;
  settlementDiscount: number;
  paymentMode: PaymentMethod;
  referenceNo: string;
  description: string;
  notes: string;
}
export interface CustomerLedgerRow {
  id: string; date: string; createdAt: string; type: 'INVOICE' | 'PAYMENT' | 'DISCOUNT';
  refNo: string; particulars: string; debit: number; credit: number; discount: number;
  mode?: string; notes?: string; runningBalance: number; target: LedgerTarget;
}
const money = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const active = (entry: { status?: string }) => entry.status !== 'REVERSED';
const payable = (sale: Sale) => sale.finalPayable ?? sale.totalAmount ?? 0;
const sum = (entries: Array<{ amount: number; status?: string }> | undefined, fallback = 0) =>
  money(entries ? entries.filter(active).reduce((total, entry) => total + entry.amount, 0) : fallback);

/** Only deterministic links are safe. Never guess ownership by date, amount or customer name. */
export function receiptForEntry(entry: PaymentEntry | DiscountEntry, sale: Sale, receipts: CustomerPayment[]) {
  return receipts.find((receipt) => receipt.customerId === sale.customerId && (
    entry.customerPaymentId === receipt.id || entry.id === `${receipt.id}_${sale.id}` ||
    entry.id === `${receipt.id}_discount_${sale.id}` ||
    (receipt.saleId === sale.id && entry.id === `${receipt.id}_payment`)
  ));
}

export function buildCustomerLedger(sales: Sale[], receipts: CustomerPayment[], customerId: string): CustomerLedgerRow[] {
  const rows: CustomerLedgerRow[] = [];
  for (const sale of sales.filter((s) => s.customerId === customerId)) {
    rows.push({ id: `inv_${sale.id}`, date: sale.date, createdAt: sale.createdAt, type: 'INVOICE',
      refNo: sale.invoiceNo, particulars: sale.ledgerDescription || `Sales Invoice: ${sale.items?.length || 1} Box Items`,
      debit: payable(sale), credit: 0, discount: 0, notes: sale.notes || '', runningBalance: 0,
      target: { type: 'INVOICE', id: sale.id } });
    const payments = sale.payments ?? (sale.amountPaid ? [{ id: `${sale.id}_legacy_payment`, amount: sale.amountPaid,
      date: sale.date, createdAt: sale.createdAt, paymentMode: sale.paymentMode === 'CREDIT' || sale.paymentMode === 'SPLIT' ? 'OTHER' as const : sale.paymentMode }] : []);
    for (const entry of payments.filter(active)) {
      if (receiptForEntry(entry, sale, receipts)) continue;
      rows.push({ id: `pay_${sale.id}_${entry.id}`, date: entry.date, createdAt: entry.createdAt, type: 'PAYMENT',
        refNo: entry.referenceNo || sale.invoiceNo, particulars: entry.description || `Payment Received for Inv #${sale.invoiceNo}`,
        debit: 0, credit: entry.amount, discount: 0, mode: entry.paymentMode, notes: entry.notes || '', runningBalance: 0,
        target: { type: 'PAYMENT', id: entry.id, saleId: sale.id } });
    }
    for (const entry of (sale.settlementDiscounts || []).filter(active)) {
      if (receiptForEntry(entry, sale, receipts)) continue;
      rows.push({ id: `disc_${sale.id}_${entry.id}`, date: entry.date, createdAt: entry.createdAt, type: 'DISCOUNT',
        refNo: sale.invoiceNo, particulars: entry.description || `Settlement Discount: ${entry.reason || ''}`,
        debit: 0, credit: 0, discount: entry.amount, notes: entry.notes || entry.reason || '', runningBalance: 0,
        target: { type: 'DISCOUNT', id: entry.id, saleId: sale.id } });
    }
  }
  for (const receipt of receipts.filter((r) => r.customerId === customerId && active(r))) {
    const linked = receipt.saleId ? sales.find((s) => s.id === receipt.saleId) : undefined;
    rows.push({ id: `receipt_${receipt.id}`, date: receipt.date, createdAt: receipt.createdAt,
      type: receipt.amount ? 'PAYMENT' : 'DISCOUNT', refNo: linked?.invoiceNo || receipt.referenceNo || 'Account receipt',
      particulars: receipt.description || (linked ? `Payment Received for Inv #${linked.invoiceNo}` : 'Customer Account Receipt'),
      debit: 0, credit: receipt.amount, discount: receipt.settlementDiscount || 0, mode: receipt.paymentMode,
      notes: receipt.notes || '', runningBalance: 0, target: { type: 'RECEIPT', id: receipt.id } });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  let balance = 0;
  for (const row of rows) { balance = money(balance + row.debit - row.credit - row.discount); row.runningBalance = balance; }
  // Preserve original-entry-first display; running balances are calculated in transaction date order.
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
}

export function recalculateCustomer(sales: Sale[], receipts: CustomerPayment[], customer: Customer): Partial<Customer> {
  const rows = buildCustomerLedger(sales, receipts, customer.id);
  const totalBilled = money(rows.reduce((n, row) => n + row.debit, 0));
  const totalPaid = money(rows.reduce((n, row) => n + row.credit, 0));
  const settlement = money(rows.reduce((n, row) => n + row.discount, 0));
  const billDiscount = money(sales.filter((s) => s.customerId === customer.id).reduce((n, s) => n + (s.totalDiscount ?? s.discount ?? 0), 0));
  const net = money(totalBilled - totalPaid - settlement);
  return { totalBilled, totalPaid, totalDiscountsAllowed: money(billDiscount + settlement), balanceDue: Math.max(0, net), advanceBalance: Math.max(0, -net) };
}

function recalculateSale(sale: Sale): Sale {
  const amountPaid = sum(sale.payments, sale.amountPaid);
  const settlementDiscountTotal = sum(sale.settlementDiscounts, sale.settlementDiscountTotal);
  if (amountPaid < 0 || settlementDiscountTotal < 0) throw new Error(`Invoice ${sale.invoiceNo} would have negative payment totals; review its payment adjustments first.`);
  const balanceDue = money(Math.max(0, payable(sale) - amountPaid - settlementDiscountTotal));
  return { ...sale, amountPaid, settlementDiscountTotal, balanceDue, paymentStatus: balanceDue === 0 ? 'PAID' : amountPaid > 0 ? 'PARTIAL' : 'UNPAID' };
}

function audit(previous: object, action: 'EDIT' | 'DELETE', reason: string, now: string, by: string): CustomerTransactionAudit {
  const snapshot = { ...previous } as Record<string, unknown>;
  delete snapshot['auditHistory']; delete snapshot['ledgerTransactionHistory']; delete snapshot['editHistory'];
  return { action, reason: reason.trim(), at: now, by, previous: snapshot };
}

export function planCustomerLedgerMutation(args: {
  target: LedgerTarget; values: LedgerEditValues; action: 'EDIT' | 'DELETE'; reason: string;
  sales: Sale[]; receipts: CustomerPayment[]; customer: Customer; now: string; by: string;
}) {
  const { target, values, action, customer, now, by } = args;
  if (!args.reason.trim()) throw new Error('Enter a reason for this correction.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date) || !Number.isFinite(Date.parse(values.date)) || new Date(values.date).toISOString().slice(0, 10) !== values.date) throw new Error('Enter a valid transaction date.');
  if (action === 'DELETE' && target.type === 'INVOICE') throw new Error('Invoice deletion is not enabled in the customer ledger.');
  if (![values.amount, values.settlementDiscount].every(Number.isFinite)) throw new Error('Enter valid amounts.');
  if (values.settlementDiscount < 0 || (target.type !== 'PAYMENT' && values.amount < 0)) throw new Error('Amounts cannot be negative.');
  if (!['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'OTHER'].includes(values.paymentMode)) throw new Error('Select a valid payment mode.');
  const sales = args.sales.map((s) => ({ ...s, ...(s.payments ? { payments: s.payments.map((p) => ({ ...p })) } : {}),
    ...(s.settlementDiscounts ? { settlementDiscounts: s.settlementDiscounts.map((d) => ({ ...d })) } : {}) }));
  const receipts = args.receipts.map((r) => ({ ...r }));
  let receipt: CustomerPayment | undefined;
  const changed = new Set<string>();
  const requireSale = (id: string | undefined) => {
    const sale = sales.find((s) => s.id === id && s.customerId === customer.id);
    if (!sale) throw new Error('Select an invoice belonging to this customer.');
    return sale;
  };
  const reference = values.referenceNo.trim().toLowerCase();
  if (action === 'EDIT' && target.type !== 'INVOICE' && reference) {
    const duplicateReceipt = receipts.some((r) => r.customerId === customer.id && active(r) &&
      !(target.type === 'RECEIPT' && r.id === target.id) && r.referenceNo?.trim().toLowerCase() === reference);
    const duplicatePayment = sales.filter((s) => s.customerId === customer.id).some((s) => (s.payments || []).some((p) =>
      active(p) && p.referenceNo?.trim().toLowerCase() === reference &&
      !(target.type === 'PAYMENT' && s.id === target.saleId && p.id === target.id) &&
      !(target.type === 'RECEIPT' && receiptForEntry(p, s, receipts)?.id === target.id)));
    if (duplicateReceipt || duplicatePayment) throw new Error('This payment reference already exists for the customer.');
  }
  if (target.type === 'INVOICE') {
    const sale = requireSale(target.id);
    sale.ledgerTransactionHistory = [...(sale.ledgerTransactionHistory || []), audit(sale, action, args.reason, now, by)];
    sale.date = values.date; sale.ledgerDescription = values.description.trim(); sale.notes = values.notes.trim();
    sale.updatedAt = now; changed.add(sale.id);
  } else if (target.type === 'RECEIPT') {
    receipt = receipts.find((r) => r.id === target.id && r.customerId === customer.id);
    if (!receipt || !active(receipt)) throw new Error('This receipt is unavailable or already deleted.');
    if (values.referenceNo.trim() && receipts.some((r) => r.id !== receipt?.id && r.customerId === customer.id && active(r) && r.referenceNo?.trim().toLowerCase() === values.referenceNo.trim().toLowerCase())) throw new Error('This payment reference already exists for the customer.');
    const original = { ...receipt };
    const oldPayments = new Map<string, PaymentEntry>();
    const oldDiscounts = new Map<string, DiscountEntry>();
    for (const sale of sales.filter((s) => s.customerId === customer.id)) {
      for (const p of sale.payments || []) if (active(p) && receiptForEntry(p, sale, args.receipts)?.id === receipt.id) {
        oldPayments.set(sale.id, { ...p }); p.status = 'REVERSED'; p.amount = 0; changed.add(sale.id);
      }
      for (const d of sale.settlementDiscounts || []) if (active(d) && receiptForEntry(d, sale, args.receipts)?.id === receipt.id) {
        oldDiscounts.set(sale.id, { ...d }); d.status = 'REVERSED'; d.amount = 0; changed.add(sale.id);
      }
      if (changed.has(sale.id)) Object.assign(sale, recalculateSale(sale));
    }
    const amount = money(values.amount), discount = money(values.settlementDiscount);
    receipt.auditHistory = [...(receipt.auditHistory || []), audit(original, action, args.reason, now, by)];
    receipt.updatedAt = now;
    if (action === 'DELETE') { receipt.status = 'REVERSED'; }
    else {
      if (amount + discount <= 0) throw new Error('Enter a payment or discount greater than zero.');
      const selectedId = values.saleId || undefined;
      if (selectedId) requireSale(selectedId);
      Object.assign(receipt, { amount, settlementDiscount: discount, date: values.date, paymentMode: values.paymentMode,
        referenceNo: values.referenceNo.trim(), description: values.description.trim(), notes: values.notes.trim(), status: 'ACTIVE',
        saleId: selectedId || '', invoiceNo: selectedId ? requireSale(selectedId).invoiceNo : '' });
      const sameAllocation = selectedId === (original.saleId || undefined) && amount === money(original.amount) && discount === money(original.settlementDiscount || 0);
      const allocations = sameAllocation && (oldPayments.size || oldDiscounts.size)
        ? sales.filter((s) => oldPayments.has(s.id) || oldDiscounts.has(s.id)).map((sale) => ({ sale, paidAmount: oldPayments.get(sale.id)?.amount || 0, settlementDiscount: oldDiscounts.get(sale.id)?.amount || 0 }))
        : planCustomerReceipt(sales, customer.id, amount, discount, selectedId).allocations;
      for (const allocation of allocations) {
        const sale = allocation.sale;
        if (allocation.paidAmount > 0) {
          const previous = oldPayments.get(sale.id);
          const entry: PaymentEntry = { ...previous, id: previous?.id || `${receipt.id}_${sale.id}`, customerPaymentId: receipt.id,
            date: values.date, amount: money(allocation.paidAmount), paymentMode: values.paymentMode, referenceNo: values.referenceNo.trim(),
            notes: values.notes.trim(), description: values.description.trim(), status: 'ACTIVE', createdAt: previous?.createdAt || original.createdAt };
          sale.payments = [...(sale.payments || []).filter((p) => p.id !== entry.id), entry];
        }
        if (allocation.settlementDiscount > 0) {
          const previous = oldDiscounts.get(sale.id);
          const entry: DiscountEntry = { ...previous, id: previous?.id || `${receipt.id}_discount_${sale.id}`, customerPaymentId: receipt.id,
            date: values.date, amount: money(allocation.settlementDiscount), reason: values.description.trim(), notes: values.notes.trim(),
            status: 'ACTIVE', discountType: 'FIXED', stage: 'SETTLEMENT', createdAt: previous?.createdAt || original.createdAt };
          sale.settlementDiscounts = [...(sale.settlementDiscounts || []).filter((d) => d.id !== entry.id), entry];
        }
        changed.add(sale.id);
      }
    }
    for (const sale of sales.filter((s) => changed.has(s.id))) {
      sale.ledgerTransactionHistory = [...(sale.ledgerTransactionHistory || []), audit(args.sales.find((s) => s.id === sale.id) || sale, action, args.reason, now, by)];
      Object.assign(sale, recalculateSale(sale), { updatedAt: now });
    }
  } else {
    const source = requireSale(target.saleId);
    if (target.type === 'PAYMENT' && !source.payments) source.payments = [{ id: `${source.id}_legacy_payment`, date: source.date,
      amount: source.amountPaid, paymentMode: values.paymentMode, createdAt: source.createdAt }];
    const list = target.type === 'PAYMENT' ? source.payments || [] : source.settlementDiscounts || [];
    const entry = list.find((p) => p.id === target.id);
    if (!entry || !active(entry)) throw new Error('This transaction is unavailable or already deleted.');
    if (receiptForEntry(entry, source, receipts)) throw new Error('Edit the original account receipt instead of its invoice allocation.');
    if (target.type === 'PAYMENT' && Math.sign(values.amount) !== Math.sign(entry.amount) && action !== 'DELETE') throw new Error('A payment correction cannot change a receipt into a reversal or vice versa.');
    entry.auditHistory = [...(entry.auditHistory || []), audit(entry, action, args.reason, now, by)];
    entry.updatedAt = now;
    const destination = values.saleId ? requireSale(values.saleId) : source;
    if (action === 'DELETE') { entry.status = 'REVERSED'; entry.amount = 0; }
    else {
      entry.date = values.date; entry.description = values.description.trim(); entry.notes = values.notes.trim();
      if (target.type === 'PAYMENT') Object.assign(entry, { amount: money(values.amount), paymentMode: values.paymentMode, referenceNo: values.referenceNo.trim() });
      else Object.assign(entry, { amount: money(values.settlementDiscount), reason: values.description.trim() });
      if (destination.id !== source.id) {
        if (target.type === 'PAYMENT') { source.payments = (source.payments || []).filter((p) => p.id !== entry.id); destination.payments = [...(destination.payments || []), entry as PaymentEntry]; }
        else { source.settlementDiscounts = (source.settlementDiscounts || []).filter((d) => d.id !== entry.id); destination.settlementDiscounts = [...(destination.settlementDiscounts || []), entry as DiscountEntry]; }
      }
    }
    for (const sale of [source, ...(destination.id !== source.id ? [destination] : [])]) {
      sale.ledgerTransactionHistory = [...(sale.ledgerTransactionHistory || []), audit(args.sales.find((s) => s.id === sale.id) || sale, action, args.reason, now, by)];
      Object.assign(sale, recalculateSale(sale), { updatedAt: now }); changed.add(sale.id);
    }
  }
  return { sales: sales.filter((s) => changed.has(s.id)), receipt, customer: { ...recalculateCustomer(sales, receipts, customer), updatedAt: now } };
}