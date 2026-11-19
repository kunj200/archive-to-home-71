import type { ProductionBatch, ProductionLine } from '../types';
import { productionLines, planMultiProduction, summarizeProduction } from './multiProduction';
import { findProductionMaterialLedger, findProductionBoxLedger } from './productionEdit';
import { fixedManufacturingLabourRate } from './productSourcing';
import { calculateProductionLabour } from './productionLabour';

/** One RPC commit contains the parent, linked lines, every stock increment and every ledger. */
export async function saveProductionTransaction(env: any, data: any, old?: ProductionBatch) {
  const { inventoryItems, products, stockLedger, productionBatches, userId, batch, ref, increment, createId } = env;
  const id = old?.id || createId();
  if (productionBatches.some((b: ProductionBatch) => b.id !== id && b.batchNumber === data.batchNumber)) throw new Error('Batch number already exists. Choose a unique batch number.');
  const historicalProductIds = new Set(old ? productionLines(old).map(line => line.productId) : []);
  const lines: ProductionLine[] = data.lines.map((line: ProductionLine) => {
    const product = products.find((candidate: any) => candidate.id === line.productId);
    const fixedRate = fixedManufacturingLabourRate(product);
    if (fixedRate === null || historicalProductIds.has(line.productId)) return line;
    return { ...line, labourRatePerUnit: fixedRate, totalLabourCost: calculateProductionLabour(fixedRate, line.quantityProduced) };
  });
  for (const line of lines) {
    if (!products.some((p: any) => p.id === line.productId)) throw new Error(`Product not found: ${line.productName}`);
    for (const m of line.materialsConsumed || []) {
      const item = inventoryItems.find((i: any) => i.id === m.materialId);
      if (!item) throw new Error(`Recipe component not found: ${m.materialName}`);
      if ((item.isPatti || item.category === 'PATTI' || m.role === 'PATTI') && !(item.piecesPerKg > 0)) throw new Error(`Patti conversion not configured: ${m.materialName}`);
    }
  }
  const plan = planMultiProduction(old, lines, stockLedger, inventoryItems, products);
  if (!data.allowNegativeStock && plan.materialPlan.shortages.length) throw new Error('Insufficient Stock: ' + plan.materialPlan.shortages.map(s => `${s.name}: shortage ${s.shortBy} ${s.unit}`).join('; '));
  // Finished-box shortages are informational only; exact output corrections may go below zero.
  const now = new Date().toISOString();
  const summary = summarizeProduction(lines);
  const parent = { ...data, id, userId, createdAt: old?.createdAt || now, updatedAt: now, lines: lines.map(l => ({ ...l, productionBatchId: id, karigarId: data.karigarId, karigarName: data.karigarName })), productId: lines[0]?.productId, productName: lines.map(l => l.productName).join(' + '), quantityProduced: summary.boxes, totalMaterialCost: summary.materialCost, totalLabourCost: summary.labourCost, labourRatePerUnit: lines.length === 1 ? lines[0]?.labourRatePerUnit : undefined, unitCost: summary.batchCost / summary.boxes, materialsConsumed: lines.flatMap(l => l.materialsConsumed || []), editHistory: old ? [...(old.editHistory || []), { editedAt: now, previous: { date: old.date, productId: old.productId, productName: old.productName, quantityProduced: old.quantityProduced, karigarId: old.karigarId, karigarName: old.karigarName, lines: productionLines(old) } }] : [] };
  if (old) {
    batch.check(ref('production_batches', id), { equals: { updatedAt: old.updatedAt ?? null } });
    batch.update(ref('production_batches', id), parent);
    for (const l of productionLines(old)) if (old.lines?.length) batch.delete(ref('production_lines', l.id));
    const entries = [...findProductionMaterialLedger(stockLedger, old), ...productionLines(old).flatMap(l => findProductionBoxLedger(stockLedger, { ...old, productId: l.productId }))];
    for (const l of entries) batch.delete(ref('stock_ledger', l.id));
  } else {
    batch.check(ref('production_batches', id), { absent: true });
    batch.set(ref('production_batches', id), parent);
  }
  const collection = (itemId: string) => env.getInventoryCollection(itemId);
  const net = new Map(plan.materialPlan.deltas);
  for (const [key, delta] of plan.finishedDeltas) net.set(key, (net.get(key) || 0) + delta);
  for (const [key, delta] of net) {
    const item = inventoryItems.find((i: any) => i.id === key) || products.find((i: any) => i.id === key);
    // Exact stock precondition prevents stale clients and concurrent sales from bypassing shortages.
    batch.check(ref(collection(key), key), { equals: { currentStock: item.currentStock } });
    batch.update(ref(collection(key), key), { currentStock: increment(delta), updatedAt: now });
  }
  const balances = new Map(inventoryItems.map((i: any) => [i.id, i.currentStock]));
  for (const [key, restored] of plan.previous) balances.set(key, Number(balances.get(key) || 0) + restored);
  for (const l of lines) {
    batch.set(ref('production_lines', l.id), { ...l, productionBatchId: id, karigarId: data.karigarId, karigarName: data.karigarName, date: data.date, batchNumber: data.batchNumber, userId, createdAt: now });
    const p = products.find((p: any) => p.id === l.productId);
    const ledgerId = createId();
    batch.set(ref('stock_ledger', ledgerId), { id: ledgerId, userId, itemType: 'BOX', itemId: l.productId, itemName: l.productName, date: data.date, type: 'IN', quantity: l.quantityProduced, unit: 'PCS', balanceAfter: p.currentStock + (plan.finishedDeltas.get(p.id) || 0), referenceNo: data.batchNumber, productionBatchId: id, productionLineId: l.id, notes: `Production Batch completed by ${data.karigarName}`, createdAt: now });
    for (const m of l.materialsConsumed || []) {
      if (!m.quantity) continue;
      const item = inventoryItems.find((i: any) => i.id === m.materialId);
      const patti = item.isPatti || item.category === 'PATTI' || m.role === 'PATTI';
      const quantity = patti ? Math.round(m.quantity / item.piecesPerKg * 1000) / 1000 : m.quantity;
      balances.set(item.id, Number(balances.get(item.id) || 0) - quantity);
      const ledgerId = createId();
      batch.set(ref('stock_ledger', ledgerId), { id: ledgerId, userId, itemType: collection(item.id) === 'materials' ? 'MATERIAL' : 'BOX', itemId: item.id, itemName: m.materialName, date: data.date, type: 'OUT', quantity, unit: patti ? 'KG' : m.unit, balanceAfter: balances.get(item.id), referenceNo: data.batchNumber, productionBatchId: id, productionLineId: l.id, notes: `Consumed in batch ${data.batchNumber} (${l.productName})`, createdAt: now });
    }
  }
  await batch.commit();
  return id;
}