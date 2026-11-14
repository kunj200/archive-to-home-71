export type DiscountType = 'FIXED' | 'PERCENTAGE';

export interface DiscountLineInput {
  quantity: number;
  rate: number;
  discountType?: DiscountType;
  /** ₹ amount when FIXED, percent when PERCENTAGE. */
  discountValue?: number;
}

/** Item discount in ₹, capped to the line amount. Percent discounts round to paise. */
export function calculateLineDiscount(line: DiscountLineInput): { amount: number; discount: number; lineTotal: number } {
  const amount = Math.round((line.quantity || 0) * (line.rate || 0) * 100) / 100;
  const value = Math.max(0, Number(line.discountValue) || 0);
  const raw = line.discountType === 'PERCENTAGE' ? Math.round(amount * value) / 100 : value;
  const discount = Math.min(amount, raw);
  return { amount, discount, lineTotal: Math.round((amount - discount) * 100) / 100 };
}

export interface PurchaseTotalsInput {
  lines: DiscountLineInput[];
  billDiscountType: DiscountType;
  billDiscountValue: number;
  taxPercent?: number;
  additionalCharges?: number;
  amountPaid?: number;
  settlementDiscountTotal?: number;
}

/** Same formula as the New Purchase Bill form (bill % applies after item discounts, rounded to ₹). */
export function calculatePurchaseTotals(input: PurchaseTotalsInput) {
  const lineResults = input.lines.map(calculateLineDiscount);
  const gross = lineResults.reduce((s, l) => s + l.amount, 0);
  const itemDiscountTotal = lineResults.reduce((s, l) => s + l.discount, 0);
  const afterItems = Math.max(0, gross - itemDiscountTotal);
  const billValue = Math.max(0, Number(input.billDiscountValue) || 0);
  const billDiscount = Math.min(
    afterItems,
    input.billDiscountType === 'PERCENTAGE' ? Math.round((afterItems * billValue) / 100) : billValue,
  );
  const totalDiscount = itemDiscountTotal + billDiscount;
  const subtotal = Math.max(0, gross - totalDiscount);
  const taxAmount = Math.round((subtotal * (input.taxPercent || 0)) / 100);
  const additionalCharges = Math.max(0, Number(input.additionalCharges) || 0);
  const finalPayable = Math.max(0, subtotal + additionalCharges + taxAmount);
  const amountPaid = Math.max(0, Number(input.amountPaid) || 0);
  const balanceDue = Math.max(0, finalPayable - amountPaid - (input.settlementDiscountTotal || 0));
  return { lineResults, gross, itemDiscountTotal, billDiscount, totalDiscount, subtotal, taxAmount, additionalCharges, finalPayable, amountPaid, balanceDue };
}
