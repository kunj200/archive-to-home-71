import type { Sale } from '../types';

export interface CustomerReceiptAllocation {
  sale: Sale;
  paidAmount: number;
  settlementDiscount: number;
}

export interface CustomerReceiptPlan {
  allocations: CustomerReceiptAllocation[];
  surplusPayment: number;
  surplusDiscount: number;
}

export function invoiceOutstanding(sale: Sale): number {
  const payable = sale.finalPayable ?? sale.totalAmount ?? 0;
  return Math.max(0, payable - (sale.amountPaid || 0) - (sale.settlementDiscountTotal || 0));
}

/**
 * Allocates a receipt to one selected invoice, or oldest-first across the customer's
 * outstanding invoices. Any genuine overpayment remains customer advance instead of
 * inflating an invoice's paid amount.
 */
export function planCustomerReceipt(
  sales: Sale[],
  customerId: string,
  amount: number,
  settlementDiscount: number,
  saleId?: string,
): CustomerReceiptPlan {
  const candidates = sales
    .filter((sale) => sale.customerId === customerId && (!saleId || sale.id === saleId))
    .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || '').localeCompare(b.createdAt || ''));

  if (saleId && candidates.length !== 1) {
    throw new Error('The selected invoice is unavailable or belongs to another customer.');
  }

  let remainingPayment = Math.max(0, Number(amount) || 0);
  let remainingDiscount = Math.max(0, Number(settlementDiscount) || 0);
  const allocations: CustomerReceiptAllocation[] = [];

  for (const sale of candidates) {
    let outstanding = invoiceOutstanding(sale);
    if (outstanding <= 0) continue;

    const paidAmount = Math.min(outstanding, remainingPayment);
    remainingPayment -= paidAmount;
    outstanding -= paidAmount;

    const discountAmount = Math.min(outstanding, remainingDiscount);
    remainingDiscount -= discountAmount;

    if (paidAmount > 0 || discountAmount > 0) {
      allocations.push({ sale, paidAmount, settlementDiscount: discountAmount });
    }
  }

  return {
    allocations,
    surplusPayment: remainingPayment,
    surplusDiscount: remainingDiscount,
  };
}
