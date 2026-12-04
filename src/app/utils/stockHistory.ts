import type { Purchase, Sale, ProductionBatch, StockLedger } from '../types';
import { compareEntryAsc } from './entrySort';

export const HISTORY_TYPES = ['Purchase', 'Production', 'Sales', 'Stock Adjustment', 'Opening Stock', 'Wastage', 'Other'] as const;
export type HistoryType = typeof HISTORY_TYPES[number];
export type HistoryMovement = StockLedger & { purchaseId?: string; purchaseItemId?: string; saleItemId?: string; productionLineId?: string; lineItemId?: string; rate?: number; stockValue?: number; amount?: number; movementType?: string };
export interface HistorySources { purchases: Purchase[]; sales: Sale[]; productionBatches: ProductionBatch[] }
export interface HistoryLink { collection: 'purchases' | 'sales' | 'production_batches'; id: string }
export interface HistorySourceLine { record: Record<string, unknown>; index?: number; id?: string }
export interface HistoryRow { movement: HistoryMovement; category: HistoryType; unit: string; quantityIn: number; quantityOut: number; runningBalance: number; rate?: number; value?: number; link?: HistoryLink }
export interface HistoryFilter { start: string; end: string; category: string }

// BOX ledger units mean individual finished boxes, not a carton conversion.
export function historyUnit(unit: string) { return unit.toUpperCase() === 'BOX' ? 'PCS' : unit.toUpperCase(); }
function referenceMatches(reference: string | undefined, number: string | undefined, id: string) {
  return reference === id || (!!number && (reference === number || reference === `${number}-STOCK-CORRECTION`));
}

export function historySource(movement: HistoryMovement, sources: HistorySources): HistoryLink | undefined {
  if (movement.saleId) return { collection: 'sales', id: movement.saleId };
  if (movement.productionBatchId) return { collection: 'production_batches', id: movement.productionBatchId };
  if (movement.purchaseId) return { collection: 'purchases', id: movement.purchaseId };
  const purchases = sources.purchases.filter(p => referenceMatches(movement.referenceNo, p.billNo, p.id) &&
    !!historySourceLine(movement, { ...p }, 'purchases'));
  if (purchases.length === 1 && purchases[0]) return { collection: 'purchases', id: purchases[0].id };
  const sales = sources.sales.filter(s => referenceMatches(movement.referenceNo, s.invoiceNo, s.id) &&
    !!historySourceLine(movement, { ...s }, 'sales'));
  if (sales.length === 1 && sales[0]) return { collection: 'sales', id: sales[0].id };
  const batches = sources.productionBatches.filter(b => referenceMatches(movement.referenceNo, b.batchNumber, b.id) &&
    !!historySourceLine(movement, { ...b }, 'production_batches'));
  if (batches.length === 1 && batches[0]) return { collection: 'production_batches', id: batches[0].id };
  return undefined;
}

// Resolve against the freshly read document, not a bill's first row or a mutable name.
// Legacy embedded purchase/sale items have no line ID: retain their real array
// position and material/product ID instead of inventing an ID or writing a migration.
export function historySourceLine(movement: HistoryMovement, source: Record<string, unknown>, collection: HistoryLink['collection']): HistorySourceLine | undefined {
  const explicitId = (collection === 'purchases' ? movement.purchaseItemId : collection === 'sales' ? movement.saleItemId : movement.productionLineId) ?? movement.lineItemId;
  const raw = source[collection === 'production_batches' ? 'lines' : 'items'];
  const entries: HistorySourceLine[] = Array.isArray(raw) && raw.length ? raw.flatMap((value: unknown, index) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
    const record = value as Record<string, unknown>;
    return [{ record, index, ...(typeof record['id'] === 'string' ? { id: record['id'] } : {}) }];
  }) : [{ record: source }];
  const matchesItem = (record: Record<string, unknown>) => {
    if (collection === 'purchases') return record['materialId'] === movement.itemId || record['productId'] === movement.itemId;
    if (movement.itemType === 'BOX') return record['productId'] === movement.itemId;
    const consumed = record['materialsConsumed'];
    return Array.isArray(consumed) && consumed.some((item: unknown) => item && typeof item === 'object' &&
      (item as Record<string, unknown>)['materialId'] === movement.itemId);
  };
  const matching = entries.filter(entry => (!explicitId || entry.id === explicitId) && matchesItem(entry.record));
  // Repeated lines for the same product cannot be guessed from quantities/rates.
  return matching.length === 1 ? matching[0] : undefined;
}

export function historySourceDifferences(movement: HistoryMovement, line: HistorySourceLine, collection: HistoryLink['collection']): string[] {
  if (collection !== 'purchases') return [];
  const differences: string[] = [];
  const recordedRate = movementRate(movement);
  if (typeof line.record['quantity'] === 'number' && line.record['quantity'] !== movement.quantity) differences.push('quantity');
  if (typeof line.record['unit'] === 'string' && historyUnit(line.record['unit']) !== historyUnit(movement.unit)) differences.push('unit');
  if (recordedRate !== undefined && typeof line.record['rate'] === 'number' && line.record['rate'] !== recordedRate) differences.push('rate');
  return differences;
}

export function historyCategory(movement: HistoryMovement, link?: HistoryLink): HistoryType {
  const notes = movement.notes ?? '';
  if (movement.movementType === 'MATERIAL_WASTAGE' || /wastage|खराब/i.test(`${notes} ${movement.referenceNo ?? ''}`)) return 'Wastage';
  if (/opening.*stock|शुरुआती.*स्टॉक/i.test(notes)) return 'Opening Stock';
  if (movement.type === 'ADJUSTMENT' || /manual stock|stock audit|stock adjustment|audited correction|stock-correction|allocat/i.test(`${notes} ${movement.referenceNo ?? ''}`)) return 'Stock Adjustment';
  if (link?.collection === 'sales') return 'Sales';
  if (link?.collection === 'production_batches') return 'Production';
  if (link?.collection === 'purchases') return 'Purchase';
  if (/^BATCH-/.test(movement.referenceNo ?? '') || /production|consumed in batch|restored from.*batch/i.test(notes)) return 'Production';
  if (/purchase/i.test(notes)) return 'Purchase';
  if (/sold to|sale.*correction/i.test(notes)) return 'Sales';
  return 'Other';
}

function movementRate(movement: HistoryMovement): number | undefined {
  if (typeof movement.rate === 'number' && Number.isFinite(movement.rate)) return movement.rate;
  // Only use a rate frozen on this movement, never today's master or edited bill rate.
  const match = movement.notes?.match(/@\s*₹\s*([\d,]+(?:\.\d+)?)/);
  return match?.[1] ? Number(match[1].replaceAll(',', '')) : undefined;
}

export function buildStockHistory(movements: HistoryMovement[], itemId: string, sources: HistorySources): HistoryRow[] {
  const balances = new Map<string, number>();
  return movements.filter(m => m.itemId === itemId).sort(compareEntryAsc).map(movement => {
    const unit = historyUnit(movement.unit);
    const quantityIn = movement.type === 'IN' ? movement.quantity : movement.type === 'ADJUSTMENT' ? Math.max(0, movement.quantity) : 0;
    const quantityOut = movement.type === 'OUT' ? movement.quantity : movement.type === 'ADJUSTMENT' ? Math.max(0, -movement.quantity) : 0;
    const runningBalance = Number(((balances.get(unit) ?? 0) + quantityIn - quantityOut).toFixed(9));
    balances.set(unit, runningBalance);
    const link = historySource(movement, sources);
    const rate = movementRate(movement);
    const value = movement.amount ?? (rate === undefined ? undefined : Math.abs(movement.quantity) * rate);
    return { movement, category: historyCategory(movement, link), unit, quantityIn, quantityOut, runningBalance,
      ...(link ? { link } : {}), ...(rate === undefined ? {} : { rate }), ...(value === undefined ? {} : { value }) };
  });
}

export function filterStockHistory(rows: HistoryRow[], filter: HistoryFilter) {
  return rows.filter(row => (!filter.start || row.movement.date.slice(0, 10) >= filter.start) &&
    (!filter.end || row.movement.date.slice(0, 10) <= filter.end) && (filter.category === 'ALL' || row.category === filter.category));
}

export function stockHistoryTotals(rows: HistoryRow[], filter: HistoryFilter) {
  const units = [...new Set(rows.map(row => row.unit))];
  return units.map(unit => {
    const unitRows = rows.filter(row => row.unit === unit);
    const before = unitRows.filter(row => filter.start && row.movement.date.slice(0, 10) < filter.start);
    const period = filterStockHistory(unitRows, { ...filter, category: 'ALL' });
    const openings = filter.start ? [] : period.filter(row => row.category === 'Opening Stock');
    const sum = (values: HistoryRow[], key: 'quantityIn' | 'quantityOut') => Number(values.reduce((total, row) => total + row[key], 0).toFixed(9));
    return { unit, opening: sum(before, 'quantityIn') - sum(before, 'quantityOut') + sum(openings, 'quantityIn') - sum(openings, 'quantityOut'),
      totalIn: sum(period.filter(row => !openings.includes(row)), 'quantityIn'), totalOut: sum(period.filter(row => !openings.includes(row)), 'quantityOut'),
      recordedCurrent: unitRows.at(-1)?.runningBalance ?? 0 };
  });
}