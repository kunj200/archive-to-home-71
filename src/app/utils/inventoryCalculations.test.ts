import { describe, expect, it } from 'vitest';
import {
  calculateMaterialStockValue,
  calculatePurchaseCostState,
} from './inventoryCalculations';

describe('inventory calculations', () => {
  it('values each available quantity at its own average purchase rate', () => {
    expect(calculateMaterialStockValue([
      { currentStock: 10, avgRate: 2.5 },
      { currentStock: 4, avgRate: 1.25 },
    ])).toBe(30);
  });

  it('returns zero stock value when there is no opening stock or purchase', () => {
    expect(calculateMaterialStockValue([
      { currentStock: 0, avgRate: 75 },
      { currentStock: 0, avgRate: 0 },
    ])).toBe(0);
  });

  it('does not revalue a genuine zero-cost opening balance at the incoming rate', () => {
    const result = calculatePurchaseCostState({
      currentStock: 10,
      currentAvgRate: 0,
      incomingQuantity: 10,
      incomingRate: 5,
    });

    expect(result).toEqual({ newStock: 20, updatedAvgRate: 2.5 });
  });

  it('carries quantity and cost forward when one bill repeats the same material', () => {
    const first = calculatePurchaseCostState({
      currentStock: 0,
      currentAvgRate: 2,
      incomingQuantity: 10,
      incomingRate: 2,
    });
    const second = calculatePurchaseCostState({
      currentStock: first.newStock,
      currentAvgRate: first.updatedAvgRate,
      incomingQuantity: 10,
      incomingRate: 4,
    });

    expect(second).toEqual({ newStock: 20, updatedAvgRate: 3 });
  });
});
