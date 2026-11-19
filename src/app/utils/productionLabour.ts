import { BOM, Product, ProductionBatch } from '../types';
import { fixedManufacturingLabourRate } from './productSourcing';

type LabourProduct = Product & { labourCostPerUnit?: number };

const validRate = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** The product/BOM setting is the only configured production labour rate. Zero is valid. */
export function configuredProductLabourRate(product?: LabourProduct, bom?: BOM): number {
  const fixed = fixedManufacturingLabourRate(product, bom);
  if (fixed !== null) return fixed;
  const configured = bom?.labourCostPerUnit ?? product?.labourCostPerUnit;
  return validRate(configured) ? configured : 0;
}

/**
 * A batch keeps its original rate while its product is unchanged. Selecting a
 * different product during an edit deliberately adopts that product's rate.
 */
export function resolveProductionLabourRate(
  product: LabourProduct | undefined,
  bom: BOM | undefined,
  editingBatch?: ProductionBatch | null,
): number {
  if (editingBatch && product && editingBatch.productId === product.id) {
    if (validRate(editingBatch.labourRatePerUnit)) return editingBatch.labourRatePerUnit;
    if (editingBatch.quantityProduced > 0 && Number.isFinite(editingBatch.totalLabourCost)) {
      return editingBatch.totalLabourCost / editingBatch.quantityProduced;
    }
  }
  return configuredProductLabourRate(product, bom);
}

export function calculateProductionLabour(ratePerBox: number, quantity: number): number {
  const rate = validRate(ratePerBox) ? ratePerBox : 0;
  const qty = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
  return Math.round((rate * qty + Number.EPSILON) * 1000) / 1000;
}
