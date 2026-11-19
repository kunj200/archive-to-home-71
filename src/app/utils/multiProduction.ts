import type { BOM, Product, ProductionBatch, ProductionLine } from '../types';
import { configuredProductLabourRate, calculateProductionLabour } from './productionLabour';
import { toStockUnits, planConsumptionEdit, originalProductionConsumption, type ConsumptionMaterial, type ProductionStockLedger } from './productionEdit';
import { fixedManufacturingLabourRate, isReadyMadeProduct } from './productSourcing';

export function productionLines(batch: ProductionBatch): ProductionLine[] {
  return batch.lines?.length ? batch.lines : [{ ...batch, id: `${batch.id}:legacy` }];
}

export function validateProductionLines(lines: ProductionLine[]) {
  if (!lines.length) throw new Error('Add at least one product.');
  const seen = new Set<string>();
  for (const line of lines) {
    if (!line.productId || seen.has(line.productId)) throw new Error('Select a different product in each row.');
    seen.add(line.productId);
    if (!Number.isFinite(line.quantityProduced) || line.quantityProduced <= 0) throw new Error('Production quantity must be greater than zero.');
    for (const material of line.materialsConsumed || []) {
      if (!Number.isFinite(material.quantity) || material.quantity < 0) throw new Error('Material deduction must be zero or greater.');
    }
  }
}

export function summarizeProduction(lines: ProductionLine[]) {
  const total = { products: lines.length, boxes: 0, bottom: 0, folding: 0, patti: 0, materialCost: 0, labourCost: 0, batchCost: 0 };
  for (const line of lines) {
    total.boxes += line.quantityProduced;
    total.materialCost += line.totalMaterialCost;
    total.labourCost += line.totalLabourCost;
    for (const m of line.materialsConsumed || []) {
      if (m.role === 'BOTTOM') total.bottom += m.quantity;
      if (m.role === 'FOLDING') total.folding += m.quantity;
      if (m.role === 'PATTI') total.patti += m.quantity;
    }
  }
  total.batchCost = total.materialCost + total.labourCost;
  return total;
}

export function buildProductionLine(product: Product, bom: BOM | undefined, quantity: number, inventory: (ConsumptionMaterial & { avgRate?: number; ratePerKg?: number; ratePerPiece?: number; materialRole?: string })[], saved?: ProductionLine): ProductionLine {
  const recipe = isReadyMadeProduct(product) && !saved ? [] : bom?.items.length ? bom.items.map(m => ({ ...m, quantity: Math.round(m.quantityNeeded * (bom.batchBaseQty > 0 ? quantity / bom.batchBaseQty : 1) * 100) / 100 })) : [
    { materialId: product.bottomMaterialId, role: 'BOTTOM', quantity: (product.bottomQty || 1) * quantity },
    { materialId: product.foldingMaterialId, role: 'FOLDING', quantity: (product.foldingQty || 1) * quantity },
    { materialId: product.pattiMaterialId, role: 'PATTI', quantity: (product.pattiQty || 1) * quantity },
  ].filter(m => m.materialId);
  let materialCost = 0;
  const materialsConsumed = recipe.map(m => {
    const item = inventory.find(i => i.id === m.materialId);
    const patti = item?.isPatti || item?.category === 'PATTI' || m.role === 'PATTI';
    const cost = patti ? (item?.ratePerPiece ?? ((item?.avgRate ?? item?.ratePerKg ?? 0) / (item?.piecesPerKg || 1))) : ('unitCost' in m ? Number(m.unitCost) || item?.avgRate || 0 : item?.avgRate || 0);
    materialCost += m.quantity * cost;
    return { materialId: m.materialId || '', materialName: item?.name || ('materialName' in m ? String(m.materialName) : 'Material'), role: m.role || item?.materialRole || item?.category || '', unit: patti ? 'PCS' : (item?.unit || 'PCS'), quantity: m.quantity };
  });
  const same = saved?.productId === product.id;
  const fixedRate = fixedManufacturingLabourRate(product, bom);
  const rate = fixedRate ?? (same ? saved.labourRatePerUnit ?? (saved.quantityProduced > 0 ? saved.totalLabourCost / saved.quantityProduced : 0) : configuredProductLabourRate(product, bom));
  const labour = calculateProductionLabour(rate, quantity);
  return { id: saved?.id || crypto.randomUUID(), productId: product.id, productName: `${product.name} (${product.size})`, ...(bom ? { bomId: bom.id } : {}), quantityProduced: quantity, labourRatePerUnit: rate, totalLabourCost: labour, totalMaterialCost: materialCost, unitCost: quantity > 0 ? (materialCost + labour) / quantity : 0, materialsConsumed };
}

export function planMultiProduction(old: ProductionBatch | undefined, lines: ProductionLine[], ledger: ProductionStockLedger[], inventory: ConsumptionMaterial[], products: { id: string; name: string; currentStock: number; size?: string; sourcingType?: 'MANUFACTURED' | 'READY_MADE' }[]) {
  validateProductionLines(lines);
  const historicalProductIds = new Set(old ? productionLines(old).map(line => line.productId) : []);
  for (const line of lines) {
    const product = products.find(candidate => candidate.id === line.productId);
    if (isReadyMadeProduct(product) && !historicalProductIds.has(line.productId)) {
      throw new Error(`${product?.name || line.productName} is ready-made finished goods. Record its purchase instead of a production batch.`);
    }
  }
  const consumed = new Map<string, number>();
  for (const line of lines) for (const [id, quantity] of toStockUnits(line.materialsConsumed || [], inventory)) consumed.set(id, (consumed.get(id) || 0) + quantity);
  const previous = old ? originalProductionConsumption(old, ledger, inventory) : new Map<string, number>();
  const materialPlan = planConsumptionEdit(previous, consumed, inventory);
  const finishedDeltas = new Map<string, number>();
  if (old) for (const line of productionLines(old)) finishedDeltas.set(line.productId, (finishedDeltas.get(line.productId) || 0) - line.quantityProduced);
  for (const line of lines) finishedDeltas.set(line.productId, (finishedDeltas.get(line.productId) || 0) + line.quantityProduced);
  const finishedShortages = [...finishedDeltas].filter(([id, delta]) => (products.find(p => p.id === id)?.currentStock || 0) + delta < 0).map(([id, delta]) => ({ id, name: products.find(p => p.id === id)?.name || id, shortBy: -((products.find(p => p.id === id)?.currentStock || 0) + delta) }));
  return { consumed, previous, materialPlan, finishedDeltas, finishedShortages };
}