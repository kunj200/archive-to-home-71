import type { ProductionBatch, ProductionLine, StockLedger } from '../types';
import { productionLines, planMultiProduction, summarizeProduction } from './multiProduction';
import { findProductionMaterialLedger, findProductionBoxLedger } from './productionEdit';
import { fixedManufacturingLabourRate } from './productSourcing';
import { calculateProductionLabour } from './productionLabour';

/** One RPC commit contains the parent, linked lines, every stock increment and every ledger. */
export async function saveProductionTransaction(env: any, data: any, old?: ProductionBatch) {
  const { inventoryItems, products, stockLedger, productionBatches, userId, batch, ref, increment, createId } = env;
  const id = old?.id || createId();
  if (productionBatches.some((b: ProductionBatch) => b.id !== id && b.batchNumber === data.batchNumber)) throw new Error('Batch number already exists. Choose a unique batch number.');
  const lines: ProductionLine[] = data.lines.map((line: ProductionLine) => {
    const product = products.find((candidate: any) => candidate.id === line.productId);
    const fixedRate = fixedManufacturingLabourRate(product);
    if (fixedRate === null) return line;
    const totalLabourCost = calculateProductionLabour(fixedRate, line.quantityProduced);
    return { ...line, labourRatePerUnit: fixedRate, totalLabourCost, unitCost: line.quantityProduced > 0 ? (line.totalMaterialCost + totalLabourCost) / line.quantityProduced : 0 };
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
  if (plan.materialPlan.shortages.length) throw new Error('Insufficient Stock: ' + plan.materialPlan.shortages.map(s => `${s.name}: shortage ${s.shortBy} ${s.unit}`).join('; '));

  const now = new Date().toISOString();
  const revision = Number((old as any)?.stockRevision) || 0;
  const nextRevision = old ? revision + 1 : 0;
  const documentLines = lines.map((line) => ({
    ...line,
    id: old ? `${line.id}:rev${nextRevision}` : line.id,
    productionBatchId: id,
    karigarId: data.karigarId,
    karigarName: data.karigarName,
    status: 'ACTIVE',
  }));
  const summary = summarizeProduction(lines);
  const parent = {
    ...data,
    id,
    userId,
    createdAt: old?.createdAt || now,
    updatedAt: now,
    stockRevision: nextRevision,
    status: 'ACTIVE',
    lines: documentLines,
    productId: lines[0]?.productId,
    productName: lines.map(l => l.productName).join(' + '),
    quantityProduced: summary.boxes,
    totalMaterialCost: summary.materialCost,
    totalLabourCost: summary.labourCost,
    labourRatePerUnit: lines.length === 1 ? lines[0]?.labourRatePerUnit : undefined,
    unitCost: summary.batchCost / summary.boxes,
    materialsConsumed: lines.flatMap(l => l.materialsConsumed || []),
    editHistory: old ? [...(old.editHistory || []), { editedAt: now, previous: { date: old.date, productId: old.productId, productName: old.productName, quantityProduced: old.quantityProduced, karigarId: old.karigarId, karigarName: old.karigarName, lines: productionLines(old) } }] : [],
  };

  const oldEntries: any[] = old ? [...findProductionMaterialLedger(stockLedger, old), ...productionLines(old).flatMap(l => findProductionBoxLedger(stockLedger, { ...old, productId: l.productId }))] : [];
  if (old) {
    batch.check(ref('production_batches', id), { equals: { updatedAt: old.updatedAt ?? null, stockRevision: (old as any).stockRevision ?? null, status: (old as any).status ?? null } });
    batch.update(ref('production_batches', id), parent);
    for (const line of productionLines(old)) {
      if (old.lines?.length) batch.set(ref('production_lines', line.id), { ...line, status: 'SUPERSEDED', supersededAt: now, updatedAt: now });
    }
  } else {
    batch.check(ref('production_batches', id), { absent: true });
    batch.set(ref('production_batches', id), parent);
  }

  const collection = (itemId: string) => env.getInventoryCollection(itemId);
  const net = new Map(plan.materialPlan.deltas);
  for (const [key, delta] of plan.finishedDeltas) net.set(key, (net.get(key) || 0) + delta);
  const balances = new Map(inventoryItems.map((i: any) => [i.id, Number(i.currentStock) || 0]));
  for (const product of products) balances.set(product.id, Number(product.currentStock) || 0);
  for (const [key, delta] of net) {
    const item = inventoryItems.find((i: any) => i.id === key) || products.find((i: any) => i.id === key);
    batch.check(ref(collection(key), key), { equals: { currentStock: item.currentStock } });
    batch.update(ref(collection(key), key), { currentStock: increment(delta), updatedAt: now });
  }

  // Preserve every original movement and append a linked opposite movement for this revision.
  for (const original of oldEntries) {
    const type = original.type === 'OUT' ? 'IN' : 'OUT';
    const nextBalance = Number(balances.get(original.itemId) || 0) + (type === 'IN' ? original.quantity : -original.quantity);
    balances.set(original.itemId, nextBalance);
    const ledgerId = createId();
    batch.check(ref('stock_ledger', ledgerId), { absent: true });
    batch.set(ref('stock_ledger', ledgerId), {
      ...original,
      id: ledgerId,
      date: data.date,
      type,
      balanceAfter: nextBalance,
      reversalOf: original.id,
      productionRevision: revision,
      notes: `Reversal of ${original.id} before editing batch ${old?.batchNumber}`,
      createdAt: now,
    });
  }

  for (const line of documentLines) {
    batch.check(ref('production_lines', line.id), { absent: true });
    batch.set(ref('production_lines', line.id), { ...line, date: data.date, batchNumber: data.batchNumber, userId, createdAt: now, productionRevision: nextRevision });
    const ledgerId = createId();
    const nextBoxBalance = Number(balances.get(line.productId) || 0) + line.quantityProduced;
    balances.set(line.productId, nextBoxBalance);
    batch.check(ref('stock_ledger', ledgerId), { absent: true });
    batch.set(ref('stock_ledger', ledgerId), { id: ledgerId, userId, itemType: 'BOX', itemId: line.productId, itemName: line.productName, date: data.date, type: 'IN', quantity: line.quantityProduced, unit: 'PCS', balanceAfter: nextBoxBalance, referenceNo: data.batchNumber, productionBatchId: id, productionLineId: line.id, productionRevision: nextRevision, notes: `Production Batch completed by ${data.karigarName}`, createdAt: now });
    for (const m of line.materialsConsumed || []) {
      if (!m.quantity) continue;
      const item = inventoryItems.find((i: any) => i.id === m.materialId);
      const patti = item.isPatti || item.category === 'PATTI' || m.role === 'PATTI';
      const quantity = patti ? Math.round(m.quantity / item.piecesPerKg * 1000) / 1000 : m.quantity;
      const nextBalance = Number(balances.get(item.id) || 0) - quantity;
      balances.set(item.id, nextBalance);
      const materialLedgerId = createId();
      batch.check(ref('stock_ledger', materialLedgerId), { absent: true });
      batch.set(ref('stock_ledger', materialLedgerId), { id: materialLedgerId, userId, itemType: collection(item.id) === 'materials' ? 'MATERIAL' : 'BOX', itemId: item.id, itemName: m.materialName, date: data.date, type: 'OUT', quantity, unit: patti ? 'KG' : m.unit, balanceAfter: nextBalance, referenceNo: data.batchNumber, productionBatchId: id, productionLineId: line.id, productionRevision: nextRevision, notes: `Consumed in batch ${data.batchNumber} (${line.productName})`, createdAt: now });
    }
  }
  await batch.commit();
  return id;
}
