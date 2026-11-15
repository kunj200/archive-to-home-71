import type { Customer, PaymentEntry, Product, Sale, SaleEditHistoryEntry, SaleItem, StockLedger } from '../types';

export interface SaleStockMovement {
  productId: string;
  productName: string;
  stockDelta: number;
  quantity: number;
  type: 'IN' | 'OUT';
  balanceAfter: number;
}

export interface SaleStockBreakdown {
  productId: string;
  productName: string;
  currentStock: number;
  ledgerQuantity: number;
  originalQuantity: number;
  availableAfterReversal: number;
  revisedQuantity: number;
  finalStock: number;
  netStockDelta: number;
  shortBy: number;
}

export interface SaleStockPlan {
  movements: SaleStockMovement[];
  breakdown: SaleStockBreakdown[];
  errors: string[];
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
  stockBreakdown: SaleStockBreakdown[];
  customerAdjustments: CustomerLedgerAdjustment[];
}

const moneyEqual = (a: number, b: number) => Math.abs(a - b) < 0.000001;
const invoicePayable = (sale: Sale) => Number(sale.finalPayable ?? sale.totalAmount ?? 0);
const invoiceDiscount = (sale: Sale) => Number(sale.totalDiscount ?? sale.discount ?? 0);
const formatQuantity = (value: number) => String(Number(value.toFixed(6)));

/** Only product/quantity changes may touch finished stock. Rates, dates and payment fields never do. */
export function hasSaleStockChanges(
  original: Pick<Sale, 'items'>,
  draft: Pick<Sale, 'items'>,
): boolean {
  const differences = new Map<string, number>();
  for (const item of original.items || []) {
    differences.set(item.productId, (differences.get(item.productId) || 0) + (Number(item.quantity) || 0));
  }
  for (const item of draft.items || []) {
    differences.set(item.productId, (differences.get(item.productId) || 0) - (Number(item.quantity) || 0));
  }
  return [...differences.values()].some((difference) => !moneyEqual(difference, 0));
}

export function planSaleStockEdit(
  original: Sale,
  draft: Pick<Sale, 'items'>,
  products: readonly Pick<Product, 'id' | 'name' | 'currentStock'>[],
  stockLedger: readonly Pick<StockLedger, 'itemType' | 'itemId' | 'type' | 'quantity' | 'saleId' | 'referenceNo'>[],
): SaleStockPlan {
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

  const invoiceLedger = stockLedger.filter((entry) =>
    entry.itemType === 'BOX' &&
    (entry.saleId === original.id || (!entry.saleId && entry.referenceNo === original.invoiceNo)));

  const movements: SaleStockMovement[] = [];
  const breakdown: SaleStockBreakdown[] = [];
  const errors: string[] = [];

  for (const [productId, quantity] of quantities) {
    const product = products.find((candidate) => candidate.id === productId);
    if (!product) {
      errors.push(`Product not found: ${quantity.name}. Restore the product before editing this invoice.`);
      continue;
    }

    const currentStock = Number(product.currentStock);
    if (!Number.isFinite(currentStock)) {
      errors.push(`Finished stock for ${product.name} is invalid. Correct the product stock before editing this invoice.`);
      continue;
    }

    const ledgerQuantity = invoiceLedger
      .filter((entry) => entry.itemId === productId)
      .reduce((sum, entry) => {
        const amount = Number(entry.quantity) || 0;
        return sum + (entry.type === 'OUT' ? amount : entry.type === 'IN' ? -amount : 0);
      }, 0);
    const availableAfterReversal = currentStock + quantity.oldQty;
    const finalStock = availableAfterReversal - quantity.newQty;
    const netStockDelta = quantity.oldQty - quantity.newQty;
    // A historical negative balance may be retained or improved, but an edit may never make it worse.
    const shortBy = Math.max(0, Math.min(0, currentStock) - finalStock);

    breakdown.push({
      productId,
      productName: quantity.name || product.name,
      currentStock,
      ledgerQuantity,
      originalQuantity: quantity.oldQty,
      availableAfterReversal,
      revisedQuantity: quantity.newQty,
      finalStock,
      netStockDelta,
      shortBy,
    });

    if (!moneyEqual(ledgerQuantity, quantity.oldQty)) {
      errors.push(
        `Stock ledger mismatch for ${product.name}: the invoice contains ${formatQuantity(quantity.oldQty)} PCS, ` +
        `but its linked ledger movements total ${formatQuantity(ledgerQuantity)} PCS outward. ` +
        'No changes were saved; reconcile this invoice ledger before editing.',
      );
      continue;
    }

    if (shortBy > 0.000001) {
      errors.push(
        `Insufficient finished stock for ${product.name}: actual stock ${formatQuantity(currentStock)} PCS, ` +
        `original sale ${formatQuantity(quantity.oldQty)} PCS, available after reversing the original sale ` +
        `${formatQuantity(availableAfterReversal)} PCS, revised sale ${formatQuantity(quantity.newQty)} PCS. ` +
        `The revision is ${formatQuantity(shortBy)} PCS short and would leave ${formatQuantity(finalStock)} PCS. No changes were saved.`,
      );
      continue;
    }

    if (!moneyEqual(netStockDelta, 0)) {
      movements.push({
        productId,
        productName: quantity.name || product.name,
        stockDelta: netStockDelta,
        quantity: Math.abs(netStockDelta),
        type: netStockDelta > 0 ? 'IN' : 'OUT',
        balanceAfter: finalStock,
      });
    }
  }

  return { movements, breakdown, errors };
}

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
  stockLedger: readonly Pick<StockLedger, 'itemType' | 'itemId' | 'type' | 'quantity' | 'saleId' | 'referenceNo'>[],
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

  const stockPlan: SaleStockPlan = hasSaleStockChanges(original, draft)
    ? planSaleStockEdit(original, draft, products, stockLedger)
    : { movements: [], breakdown: [], errors: [] };
  if (stockPlan.errors.length) throw new Error(stockPlan.errors.join(' '));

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
    stockMovements: stockPlan.movements,
    stockBreakdown: stockPlan.breakdown,
    customerAdjustments: [...adjustments.values()].filter((adjustment) =>
      !moneyEqual(adjustment.totalBilled, 0) || !moneyEqual(adjustment.totalPaid, 0) ||
      !moneyEqual(adjustment.balanceDue, 0) || !moneyEqual(adjustment.totalDiscountsAllowed, 0)),
  };
}
