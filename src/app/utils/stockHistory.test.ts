import { describe, expect, it } from 'vitest';
import { buildStockHistory, filterStockHistory, stockHistoryTotals, historySource, historySourceLine, historySourceDifferences, type HistoryMovement, type HistorySources } from './stockHistory';
import type { Purchase } from '../types';

const sources: HistorySources = { purchases: [], sales: [], productionBatches: [] };
const movement = (id: string, patch: Partial<HistoryMovement> = {}): HistoryMovement => ({ id, userId: 'owner', itemId: 'patti', itemName: 'Patti', itemType: 'MATERIAL', date: '2026-12-01', createdAt: '2026-12-01T10:00:00Z', type: 'IN', quantity: 10, unit: 'KG', balanceAfter: 10, ...patch });
const all = { start: '', end: '', category: 'ALL' };

describe('read-only stock history', () => {
  it('uses actual movements and never generates a transaction from current stock', () => {
    expect(buildStockHistory([], 'patti', sources)).toEqual([]);
    const original = [movement('opening', { notes: 'Opening Stock', quantity: 2, balanceAfter: 2 }), movement('purchase', { quantity: 10, date: '2026-12-02', notes: 'Purchase @ ₹100/KG' }), movement('production', { type: 'OUT', quantity: 1.25, date: '2026-12-03', productionBatchId: 'batch' })];
    const before = JSON.stringify(original);
    const rows = buildStockHistory(original, 'patti', sources);
    expect(rows.map(r => r.runningBalance)).toEqual([2, 12, 10.75]);
    expect(rows[1]).toMatchObject({ rate: 100, value: 1000 });
    expect(rows).toHaveLength(3);
    expect(JSON.stringify(original)).toBe(before);
  });
  it('never adds KG and PCS and retains entered Patti conversion details', () => {
    const rows = buildStockHistory([movement('kg'), movement('pcs', { unit: 'PCS', quantity: 100 }), movement('out', { type: 'OUT', quantity: 1.25, enteredUnit: 'PCS', enteredQuantity: 50, piecesPerKgUsed: 40 })], 'patti', sources);
    expect(rows.find(r => r.movement.id === 'out')).toMatchObject({ unit: 'KG', runningBalance: 8.75, movement: { enteredUnit: 'PCS', enteredQuantity: 50 } });
    expect(stockHistoryTotals(rows, all).map(t => [t.unit, t.recordedCurrent]).sort()).toEqual([['KG', 8.75], ['PCS', 100]]);
  });
  it('includes movements retained after master type conversion', () => {
    expect(buildStockHistory([movement('raw'), movement('box', { itemType: 'BOX', unit: 'PCS', quantity: 3 })], 'patti', sources)).toHaveLength(2);
  });
  it('normalizes individual BOX units to PCS without scaling quantities', () => {
    expect(buildStockHistory([movement('box', { unit: 'BOX', quantity: 7 })], 'patti', sources)[0]).toMatchObject({ unit: 'PCS', quantityIn: 7, runningBalance: 7 });
  });
  it('recalculates in date order with deterministic creation and ID ties including reversals', () => {
    const rows = buildStockHistory([movement('c', { date: '2026-12-03', quantity: 2 }), movement('b', { date: '2026-12-02', type: 'OUT', quantity: 2 }), movement('a', { date: '2026-12-01', quantity: 5 })], 'patti', sources);
    expect(rows.map(r => [r.movement.id, r.runningBalance])).toEqual([['a', 5], ['b', 3], ['c', 5]]);
    expect(buildStockHistory([movement('b'), movement('a')], 'patti', sources).map(r => r.movement.id)).toEqual(['a', 'b']);
  });
  it('filters inclusive dates and type without resetting running balances', () => {
    const rows = buildStockHistory([movement('a'), movement('b', { date: '2026-12-02', type: 'OUT', quantity: 3, saleId: 'sale' })], 'patti', sources);
    const filter = { start: '2026-12-02', end: '2026-12-02', category: 'Sales' };
    expect(filterStockHistory(rows, filter)).toHaveLength(1);
    expect(filterStockHistory(rows, filter)[0]?.runningBalance).toBe(7);
    expect(stockHistoryTotals(rows, filter)[0]).toMatchObject({ opening: 10, totalIn: 0, totalOut: 3 });
  });
  it('shows explicitly recorded opening balance separately from subsequent IN', () => {
    const rows = buildStockHistory([movement('a', { notes: 'Opening Stock', quantity: 4 }), movement('b', { quantity: 6 })], 'patti', sources);
    expect(stockHistoryTotals(rows, all)[0]).toMatchObject({ opening: 4, totalIn: 6, totalOut: 0, recordedCurrent: 10 });
  });
  it('links stable sales/production/purchase IDs including missing archived sources', () => {
    expect(historySource(movement('a', { saleId: 'sale' }), sources)).toEqual({ collection: 'sales', id: 'sale' });
    expect(historySource(movement('b', { productionBatchId: 'archived' }), sources)).toEqual({ collection: 'production_batches', id: 'archived' });
    expect(historySource(movement('c', { purchaseId: 'bill' }), sources)).toEqual({ collection: 'purchases', id: 'bill' });
  });
  it('does not mix different product IDs or invent unavailable rates', () => {
    const rows = buildStockHistory([movement('a'), movement('other', { itemId: 'other' })], 'patti', sources);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.rate).toBeUndefined();
    expect(rows[0]?.value).toBeUndefined();
  });
  it('identifies wastage, manual audits, and signed adjustments from actual records', () => {
    const rows = buildStockHistory([movement('a', { movementType: 'MATERIAL_WASTAGE', type: 'OUT', quantity: 1 }), movement('b', { notes: 'Manual Stock Audit: count', quantity: 2 }), movement('c', { type: 'ADJUSTMENT', quantity: -0.5 })], 'patti', sources);
    expect(rows.map(r => r.category)).toEqual(['Wastage', 'Stock Adjustment', 'Stock Adjustment']);
    expect(rows[2]).toMatchObject({ quantityOut: 0.5, runningBalance: 0.5 });
  });
  it('links legacy bill references and corrections only when the reference is unambiguous', () => {
    const purchase: Purchase = { id: 'bill', userId: 'owner', materialId: 'patti', date: '2026-12-01', billNo: 'MB-02', vendorName: 'Supplier', taxPercent: 0, totalAmount: 100, amountPaid: 0, balanceDue: 100, paymentStatus: 'CREDIT', createdAt: '2026-12-01' };
    const linked = { ...sources, purchases: [purchase] };
    expect(historySource(movement('a', { referenceNo: 'MB-02' }), linked)).toEqual({ collection: 'purchases', id: 'bill' });
    expect(buildStockHistory([movement('b', { referenceNo: 'MB-02-STOCK-CORRECTION', type: 'OUT', quantity: 1 })], 'patti', linked)[0]).toMatchObject({ category: 'Stock Adjustment', link: { collection: 'purchases', id: 'bill' } });
    expect(historySource(movement('c', { referenceNo: 'MB-02' }), { ...sources, purchases: [purchase, { ...purchase, id: 'duplicate-number' }] })).toBeUndefined();
  });
  it('keeps stored stock value distinct from movement amount and preserves precise rates', () => {
    const row = buildStockHistory([movement('a', { stockValue: 1500, rate: 3.125, quantity: 2 })], 'patti', sources)[0];
    expect(row).toMatchObject({ rate: 3.125, value: 6.25, movement: { stockValue: 1500 } });
  });
  it('opens MB-02 Patti by material ID, not the first Bottom line, without rewriting its existing discrepancy', () => {
    const entry = movement('1794687076998_tjbgy2u', { itemId: '1794478431827_mmlux9w', referenceNo: 'MB-02', date: '2026-11-01', quantity: 100, notes: 'Purchase Bill #MB-02 @ ₹2.5/KG' });
    const bill: Purchase = { id: '1794687076997_j0mki3r', userId: 'owner', billNo: 'MB-02', date: '2026-11-01', vendorName: 'Supplier', taxPercent: 0, totalAmount: 8500, amountPaid: 8500, balanceDue: 0, paymentStatus: 'PAID', createdAt: '2026-11-14T20:11:16.997Z', items: [
      { materialId: 'bottom', materialName: '2 KG Box Bottom', quantity: 500, unit: 'PCS', rate: 3.85, amount: 1925, isPatti: false },
      { materialId: '1794478431827_mmlux9w', materialName: '1/4 KG Patti', quantity: 0, unit: 'KG', rate: 0, amount: 0, isPatti: true },
    ] };
    const before = JSON.stringify({ entry, bill });
    expect(historySource(entry, { ...sources, purchases: [bill] })).toEqual({ collection: 'purchases', id: '1794687076997_j0mki3r' });
    const line = historySourceLine(entry, { ...bill }, 'purchases');
    expect(line).toMatchObject({ index: 1, record: { materialName: '1/4 KG Patti', unit: 'KG', isPatti: true } });
    if (!line) throw new Error('Patti source line missing');
    expect(historySourceDifferences(entry, line, 'purchases')).toEqual(['quantity', 'rate']);
    expect(JSON.stringify({ entry, bill })).toBe(before);
  });
  it('uses stored line IDs for repeated items and never guesses a missing or conflicting line ID', () => {
    const record = { items: [{ id: 'first', materialId: 'patti', quantity: 100 }, { id: 'second', materialId: 'patti', quantity: 50 }] };
    expect(historySourceLine(movement('a', { purchaseItemId: 'second' }), record, 'purchases')).toMatchObject({ id: 'second', index: 1 });
    expect(historySourceLine(movement('a'), record, 'purchases')).toBeUndefined();
    expect(historySourceLine(movement('a', { purchaseItemId: 'missing' }), record, 'purchases')).toBeUndefined();
    expect(historySourceLine(movement('a', { purchaseItemId: 'first', itemId: 'bottom' }), record, 'purchases')).toBeUndefined();
  });
  it('never substitutes a same-number bill when the explicit document ID is missing', () => {
    expect(historySource(movement('a', { purchaseId: 'missing-source', referenceNo: 'MB-02' }), sources)).toEqual({ collection: 'purchases', id: 'missing-source' });
  });
  it('rejects a legacy reference pointing to a bill that does not contain the movement item', () => {
    const bill = { id: 'wrong', billNo: 'MB-02', materialId: 'bottom' } as Purchase;
    expect(historySource(movement('a', { referenceNo: 'MB-02' }), { ...sources, purchases: [bill] })).toBeUndefined();
  });
  it('resolves exact sale and production lines by their stored IDs', () => {
    expect(historySourceLine(movement('a', { itemId: 'box', itemType: 'BOX', saleItemId: 'sale-line' }), { items: [{ id: 'sale-line', productId: 'box', quantity: 12 }] }, 'sales')).toMatchObject({ id: 'sale-line', index: 0 });
    expect(historySourceLine(movement('b', { productionLineId: 'production-line' }), { lines: [{ id: 'production-line', productId: 'box', materialsConsumed: [{ materialId: 'patti', quantity: 3 }] }] }, 'production_batches')).toMatchObject({ id: 'production-line', index: 0 });
    expect(historySourceLine(movement('c', { itemId: 'box', itemType: 'BOX', productionLineId: 'production-line' }), { lines: [{ id: 'production-line', productId: 'box' }] }, 'production_batches')).toMatchObject({ id: 'production-line' });
  });
});