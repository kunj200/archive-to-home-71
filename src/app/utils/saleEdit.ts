import type { Customer, PaymentEntry, Product, Sale, SaleEditHistoryEntry, SaleItem } from '../types';

export interface SaleStockMovement {
  productId: string;
  productName: string;
  stockDelta: number;
  quantity: number;
  type: 'IN' | 'OUT';
  balanceAfter: number;
}

export interface CustomerLedgerAdjustment {
  customerId: string;
  totalBilled: number;
  totalPaid: number;
  balanceDue: number;
  totalDiscountsAllowed: number;
}

export interface SaleEditPlan {
  sale: Sale;
  stockMovements: SaleStockMovement[];
  customerAdjustments: CustomerLedgerAdjustment[];
}

const moneyEqual = (a: number, b: number) => Math.abs(a - b) < 0.000001;
const invoicePayable = (sale: Sale) => Number(sale.finalPayable ?? sale.totalAmount ?? 0);
const invoiceDiscount = (sale: Sale) => Number(sale.totalDiscount ?? sale.discount ?? 0);

function changedFields(before: Sale, after: Sale): SaleEditHistoryEntry['changes'] {
  const fields: Array<keyof Sale> = [
    'date', 'customerId', 'customerName', 'customerPhone', 'customerGstin', 'items',
    'subtotal', 'grossAmount', 'itemDiscountTotal', 'billDiscount', 'billDiscountType',
    'billDiscountPercent', 'totalDiscount', 'additionalCharges', 'additionalChargesNotes',
    'finalPayable', 'discount', 'taxPercent', 'taxAmount', 'totalAmount', 'amountPaid',
    'balanceDue', 'settlementDiscountTotal', 'paymentMode', 'paymentStatus',
    'paymentReference', 'notes',
  ];
  return fields.flatMap((field) => {
    const previous = before[field];
    const current = after[field];
    return JSON.stringify(previous ?? null) === JSON.stringify(current ?? null)
      ? []
      : [{ field, previous: previous ?? null, current: current ?? null }];
  });
}

function addCustomerAdjustment(
  adjustments: Map<string, CustomerLedgerAdjustment>,
  customerId: string,
  billed: number,
  paid: number,
  balance: number,
  discount: number,
) {
  const current = adjustments.get(customerId) || {
    customerId,
    totalBilled: 0,
    totalPaid: 0,
    balanceDue: 0,
    totalDiscountsAllowed: 0,
  };
  current.totalBilled += billed;
  current.totalPaid += paid;
  current.balanceDue += balance;
  current.totalDiscountsAllowed += discount;
  adjustments.set(customerId, current);
}

export function planSaleEdit(
  original: Sale,
  draft: Sale,
  products: readonly Pick<Product, 'id' | 'name' | 'currentStock'>[],
  customers: readonly Pick<Customer, 'id'>[],
  reason: string,
  editedAt: string,
): SaleEditPlan {
  const cleanReason = reason.trim();
  if (!cleanReason) throw new Error('Enter a reason for editing this invoice.');
  if (!draft.customerName?.trim()) throw new Error('Customer name is required.');
  if (!draft.items?.length) throw new Error('Keep at least one invoice item.');

  const payable = invoicePayable(draft);
  const paid = Number(draft.amountPaid) || 0;
  const settlement = Number(original.settlementDiscountTotal) || 0;
  if (!Number.isFinite(payable) || payable < 0) throw new Error('Invoice total must be zero or greater.');
  if (!Number.isFinite(paid) || paid < 0) throw new Error('Paid amount must be zero or greater.');
  if (paid + settlement > payable + 0.000001) {
    throw new Error('Paid amount plus settlement discount cannot exceed the edited invoice total.');
  }

  for (const item of draft.items) {
    if (!item.productId || !Number.isFinite(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.rate) || item.rate < 0) {
      throw new Error('Every invoice item needs a product, quantity above zero, and a valid rate.');
    }
    if (!Number.isFinite(item.itemDiscount || 0) || (item.itemDiscount || 0) < 0 || (item.itemDiscount || 0) > item.total) {
      throw new Error('An item discount must be between zero and that item amount.');
    }
  }

  const payments: PaymentEntry[] = (original.payments || []).map((payment) => ({ ...payment }));
  const paymentDifference = paid - (Number(original.amountPaid) || 0);
  if (!moneyEqual(paymentDifference, 0)) {
    payments.push({
      id: `${original.id}_payment_edit_${editedAt}`,
      date: editedAt.slice(0, 10),
      amount: paymentDifference,
      paymentMode: draft.paymentMode === 'CREDIT' || draft.paymentMode === 'SPLIT' ? 'OTHER' : draft.paymentMode,
      ...(draft.paymentReference ? { referenceNo: draft.paymentReference } : {}),
      notes: `Invoice edit payment adjustment: ${cleanReason}`,
      createdAt: editedAt,
    });
  }

  const balanceDue = Math.max(0, payable - paid - settlement);
  const withoutHistory = { ...draft };
  delete withoutHistory.editHistory;
  delete withoutHistory.updatedAt;
  const nextSale: Sale = {
    ...withoutHistory,
    id: original.id,
    userId: original.userId,
    invoiceNo: original.invoiceNo,
    createdAt: original.createdAt,
    amountPaid: paid,
    balanceDue,
    paymentStatus: balanceDue <= 0.000001 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID',
    payments,
    settlementDiscounts: (original.settlementDiscounts || []).map((discount) => ({ ...discount })),
    settlementDiscountTotal: settlement,
    updatedAt: editedAt,
    editHistory: [],
  };
  if (original.settlementDiscountTotal === undefined) delete nextSale.settlementDiscountTotal;
  const changes = changedFields(original, nextSale);
  if (!changes.length && moneyEqual(paymentDifference, 0)) {
    throw new Error('No invoice changes were detected.');
  }
  nextSale.editHistory = [
    ...(original.editHistory || []),
    { id: `${original.id}_edit_${editedAt}`, editedAt, reason: cleanReason, changes },
  ];

  const quantities = new Map<string, { oldQty: number; newQty: number; name: string }>();
  const addQuantities = (items: SaleItem[], key: 'oldQty' | 'newQty') => {
    for (const item of items || []) {
      const current = quantities.get(item.productId) || { oldQty: 0, newQty: 0, name: item.productName };
      current[key] += Number(item.quantity) || 0;
      if (key === 'newQty') current.name = item.productName;
      quantities.set(item.productId, current);
    }
  };
  addQuantities(original.items, 'oldQty');
  addQuantities(draft.items, 'newQty');

  const stockMovements: SaleStockMovement[] = [];
  for (const [productId, quantity] of quantities) {
    const product = products.find((candidate) => candidate.id === productId);
    if (!product) throw new Error(`Product not found: ${quantity.name}. Restore the product before editing this invoice.`);
    const balanceAfter = Number(product.currentStock) + quantity.oldQty - quantity.newQty;
    if (balanceAfter < -0.000001) {
      throw new Error(`Insufficient stock for ${product.name}: ${Math.abs(balanceAfter)} PCS short after reversing the original sale.`);
    }
    const dispatchIncrease = quantity.newQty - quantity.oldQty;
    if (!moneyEqual(dispatchIncrease, 0)) {
      stockMovements.push({
        productId,
        productName: quantity.name,
        stockDelta: -dispatchIncrease,
        quantity: Math.abs(dispatchIncrease),
        type: dispatchIncrease > 0 ? 'OUT' : 'IN',
        balanceAfter,
      });
    }
  }

  const adjustments = new Map<string, CustomerLedgerAdjustment>();
  if (original.customerId) {
    if (!customers.some((customer) => customer.id === original.customerId)) throw new Error('The original customer no longer exists.');
    addCustomerAdjustment(adjustments, original.customerId, -invoicePayable(original), -(Number(original.amountPaid) || 0), -(Number(original.balanceDue) || 0), -invoiceDiscount(original));
  }
  if (nextSale.customerId) {
    if (!customers.some((customer) => customer.id === nextSale.customerId)) throw new Error('The selected customer no longer exists.');
    addCustomerAdjustment(adjustments, nextSale.customerId, payable, paid, balanceDue, invoiceDiscount(nextSale));
  }

  return {
    sale: nextSale,
    stockMovements,
    customerAdjustments: [...adjustments.values()].filter((adjustment) =>
      !moneyEqual(adjustment.totalBilled, 0) || !moneyEqual(adjustment.totalPaid, 0) ||
      !moneyEqual(adjustment.balanceDue, 0) || !moneyEqual(adjustment.totalDiscountsAllowed, 0)),
  };
}
