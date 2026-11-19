import type { BOM, Product } from '../types';

export type ProductSourcing = 'MANUFACTURED' | 'READY_MADE';

type SourcingProduct = Pick<Product, 'name'> & Partial<Pick<Product, 'size' | 'sourcingType'>>;

const normalizedName = (name?: string) => (name || '').trim().toLowerCase().replace(/\s+/g, ' ');

/** Includes the existing “2 Pasty box” spelling without renaming any historical record. */
export function isReadyMadeProductName(name?: string): boolean {
  const normalized = normalizedName(name);
  return /^(2|4) (laddu|ladoo) box$/.test(normalized) || /^(2 )?(pasty|pastry) box$/.test(normalized);
}

export function isReadyMadeProduct(product?: SourcingProduct | null): boolean {
  if (!product) return false;
  return isReadyMadeProductName(product.name) || product.sourcingType === 'READY_MADE';
}

export function automaticProductSourcing(name: string, requested?: ProductSourcing): ProductSourcing {
  return isReadyMadeProductName(name) ? 'READY_MADE' : requested || 'MANUFACTURED';
}

/** Fixed labour applies only to the four standard manufactured box models. */
export function fixedManufacturingLabourRate(
  product?: SourcingProduct | null,
  bom?: Pick<BOM, 'boxName'> | null,
): number | null {
  if (isReadyMadeProduct(product)) return 0;
  const name = normalizedName(product?.name || bom?.boxName);
  const match = name.match(/^(2|1|1\/2|1\/4) kg (?:sweet )?box$/);
  if (!match) return null;
  return match[1] === '1/4' ? 0.4 : 1;
}
