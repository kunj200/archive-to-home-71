export interface StockValuationItem {
  currentStock?: number;
  avgRate?: number;
}

/** Raw-material carrying value: available quantity × weighted average purchase rate. */
export function calculateMaterialStockValue(items: StockValuationItem[]): number {
  return items.reduce(
    (total, item) => total + (item.currentStock || 0) * (item.avgRate || 0),
    0,
  );
}

interface PurchaseCostInput {
  currentStock: number;
  currentAvgRate: number;
  incomingQuantity: number;
  incomingRate: number;
  roundQuantityToThreeDecimals?: boolean;
}

/**
 * Advance one material's quantity and weighted average cost without changing
 * the existing two-decimal average-rate rounding policy.
 */
export function calculatePurchaseCostState({
  currentStock,
  currentAvgRate,
  incomingQuantity,
  incomingRate,
  roundQuantityToThreeDecimals = false,
}: PurchaseCostInput) {
  const rawNewStock = currentStock + incomingQuantity;
  const newStock = roundQuantityToThreeDecimals
    ? Math.round(rawNewStock * 1000) / 1000
    : rawNewStock;
  const currentValue = currentStock * currentAvgRate;
  const purchaseValue = incomingQuantity * incomingRate;
  const updatedAvgRate = newStock > 0
    ? Math.round(((currentValue + purchaseValue) / newStock) * 100) / 100
    : incomingRate;

  return { newStock, updatedAvgRate };
}
