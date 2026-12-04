export interface ConsumptionMaterial {
  id: string;
  name: string;
  currentStock: number;
  unit?: string;
  piecesPerKg?: number;
  isPatti?: boolean;
  category?: string;
}

export interface ConsumptionLine {
  materialId: string;
  materialName: string;
  quantity: number; // PCS for Patti, stock unit otherwise
  unit: string;
  role?: string;
}

const isPattiLine = (m: ConsumptionMaterial | undefined, line: ConsumptionLine) =>
  Boolean(m?.isPatti || m?.category === 'PATTI' || line.role === 'PATTI');

/** Convert BOM consumption into stock units (Patti PCS → KG with 3-decimal rounding, as at creation). */
export function toStockUnits(lines: ConsumptionLine[], materials: ConsumptionMaterial[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const line of lines) {
    if (!(line.quantity > 0)) continue;
    const m = materials.find((x) => x.id === line.materialId);
    const qty = isPattiLine(m, line)
      ? (m?.piecesPerKg && m.piecesPerKg > 0 ? Math.round((line.quantity / m.piecesPerKg) * 1000) / 1000 : 0)
      : line.quantity;
    out.set(line.materialId, Math.round(((out.get(line.materialId) || 0) + qty) * 1000) / 1000);
  }
  return out;
}

export interface ProductionStockLedger {
  id: string;
  itemType: 'MATERIAL' | 'BOX';
  itemId: string;
  date: string;
  type: 'IN' | 'OUT' | 'ADJUSTMENT';
  quantity: number;
  referenceNo?: string;
  productionBatchId?: string;
  productionRevision?: number;
  reversalOf?: string;
  notes?: string;
}

export interface ProductionLedgerBatch {
  id: string;
  batchNumber: string;
  date: string;
  productId: string;
  stockRevision?: number;
}

const isBatchEntry = (ledger: ProductionStockLedger, batch: ProductionLedgerBatch) => {
  const linked = ledger.productionBatchId === batch.id ||
    (!ledger.productionBatchId && ledger.referenceNo === batch.batchNumber && ledger.date === batch.date);
  if (!linked || ledger.reversalOf) return false;
  return (ledger.productionRevision || 0) === (batch.stockRevision || 0);
};

/** Original material OUT entries only; deletion reversals are deliberately excluded. */
export function findProductionMaterialLedger<T extends ProductionStockLedger>(ledgers: T[], batch: ProductionLedgerBatch): T[] {
  return ledgers.filter((ledger) =>
    isBatchEntry(ledger, batch) && ledger.type === 'OUT' &&
    (ledger.notes || '').startsWith(`Consumed in batch ${batch.batchNumber}`)
  );
}

export function findProductionBoxLedger<T extends ProductionStockLedger>(ledgers: T[], batch: ProductionLedgerBatch): T[] {
  return ledgers.filter((ledger) =>
    isBatchEntry(ledger, batch) && ledger.itemType === 'BOX' && ledger.type === 'IN' &&
    ledger.itemId === batch.productId && (ledger.notes || '').startsWith('Production Batch')
  );
}

/** Prefer exact stock-unit ledger quantities; older batches fall back to their saved recipe lines. */
export function originalProductionConsumption(
  batch: ProductionLedgerBatch & { materialsConsumed?: ConsumptionLine[] },
  ledgers: ProductionStockLedger[],
  materials: ConsumptionMaterial[],
): Map<string, number> {
  const entries = findProductionMaterialLedger(ledgers, batch);
  if (entries.length === 0) return toStockUnits(batch.materialsConsumed || [], materials);
  const consumed = new Map<string, number>();
  for (const entry of entries) {
    consumed.set(entry.itemId, Math.round(((consumed.get(entry.itemId) || 0) + entry.quantity) * 1000) / 1000);
  }
  return consumed;
}

export interface Shortage { materialId: string; name: string; available: number; required: number; shortBy: number; unit: string }

/**
 * Net stock change per material when an edited batch replaces the original.
 * oldConsumed is restored first, then newConsumed is applied. Returns deltas (negative = stock reduces)
 * and any shortage where the restored balance cannot cover the new consumption.
 */
export function planConsumptionEdit(
  oldConsumed: Map<string, number>,
  newConsumed: Map<string, number>,
  materials: ConsumptionMaterial[],
) {
  const ids = new Set([...oldConsumed.keys(), ...newConsumed.keys()]);
  const deltas = new Map<string, number>();
  const shortages: Shortage[] = [];
  for (const id of ids) {
    const restored = oldConsumed.get(id) || 0;
    const required = newConsumed.get(id) || 0;
    const delta = Math.round((restored - required) * 1000) / 1000;
    if (delta !== 0) deltas.set(id, delta);
    const m = materials.find((x) => x.id === id);
    const available = Math.round(((m?.currentStock || 0) + restored) * 1000) / 1000;
    if (required > available) {
      shortages.push({ materialId: id, name: m?.name || id, available, required, shortBy: Math.round((required - available) * 1000) / 1000, unit: m?.isPatti || m?.category === 'PATTI' ? 'KG' : (m?.unit || 'PCS') });
    }
  }
  return { deltas, shortages };
}

/** Finished box stock changes: remove original output from old product, add revised output to new product. */
export function planFinishedStockEdit(
  oldProductId: string, oldQty: number, newProductId: string, newQty: number,
  products: { id: string; name: string; currentStock: number }[],
) {
  const deltas = new Map<string, number>();
  deltas.set(oldProductId, (deltas.get(oldProductId) || 0) - oldQty);
  deltas.set(newProductId, (deltas.get(newProductId) || 0) + newQty);
  const shortages: Shortage[] = [];
  for (const [id, d] of deltas) {
    const p = products.find((x) => x.id === id);
    const after = (p?.currentStock || 0) + d;
    if (after < 0) shortages.push({ materialId: id, name: p?.name || id, available: p?.currentStock || 0, required: -d, shortBy: -after, unit: 'PCS' });
  }
  for (const [id, d] of [...deltas]) if (d === 0) deltas.delete(id);
  return { deltas, shortages };
}
