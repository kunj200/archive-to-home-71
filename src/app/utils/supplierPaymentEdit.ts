import type {
  DiscountEntry,
  PaymentEntry,
  PaymentMethod,
  Purchase,
  Supplier,
  SupplierPayment,
  SupplierPaymentAudit,
} from '../types';

export interface SupplierPaymentEditValues {
  amount: number;
  paymentMode: PaymentMethod;
  date: string;
  referenceNo?: string | undefined;
  notes?: string | undefined;
  settlementDiscount?: number | undefined;
  settlementReason?: string | undefined;
  purchaseId?: string | null | undefined;
  preserveExistingAllocations?: boolean | undefined;
}

export interface SupplierPaymentEditPlan {
  payment: SupplierPayment;
  supplier: Partial<Supplier>;
  purchases: Array<{ id: string; data: Partial<Purchase> }>;
}

type Allocation = NonNullable<SupplierPayment['allocatedBills']>[number];

const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const sameMoney = (a: number, b: number) => Math.abs(a - b) < 0.005;
const payableOf = (purchase: Purchase) => purchase.finalPayable ?? purchase.totalAmount ?? 0;

function recalculateBill(purchase: Purchase): Partial<Purchase> {
  const amountPaid = money(purchase.amountPaid || 0);
  const settlementDiscountTotal = money(purchase.settlementDiscountTotal || 0);
  if (amountPaid < 0 || settlementDiscountTotal < 0) {
    throw new Error(`Bill ${purchase.billNo || purchase.id} has inconsistent payment totals.`);
  }
  const balanceDue = money(Math.max(0, payableOf(purchase) - amountPaid - settlementDiscountTotal));
  return {
    amountPaid,
    settlementDiscountTotal,
    balanceDue,
    paymentStatus: balanceDue <= 0 ? 'PAID' : amountPaid > 0 || settlementDiscountTotal > 0 ? 'PARTIAL' : 'CREDIT',
  };
}

function matchingPaymentIndex(purchase: Purchase, payment: SupplierPayment, amount: number) {
  const entries = purchase.payments || [];
  const linked = entries.findIndex(
    (entry) => entry.supplierPaymentId === payment.id && sameMoney(entry.amount || 0, amount),
  );
  if (linked >= 0) return linked;
  const exact = entries.findIndex(
    (entry) =>
      entry.date === payment.date &&
      sameMoney(entry.amount || 0, amount) &&
      (entry.referenceNo || '') === (payment.referenceNo || '') &&
      entry.paymentMode === payment.paymentMode,
  );
  if (exact >= 0) return exact;
  return entries.findIndex((entry) => entry.date === payment.date && sameMoney(entry.amount || 0, amount));
}

function matchingDiscountIndex(purchase: Purchase, payment: SupplierPayment, amount: number) {
  const entries = purchase.settlementDiscounts || [];
  const linked = entries.findIndex(
    (entry) => entry.supplierPaymentId === payment.id && sameMoney(entry.amount || 0, amount),
  );
  if (linked >= 0) return linked;
  const exact = entries.findIndex(
    (entry) => entry.date === payment.date && sameMoney(entry.amount || 0, amount),
  );
  return exact;
}

function belongsToSupplier(purchase: Purchase, supplier: Supplier) {
  return purchase.supplierId === supplier.id ||
    Boolean(purchase.vendorName && purchase.vendorName.toLowerCase().includes(supplier.name.toLowerCase()));
}

/**
 * Reverses the original bill allocations and reapplies the edited payment in memory.
 * DataContext commits the returned changes with exact preconditions in one atomic batch.
 */
export function planSupplierPaymentEdit(args: {
  existing: SupplierPayment;
  updatedData: SupplierPaymentEditValues;
  correctionReason: string;
  now: string;
  editedBy?: string;
  supplier: Supplier;
  purchases: Purchase[];
  supplierPayments: SupplierPayment[];
}): SupplierPaymentEditPlan {
  const { existing, updatedData, supplier, purchases, supplierPayments, now } = args;
  if (existing.status === 'REVERSED') throw new Error('A reversed payment cannot be edited.');
  if (existing.supplierId !== supplier.id) throw new Error('The payment does not belong to this supplier.');

  const newAmount = money(Number(updatedData.amount));
  const newDiscount = money(Number(updatedData.settlementDiscount || 0));
  if (!Number.isFinite(newAmount) || newAmount <= 0) throw new Error('Payment amount must be greater than zero.');
  if (!Number.isFinite(newDiscount) || newDiscount < 0) throw new Error('Settlement discount cannot be negative.');
  if (!updatedData.date) throw new Error('Payment date is required.');

  const oldAmount = money(existing.amount || 0);
  const oldDiscount = money(existing.settlementDiscount || 0);
  const oldAllocations: Allocation[] = existing.allocatedBills?.length
    ? existing.allocatedBills.map((allocation) => ({
        ...allocation,
        allocatedAmount: money(allocation.allocatedAmount || 0),
        settlementDiscount: money(allocation.settlementDiscount || 0),
      }))
    : existing.purchaseId
      ? [{
          purchaseId: existing.purchaseId,
          ...(existing.billNo ? { billNo: existing.billNo } : {}),
          allocatedAmount: oldAmount,
          settlementDiscount: oldDiscount,
        }]
      : [];
  const preserve = Boolean(updatedData.preserveExistingAllocations);
  if (preserve && oldAllocations.length === 0) {
    throw new Error('There are no existing bill allocations to preserve.');
  }
  if (preserve && oldAllocations.length > 1 &&
      (!sameMoney(newAmount, oldAmount) || !sameMoney(newDiscount, oldDiscount))) {
    throw new Error('Choose one linked purchase bill before changing a multi-bill payment amount.');
  }
  if (!preserve && updatedData.purchaseId) {
    const target = purchases.find((purchase) => purchase.id === updatedData.purchaseId);
    if (!target || !belongsToSupplier(target, supplier)) {
      throw new Error('Select a purchase bill belonging to this supplier.');
    }
  }

  const working = new Map<string, Purchase>();
  const changed = new Set<string>();
  const touch = (id: string) => {
    if (!working.has(id)) {
      const original = purchases.find((purchase) => purchase.id === id);
      if (!original) throw new Error(`Linked purchase bill ${id} was not found. No changes were saved.`);
      working.set(id, {
        ...original,
        payments: (original.payments || []).map((entry) => ({ ...entry })),
        settlementDiscounts: (original.settlementDiscounts || []).map((entry) => ({ ...entry })),
      });
    }
    changed.add(id);
    return working.get(id)!;
  };

  const removedPayments = new Map<string, PaymentEntry[]>();
  const removedDiscounts = new Map<string, DiscountEntry[]>();

  // Remove each original allocation once. Matching by stable payment ID is preferred;
  // date/amount/reference/mode supports legacy records written before IDs were linked.
  for (const allocation of oldAllocations) {
    const purchase = touch(allocation.purchaseId);
    if (allocation.allocatedAmount > 0) {
      const index = matchingPaymentIndex(purchase, existing, allocation.allocatedAmount);
      if (index < 0) {
        throw new Error(`Original payment was not found in bill ${purchase.billNo || purchase.id}. No changes were saved.`);
      }
      const entry = purchase.payments![index]!;
      purchase.payments!.splice(index, 1);
      const list = removedPayments.get(purchase.id) || [];
      list.push(entry);
      removedPayments.set(purchase.id, list);
      purchase.amountPaid = money((purchase.amountPaid || 0) - allocation.allocatedAmount);
    }
    if ((allocation.settlementDiscount || 0) > 0) {
      const index = matchingDiscountIndex(purchase, existing, allocation.settlementDiscount!);
      if (index < 0) {
        throw new Error(`Original settlement discount was not found in bill ${purchase.billNo || purchase.id}. No changes were saved.`);
      }
      const entry = purchase.settlementDiscounts![index]!;
      purchase.settlementDiscounts!.splice(index, 1);
      const list = removedDiscounts.get(purchase.id) || [];
      list.push(entry);
      removedDiscounts.set(purchase.id, list);
      purchase.settlementDiscountTotal = money((purchase.settlementDiscountTotal || 0) - allocation.settlementDiscount!);
    }
  }

  let newAllocations: Allocation[] = [];
  if (preserve) {
    newAllocations = oldAllocations.map((allocation) => {
      const resolvedBillNo = purchases.find((purchase) => purchase.id === allocation.purchaseId)?.billNo || allocation.billNo;
      return {
        ...allocation,
        allocatedAmount: oldAllocations.length === 1 ? newAmount : allocation.allocatedAmount,
        settlementDiscount: oldAllocations.length === 1 ? newDiscount : allocation.settlementDiscount || 0,
        ...(resolvedBillNo ? { billNo: resolvedBillNo } : {}),
      };
    });
  } else if (updatedData.purchaseId) {
    const target = purchases.find((purchase) => purchase.id === updatedData.purchaseId)!;
    newAllocations = [{
      purchaseId: target.id,
      ...(target.billNo ? { billNo: target.billNo } : {}),
      allocatedAmount: newAmount,
      settlementDiscount: newDiscount,
    }];
  }

  for (const allocation of newAllocations) {
    const purchase = touch(allocation.purchaseId);
    if (allocation.allocatedAmount > 0) {
      const reusable = removedPayments.get(purchase.id)?.shift();
      const entry: PaymentEntry = {
        ...(reusable || {}),
        id: reusable?.id || `supplier_payment_${existing.id}_${purchase.id}`,
        supplierPaymentId: existing.id,
        date: updatedData.date,
        amount: allocation.allocatedAmount,
        paymentMode: updatedData.paymentMode,
        referenceNo: updatedData.referenceNo || '',
        notes: updatedData.notes || '',
        createdAt: reusable?.createdAt || existing.createdAt || now,
      };
      purchase.payments = [...(purchase.payments || []), entry];
      purchase.amountPaid = money((purchase.amountPaid || 0) + allocation.allocatedAmount);
    }
    if ((allocation.settlementDiscount || 0) > 0) {
      const reusable = removedDiscounts.get(purchase.id)?.shift();
      const entry: DiscountEntry = {
        ...(reusable || {}),
        id: reusable?.id || `supplier_payment_discount_${existing.id}_${purchase.id}`,
        supplierPaymentId: existing.id,
        date: updatedData.date,
        amount: allocation.settlementDiscount!,
        discountType: 'FIXED',
        reason: updatedData.settlementReason || reusable?.reason || 'Payment edit correction',
        stage: 'SETTLEMENT',
        createdAt: reusable?.createdAt || existing.createdAt || now,
      };
      purchase.settlementDiscounts = [...(purchase.settlementDiscounts || []), entry];
      purchase.settlementDiscountTotal = money((purchase.settlementDiscountTotal || 0) + allocation.settlementDiscount!);
    }
  }

  const newPrimaryPurchaseId = preserve ? existing.purchaseId : updatedData.purchaseId || undefined;
  const auditEntry: SupplierPaymentAudit = {
    action: 'CORRECTION',
    timestamp: now,
    previousAmount: oldAmount,
    newAmount,
    previousMode: existing.paymentMode,
    newMode: updatedData.paymentMode,
    previousDate: existing.date,
    newDate: updatedData.date,
    previousReferenceNo: existing.referenceNo || '',
    newReferenceNo: updatedData.referenceNo || '',
    ...(existing.purchaseId ? { previousPurchaseId: existing.purchaseId } : {}),
    ...(newPrimaryPurchaseId ? { newPurchaseId: newPrimaryPurchaseId } : {}),
    previousNotes: existing.notes || '',
    newNotes: updatedData.notes || '',
    reason: args.correctionReason.trim() || 'Payment details corrected',
    editedBy: args.editedBy || 'unknown',
  };

  const payment: SupplierPayment = {
    ...existing,
    amount: newAmount,
    settlementDiscount: newDiscount,
    date: updatedData.date,
    paymentMode: updatedData.paymentMode,
    referenceNo: updatedData.referenceNo || '',
    notes: updatedData.notes || '',
    isAdvance: preserve ? Boolean(existing.isAdvance) : updatedData.purchaseId ? false : Boolean(existing.isAdvance),
    status: 'CORRECTED',
    createdAt: existing.createdAt,
    updatedAt: now,
    auditTrail: [...(existing.auditTrail || []), auditEntry],
  };
  delete payment.purchaseId;
  delete payment.billNo;
  delete payment.allocatedBills;
  if (preserve) {
    if (existing.purchaseId) payment.purchaseId = existing.purchaseId;
    if (existing.billNo) payment.billNo = existing.billNo;
    if (existing.allocatedBills) payment.allocatedBills = newAllocations;
  } else if (updatedData.purchaseId) {
    payment.purchaseId = updatedData.purchaseId;
    const targetBillNo = purchases.find((purchase) => purchase.id === updatedData.purchaseId)?.billNo;
    if (targetBillNo) payment.billNo = targetBillNo;
  }

  // Recalculate the supplier from the revised bills and active payments. Embedded
  // bill payments are counted through amountPaid, never a second time as ledger payments.
  const revisedPurchases = purchases.map((purchase) => working.get(purchase.id) || purchase);
  const supplierBills = revisedPurchases.filter((purchase) => belongsToSupplier(purchase, supplier));
  const billPayable = money(supplierBills.reduce((sum, purchase) => sum + payableOf(purchase), 0));
  const billPaid = money(supplierBills.reduce((sum, purchase) => sum + (purchase.amountPaid || 0), 0));
  const billDiscounts = money(supplierBills.reduce((sum, purchase) => sum + (purchase.settlementDiscountTotal || 0), 0));
  const revisedPayments = supplierPayments.map((candidate) => candidate.id === existing.id ? payment : candidate);
  let generalPaid = 0;
  let generalDiscounts = 0;
  let explicitAdvances = 0;
  for (const candidate of revisedPayments) {
    if (candidate.status === 'REVERSED' || candidate.supplierId !== supplier.id) continue;
    if (candidate.isAdvance) {
      explicitAdvances += candidate.amount || 0;
    } else if (!candidate.purchaseId && !(candidate.allocatedBills && candidate.allocatedBills.length > 0)) {
      generalPaid += candidate.amount || 0;
      generalDiscounts += candidate.settlementDiscount || 0;
    }
  }
  generalPaid = money(generalPaid);
  generalDiscounts = money(generalDiscounts);
  explicitAdvances = money(explicitAdvances);
  const netDue = money((supplier.openingBalance || 0) + billPayable - billPaid - billDiscounts - generalPaid - generalDiscounts);

  const purchaseUpdates = [...changed].map((id) => {
    const purchase = working.get(id)!;
    return {
      id,
      data: {
        ...recalculateBill(purchase),
        payments: purchase.payments || [],
        settlementDiscounts: purchase.settlementDiscounts || [],
        updatedAt: now,
      },
    };
  });

  return {
    payment,
    purchases: purchaseUpdates,
    supplier: {
      totalPaid: money(billPaid + generalPaid + explicitAdvances),
      totalDiscountsReceived: money((supplier.totalDiscountsReceived || 0) + newDiscount - oldDiscount),
      balanceDue: money(Math.max(0, netDue)),
      advanceBalance: money(explicitAdvances + Math.max(0, -netDue)),
      updatedAt: now,
    },
  };
}

/**
 * Soft-deletes the source payment so its complete audit trail remains available.
 * The payment disappears from the active statement, while every linked bill is
 * reversed once and supplier summaries are rebuilt from the remaining records.
 */
export function planSupplierPaymentDelete(args: {
  existing: SupplierPayment;
  reason: string;
  now: string;
  deletedBy?: string;
  supplier: Supplier;
  purchases: Purchase[];
  supplierPayments: SupplierPayment[];
}): SupplierPaymentEditPlan {
  const { existing, supplier, purchases, supplierPayments, now } = args;
  if (existing.status === 'REVERSED') throw new Error('This payment has already been deleted or reversed.');
  if (existing.supplierId !== supplier.id) throw new Error('The payment does not belong to this supplier.');

  const oldAmount = money(existing.amount || 0);
  const oldDiscount = money(existing.settlementDiscount || 0);
  const oldAllocations: Allocation[] = existing.allocatedBills?.length
    ? existing.allocatedBills.map((allocation) => ({
        ...allocation,
        allocatedAmount: money(allocation.allocatedAmount || 0),
        settlementDiscount: money(allocation.settlementDiscount || 0),
      }))
    : existing.purchaseId
      ? [{
          purchaseId: existing.purchaseId,
          ...(existing.billNo ? { billNo: existing.billNo } : {}),
          allocatedAmount: oldAmount,
          settlementDiscount: oldDiscount,
        }]
      : [];

  const working = new Map<string, Purchase>();
  const changed = new Set<string>();
  const touch = (id: string) => {
    if (!working.has(id)) {
      const original = purchases.find((purchase) => purchase.id === id);
      if (!original) throw new Error(`Linked purchase bill ${id} was not found. No changes were saved.`);
      working.set(id, {
        ...original,
        payments: (original.payments || []).map((entry) => ({ ...entry })),
        settlementDiscounts: (original.settlementDiscounts || []).map((entry) => ({ ...entry })),
      });
    }
    changed.add(id);
    return working.get(id)!;
  };

  for (const allocation of oldAllocations) {
    const purchase = touch(allocation.purchaseId);
    if (allocation.allocatedAmount > 0) {
      const index = matchingPaymentIndex(purchase, existing, allocation.allocatedAmount);
      if (index < 0) {
        throw new Error(`Original payment was not found in bill ${purchase.billNo || purchase.id}. No changes were saved.`);
      }
      purchase.payments!.splice(index, 1);
      purchase.amountPaid = money((purchase.amountPaid || 0) - allocation.allocatedAmount);
    }
    if ((allocation.settlementDiscount || 0) > 0) {
      const index = matchingDiscountIndex(purchase, existing, allocation.settlementDiscount!);
      if (index < 0) {
        throw new Error(`Original settlement discount was not found in bill ${purchase.billNo || purchase.id}. No changes were saved.`);
      }
      purchase.settlementDiscounts!.splice(index, 1);
      purchase.settlementDiscountTotal = money((purchase.settlementDiscountTotal || 0) - allocation.settlementDiscount!);
    }
  }

  const auditEntry: SupplierPaymentAudit = {
    action: 'DELETION',
    timestamp: now,
    previousAmount: oldAmount,
    newAmount: 0,
    previousMode: existing.paymentMode,
    newMode: 'DELETED',
    previousDate: existing.date,
    previousReferenceNo: existing.referenceNo || '',
    ...(existing.purchaseId ? { previousPurchaseId: existing.purchaseId } : {}),
    previousNotes: existing.notes || '',
    reason: args.reason.trim() || 'Payment deleted by authorized user',
    editedBy: args.deletedBy || 'unknown',
  };
  const payment: SupplierPayment = {
    ...existing,
    status: 'REVERSED',
    createdAt: existing.createdAt,
    updatedAt: now,
    auditTrail: [...(existing.auditTrail || []), auditEntry],
  };

  const revisedPurchases = purchases.map((purchase) => working.get(purchase.id) || purchase);
  const supplierBills = revisedPurchases.filter((purchase) => belongsToSupplier(purchase, supplier));
  const billPayable = money(supplierBills.reduce((sum, purchase) => sum + payableOf(purchase), 0));
  const billPaid = money(supplierBills.reduce((sum, purchase) => sum + (purchase.amountPaid || 0), 0));
  const billDiscounts = money(supplierBills.reduce((sum, purchase) => sum + (purchase.settlementDiscountTotal || 0), 0));
  const remainingPayments = supplierPayments.filter((candidate) => candidate.id !== existing.id);
  let generalPaid = 0;
  let generalDiscounts = 0;
  let explicitAdvances = 0;
  for (const candidate of remainingPayments) {
    if (candidate.status === 'REVERSED' || candidate.supplierId !== supplier.id) continue;
    if (candidate.isAdvance) {
      explicitAdvances += candidate.amount || 0;
    } else if (!candidate.purchaseId && !(candidate.allocatedBills && candidate.allocatedBills.length > 0)) {
      generalPaid += candidate.amount || 0;
      generalDiscounts += candidate.settlementDiscount || 0;
    }
  }
  generalPaid = money(generalPaid);
  generalDiscounts = money(generalDiscounts);
  explicitAdvances = money(explicitAdvances);
  const netDue = money((supplier.openingBalance || 0) + billPayable - billPaid - billDiscounts - generalPaid - generalDiscounts);

  return {
    payment,
    purchases: [...changed].map((id) => {
      const purchase = working.get(id)!;
      return {
        id,
        data: {
          ...recalculateBill(purchase),
          payments: purchase.payments || [],
          settlementDiscounts: purchase.settlementDiscounts || [],
          updatedAt: now,
        },
      };
    }),
    supplier: {
      totalPaid: money(billPaid + generalPaid + explicitAdvances),
      totalDiscountsReceived: money(Math.max(0, (supplier.totalDiscountsReceived || 0) - oldDiscount)),
      balanceDue: money(Math.max(0, netDue)),
      advanceBalance: money(explicitAdvances + Math.max(0, -netDue)),
      updatedAt: now,
    },
  };
}
