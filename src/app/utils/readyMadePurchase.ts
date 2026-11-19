import type { Product } from '../types';
import { calculatePurchaseCostState } from './inventoryCalculations';
import { isReadyMadeProduct } from './productSourcing';

/** A ready-made purchase changes only finished quantity and weighted average purchase cost. */
export function calculateReadyMadePurchaseStock(
  product: Pick<Product, 'name' | 'currentStock' | 'estCost' | 'sourcingType'> & { avgRate?: number; purchaseRate?: number },
  incomingQuantity: number,
  incomingRate: number,
) {
  if (!isReadyMadeProduct(product)) throw new Error(`${product.name} is not classified as ready-made finished goods.`);
  if (!Number.isFinite(incomingQuantity) || incomingQuantity <= 0) throw new Error('Purchase quantity must be greater than zero.');
  if (!Number.isFinite(incomingRate) || incomingRate < 0) throw new Error('Purchase rate must be zero or greater.');
  const currentStock = Number(product.currentStock) || 0;
  const currentAvgRate = Number(product.estCost ?? product.avgRate ?? product.purchaseRate ?? incomingRate) || 0;
  const state = calculatePurchaseCostState({ currentStock, currentAvgRate, incomingQuantity, incomingRate });
  return { currentStock, currentAvgRate, ...state };
}
