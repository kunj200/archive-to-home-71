import { describe, expect, it } from 'vitest';
import { calculateProductionLabour, configuredProductLabourRate, resolveProductionLabourRate } from './productionLabour';

const product = { id: 'product-a', name: 'Product A' } as any;
const bom = (labourCostPerUnit: number) => ({ id: 'bom-a', productId: product.id, labourCostPerUnit }) as any;

describe('product-based production labour', () => {
  it('earns ₹1,000 for 1,000 boxes at ₹1 per box', () => {
    expect(calculateProductionLabour(configuredProductLabourRate(product, bom(1)), 1000)).toBe(1000);
  });

  it('earns ₹500 for 1,000 boxes at ₹0.50 per box', () => {
    expect(calculateProductionLabour(configuredProductLabourRate(product, bom(0.5)), 1000)).toBe(500);
  });

  it('keeps a trading product at exactly ₹0 labour without adding a worker rate', () => {
    expect(configuredProductLabourRate(product, bom(0))).toBe(0);
    expect(calculateProductionLabour(0, 1000)).toBe(0);
  });

  it('uses zero rather than a hardcoded manufacturing rate when no labour is configured', () => {
    expect(configuredProductLabourRate(product, undefined)).toBe(0);
  });

  it('stores and reuses the historical rate after the BOM rate changes', () => {
    const batch = { productId: product.id, quantityProduced: 1000, labourRatePerUnit: 0.5, totalLabourCost: 500 } as any;
    expect(resolveProductionLabourRate(product, bom(9), batch)).toBe(0.5);
    expect(calculateProductionLabour(resolveProductionLabourRate(product, bom(9), batch), 1000)).toBe(500);
  });

  it('derives a legacy batch rate from its saved total, including zero', () => {
    const paidBatch = { productId: product.id, quantityProduced: 1000, totalLabourCost: 1000 } as any;
    const zeroBatch = { productId: product.id, quantityProduced: 1000, totalLabourCost: 0 } as any;
    expect(resolveProductionLabourRate(product, bom(9), paidBatch)).toBe(1);
    expect(resolveProductionLabourRate(product, bom(9), zeroBatch)).toBe(0);
  });

  it('adopts the newly selected product rate only when the batch product changes', () => {
    const batch = { productId: 'old-product', quantityProduced: 1000, labourRatePerUnit: 1, totalLabourCost: 1000 } as any;
    expect(resolveProductionLabourRate(product, bom(0.5), batch)).toBe(0.5);
  });
});
